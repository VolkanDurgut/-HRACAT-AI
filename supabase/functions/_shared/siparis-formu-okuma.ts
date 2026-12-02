/**
 * IC PIYASA SIPARIS FORMU - YAPAY ZEKA OKUMASI (02.12.2026). Web ve edge (siparis-formu-oku) ORTAK, saf kurallar.
 * Kullanici: "siparis formu gonderildiginde metinde olsa gorsel de olsa okunabilmeli."
 *
 * Metin katmani olan PDF zaten ucretsiz, yerel okuyucuyla okunur (lib/ic-piyasa/siparis-formu-oku.ts). Bu modul,
 * metni olmayan (taranmis / fotografi cekilmis) form, ekran goruntusu ya da mail / WhatsApp metni icin yapay zekanin
 * cevabini DOGRULAR ve yerel okuyucuyla AYNI bicime cevirir (SiparisFormuOkuma). Gecersiz alan bos birakilir; tahmin
 * yazilmaz. Sonuc yalniz ONERIDIR: kullanici formda kontrol edip kaydeder.
 */

export type SiparisFormuOkumaHam = Record<string, unknown>;

/** lib/ic-piyasa/siparis-formu-oku.ts SiparisFormuOkuma ile birebir ayni bicim (+ formNo, imzali) */
export type SiparisFormuYzOkuma = {
  formTarihi: string | null;
  alici: {
    unvan: string | null;
    adres: string | null;
    vergiDairesi: string | null;
    vergiNo: string | null;
    yetkili: string | null;
    eposta: string | null;
    telefon: string | null;
  };
  isaretliUrunler: string[];
  urun: string | null;
  miktar: { ham: string; kg: number | null } | null;
  fiyat: { ham: string; tlKg: number | null; kdvDahil: boolean | null } | null;
  nakliye: "alici" | "satici" | null;
  teslimYeri: string | null;
  sevkAdresi: string | null;
  teslimSuresiGun: number | null;
  odeme: "pesin" | "vadeli" | null;
  vadeGun: number | null;
  vadeAciklama: string | null;
  ozellikler: { ad: string; deger: string }[];
  uyarilar: string[];
  /** Sistemin urettigi formda yazan numara (SF-YYYY-NNNN) */
  formNo: string | null;
  /** Belgede imza ya da kase gorunuyor mu (yalniz bilgi) */
  imzali: boolean | null;
  /** Ambalaj (sablonda yok; mail / WhatsApp siparisinde yazabilir) */
  ambalaj: string | null;
};

export const SIPARIS_FORMU_OKUMA_TALIMATI = `Sen bir Türk un fabrikasının (UNEX GIDA) satış asistanısın. Ekteki içerik bir iç piyasa SİPARİŞ FORMUDUR ya da müşterinin
sipariş bildirimidir (taranmış / fotoğrafı çekilmiş form, ekran görüntüsü, PDF ya da mail / WhatsApp metni). Satıcı UNEX GIDA'dır;
ALICI karşı taraftır. Yalnızca belgede AÇIKÇA yazan bilgileri çıkar; yazmayan alanı null bırak, TAHMİN ETME.

Yalnız şu JSON'u döndür (başka metin yok):
{
  "form_no": "formda yazıyorsa sistem form numarası (SF-2026-0001 biçiminde)",
  "form_tarihi": "form / sipariş tarihi YYYY-MM-DD",
  "alici_unvan": "alıcı firma adı (unvan; UNEX değil)",
  "alici_adres": "alıcı adresi",
  "vergi_dairesi": "alıcının vergi dairesi",
  "vergi_no": "alıcının vergi no (10 hane) ya da T.C. kimlik no (11 hane), yalnız rakam",
  "yetkili": "alıcı yetkili kişi adı soyadı",
  "eposta": "alıcı e-posta",
  "telefon": "alıcı telefon (rakamlar)",
  "urun": "ürün cinsi: işaretli ya da yazılı olan TEK ürün (BUĞDAY, KIRIK BUĞDAY, BONKALİT, KEPEK, RAZMOL, KAVUZ ...); birden çok ise virgülle",
  "ambalaj": "ambalaj (dökme, 30 kg çuval ...)",
  "miktar": "ürün miktarı birimiyle (örn. 25 TON, 25.000 KG)",
  "fiyat": "birim fiyat birimiyle aynen (örn. 13,50 TL/KG + KDV, 13.500 TL/TON KDV DAHİL)",
  "nakliye": "ürün nakliyesi: alıcıya ise \\"alici\\", satıcıya ise \\"satici\\"",
  "teslim_yeri": "teslim yeri",
  "sevk_adresi": "sevk adresi",
  "teslim_suresi_gun": "teslim süresi (gün, sayı)",
  "odeme": "\\"pesin\\" ya da \\"vadeli\\"",
  "vade_gun": "vadeli ise vade (gün, sayı)",
  "ozellikler": [{"ad": "ürün özelliği adı (Rutubet, Protein ...)", "deger": "değeri aynen (%13 En Çok)"}],
  "imzali": "belgede imza ya da kaşe görünüyorsa true, görünmüyorsa false"
}

Kurallar:
- Formda seçimler kutu / tik / X ile işaretlenir; yalnız İŞARETLİ seçeneği yaz. İşaret yoksa null.
- Tarihler gün.ay.yıl yazılabilir; YYYY-MM-DD'ye çevir.
- Fiyatı ve miktarı birimiyle birlikte AYNEN yaz; birim çevirme.
- Boş ya da "-" olan özellikleri yazma.`;

const temiz = (v: unknown, en = 200): string | null => {
  if (v === null || v === undefined) return null;
  const s = String(v).replace(/\s+/g, " ").trim();
  if (!s || /^(null|none|n\/a|-+|yok|bilinmiyor|unknown)$/i.test(s)) return null;
  return s.slice(0, en);
};

const TR: Record<string, string> = { ı: "I", i: "I", İ: "I", ç: "C", Ç: "C", ğ: "G", Ğ: "G", ö: "O", Ö: "O", ş: "S", Ş: "S", ü: "U", Ü: "U" };
const katla = (s: string) => s.replace(/[ıiİçÇğĞöÖşŞüÜ]/g, (h) => TR[h] || h).toUpperCase().replace(/[^A-Z0-9%]/g, " ").replace(/\s+/g, " ").trim();

const URUN: Record<string, string> = {
  "BUGDAY": "Buğday", "K BUGDAY": "Kırık Buğday", "KIRIK BUGDAY": "Kırık Buğday", "BONKALIT": "Bonkalit",
  "KEPEK": "Kepek", "RAZMOL": "Razmol", "KAVUZ": "Kavuz",
};

function sayi(metin: string): number | null {
  const s = metin.trim();
  let t: string;
  if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(s)) t = s.replace(/\./g, "").replace(",", ".");
  else if (/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(s)) t = s.replace(/,/g, "");
  else if (/^\d+(,\d+)?$/.test(s)) t = s.replace(",", ".");
  else if (/^\d+\.\d+$/.test(s)) t = s;
  else return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

const iki = (n: number) => String(n).padStart(2, "0");
function tarih(v: unknown): string | null {
  const s = temiz(v, 30);
  if (!s) return null;
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  let y: number, a: number, g: number;
  if (m) { y = +m[1]; a = +m[2]; g = +m[3]; }
  else if ((m = s.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})/))) { y = +m[3]; a = +m[2]; g = +m[1]; }
  else return null;
  const d = new Date(Date.UTC(y, a - 1, g));
  if (y < 2020 || y > 2100 || d.getUTCMonth() !== a - 1 || d.getUTCDate() !== g) return null;
  return `${y}-${iki(a)}-${iki(g)}`;
}

const tamSayi = (v: unknown, en: number, ek: number): number | null => {
  const s = temiz(v, 20);
  const m = s ? s.match(/\d{1,4}/) : null;
  if (!m) return null;
  const n = Number(m[0]);
  return n >= en && n <= ek ? n : null;
};

/** Yapay zeka cevabini dogrular; yerel okuyucu bicimine cevirir. */
export function siparisFormuOkumaSonucu(ham: SiparisFormuOkumaHam | null | undefined): SiparisFormuYzOkuma {
  const h = ham && typeof ham === "object" ? ham : {};
  const uyarilar: string[] = [];

  const fn = temiz(h.form_no, 30)?.toUpperCase().match(/SF[-\s]?(\d{4})[-\s]?(\d{4})/);
  const vno = (temiz(h.vergi_no, 20) || "").replace(/\D/g, "");
  const eposta = temiz(h.eposta, 120)?.toLowerCase().match(/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/)?.[0] || null;
  const tel = (temiz(h.telefon, 40) || "").replace(/\D/g, "");

  // Urun
  const urunHam = temiz(h.urun, 120);
  const isaretliUrunler = urunHam ? urunHam.split(/\s*[,;/+]\s*|\s+ve\s+/i).map((x) => x.trim()).filter(Boolean).slice(0, 6) : [];
  let urun: string | null = null;
  if (isaretliUrunler.length === 1) {
    const k = katla(isaretliUrunler[0]);
    urun = URUN[k] || isaretliUrunler[0].toLocaleLowerCase("tr-TR").replace(/(^|\s)(\S)/g, (_, a: string, b: string) => a + b.toLocaleUpperCase("tr-TR")).slice(0, 60);
  } else if (isaretliUrunler.length > 1) {
    uyarilar.push(`Birden fazla ürün okundu (${isaretliUrunler.join(", ")}); her ürün için ayrı form hazırlayın.`);
  } else uyarilar.push("Ürün cinsi okunamadı.");

  // Miktar: "25 TON" / "25.000 KG" / sayi (kg)
  let miktar: SiparisFormuYzOkuma["miktar"] = null;
  const mh = temiz(h.miktar, 40);
  if (mh) {
    const m = mh.match(/([\d.,]+)\s*(TON|TN|T\b|KG|KGM|KİLO|KILO)?/i);
    const n = m ? sayi(m[1]) : null;
    const birim = m && m[2] ? katla(m[2]) : "";
    let kg: number | null = null;
    if (n !== null) kg = birim.startsWith("K") ? n : birim ? n * 1000 : n >= 1000 ? n : n * 1000;
    if (n !== null && !birim) uyarilar.push("Miktarın birimi yazmıyor; kontrol edin.");
    kg = kg !== null && kg > 0 && kg <= 100000000 ? Math.round(kg * 100) / 100 : null;
    miktar = { ham: mh, kg };
    if (kg === null) uyarilar.push(`Ürün miktarı anlaşılamadı ("${mh}").`);
  } else uyarilar.push("Ürün miktarı okunamadı.");

  // Fiyat: TL/KG (TL/TON -> /1000), KDV
  let fiyat: SiparisFormuYzOkuma["fiyat"] = null;
  const fh = temiz(h.fiyat, 60);
  if (fh) {
    const k = katla(fh);
    const m = fh.match(/[\d.,]+/);
    let tlKg = m ? sayi(m[0]) : null;
    const doviz = /\b(USD|EUR|EURO|DOLAR)\b/.test(k) || /[$€]/.test(fh);
    if (doviz) { tlKg = null; uyarilar.push(`Fiyat TL değil ("${fh}"); fiyatı elle girin.`); }
    else if (/\bTON\b/.test(k) && tlKg !== null) { tlKg = Math.round((tlKg / 1000) * 10000) / 10000; uyarilar.push("Fiyat ton başına yazılmış; kg fiyatına çevrildi, kontrol edin."); }
    else if (tlKg !== null && tlKg > 1000) { tlKg = null; uyarilar.push(`Fiyat kg başına görünmüyor ("${fh}"); fiyatı elle girin.`); }
    const kdvDahil = /KDV DAHIL/.test(k) ? true : /\+ ?KDV|KDV HARIC|KDV SIZ/.test(k) || /\+\s*KDV/i.test(fh) ? false : null;
    if (kdvDahil === null) uyarilar.push("Fiyatın KDV durumu yazmıyor; kontrol edin.");
    fiyat = { ham: fh, tlKg: tlKg !== null && tlKg >= 0 ? Math.round(tlKg * 100) / 100 : null, kdvDahil };
  } else uyarilar.push("Ürün fiyatı okunamadı.");

  const nk = katla(temiz(h.nakliye, 20) || "");
  const nakliye = nk.startsWith("ALICI") ? "alici" : nk.startsWith("SATICI") ? "satici" : null;
  if (!nakliye) uyarilar.push("Ürün nakliyesi (alıcıya / satıcıya) okunamadı.");
  const od = katla(temiz(h.odeme, 20) || "");
  const odeme = od.startsWith("PESIN") ? "pesin" : od.startsWith("VADELI") ? "vadeli" : null;
  let vadeGun: number | null = null;
  if (odeme === "pesin") vadeGun = 0;
  else if (odeme === "vadeli") {
    vadeGun = tamSayi(h.vade_gun, 1, 365);
    if (vadeGun === null) uyarilar.push("Vadeli seçilmiş ama vade günü okunamadı.");
  } else uyarilar.push("Ödeme (peşin / vadeli) okunamadı.");

  const ozellikler: { ad: string; deger: string }[] = [];
  if (Array.isArray(h.ozellikler)) {
    for (const x of h.ozellikler.slice(0, 20)) {
      if (!x || typeof x !== "object") continue;
      const ad = temiz((x as Record<string, unknown>).ad, 40);
      const deger = temiz((x as Record<string, unknown>).deger, 60);
      if (ad && deger) ozellikler.push({ ad, deger });
    }
  }

  const ambalaj = temiz(h.ambalaj, 60);
  const ft = tarih(h.form_tarihi);
  if (!ft) uyarilar.push("Form tarihi okunamadı.");
  const unvan = temiz(h.alici_unvan, 200);
  if (!unvan) uyarilar.push("Alıcı firma adı okunamadı.");
  else if (/\bUNEX\b/i.test(unvan)) uyarilar.push("Alıcı olarak UNEX okundu; alıcıyı kontrol edin.");

  return {
    formTarihi: ft,
    alici: {
      unvan,
      adres: temiz(h.alici_adres, 400),
      vergiDairesi: temiz(h.vergi_dairesi, 80),
      vergiNo: /^\d{10,11}$/.test(vno) ? vno : null,
      yetkili: temiz(h.yetkili, 120),
      eposta,
      telefon: tel.length >= 10 && tel.length <= 13 ? tel : null,
    },
    isaretliUrunler: isaretliUrunler.map((x) => x.toLocaleUpperCase("tr-TR")),
    urun,
    miktar,
    fiyat,
    nakliye,
    teslimYeri: temiz(h.teslim_yeri, 120),
    sevkAdresi: temiz(h.sevk_adresi, 300),
    teslimSuresiGun: tamSayi(h.teslim_suresi_gun, 0, 365),
    odeme,
    vadeGun,
    vadeAciklama: odeme === "vadeli" && vadeGun ? `${vadeGun} GÜN` : null,
    ozellikler,
    uyarilar,
    ambalaj,
    formNo: fn ? `SF-${fn[1]}-${fn[2]}` : null,
    imzali: h.imzali === true || h.imzali === "true" ? true : h.imzali === false || h.imzali === "false" ? false : null,
  };
}

/** Okunan alan sayisi (bos cevap = okunamadi) */
export function okunanSayisi(o: SiparisFormuYzOkuma): number {
  return [o.formTarihi, o.alici.unvan, o.alici.vergiNo, o.urun, o.miktar?.kg, o.fiyat?.tlKg, o.nakliye, o.odeme, o.teslimYeri, o.teslimSuresiGun]
    .filter((v) => v !== null && v !== undefined).length + (o.ozellikler.length ? 1 : 0);
}
