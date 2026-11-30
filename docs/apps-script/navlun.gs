/**
 * NAVLUN BILDIRIMI - navlun yazismalarini okuma (10.11.2026)
 * ------------------------------------------------------------------
 * KURULUM YERI: Pazar betiginin (pazar-gelen.gs) bulundugu AYNI proje (arsiv Gmail hesabi,
 * unex.execution.arsiv@gmail.com). Projeye "+" -> Komut dosyasi -> adi "navlun" -> bu dosyanin icerigi.
 * ANAHTAR ve ANON betik ozellikleri Pazar ile ortaktir; yeni gizli bilgi gerekmez.
 *
 * PDF / gorsel teklifler icin: Sol menu "Hizmetler" (Services) "+" -> "Drive API" -> Ekle.
 * (Eklenmezse betik yine calisir; eki okunamayan teklif sayfadaki "Okunamayanlar" listesine duser.)
 *
 * Calistirma:
 *   1) navlunGecmis  : 26.10.2026'dan bugune kadarki yazismalari bir kez okutur. "BITTI" yazana kadar
 *                      tekrar calistirin (her calismada ~20 yazisma; ayni mail iki kez kaydedilmez).
 *   2) navlunKur     : 15 dakikalik tetikleyiciyi kurar (navlunTara).
 *   Kaldirmak icin navlunKaldir.
 *   TAM YENIDEN OKUMA (11.11.2026, free time / transit icin bir kez): Proje Ayarlari > Betik Ozellikleri'nde
 *   NAVLUN_GECMIS_I satirini silin, navlunGecmis'i "BITTI" yazana kadar tekrar calistirin (kayitlar yenilenir,
 *   cift kayit olmaz). Sonrasinda sunucu saklanan metinden yeniden okuyabilir; bu adim tekrar gerekmez.
 *
 * GUNCELLEME 13.11.2026 (alintidan kurtarma): bu dosyanin yeni halini projeye yapistirip kaydedin, sonra
 *   NAVLUN_GECMIS_I satirini silip navlunGecmis'i "BITTI" yazana kadar calistirin (gecmis alintilar bir kez taranir).
 *
 * GUNCELLEME 16.11.2026 ("Yeniden oku" dugmesi): bu dosyanin yeni halini projeye yapistirip kaydedin; baska adim yok.
 *
 * GUNCELLEME 30.11.2026 (olay: 26-29.11.2026 navlunTara Gmail kotasi yuzunden durdu, Google tetikleyiciyi kapatti):
 *   - "Pazar Gelen Cevap.gs" dosyasinin 30.11.2026 halindeki ortak... fonksiyonlarini kullanir: ONCE o dosyayi guncelleyin.
 *   - Kayit yeni sunucu kapisindan (edge "arsiv-betik"): metin temizlenir, bir mail hata verse de paketin geri kalani
 *     kaydedilir; kaydedilemeyen mail Navlun sayfasinda gorunur. Betik ayni araligi sonsuz okumaz.
 *   - Kota tasarrufu: mailler tek cagriyla (getMessagesForThreads), son 2 saatte islenen mail tekrar acilmaz
 *     (NAVLUN_ISLENEN), bir calismada en fazla 40 mail.
 *   - Kota dolarsa hata firlatmaz, 6 saat bekler; her calisma sisteme "nabiz" yazar (sayfada "Son okuma" karti).
 *   Kurulum: dosyayi yapistirip kaydedin, sonra navlunKur'u bir kez calistirin.
 *   Navlun sayfasinda tarih secilince 15 dk'lik navlunTara, normal okumadan sonra o tarihten itibaren yazismalari sayfa
 *   sayfa yeniden okur (NAVLUN_SON'u elle degistirmeye gerek kalmaz).
 *
 * Ne gonderilir: konusu "NAVLUN" gecen maillerin gonderen, konu, tarih, Message-ID, alintisiz metni ve (13.11.2026) tam metni (alinti);
 * fiyat metinde yoksa ekteki PDF'in (yoksa en buyuk gorselin) Google Drive OCR metni. Okuma ve
 * siniflama sunucuda (edge "navlun-bildirimi", kural tabanli). Gecici OCR belgesi hemen silinir.
 *
 * Gizli bilgi bu dosyada YOKTUR (repo herkese acik).
 */

var NAVLUN_URL = 'https://tnzbihsfbhqzkcliicdk.supabase.co/functions/v1/navlun-bildirimi';
var NAVLUN_ILK_TARIH = '2026/09/01';   // arsivin tamami (11.11.2026: 26.10 oncesi Beyrut / Cape Town eksikti)
var NAVLUN_KENDI = /@(unex\.com\.tr|ihracatasistanim\.com)$/i;
var NAVLUN_PAKET = 20;
var NAVLUN_SURE_MS = 4.5 * 60 * 1000;   // Apps Script 6 dk siniri; guvenli pay
var NAVLUN_SINIR = 40;                   // 30.11.2026: bir calismada en fazla acilan mail (kota)

function navlunKur() {
  navlunKaldir();
  ScriptApp.newTrigger('navlunTara').timeBased().everyMinutes(15).create();
  var p = PropertiesService.getScriptProperties();
  if (!p.getProperty('NAVLUN_SON')) p.setProperty('NAVLUN_SON', String(Date.now() - 2 * 24 * 3600 * 1000));
  navlunTara();
}

function navlunKaldir() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'navlunTara') ScriptApp.deleteTrigger(t);
  });
}

/** Tetikleyici: son calismadan beri gelen navlun mailleri. 30.11.2026: hata firlatmaz, nabiz yazar, kota korumali. */
function navlunTara() {
  var kilit = LockService.getScriptLock();
  if (!kilit.tryLock(5000)) return;
  var t0 = Date.now();
  try {
    if (ortakKotaBekliyor('navlun')) return;
    var p = PropertiesService.getScriptProperties();
    var son = Number(p.getProperty('NAVLUN_SON') || (Date.now() - 2 * 24 * 3600 * 1000));
    var baslangic = son - 3600 * 1000;   // 1 saat geri tasma: gec indekslenen mail kacmasin (islenen mail tekrar acilmaz)
    var islenen = ortakIslenenOku('NAVLUN_ISLENEN');
    var konular = GmailApp.search('subject:(navlun OR "rezervasyon talebi") after:' + Math.floor(baslangic / 1000) + ' -in:trash', 0, 100);
    var hepsi = konular.length ? GmailApp.getMessagesForThreads(konular) : [];
    var adaylar = [];
    hepsi.forEach(function (liste) {
      liste.forEach(function (m) {
        var t = m.getDate().getTime();
        if (t < baslangic) return;
        var id = m.getId();
        if (islenen[id]) return;
        if (!/navlun|rezervasyon\s*taleb/i.test(m.getSubject() || '')) { islenen[id] = t; return; }
        adaylar.push({ m: m, t: t, id: id });
      });
    });
    adaylar.sort(function (a, b) { return a.t - b.t; });
    var secilen = [];
    var mesajlar = [];
    for (var i = 0; i < adaylar.length && secilen.length < NAVLUN_SINIR; i++) {
      if (Date.now() - t0 > NAVLUN_SURE_MS - 60 * 1000) break;   // OCR uzun surebilir; gonderim icin pay birak
      mesajlar.push(navlunMesaj(adaylar[i].m));
      secilen.push(adaylar[i]);
    }
    var ozet = navlunGonder(mesajlar);
    ozet.okunan = secilen.length;
    ozet.kalan = adaylar.length - secilen.length;
    secilen.forEach(function (a) { islenen[a.id] = a.t; });
    var yeniSon = secilen.length ? secilen[secilen.length - 1].t : son;
    p.setProperty('NAVLUN_SON', String(Math.max(son, yeniSon)));
    ortakIslenenYaz('NAVLUN_ISLENEN', islenen, Math.max(son, yeniSon) - 2 * 3600 * 1000);
    console.log(JSON.stringify(ozet));
    ortakNabiz('navlun', 'tamam', ozet, '');
    // 16.11.2026: uygulamadan "Yeniden oku" istendiyse kalan surede bir sayfa daha (normal okumayi asla engellemez)
    if (Date.now() - t0 < 60 * 1000) {
      try { navlunYenidenOku(); } catch (e) { console.log('Yeniden okuma atlandi: ' + e); if (ortakKotaMi(e)) ortakHata('navlun', e); }
    }
  } catch (e) {
    ortakHata('navlun', e);
  } finally {
    kilit.releaseLock();
  }
}

/** 30.11.2026: mesajlari sunucu kapisina 20'ser gonderir; 200 disi = sunucuya ulasilamadi (hata firlatir, imlec ilerlemez). */
function navlunGonder(mesajlar) {
  var ozet = { gonderilen: mesajlar.length, yeni: 0, guncellenen: 0, okunamadi: 0, atlanan: 0, hatali: 0 };
  for (var i = 0; i < mesajlar.length; i += NAVLUN_PAKET) {
    var r = ortakKapi({ islem: 'navlun_kaydet', mesajlar: mesajlar.slice(i, i + NAVLUN_PAKET) });
    if (r.kod !== 200) throw new Error('UNEX-AI ' + r.kod + ': ' + r.metin);
    ['yeni', 'guncellenen', 'okunamadi', 'atlanan', 'hatali'].forEach(function (a) { ozet[a] += Number(r.veri[a] || 0); });
  }
  return ozet;
}

/** Tek seferlik gecmis okuma. "BITTI" yazana kadar tekrar calistirin. */
function navlunGecmis() {
  var kilit = LockService.getScriptLock();
  if (!kilit.tryLock(5000)) return;
  try {
    var p = PropertiesService.getScriptProperties();
    var i = Number(p.getProperty('NAVLUN_GECMIS_I') || 0);
    var konular = GmailApp.search('subject:(navlun OR "rezervasyon talebi") after:' + NAVLUN_ILK_TARIH + ' -in:trash', i, 20);
    if (!konular.length) { console.log('BITTI - gecmis okuma tamamlandi.'); return; }
    var sonuc = navlunIsle(konular, 0);
    p.setProperty('NAVLUN_GECMIS_I', String(i + sonuc.islenenKonu));
    console.log('Islenen yazisma: ' + (i + sonuc.islenenKonu) + ' | ' + JSON.stringify(sonuc.ozet) + ' | tekrar calistirin.');
  } finally {
    kilit.releaseLock();
  }
}

/**
 * 16.11.2026 "Yeniden oku" (Navlun sayfasi): istenen tarihten itibaren yazismalari 20'ser 20'ser yeniden gonderir.
 * NAVLUN_SON'a dokunmaz; sunucu ayni maili Message-ID ile tekrar kaydetmez. Ilerleme sayfada gorunur.
 */
function navlunYenidenOku() {
  var istek = navlunCagir({ islem: 'yeniden_oku_al' });
  if (!istek || !istek.id || !istek.baslangic) return;
  var tarihMs = Date.parse(istek.baslangic + 'T00:00:00+03:00');
  if (!(tarihMs > 0)) return;
  var konum = Number(istek.konum || 0);
  var konular = GmailApp.search('subject:(navlun OR "rezervasyon talebi") after:' + Math.floor((tarihMs - 3600 * 1000) / 1000) + ' -in:trash', konum, 20);
  var sonuc = konular.length ? navlunIsle(konular, tarihMs, 3 * 60 * 1000) : { islenenKonu: 0, ozet: { gonderilen: 0, yeni: 0 } };
  var bitti = konular.length < 20 && sonuc.islenenKonu === konular.length;
  navlunCagir({ islem: 'yeniden_oku_ilerle', id: istek.id, islenen: sonuc.islenenKonu, gonderilen: sonuc.ozet.gonderilen || 0, yeni: sonuc.ozet.yeni || 0, bitti: bitti });
  console.log('Yeniden okuma (' + istek.baslangic + '): ' + (konum + sonuc.islenenKonu) + ' yazisma' + (bitti ? ' - BITTI' : ''));
}

function navlunCagir(govde) {
  var p = PropertiesService.getScriptProperties();
  var anahtar = p.getProperty('ANAHTAR');
  var anon = p.getProperty('ANON');
  var cevap = UrlFetchApp.fetch(NAVLUN_URL, {
    method: 'post',
    contentType: 'application/json',
    headers: { Authorization: 'Bearer ' + anon, apikey: anon, 'x-pazar-anahtar': anahtar },
    payload: JSON.stringify(govde),
    muteHttpExceptions: true,
  });
  if (cevap.getResponseCode() !== 200) throw new Error('Ihracat AI ' + cevap.getResponseCode() + ': ' + cevap.getContentText().slice(0, 200));
  return JSON.parse(cevap.getContentText() || '{}');
}

function navlunIsle(konular, baslangic, sureMs) {
  var sure = sureMs || NAVLUN_SURE_MS;
  var bas = Date.now();
  var mesajlar = [];
  var enYeni = 0;
  var islenenKonu = 0;
  for (var k = 0; k < konular.length; k++) {
    if (Date.now() - bas > sure) break;
    var liste = konular[k].getMessages();
    for (var j = 0; j < liste.length; j++) {
      var m = liste[j];
      var t = m.getDate().getTime();
      if (t < baslangic) continue;
      if (!/navlun|rezervasyon\s*taleb/i.test(m.getSubject() || '')) continue;   // 12.11.2026: rezervasyon talebi de
      mesajlar.push(navlunMesaj(m));
      if (t > enYeni) enYeni = t;
    }
    islenenKonu++;
  }
  // 30.11.2026: gonderim sunucu kapisindan (temizlik + tek tek kayit); 200 disi = hata (imlec ilerlemez)
  var ozet = navlunGonder(mesajlar);
  return { enYeni: enYeni, islenenKonu: islenenKonu, ozet: ozet };
}

function navlunMesaj(m) {
  var kimden = navlunAdres(m.getFrom());
  var tam = m.getPlainBody() || '';
  // 30.11.2026: ortakGuvenliKes = emoji ortadan bolunmez, veritabaninin reddettigi karakterler temizlenir
  var govde = ortakGuvenliKes(navlunAlintisiz(tam), 8000);
  var r = {
    mesaj_id: m.getHeader('Message-ID') || ('gmail:' + m.getId()),
    gonderen: kimden,
    konu: ortakGuvenliKes(m.getSubject() || '', 300),
    govde: govde,
    tarih: m.getDate().toISOString(),
  };
  // 13.11.2026: alinti da gonderilir -> arsive hic ulasmamis eski teklif, sonraki yazismanin alintisindan kurtarilir
  // (sunucu ayni teklifin dogrudan gelmis aslini bulursa alintiyi atlar; cift sayim olmaz).
  if (tam.length > govde.length + 40) r.alinti = ortakGuvenliKes(tam, 30000);
  if (kimden && !NAVLUN_KENDI.test(kimden) && navlunEkGerekli(govde)) {
    var ek = navlunEkMetni(m);
    if (ek) { r.ek_metin = ortakGuvenliKes(ek.metin, 12000); r.ek_kaynak = ek.kaynak; }
  }
  return r;
}

/** Fiyat metinde yoksa ve "ekte / asagidaki / teklif" geciyorsa eke bakilir. */
function navlunEkGerekli(govde) {
  var fiyatVar = /(usd|\$)\s*:?\s*\d{2,}|\d{2,}\s*(usd|\$)/i.test(govde);
  return !fiyatVar && /ekte|ekli|aşağıdaki|asagidaki|teklif|attached|below/i.test(govde);
}

function navlunEkMetni(m) {
  var ekler;
  try { ekler = m.getAttachments({ includeInlineImages: true, includeAttachments: true }); } catch (e) { return null; }
  var pdf = ekler.filter(function (a) { return a.getContentType() === 'application/pdf' && a.getSize() < 8 * 1024 * 1024; });
  if (pdf.length) {
    var metin = pdf.slice(0, 2).map(function (a) { return navlunOcr(a.copyBlob()); }).join('\n');
    return metin.trim() ? { metin: metin, kaynak: 'pdf' } : null;
  }
  var gorsel = ekler.filter(function (a) {
    return /^image\/(png|jpe?g)$/i.test(a.getContentType()) && a.getSize() > 15000 && a.getSize() < 4 * 1024 * 1024;
  }).sort(function (a, b) { return b.getSize() - a.getSize(); });
  // En buyuk 3 gorsel sirayla okunur; bizim imzamiz/logomuz atlanir, fiyat icermeyen gorsel gonderilmez.
  for (var i = 0; i < gorsel.length && i < 3; i++) {
    var g = navlunOcr(gorsel[i].copyBlob());
    if (!g.trim() || /unex\.com\.tr|ihracatasistanim/i.test(g)) continue;
    if (/usd|\$|eur|freight|navlun|ta[şs]ıma|rate/i.test(g) && /\d{2,}/.test(g)) return { metin: g, kaynak: 'gorsel' };
  }
  return null;
}

/** Google Drive OCR: gecici Google Doku olusturur, metni alir, belgeyi siler. Drive API yoksa bos doner. */
function navlunOcr(blob) {
  if (typeof Drive === 'undefined') return '';
  var dosya = null;
  try {
    dosya = Drive.Files.create({ name: 'navlun-ocr-gecici', mimeType: 'application/vnd.google-apps.document' }, blob, { ocrLanguage: 'tr', fields: 'id' });
    return DocumentApp.openById(dosya.id).getBody().getText() || '';
  } catch (e) {
    console.log('OCR yapilamadi: ' + e);
    return '';
  } finally {
    if (dosya && dosya.id) { try { Drive.Files.remove(dosya.id); } catch (e2) { /* yok say */ } }
  }
}

function navlunAdres(s) {
  var m = /<([^>]+)>/.exec(s || '');
  var e = (m ? m[1] : s || '').trim().toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) ? e : '';
}

/** Yalniz yeni yazilan kisim (alinti oncesi). */
function navlunAlintisiz(govde) {
  var satirlar = govde.replace(/\r/g, '').split('\n');
  var cikti = [];
  for (var i = 0; i < satirlar.length; i++) {
    var s = satirlar[i];
    if (/^\s*>/.test(s)) break;
    if (/^\s*(On .+wrote:|From:|Gönderen:|Kimden:|-{2,}\s*Original Message|_{8,})/i.test(s)) break;
    cikti.push(s);
  }
  return cikti.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}
