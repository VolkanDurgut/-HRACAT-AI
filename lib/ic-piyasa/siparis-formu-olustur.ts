/**
 * IC PIYASA - SIPARIS FORMU OLUSTUR (02.12.2026). SAF kurallar (testlenir).
 *
 * Kullanici: "Ihracat kisminda nasil proforma yukleme varsa burada siparis listesi olusturulabilmeli ... Siparis formu
 * olusturulduktan sonra otomatik olarak tek seferlik dosya acilarak devam etmeli ... siparis bildirim formu da proforma
 * gibi dusunebilirsin."
 *
 * Form = Unex Excel sablonu "SIPARIS FORMU" ile ayni bilgiler (ornek: "<Musteri> - Razmol - <tarih>"). Sistem formu
 * SF-YYYY-NNNN numarasiyla saklar (ic_siparis_formlari, migration 20261202230000); PDF `siparis-formu-pdf.ts`.
 * PDF'in metni mevcut okuyucuyla (`siparis-formu-oku.ts`) HIC DEGISMEDEN geri okunur (gidis-donus testi).
 * Durum: taslak -> gonderildi -> onaylandi (is emri, YALNIZ "Onay geldi" ile) | iptal.
 */
import type { SiparisFormuOkuma } from "./siparis-formu-oku";

export type SiparisFormuDurum = "taslak" | "gonderildi" | "onaylandi" | "iptal";

/** ic_siparis_formlari satiri */
export type SiparisFormuKaydi = {
  id: string;
  company_id: string;
  form_no: string;
  durum: SiparisFormuDurum;
  musteri_id: string | null;
  alici_unvan: string;
  alici_adres: string | null;
  alici_vergi_dairesi: string | null;
  alici_vergi_no: string | null;
  alici_yetkili: string | null;
  alici_telefon: string | null;
  alici_eposta: string | null;
  form_tarihi: string;
  urun: string;
  ambalaj: string | null;
  urun_ozellikleri: { ad: string; deger: string }[] | null;
  miktar_kg: number | string;
  birim_fiyat: number | string | null;
  kdv_dahil: boolean;
  nakliye: "alici" | "satici" | null;
  teslim_yeri: string | null;
  sevk_adresi: string | null;
  teslim_suresi_gun: number | null;
  odeme: "pesin" | "vadeli" | null;
  vade_gun: number | null;
  kosullar: string[] | null;
  notlar: string | null;
  imzali_form_yolu: string | null;
  imzali_form_adi: string | null;
  is_emri_id: string | null;
  gonderim_zamani: string | null;
  onay_zamani: string | null;
  olusturan_email: string | null;
  olusturma: string;
  guncelleme: string;
};

/** Ekrandaki duzenlenebilir form (metin alanlari kullanicinin yazdigi gibi) */
export type SiparisFormuTaslak = {
  musteri_id: string | null;
  alici_unvan: string;
  alici_adres: string;
  alici_vergi_dairesi: string;
  alici_vergi_no: string;
  alici_yetkili: string;
  alici_telefon: string;
  alici_eposta: string;
  form_tarihi: string; // YYYY-MM-DD
  urun: string;
  ambalaj: string;
  ozellikler: { ad: string; deger: string }[];
  miktar_ton: string; // "25" / "25,5"
  fiyat: string; // TL/kg "13,50"
  kdv_dahil: boolean;
  nakliye: "alici" | "satici" | null;
  teslim_yeri: string;
  sevk_adresi: string;
  teslim_suresi_gun: string;
  odeme: "pesin" | "vadeli" | null;
  vade_gun: string;
  kosullar: string[];
  notlar: string;
};

export const DURUM_YAZI: Record<SiparisFormuDurum, string> = {
  taslak: "Taslak",
  gonderildi: "Gönderildi",
  onaylandi: "Onaylandı",
  iptal: "İptal",
};

/** Formdaki urun cinsi secenekleri (sablondaki yazim) -> sistemdeki ad (BASLANGIC_URUNLERI / okuyucu urunAdi ile ayni) */
export const URUN_SECENEKLERI: { form: string; urun: string }[] = [
  { form: "BUĞDAY", urun: "Buğday" },
  { form: "K.BUĞDAY", urun: "Kırık Buğday" },
  { form: "BONKALİT", urun: "Bonkalit" },
  { form: "KEPEK", urun: "Kepek" },
  { form: "RAZMOL", urun: "Razmol" },
];

export const AMBALAJ_ONERILERI = ["Dökme", "30 kg Çuval", "35 kg Çuval", "50 kg Çuval"];
export const TESLIM_YERI_ONERILERI = ["UNEX TESLİM", "ADRESE TESLİM"];
export const VADE_ONERILERI = [7, 15, 30, 45, 60];

/** Urun ozellikleri varsayilani (sablondaki Razmol degerleri; diger urunlerde son formdan / bos) */
export const VARSAYILAN_OZELLIKLER: Record<string, { ad: string; deger: string }[]> = {
  // Sablondaki yazimla BIREBIR (03.12.2026; "sablon degismemeli")
  Razmol: [
    { ad: "Rutubet", deger: "%13 En Çok" },
    { ad: "Protein", deger: "%12 En Az" },
    { ad: "Ham Selüloz", deger: "%9 En Çok" },
    { ad: "Ham Kül", deger: "%6 En Çok" },
    { ad: "HCL'de Çözülmeyen Kül", deger: "%0,5 En Çok" },
    { ad: "Yabancı Madde", deger: "% 1 En Çok" },
    { ad: "Aflatoksin", deger: "% 0,02 mg/kg(ppm) En Çok" },
    { ad: "Nişasta", deger: "%20 En Az" },
  ],
};

/**
 * Sablondaki "SIPARIS FORMU DIGER KOSULLAR" maddeleri - HARFI HARFINE (03.12.2026, kullanici: "siparis bildirim formu
 * sablonu degismemeli"). Imla / ifade DUZELTILMEZ (sozlesme metni; ornegin 6. madde "Tekirdağ İstinaf mahkemeleri").
 * Kullanici formda maddeyi degistirebilir; varsayilan budur.
 */
export const VARSAYILAN_KOSULLAR: string[] = [
  "Nakliye esnasında oluşan kayıplar % 0,3 ün üzerinde ise ürün bedeli nakliyeciden kesilir. Satıcıdan herhangi bir ücret talebinde bulunamaz.",
  "Alıcı Firma Sipariş formu şartlarına uymaz ise Satıcı Siparişi tek taraflı fesih etme yetkisine sahiptir.",
  "Satıcı Firma, Alıcı Firmaya önceden bildirmek ve mutabık kalmak koşulu ile ürün teslim tarih ve sürelerinde değişiklik yapabilir. Bununla ilgili Alıcı Firma herhangi bir ücret talebinde bulunamaz.",
  "Faturalandırılması yapılan ürünlerin Sipariş formunda belirlenen süre içerisinde ödemesi yapılmaz ise satıcı kalan sevkiyatları durdurmakla birlikte kalan miktarın ödemesini Alıcıdan talep edebilir.",
  "Mücbir Haller dışında (Sel, Deprem, Heyelan, Yangın, Savaş sebebi ile seferberlik ilanı ve Ohal durumları)Ürünü almaktan imtina eden Alıcı Kalan miktarları tüm fer’leri ile birlikte Alıcıya 20 işgünü içerisinde nakden ödeyecektir.",
  "Bu sipariş formunda uygulanmasında ve yorumundan doğacak tüm uyuşmazlıklarda tarafların defter kayıtları esas alınacaktır. Uyuşmazlıkların giderilmesinde Tekirdağ İstinaf mahkemeleri yetkilidir.",
  "Borsa Tescili satıcı Tarafından yapılacaktır.",
  "Ürün kendine özgü tat , koku ve renkte olmalıdır. Küflenmiş, yanmış veya böceklenmiş olmamalıdır.",
  "Vadesinde ödenmeyen faturalar için Aylık % 7 vade farkı uygulanacaktır",
  "İşbu Siparişe konu fatura ödemesi Sipariş formunda belirtilen Döviz cinsinden ödenecektir. Başka bir döviz cinsi ile ödenmesi durumunda oluşacak fark müşteriye yansıtılması satıcının Uhdesindedir .",
];

/** Sablonun kapanis iki satiri - HARFI HARFINE; yalniz sayfa sayisi gercek sayfa sayisi */
export function kapanisSatirlari(sayfa: number): [string, string] {
  return [
    `İş bu Sipariş Formu ${sayfa} sayfadan ibaret olup 1 nusha olarak taraflarca imzalandıktan sonra yürürlüğe girecektir.`,
    "Aslı Satıcıda kalacak kopyası Alıcıya verilicektir.",
  ];
}

export const KOSUL_EN_COK = 20;
export const KOSUL_MAX = 400;
export const OZELLIK_EN_COK = 20;

// ---------------------------------------------------------------------------
// Sayi / tarih yardimcilari
// ---------------------------------------------------------------------------
/** "25" / "25,5" / "1.250,75" / "13.50" -> sayi; bos / gecersiz -> null */
export function sayiOku(metin: string | null | undefined): number | null {
  const s = (metin ?? "").toString().trim().replace(/\s/g, "");
  if (!s) return null;
  let t: string;
  if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(s)) t = s.replace(/\./g, "").replace(",", ".");
  else if (/^\d+(,\d+)?$/.test(s)) t = s.replace(",", ".");
  else if (/^\d+\.\d+$/.test(s)) t = s;
  else return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

/** 25000 -> "25", 25500 -> "25,5" (ton, Turkce ondalik) */
export function tonMetni(kg: number | string | null | undefined): string {
  const n = Number(kg);
  if (!Number.isFinite(n) || n <= 0) return "";
  return (Math.round(n / 10) / 100).toLocaleString("tr-TR", { maximumFractionDigits: 3, useGrouping: false });
}

/** 13.5 -> "13,50" */
export function fiyatMetni(f: number | string | null | undefined): string {
  if (f === null || f === undefined || f === "") return "";
  const n = Number(f);
  return Number.isFinite(n) ? n.toLocaleString("tr-TR", { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: false }) : "";
}

/** "2026-12-01" -> "01.12.2026" */
export function tarihYazi(iso: string | null | undefined): string {
  const m = (iso || "").match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${m[3]}.${m[2]}.${m[1]}` : "";
}

/** 25000 kg -> "25 TON"; ton tam degilse "25.500 KG" (okuyucu ikisini de anlar) */
/** Sablondaki TARİH hucresi (Excel g.a.yyyy: "1.12.2026") */
export function sablonTarihi(iso: string | null | undefined): string {
  const m = (iso || "").match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${Number(m[3])}.${Number(m[2])}.${m[1]}` : "";
}

export function miktarYazi(kg: number): string {
  if (Number.isInteger(kg / 1000)) return `${(kg / 1000).toLocaleString("tr-TR")} TON`;
  return `${kg.toLocaleString("tr-TR", { maximumFractionDigits: 2 })} KG`;
}

export function fiyatYazi(f: number | null, kdvDahil: boolean): string {
  if (f === null) return "";
  return `${fiyatMetni(f)} TL/KG ${kdvDahil ? "KDV DAHİL" : "+ KDV"}`;
}

export function vergiYazi(vd: string | null | undefined, no: string | null | undefined): string {
  const a = (vd || "").trim();
  const b = (no || "").trim();
  return a && b ? `${a}-${b}` : a || b;
}

/** Formun urun cinsi satirinda isaretlenecek secenek (sablonda yoksa urunun kendisi buyuk harf) */
export function urunFormYazisi(urun: string): string {
  const s = URUN_SECENEKLERI.find((x) => x.urun.toLocaleLowerCase("tr-TR") === urun.trim().toLocaleLowerCase("tr-TR"));
  return s ? s.form : urun.trim().toLocaleUpperCase("tr-TR");
}

export function bugunIso(): string {
  const d = new Date(new Date().toLocaleString("en-US", { timeZone: "Europe/Istanbul" }));
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

// ---------------------------------------------------------------------------
// Taslak <-> kayit
// ---------------------------------------------------------------------------
export function bosTaslak(): SiparisFormuTaslak {
  return {
    musteri_id: null,
    alici_unvan: "",
    alici_adres: "",
    alici_vergi_dairesi: "",
    alici_vergi_no: "",
    alici_yetkili: "",
    alici_telefon: "",
    alici_eposta: "",
    form_tarihi: bugunIso(),
    urun: "",
    ambalaj: "Dökme",
    ozellikler: [],
    miktar_ton: "",
    fiyat: "",
    kdv_dahil: false,
    nakliye: "alici",
    teslim_yeri: "UNEX TESLİM",
    sevk_adresi: "",
    teslim_suresi_gun: "",
    odeme: "vadeli",
    vade_gun: "30",
    kosullar: [...VARSAYILAN_KOSULLAR],
    notlar: "",
  };
}

export function kayittanTaslak(k: SiparisFormuKaydi): SiparisFormuTaslak {
  return {
    musteri_id: k.musteri_id,
    alici_unvan: k.alici_unvan || "",
    alici_adres: k.alici_adres || "",
    alici_vergi_dairesi: k.alici_vergi_dairesi || "",
    alici_vergi_no: k.alici_vergi_no || "",
    alici_yetkili: k.alici_yetkili || "",
    alici_telefon: k.alici_telefon || "",
    alici_eposta: k.alici_eposta || "",
    form_tarihi: k.form_tarihi,
    urun: k.urun,
    ambalaj: k.ambalaj || "",
    ozellikler: Array.isArray(k.urun_ozellikleri) ? k.urun_ozellikleri.map((o) => ({ ad: o.ad || "", deger: o.deger || "" })) : [],
    miktar_ton: tonMetni(k.miktar_kg),
    fiyat: fiyatMetni(k.birim_fiyat),
    kdv_dahil: !!k.kdv_dahil,
    nakliye: k.nakliye,
    teslim_yeri: k.teslim_yeri || "",
    sevk_adresi: k.sevk_adresi || "",
    teslim_suresi_gun: k.teslim_suresi_gun === null || k.teslim_suresi_gun === undefined ? "" : String(k.teslim_suresi_gun),
    odeme: k.odeme,
    vade_gun: k.odeme === "vadeli" && k.vade_gun !== null && k.vade_gun !== undefined ? String(k.vade_gun) : "",
    kosullar: Array.isArray(k.kosullar) ? [...k.kosullar] : [],
    notlar: k.notlar || "",
  };
}

const bosNull = (s: string, en: number) => {
  const t = s.replace(/\s+/g, " ").trim();
  return t ? t.slice(0, en) : null;
};

export type KayitVerisi = Omit<SiparisFormuKaydi,
  "id" | "company_id" | "form_no" | "durum" | "imzali_form_yolu" | "imzali_form_adi" | "is_emri_id" | "gonderim_zamani"
  | "onay_zamani" | "olusturan_email" | "olusturma" | "guncelleme">;

/**
 * Kayda hazirlik: eksik / gecersiz alan varsa `hatalar` dolu doner (kayit yapilmaz).
 * Taslak icin de ayni kurallar (yarim form kaydedilmez; PDF de ayni veriden cizilir).
 */
export function taslakKontrol(t: SiparisFormuTaslak): { hatalar: string[]; veri: KayitVerisi | null } {
  const hatalar: string[] = [];
  const unvan = bosNull(t.alici_unvan, 200);
  if (!unvan || unvan.length < 2) hatalar.push("Alıcı firma adı yazın.");
  const vno = t.alici_vergi_no.replace(/\s/g, "");
  if (vno && !/^\d{10,11}$/.test(vno)) hatalar.push("Vergi / T.C. no 10 ya da 11 hane olmalı.");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(t.form_tarihi)) hatalar.push("Form tarihi seçin.");
  const urun = bosNull(t.urun, 60);
  if (!urun) hatalar.push("Ürün cinsini seçin.");
  const ton = sayiOku(t.miktar_ton);
  if (ton === null || ton <= 0) hatalar.push("Ürün miktarını (ton) yazın.");
  else if (ton > 100000) hatalar.push("Ürün miktarı çok büyük.");
  const fiyat = t.fiyat.trim() ? sayiOku(t.fiyat) : null;
  if (t.fiyat.trim() && (fiyat === null || fiyat < 0)) hatalar.push("Fiyatı TL/kg olarak yazın (örnek 13,50).");
  if (fiyat !== null && fiyat > 1000) hatalar.push("Fiyat TL/kg olmalı; ton fiyatını 1000'e bölün.");
  if (!t.nakliye) hatalar.push("Ürün nakliyesini seçin (Alıcıya / Satıcıya).");
  if (!t.odeme) hatalar.push("Ödeme şeklini seçin (Peşin / Vadeli).");
  let vade: number | null = null;
  if (t.odeme === "vadeli") {
    vade = sayiOku(t.vade_gun);
    if (vade === null || !Number.isInteger(vade) || vade < 1 || vade > 365) hatalar.push("Vade gününü yazın (1-365).");
  } else if (t.odeme === "pesin") vade = 0;
  let teslimSuresi: number | null = null;
  if (t.teslim_suresi_gun.trim()) {
    teslimSuresi = sayiOku(t.teslim_suresi_gun);
    if (teslimSuresi === null || !Number.isInteger(teslimSuresi) || teslimSuresi < 0 || teslimSuresi > 365) hatalar.push("Teslim süresi 0-365 gün olmalı.");
  }
  const ozellikler = t.ozellikler
    .map((o) => ({ ad: o.ad.replace(/\s+/g, " ").trim().slice(0, 40), deger: o.deger.replace(/\s+/g, " ").trim().slice(0, 60) }))
    .filter((o) => o.ad || o.deger);
  if (ozellikler.some((o) => !o.ad || !o.deger)) hatalar.push("Ürün özelliklerinde adı ya da değeri boş satır var.");
  if (ozellikler.length > OZELLIK_EN_COK) hatalar.push(`En çok ${OZELLIK_EN_COK} ürün özelliği yazılabilir.`);
  const kosullar = t.kosullar.map((k) => k.replace(/\s+/g, " ").trim()).filter(Boolean);
  if (kosullar.length > KOSUL_EN_COK) hatalar.push(`En çok ${KOSUL_EN_COK} koşul yazılabilir.`);
  if (kosullar.some((k) => k.length > KOSUL_MAX)) hatalar.push(`Bir koşul en çok ${KOSUL_MAX} karakter olabilir.`);
  const eposta = bosNull(t.alici_eposta, 120);
  if (eposta && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(eposta)) hatalar.push("E-posta adresi geçersiz.");
  if (hatalar.length) return { hatalar, veri: null };
  return {
    hatalar,
    veri: {
      musteri_id: t.musteri_id,
      alici_unvan: unvan as string,
      alici_adres: bosNull(t.alici_adres, 400),
      alici_vergi_dairesi: bosNull(t.alici_vergi_dairesi, 80),
      alici_vergi_no: vno || null,
      alici_yetkili: bosNull(t.alici_yetkili, 120),
      alici_telefon: bosNull(t.alici_telefon, 40),
      alici_eposta: eposta ? eposta.toLowerCase() : null,
      form_tarihi: t.form_tarihi,
      urun: urun as string,
      ambalaj: bosNull(t.ambalaj, 60),
      urun_ozellikleri: ozellikler,
      miktar_kg: Math.round((ton as number) * 1000 * 100) / 100,
      birim_fiyat: fiyat === null ? null : Math.round(fiyat * 100) / 100,
      kdv_dahil: t.kdv_dahil,
      nakliye: t.nakliye,
      teslim_yeri: bosNull(t.teslim_yeri, 120),
      sevk_adresi: bosNull(t.sevk_adresi, 300),
      teslim_suresi_gun: teslimSuresi,
      odeme: t.odeme,
      vade_gun: vade,
      kosullar,
      notlar: bosNull(t.notlar, 500),
    },
  };
}

/** Kayitli formdan PDF'e giden veri (kayit sirasiyla ayni alanlar) */
export type PdfVerisi = KayitVerisi & { form_no: string | null };

export function formDosyaAdi(formNo: string | null, unvan: string, urun: string, tarih: string): string {
  const kisa = (s: string) => s.replace(/[\\/:*?"<>|]+/g, " ").replace(/\s+/g, " ").trim();
  const ilk = kisa(unvan).split(" ").slice(0, 2).join(" ");
  return `${formNo ? formNo + " - " : ""}${ilk} - ${kisa(urun)} - ${tarihYazi(tarih)}.pdf`;
}

// ---------------------------------------------------------------------------
// Okunan formu (gelen form: metin ya da gorsel) taslaga uygula
// ---------------------------------------------------------------------------
export type OkumaUygulamasi = { taslak: SiparisFormuTaslak; dolanlar: string[] };

/** Okunan alanlar taslagin USTUNE yazilir (bos okunan alan taslaktaki degeri silmez). */
export function okumayiTaslagaUygula(t: SiparisFormuTaslak, o: SiparisFormuOkuma): OkumaUygulamasi {
  const y: SiparisFormuTaslak = { ...t, ozellikler: [...t.ozellikler], kosullar: [...t.kosullar] };
  const dolanlar: string[] = [];
  const yaz = <K extends keyof SiparisFormuTaslak>(k: K, v: SiparisFormuTaslak[K] | null | undefined, ad: string) => {
    if (v === null || v === undefined || (typeof v === "string" && !v.trim())) return;
    y[k] = v as SiparisFormuTaslak[K];
    dolanlar.push(ad);
  };
  yaz("alici_unvan", o.alici.unvan, "Alıcı");
  yaz("alici_adres", o.alici.adres, "Adres");
  yaz("alici_vergi_dairesi", o.alici.vergiDairesi, "Vergi dairesi");
  yaz("alici_vergi_no", o.alici.vergiNo, "Vergi no");
  yaz("alici_yetkili", o.alici.yetkili, "Yetkili");
  yaz("alici_telefon", o.alici.telefon, "Telefon");
  yaz("alici_eposta", o.alici.eposta, "E-posta");
  yaz("form_tarihi", o.formTarihi, "Tarih");
  yaz("urun", o.urun, "Ürün");
  if (o.miktar?.kg) yaz("miktar_ton", tonMetni(o.miktar.kg), "Miktar");
  if (o.fiyat?.tlKg !== null && o.fiyat?.tlKg !== undefined) yaz("fiyat", fiyatMetni(o.fiyat.tlKg), "Fiyat");
  if (o.fiyat && o.fiyat.kdvDahil !== null) { y.kdv_dahil = o.fiyat.kdvDahil; dolanlar.push("KDV"); }
  if (o.nakliye) { y.nakliye = o.nakliye; dolanlar.push("Nakliye"); }
  yaz("teslim_yeri", o.teslimYeri, "Teslim yeri");
  yaz("sevk_adresi", o.sevkAdresi, "Sevk adresi");
  if (o.teslimSuresiGun !== null) yaz("teslim_suresi_gun", String(o.teslimSuresiGun), "Teslim süresi");
  if (o.odeme) { y.odeme = o.odeme; dolanlar.push("Ödeme"); }
  if (o.odeme === "vadeli" && o.vadeGun) yaz("vade_gun", String(o.vadeGun), "Vade");
  if (o.odeme === "pesin") y.vade_gun = "";
  if (o.ozellikler.length) { y.ozellikler = o.ozellikler.slice(0, OZELLIK_EN_COK).map((x) => ({ ...x })); dolanlar.push("Ürün özellikleri"); }
  return { taslak: y, dolanlar };
}

/**
 * Gelen (imzali) formun kayitli formla farklari: "Onay geldi" oncesi gosterilir. Yalnizca okunabilen alanlar
 * karsilastirilir; okunamayan alan fark sayilmaz.
 */
export function formFarklari(k: KayitVerisi, o: SiparisFormuOkuma): { alan: string; formda: string; gelende: string }[] {
  const f: { alan: string; formda: string; gelende: string }[] = [];
  const kat = (s: string | null | undefined) => (s || "").toLocaleUpperCase("tr-TR").replace(/[^0-9A-ZÇĞİÖŞÜ]/g, "");
  if (o.urun && kat(o.urun) !== kat(k.urun)) f.push({ alan: "Ürün", formda: k.urun, gelende: o.urun });
  if (o.miktar?.kg && Math.abs(o.miktar.kg - Number(k.miktar_kg)) > 0.5) {
    f.push({ alan: "Miktar", formda: miktarYazi(Number(k.miktar_kg)), gelende: miktarYazi(o.miktar.kg) });
  }
  if (o.fiyat?.tlKg !== null && o.fiyat?.tlKg !== undefined && k.birim_fiyat !== null && Math.abs(o.fiyat.tlKg - Number(k.birim_fiyat)) > 0.004) {
    f.push({ alan: "Fiyat", formda: `${fiyatMetni(k.birim_fiyat)} TL/kg`, gelende: `${fiyatMetni(o.fiyat.tlKg)} TL/kg` });
  }
  if (o.fiyat && o.fiyat.kdvDahil !== null && o.fiyat.kdvDahil !== k.kdv_dahil) {
    f.push({ alan: "KDV", formda: k.kdv_dahil ? "Dahil" : "Hariç", gelende: o.fiyat.kdvDahil ? "Dahil" : "Hariç" });
  }
  if (o.nakliye && o.nakliye !== k.nakliye) f.push({ alan: "Nakliye", formda: k.nakliye === "alici" ? "Alıcıya" : "Satıcıya", gelende: o.nakliye === "alici" ? "Alıcıya" : "Satıcıya" });
  if (o.odeme && o.odeme !== k.odeme) f.push({ alan: "Ödeme", formda: k.odeme === "pesin" ? "Peşin" : "Vadeli", gelende: o.odeme === "pesin" ? "Peşin" : "Vadeli" });
  if (o.odeme === "vadeli" && k.odeme === "vadeli" && o.vadeGun && o.vadeGun !== k.vade_gun) f.push({ alan: "Vade", formda: `${k.vade_gun} gün`, gelende: `${o.vadeGun} gün` });
  if (o.teslimSuresiGun !== null && k.teslim_suresi_gun !== null && o.teslimSuresiGun !== k.teslim_suresi_gun) {
    f.push({ alan: "Teslim süresi", formda: `${k.teslim_suresi_gun} gün`, gelende: `${o.teslimSuresiGun} gün` });
  }
  if (o.alici.vergiNo && k.alici_vergi_no && o.alici.vergiNo !== k.alici_vergi_no) f.push({ alan: "Vergi no", formda: k.alici_vergi_no, gelende: o.alici.vergiNo });
  return f;
}

/** Ekranda formun bir satirlik ozeti: "25 TON Razmol · 13,50 TL/kg + KDV · Vadeli 30 gün" */
export function formOzeti(k: Pick<KayitVerisi, "urun" | "miktar_kg" | "birim_fiyat" | "kdv_dahil" | "odeme" | "vade_gun">): string {
  const p = [`${miktarYazi(Number(k.miktar_kg))} ${k.urun}`];
  if (k.birim_fiyat !== null && k.birim_fiyat !== undefined && k.birim_fiyat !== "") p.push(`${fiyatMetni(k.birim_fiyat)} TL/kg ${k.kdv_dahil ? "KDV dahil" : "+ KDV"}`);
  if (k.odeme === "pesin") p.push("Peşin");
  else if (k.odeme === "vadeli") p.push(`Vadeli ${k.vade_gun ?? "-"} gün`);
  return p.join(" · ");
}

/** Form numarasini metinden bul (gelen form okumasi): "SF-2026-0012" */
export function formNoBul(metin: string | null | undefined): string | null {
  const m = (metin || "").toUpperCase().match(/\bSF[-\s]?(\d{4})[-\s]?(\d{4})\b/);
  return m ? `SF-${m[1]}-${m[2]}` : null;
}

// ---------------------------------------------------------------------------
// Urun ozellikleri kaynagi (03.12.2026). Kullanici: "Test ettim urun ozellikleri bos geliyor." Kod varsayilani yalniz
// Razmol'de vardi; Bugday / Kepek / Bonkalit secilince tablo bos kaliyordu. Degerler KODA YAZILMAZ, veriden gelir:
// ayni urunun en yeni sipariş formu -> en yeni is emri (imzali formdan okunan) -> kod varsayilani -> bos.
// ---------------------------------------------------------------------------
export type OzellikKaynagi = {
  ozellikler: { ad: string; deger: string }[];
  kaynak: "form" | "is_emri" | "standart" | null;
  /** "SF-2026-0003" / "IE-2026-0026"; standart ve bos icin null */
  no: string | null;
  /** YYYY-MM-DD */
  tarih: string | null;
};
export type OzellikliKayit = { no: string; urun: string; urun_ozellikleri: unknown; tarih: string };

const urunAnahtari = (u: string) => u.trim().toLocaleLowerCase("tr-TR");
function ozellikListesi(x: unknown): { ad: string; deger: string }[] {
  if (!Array.isArray(x)) return [];
  return x
    .map((o) => ({ ad: String((o as { ad?: unknown })?.ad ?? "").trim(), deger: String((o as { deger?: unknown })?.deger ?? "").trim() }))
    .filter((o) => o.ad && o.deger)
    .slice(0, OZELLIK_EN_COK);
}

export function ozellikKaynagi(urun: string, formlar: OzellikliKayit[], isEmirleri: OzellikliKayit[]): OzellikKaynagi {
  const k = urunAnahtari(urun);
  if (!k) return { ozellikler: [], kaynak: null, no: null, tarih: null };
  const enYeni = (l: OzellikliKayit[]) =>
    l.filter((x) => urunAnahtari(x.urun) === k && ozellikListesi(x.urun_ozellikleri).length)
      .sort((a, b) => b.tarih.localeCompare(a.tarih) || b.no.localeCompare(a.no))[0];
  const f = enYeni(formlar);
  if (f) return { ozellikler: ozellikListesi(f.urun_ozellikleri), kaynak: "form", no: f.no, tarih: f.tarih.slice(0, 10) };
  const ie = enYeni(isEmirleri);
  if (ie) return { ozellikler: ozellikListesi(ie.urun_ozellikleri), kaynak: "is_emri", no: ie.no, tarih: ie.tarih.slice(0, 10) };
  const st = Object.entries(VARSAYILAN_OZELLIKLER).find(([u]) => urunAnahtari(u) === k)?.[1];
  if (st?.length) return { ozellikler: st.map((o) => ({ ...o })), kaynak: "standart", no: null, tarih: null };
  return { ozellikler: [], kaynak: null, no: null, tarih: null };
}

/** Iki ozellik listesi ayni mi (bosluk / sira duyarli; elle degistirilmis tabloyu korumak icin) */
export function ozelliklerAyni(a: { ad: string; deger: string }[], b: { ad: string; deger: string }[]): boolean {
  const n = (l: { ad: string; deger: string }[]) => l.filter((o) => o.ad.trim() || o.deger.trim()).map((o) => JSON.stringify([o.ad.trim(), o.deger.trim()]));
  const x = n(a); const y = n(b);
  return x.length === y.length && x.every((v, i) => v === y[i]);
}

/** Kaynak aciklamasi: "IE-2026-0026 (26.11.2026) iş emrinden" */
export function ozellikKaynakYazisi(k: OzellikKaynagi): string {
  if (k.kaynak === "form") return `${k.no} (${tarihYazi(k.tarih)}) sipariş formundan`;
  if (k.kaynak === "is_emri") return `${k.no} (${tarihYazi(k.tarih)}) iş emrinden`;
  if (k.kaynak === "standart") return "şablondaki standart değerlerden";
  return "";
}

/**
 * KDV (03.12.2026, kullanici: "Kirik bugday secilirse otomatik olarak KDV dahil secilmeli. Cunku sadece kirik bugday urununde
 * mevcut."): urun secilince KDV secimi kendiliginden ayarlanir - Kirik Bugday -> KDV DAHIL, diger urunler -> + KDV.
 * Kullanici sonra elle degistirebilir.
 */
export function urunKdvDahil(urun: string): boolean {
  return urun.trim().toLocaleLowerCase("tr-TR").replace(/\s+/g, " ").replace(/^k\.\s*/, "kırık ") === "kırık buğday";
}
