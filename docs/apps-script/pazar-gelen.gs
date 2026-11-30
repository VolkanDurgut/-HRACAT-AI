/**
 * PAZAR 3.5 - Gelen cevap tespiti (10.11.2026) + ARSIV BETIKLERI ORTAK YARDIMCILARI (30.11.2026)
 * ------------------------------------------------------------------
 * KURULUM YERI: arsiv Gmail hesabi (unex.execution.arsiv@gmail.com) -> script.google.com -> "Pazar Gelen Cevap" projesi.
 * Bu betik 15 dakikada bir arsive yeni dusen dis mailleri (gonderen, ad, konu, tarih, Message-ID ve
 * alintisiz ilk 1500 karakter) UNEX-AI'a gonderir. Sistem gondereni Pazar'daki firma yetkilileriyle
 * eslestirir; eslesmeyen mail KAYDEDILMEZ.
 *
 * AYARLAR (Proje ayarlari -> Komut dosyasi ozellikleri / Script properties):
 *   ANAHTAR : Supabase secret PAZAR_GELEN_ANAHTAR ile AYNI deger (gizli; kimseyle paylasmayin)
 *   ANON    : Supabase anon (public) anahtar
 * Sonra bir kez "kur" fonksiyonunu calistirin (izin ister) -> 15 dakikalik tetikleyici kurulur.
 * Kaldirmak icin "kaldir" fonksiyonunu calistirin.
 *
 * GUNCELLEME 30.11.2026 (olay: 25-29.11.2026 Pazar + Navlun 3 gun durdu):
 *   - Gonderim yeni sunucu kapisindan (edge "arsiv-betik"): metin temizlenir, bir mail hata verse de paketin geri
 *     kalani kaydedilir, kaydedilemeyen mail sayfada gorunur. Betik ayni araligi sonsuz okumaz.
 *   - Kota tasarrufu: mailler tek cagriyla okunur (getMessagesForThreads); son 2 saatte islenen mail tekrar
 *     ACILMAZ (PAZAR_ISLENEN); bir calismada en fazla 60 mail (kalan bir sonraki calismaya). Aralik 10 -> 15 dk.
 *   - Kota dolarsa betik HATA FIRLATMAZ: 6 saat bekler (ARSIV_KOTA_BEKLE), durumu sisteme bildirir; Google
 *     tetikleyiciyi kapatmaz. Her calisma sisteme "nabiz" yazar; 2 saat sessizlikte sayfada / Ana Panel'de uyari,
 *     3 saatte uyari maili.
 *   - Metin keserken emoji ortadan bolunmez (ortakGuvenliKes).
 *   Bu dosyadaki "ortak..." fonksiyonlari navlun.gs ve etiket.gs tarafindan da kullanilir (ayni proje).
 *
 * Gizli bilgi bu dosyada YOKTUR (repo herkese acik); degerler yalniz betik ozelliklerinde durur.
 */

var ARSIV_KAPI_URL = 'https://tnzbihsfbhqzkcliicdk.supabase.co/functions/v1/arsiv-betik';
var KENDI_ALANLAR = ['unex.com.tr', 'ihracatasistanim.com'];
var PAKET = 50;
var PAZAR_SINIR = 60;              // bir calismada en fazla acilan mail
var ARSIV_KOTA_BEKLEME_MS = 6 * 3600 * 1000;

// ---------------------------------------------------------------------------
// ORTAK YARDIMCILAR (navlun.gs, etiket.gs de kullanir)
// ---------------------------------------------------------------------------

/** Veritabaninin reddettigi karakterler: kontrol karakterleri (\t \n \r haric) ve eslesmemis emoji yarilari. */
function ortakTemizle(s) {
  return String(s == null ? '' : s)
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .replace(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])/g, '')
    .replace(/(^|[^\uD800-\uDBFF])[\uDC00-\uDFFF]/g, '$1');
}

/** En fazla n karakter; emoji ciftini ortadan bolmez; temizler. */
function ortakGuvenliKes(s, n) {
  var t = String(s == null ? '' : s);
  if (t.length > n) t = t.slice(0, n);
  if (t.length && /[\uD800-\uDBFF]/.test(t.charAt(t.length - 1))) t = t.slice(0, -1);
  return ortakTemizle(t);
}

/** Sunucu kapisina (edge arsiv-betik) POST; hata firlatmaz, { kod, veri, metin } doner. */
function ortakKapi(govde) {
  var p = PropertiesService.getScriptProperties();
  var anahtar = p.getProperty('ANAHTAR');
  var anon = p.getProperty('ANON');
  if (!anahtar || !anon) throw new Error('ANAHTAR ve ANON betik ozellikleri girilmeli.');
  var cevap = UrlFetchApp.fetch(ARSIV_KAPI_URL, {
    method: 'post',
    contentType: 'application/json',
    headers: { Authorization: 'Bearer ' + anon, apikey: anon, 'x-pazar-anahtar': anahtar },
    payload: JSON.stringify(govde),
    muteHttpExceptions: true,
  });
  var metin = cevap.getContentText() || '';
  var veri = {};
  try { veri = JSON.parse(metin || '{}'); } catch (e) { veri = {}; }
  return { kod: cevap.getResponseCode(), veri: veri, metin: metin.slice(0, 200) };
}

/** Calismanin izi (sayfa / Ana Panel uyarisi ve 3 saatlik uyari maili buradan beslenir). Hata firlatmaz. */
function ortakNabiz(betik, durum, ozet, hata) {
  try {
    var r = ortakKapi({ islem: 'nabiz', betik: betik, durum: durum, ozet: ozet || {}, hata: hata ? ortakGuvenliKes(hata, 500) : '' });
    if (r.kod !== 200) console.log('Nabiz yazilamadi: ' + r.kod + ' ' + r.metin);
  } catch (e) {
    console.log('Nabiz yazilamadi: ' + e);
  }
}

function ortakKotaMi(e) {
  return /çok fazla defa|too many times|Service invoked|Service using too much|quota|kota/i.test(String((e && e.message) || e));
}

/** Kota beklemesindeysek Gmail'e HIC dokunmadan cik (true). */
function ortakKotaBekliyor(betik) {
  var bekle = Number(PropertiesService.getScriptProperties().getProperty('ARSIV_KOTA_BEKLE') || 0);
  if (Date.now() < bekle) {
    ortakNabiz(betik, 'kota', { bekleme_bitis: new Date(bekle).toISOString() }, 'Gmail günlük kotası doldu; ' +
      Utilities.formatDate(new Date(bekle), 'Europe/Istanbul', 'dd.MM HH:mm') + "'e kadar bekleniyor.");
    return true;
  }
  return false;
}

/** Calisma hatasi: kota ise 6 saat bekleme baslat; her durumda sisteme bildir. HATA FIRLATMAZ (tetikleyici kapanmasin). */
function ortakHata(betik, e) {
  var mesaj = String((e && e.message) || e);
  console.log(betik + ' hata: ' + mesaj);
  if (ortakKotaMi(e)) {
    PropertiesService.getScriptProperties().setProperty('ARSIV_KOTA_BEKLE', String(Date.now() + ARSIV_KOTA_BEKLEME_MS));
    ortakNabiz(betik, 'kota', {}, 'Gmail günlük kotası doldu: ' + mesaj);
  } else {
    ortakNabiz(betik, 'hata', {}, mesaj);
  }
}

/** Son 2 saatte islenen mail kimlikleri (Gmail id -> zaman ms); ayni mail tekrar acilmaz. */
function ortakIslenenOku(ad) {
  try { return JSON.parse(PropertiesService.getScriptProperties().getProperty(ad) || '{}') || {}; } catch (e) { return {}; }
}
function ortakIslenenYaz(ad, islenen, altSinirMs) {
  var liste = Object.keys(islenen).map(function (k) { return [k, islenen[k]]; })
    .filter(function (x) { return x[1] >= altSinirMs; })
    .sort(function (a, b) { return b[1] - a[1]; })
    .slice(0, 220);
  var o = {};
  liste.forEach(function (x) { o[x[0]] = x[1]; });
  PropertiesService.getScriptProperties().setProperty(ad, JSON.stringify(o));
}

// ---------------------------------------------------------------------------
// PAZAR GELEN CEVAP
// ---------------------------------------------------------------------------

function kur() {
  kaldir();
  ScriptApp.newTrigger('tara').timeBased().everyMinutes(15).create();
  var p = PropertiesService.getScriptProperties();
  if (!p.getProperty('SON')) p.setProperty('SON', String(Date.now() - 2 * 24 * 3600 * 1000));
  tara();
}

function kaldir() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'tara') ScriptApp.deleteTrigger(t);
  });
}

function tara() {
  var kilit = LockService.getScriptLock();
  if (!kilit.tryLock(5000)) return;
  try {
    if (ortakKotaBekliyor('pazar')) return;
    var p = PropertiesService.getScriptProperties();
    var son = Number(p.getProperty('SON') || (Date.now() - 2 * 24 * 3600 * 1000));
    // 1 saat geri tasma: gec gelen / gec indekslenen mail kacmasin (islenen mail tekrar acilmaz; sunucu Message-ID ile de ayiklar)
    var baslangic = son - 3600 * 1000;
    var islenen = ortakIslenenOku('PAZAR_ISLENEN');
    var sorgu = 'in:anywhere after:' + Math.floor(baslangic / 1000) + ' -in:trash -in:sent ' +
      KENDI_ALANLAR.map(function (a) { return '-from:' + a; }).join(' ');
    var konular = GmailApp.search(sorgu, 0, 100);
    var hepsi = konular.length ? GmailApp.getMessagesForThreads(konular) : [];
    var adaylar = [];
    hepsi.forEach(function (liste) {
      liste.forEach(function (m) {
        var t = m.getDate().getTime();
        if (t < baslangic) return;
        var id = m.getId();
        if (islenen[id]) return;
        adaylar.push({ m: m, t: t, id: id });
      });
    });
    adaylar.sort(function (a, b) { return a.t - b.t; });
    var secilen = adaylar.slice(0, PAZAR_SINIR);
    var mesajlar = [];
    secilen.forEach(function (a) {
      var kimden = adresAyir(a.m.getFrom());
      var alan = kimden.eposta ? (kimden.eposta.split('@')[1] || '') : '';
      if (!kimden.eposta || KENDI_ALANLAR.indexOf(alan) >= 0) return;
      mesajlar.push({
        mesaj_id: a.m.getHeader('Message-ID') || ('gmail:' + a.id),
        gonderen: kimden.eposta,
        gonderen_ad: ortakGuvenliKes(kimden.ad, 200),
        konu: ortakGuvenliKes(a.m.getSubject() || '', 300),
        ozet: ortakGuvenliKes(alintisiz(a.m.getPlainBody() || ''), 1500),
        tarih: a.m.getDate().toISOString(),
      });
    });
    var ozet = { okunan: secilen.length, gonderilen: mesajlar.length, kaydedilen: 0, cevap: 0, eslesmeyen: 0, atlanan: 0, hatali: 0, kalan: adaylar.length - secilen.length };
    for (var i = 0; i < mesajlar.length; i += PAKET) {
      var r = ortakKapi({ islem: 'pazar_gelen', mesajlar: mesajlar.slice(i, i + PAKET) });
      // Kapi tek tek kaydeder ve kaydedilemeyeni ayirir; 200 disi = sunucu ulasilamaz -> imlec ilerlemez, sonra tekrar
      if (r.kod !== 200) throw new Error('UNEX-AI ' + r.kod + ': ' + r.metin);
      ['kaydedilen', 'cevap', 'eslesmeyen', 'atlanan', 'hatali'].forEach(function (k) { ozet[k] += Number(r.veri[k] || 0); });
    }
    secilen.forEach(function (a) { islenen[a.id] = a.t; });
    var yeniSon = secilen.length ? secilen[secilen.length - 1].t : son;
    // Sinira takildiysa kalan maillerden devam edilir; takilmadiysa en yenisine ilerlenir
    p.setProperty('SON', String(Math.max(son, yeniSon)));
    ortakIslenenYaz('PAZAR_ISLENEN', islenen, Math.max(son, yeniSon) - 2 * 3600 * 1000);
    console.log(JSON.stringify(ozet));
    ortakNabiz('pazar', 'tamam', ozet, '');
  } catch (e) {
    ortakHata('pazar', e);
  } finally {
    kilit.releaseLock();
  }
}

/** "Ad Soyad <a@b.com>" -> { ad, eposta } */
function adresAyir(s) {
  var m = /<([^>]+)>/.exec(s || '');
  var eposta = (m ? m[1] : s || '').trim().toLowerCase();
  var ad = m ? (s.slice(0, m.index).replace(/["']/g, '').trim()) : '';
  return { eposta: /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(eposta) ? eposta : '', ad: ad.slice(0, 200) };
}

/** Cevabin yalniz yeni kismi: alinti (">", "On ... wrote:", "From:", "Gonderen:" ...) oncesi. */
function alintisiz(govde) {
  var satirlar = govde.replace(/\r/g, '').split('\n');
  var cikti = [];
  for (var i = 0; i < satirlar.length; i++) {
    var s = satirlar[i];
    if (/^\s*>/.test(s)) break;
    if (/^\s*(On .+wrote:|Le .+a écrit|El .+escribió|Am .+schrieb|From:|De :|Von:|Gönderen:|Kimden:|Sent:|-{2,}\s*Original Message|_{8,})/i.test(s)) break;
    cikti.push(s);
  }
  return cikti.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}
