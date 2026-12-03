import jsPDF from "jspdf";
import { SOFIA_SEMI_COND_BOLD_BASE64, SOFIA_SEMI_COND_REGULAR_BASE64 } from "@/lib/fonts/proforma-fontlari-base64";
import {
  CARLITO_TR_BOLD_BASE64,
  CARLITO_TR_REGULAR_BASE64,
  ISARET_FONT_BASE64,
  LIBERATION_SERIF_TR_BOLD_BASE64,
} from "@/lib/fonts/siparis-formu-fontlari-base64";
import { SF_FILIGRAN_JPG_BASE64, SF_LOGO_JPG_BASE64 } from "@/lib/images/siparis-formu-sablon-base64";
import {
  URUN_SECENEKLERI,
  fiyatYazi,
  kapanisSatirlari,
  miktarYazi,
  sablonTarihi,
  urunFormYazisi,
  vergiYazi,
  type PdfVerisi,
} from "@/lib/ic-piyasa/siparis-formu-olustur";

/**
 * IC PIYASA SIPARIS FORMU PDF (03.12.2026) - Unex'in Excel "SIPARIS FORMU" sablonunun BIREBIR cizimi.
 * Kullanici: "siparis bildirim formu sablonu degismemeli". Tum konumlar, cizgiler ve yazi tipi boylari orijinal
 * PDF'ten (Excel 2019 ciktisi, A4, pt) olculdu; birim pt, y = sayfanin ustunden (metinde taban cizgisi).
 *
 * Yazi tipleri (acik muadiller, lib/fonts/siparis-formu-fontlari-base64.ts): Aptos Narrow -> Sofia Sans Semi
 * Condensed, Calibri -> Carlito, Times New Roman Bold -> Liberation Serif Bold, "✔" -> DejaVu Sans.
 *
 * SABLONDA OLMAYAN HICBIR SEY SAYFAYA YAZILMAZ: form numarasi (SF-YYYY-NNNN) yalniz dosya adinda ve PDF bilgisinde
 * (Title / Subject / Keywords) durur; "taslak" damgasi ve ambalaj satiri YOK.
 * SATICI kase + imzasi (03.12.2026, kullanici: "bizim taraf otomatik olarak imzali eklenmeli"): sablondaki yerine ve boyuna
 * (x 54,7 / ust 724,6 / 101 x 45,7 pt) basilir. Gorsel KODDA YOK (depo herkese acik): veritabani `ic_belge_gorselleri`
 * (yalniz ic_piyasa yetkilisi okur) -> cagiran `secenek.kase` ile verir. Verilmezse kutu bos kalir (elle imza).
 * Sablona ancak icerik sigmadiginda dokunulur: 8'den fazla urun ozelligi (sol tablo uzar), cok satirli sevk adresi /
 * ozellik adi (satir buyur), uzun kosullar (kutu uzar; gerekirse 2. sayfa - kapanistaki sayfa sayisi gercek sayi).
 *
 * OKUYUCU: metin, orijinali okuyan `siparis-formu-oku.ts` ile ayni yerlerde -> uretilen form da birebir geri okunur
 * (tests/ic-siparis-formu.test.ts). Secim isareti orijinaldeki gibi metin "✔".
 */

// ---------------------------------------------------------------------------
// Sablon olculeri (orijinal PDF)
// ---------------------------------------------------------------------------
const CIZGI = 0.95; // Excel ince kenarlik (dolu dikdortgen)
const SOL = 18;
const SAG = 532.3;
const SAG_IC = 531.3;
const ALT_SINIR = 784.5; // imza kutularinin en alti (alt bilgi 790'dan baslar)
/**
 * Yatay ortalama (03.12.2026, kullanici: "belge beyaz sayfayi ortalasin"). Excel ciktisinda icerik 18..532,3 pt'de (sol bosluk
 * 18, sag 63); her sayfanin basinda tum cizim bu kadar saga kaydirilir -> iki yanda 40,5 pt. Olculer sablondaki gibi kalir.
 */
export const SF_YATAY_KAYMA = (595.28 - (SAG - SOL)) / 2 - SOL;

// Alici tablosu
const ALICI_UST = 106.6;
const ALICI_CIZGILER = [120.5, 143.3, 160.1, 174.0, 188.0];
const ALICI_AYRAC = 209.1;
const ALICI_DEGER_MERKEZ = (210.1 + SAG_IC) / 2;
const ALICI_DEGER_EN = 290; // merkez - 145 = 225.7 > okuyucunun etiket + 200 siniri (221)

// Urun cinsi
const CINS_UST = 204.8;
const CINS_ORTA = 221.6;
const CINS_ALT = 238.4;
const CINS_AYRACLAR = [113.6, 209.1, 352.5, 448.0];

// Iki tablo
const TABLO_UST = 255.2;
const BASLIK_ALT = 272.0;
const SOL_TABLO_SAG = 209.1;
const SOL_AYRAC = 65.8;
const SAG_TABLO_SOL = 304.7;
const SAG_AYRAC = 400.2;
const ALT_AYRAC = 483.6;
/** Sablonun 8 satir yuksekligi (cizgi ustu -> cizgi ustu) */
const SATIR_H = [16.8, 16.8, 16.8, 10.8, 29.6, 14.4, 27.3, 12.0];
const EK_SATIR_H = 16.8;
const SOL_ETIKET_EN = 44.5;
const SATIR_ARALIK = 10.1;

// Kosullar / kapanis / imza (kosul kutusunun altina gore)
const KOSUL_KUTU_USTU = 430.2 - 416.5; // tablo altindan kutu ustune
const KOSUL_BASLIK_Y = 444.4 - 430.2;
const KOSUL_ILK_Y = 456.9 - 430.2;
const KOSUL_ARALIK = 12.48;
const KOSUL_KUTU_H = 634.3 - 430.2; // en az (sablon: 15 satir)
const KOSUL_SON_BOSLUK = 634.3 - 631.6;
const KOSUL_EN = 511;
/**
 * Kosul maddeleri 8,96 pt (orijinal Aptos Narrow 9,12): Sofia Sans ~%1,8 genis; bu boyda sablonun 10 maddesi
 * orijinaldeki satir kirilimlariyla BIREBIR 15 satira dizilir (olculdu, test: tek sayfa).
 */
const KOSUL_BOY = 8.96;
const KAPANIS_1 = 667.6 - 634.3;
const KAPANIS_2 = 679.7 - 634.3;
const IMZA_UST = 694.3 - 634.3;
const IMZA_H = 783.4 - 694.3;
const IMZA_BLOK = IMZA_UST + IMZA_H; // kutu altindan imza altina

type RGB = [number, number, number];
const SIYAH: RGB = [0, 0, 0];
const LINK: RGB = [5, 99, 193];

type Yazi = "A" | "AB" | "C" | "CB" | "T" | "S";
const FONT_ADI: Record<Yazi, string> = { A: "SfAptos", AB: "SfAptosB", C: "SfCalibri", CB: "SfCalibriB", T: "SfTimesB", S: "SfIsaret" };

function belgeOlustur(): jsPDF {
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const ekle = (dosya: string, veri: string, ad: string) => {
    doc.addFileToVFS(dosya, veri);
    doc.addFont(dosya, ad, "normal");
  };
  ekle("SofiaSansSemiCond-Regular.ttf", SOFIA_SEMI_COND_REGULAR_BASE64, FONT_ADI.A);
  ekle("SofiaSansSemiCond-Bold.ttf", SOFIA_SEMI_COND_BOLD_BASE64, FONT_ADI.AB);
  ekle("Carlito-Regular.ttf", CARLITO_TR_REGULAR_BASE64, FONT_ADI.C);
  ekle("Carlito-Bold.ttf", CARLITO_TR_BOLD_BASE64, FONT_ADI.CB);
  ekle("LiberationSerif-Bold.ttf", LIBERATION_SERIF_TR_BOLD_BASE64, FONT_ADI.T);
  ekle("DejaVuSans-Isaret.ttf", ISARET_FONT_BASE64, FONT_ADI.S);
  doc.setFont(FONT_ADI.A, "normal");
  return doc;
}

function font(doc: jsPDF, tip: Yazi, boy: number) {
  doc.setFont(FONT_ADI[tip], "normal");
  doc.setFontSize(boy);
}

function genislik(doc: jsPDF, metin: string, tip: Yazi, boy: number): number {
  font(doc, tip, boy);
  return doc.getTextWidth(metin);
}

function yaz(doc: jsPDF, metin: string, x: number, y: number, tip: Yazi, boy: number, hiza: "left" | "right" | "center" = "left", renk: RGB = SIYAH) {
  if (!metin) return;
  font(doc, tip, boy);
  doc.setTextColor(...renk);
  doc.text(metin, x, y, hiza === "left" ? undefined : { align: hiza });
}

function bol(doc: jsPDF, metin: string, en: number, tip: Yazi, boy: number): string[] {
  font(doc, tip, boy);
  return (doc.splitTextToSize(metin, en) as string[]).map((s) => s.trim()).filter(Boolean);
}

/** Tek satira sigdir: once kucult (en az `enAz`), sigmazsa sonu "…" */
function sigdir(doc: jsPDF, metin: string, en: number, tip: Yazi, boy: number, enAz = 6.5): { metin: string; boy: number } {
  let b = boy;
  while (b > enAz && genislik(doc, metin, tip, b) > en) b -= 0.25;
  if (genislik(doc, metin, tip, b) <= en) return { metin, boy: b };
  let m = metin;
  while (m.length > 1 && genislik(doc, m + "…", tip, b) > en) m = m.slice(0, -1);
  return { metin: m.trimEnd() + "…", boy: b };
}

/** Excel kenarligi: dolu ince dikdortgen (orijinaldeki gibi) */
function yatay(doc: jsPDF, x0: number, x1: number, ust: number) {
  doc.rect(x0, ust, x1 - x0, CIZGI, "F");
}
function dikey(doc: jsPDF, x: number, ust: number, alt: number) {
  doc.rect(x, ust, CIZGI, alt - ust, "F");
}

/** Hucrede dikey ortali metin blogunun ilk taban cizgisi (orijinalde olculen: merkez + 0,35 x boy) */
function ortaTaban(ust: number, alt: number, satir: number, boy: number, aralik = SATIR_ARALIK): number {
  return (ust + alt) / 2 - ((satir - 1) * aralik) / 2 + boy * 0.35;
}

/**
 * Secim: secili ise metnin hemen solunda "✔" (orijinal: Segoe UI Symbol, ayni boy). `x` hizaya gore metin+isaret
 * grubunun sol / sag / orta noktasi.
 */
function secimYaz(doc: jsPDF, metin: string, secili: boolean, x: number, y: number, tip: Yazi, boy: number, hiza: "right" | "center") {
  const im = secili ? genislik(doc, "✔", "S", boy) + 0.2 : 0;
  const top = im + genislik(doc, metin, tip, boy);
  const bas = hiza === "right" ? x - top : x - top / 2;
  if (secili) yaz(doc, "✔", bas, y, "S", boy);
  yaz(doc, metin, bas + im, y, tip, boy);
}

/** Sayfa basi: yatay ortalama (PDF "cm" islemi; tum metin / cizgi / gorsel birlikte kayar) */
function ortala(doc: jsPDF) {
  // jsPDF'in tip tanimi internal.write'i gostermiyor (calisma aninda var; VFS / addFont ile ayni ic API)
  (doc.internal as unknown as { write: (...s: string[]) => void }).write(`1 0 0 1 ${SF_YATAY_KAYMA.toFixed(2)} 0 cm`);
}

/** Her sayfada: filigran (once - cizgilerin altinda kalir) */
function filigran(doc: jsPDF) {
  doc.addImage(SF_FILIGRAN_JPG_BASE64, "JPEG", 61.9, 165.6, 471.1, 460.8, "sf-filigran", "MEDIUM");
}

function altBilgi(doc: jsPDF) {
  yaz(doc, "UNEX GIDA SAN VE TIC. LTD. STI.", 21.4, 796.3, "C", 7.92);
  yaz(doc, "İstiklal Mah.Cemal Ünlüsaraç Cad.No:20 Süleymanpaşa/Tekirdağ/Türkiye", 21.4, 806.9, "C", 7.92);
  yaz(doc, "T+902824400870 F+902824400869", 21.4, 817.4, "C", 7.92);
  yaz(doc, "Süleymanpaşa V.D : 8920645297  info@unex.com.tr – www.unex.com.tr", 142.6, 817.4, "C", 7.92);
}

// ---------------------------------------------------------------------------
/** Satici kase + imza gorseli (base64, data: oneki yok) */
export type KaseGorseli = { veri: string; mime: "image/png" | "image/jpeg" };
/** Sablondaki SATICI kase-imza kutusu: imza kutusu ustune gore (orijinal: kutu ust 694,3 -> gorsel ust 724,6) */
const KASE_X = 54.7;
const KASE_UST = 724.6 - 694.3;
const KASE_EN = 101.0;
const KASE_BOY = 45.7;

export function siparisFormuPdfOlustur(f: PdfVerisi, secenek: { kase?: KaseGorseli | null } = {}): jsPDF {
  const doc = belgeOlustur();
  doc.setFillColor(...SIYAH);
  const no = f.form_no || "";
  doc.setProperties({
    title: `SİPARİŞ FORMU${no ? " " + no : ""}`,
    subject: no ? `Unex sipariş formu ${no}` : "Unex sipariş formu",
    keywords: no,
    creator: "Unex İhracat Asistanı",
  });

  ortala(doc);
  filigran(doc);
  doc.setFillColor(...SIYAH);

  // ---- Logo + TARİH kutusu + baslik
  doc.addImage(SF_LOGO_JPG_BASE64, "JPEG", 18, 21.6, 69.4, 61.9, "sf-logo", "MEDIUM");
  yatay(doc, 400.2, SAG, 54.0);
  yatay(doc, 400.2, SAG, 66.0);
  dikey(doc, 400.2, 54.0, 67.0);
  dikey(doc, 483.6, 54.0, 67.0);
  dikey(doc, SAG_IC, 54.0, 67.0);
  yaz(doc, "TARİH", (401.2 + 483.6) / 2, 63.4, "AB", 9.12, "center");
  yaz(doc, sablonTarihi(f.form_tarihi), 530.3, 63.4, "A", 9.12, "right");
  yaz(doc, "SİPARİŞ FORMU", (SOL + SAG) / 2 + 0.5, 101.5, "AB", 12, "center");

  // ---- Alici tablosu (etiket | ":" | deger ortali)
  yatay(doc, SOL, SAG, ALICI_UST);
  ALICI_CIZGILER.forEach((c) => yatay(doc, SOL, SAG, c));
  dikey(doc, SOL, ALICI_UST, 188.9);
  dikey(doc, ALICI_AYRAC, ALICI_UST, 188.9);
  dikey(doc, SAG_IC, ALICI_UST, 188.9);
  const etiketler: [string, number][] = [
    ["ALICI FİRMA ADI", 117.1],
    ["ADRES", 135.4],
    ["VERGİ DAİRESİ-VERGİ NO/T.C. NO", 155.3],
    ["YETKİLİ KİŞİ", 170.7],
    ["İLETİŞİM BİLGİLERİ", 184.6],
  ];
  for (const [e, y] of etiketler) {
    yaz(doc, e, 21.2, y, "AB", 10.08);
    yaz(doc, ":", 205.1, y, "AB", 10.08);
  }
  const ortaYaz = (metin: string, y: number, tip: Yazi, boy: number, renk: RGB = SIYAH) => {
    const s = sigdir(doc, metin, ALICI_DEGER_EN, tip, boy);
    yaz(doc, s.metin, ALICI_DEGER_MERKEZ, y, tip, s.boy, "center", renk);
    return s;
  };
  ortaYaz(f.alici_unvan, 116.9, "AB", 9.12);
  const adres = bol(doc, (f.alici_adres || "").trim(), ALICI_DEGER_EN, "AB", 9.12);
  if (adres.length <= 1) ortaYaz(adres[0] || "", 135.4, "AB", 9.12);
  else {
    ortaYaz(adres[0], 129.2, "AB", 9.12);
    ortaYaz(adres.slice(1).join(" "), 141.6, "AB", 9.12);
  }
  ortaYaz(vergiYazi(f.alici_vergi_dairesi, f.alici_vergi_no), 155.1, "CB", 10.08);
  const yetkili = [f.alici_yetkili, f.alici_eposta].filter((x) => x && String(x).trim()).join("  ");
  const yalnizEposta = !!f.alici_eposta && !(f.alici_yetkili || "").trim();
  const ys = ortaYaz(yetkili, 170.9, "C", 11.04, yalnizEposta ? LINK : SIYAH);
  if (yalnizEposta && ys.metin) {
    // Excel kopru gorunumu: mavi + alt cizgi
    const w = genislik(doc, ys.metin, "C", ys.boy);
    doc.setFillColor(...LINK);
    doc.rect(ALICI_DEGER_MERKEZ - w / 2, 172.1, w, 0.7, "F");
    doc.setFillColor(...SIYAH);
  }
  ortaYaz(f.alici_telefon || "", 184.4, "AB", 9.12);

  // ---- Urun cinsi
  const secili = urunFormYazisi(f.urun);
  const standart = URUN_SECENEKLERI.map((s) => s.form);
  const secenekler = standart.includes(secili) ? standart : [...standart, secili];
  const ayraclar = secenekler.length === standart.length
    ? CINS_AYRACLAR
    : secenekler.slice(1).map((_, i) => 19 + ((SAG_IC - 19) / secenekler.length) * (i + 1));
  yatay(doc, SOL, SAG, CINS_UST);
  yatay(doc, SOL, SAG, CINS_ORTA);
  yatay(doc, SOL, SAG, CINS_ALT);
  dikey(doc, SOL, CINS_UST, 239.3);
  dikey(doc, SAG_IC, CINS_UST, 239.3);
  ayraclar.forEach((x) => dikey(doc, x, CINS_ORTA + CIZGI, 239.3));
  yaz(doc, "ÜRÜN CİNSİ", 275.6, 216.8, "AB", 10.08, "center");
  secenekler.forEach((s, i) => {
    const sol = i === 0 ? 19 : ayraclar[i - 1] + CIZGI;
    const sag = i < ayraclar.length ? ayraclar[i] : SAG_IC;
    const m = sigdir(doc, s, sag - sol - 4 - (s === secili ? 9 : 0), "AB", 10.08);
    secimYaz(doc, m.metin, s === secili, (sol + sag) / 2, 233.6, "AB", m.boy, "center");
  });

  // ---- Iki tablo: satir yukseklikleri (sablon; icerik sigmazsa buyur)
  const oz = (f.urun_ozellikleri || []).filter((x) => x.ad && x.deger);
  const satirSayisi = Math.max(SATIR_H.length, oz.length);
  type OzCizim = { satirlar: string[]; boy: number };
  const ozAdlari: OzCizim[] = [];
  const yukseklik: number[] = [];
  const sigarMi = (satir: number, h: number) => (satir - 1) * SATIR_ARALIK + 9 <= h + 0.01;
  for (let i = 0; i < satirSayisi; i++) {
    const h0 = i < SATIR_H.length ? SATIR_H[i] : EK_SATIR_H;
    let h = h0;
    const x = oz[i];
    if (x) {
      const ad = x.ad.trim();
      let cizim: OzCizim;
      if (genislik(doc, ad, "T", 7.92) <= SOL_ETIKET_EN) cizim = { satirlar: [ad], boy: 7.92 };
      else {
        const sarili = bol(doc, ad, SOL_ETIKET_EN, "T", 7.92);
        const kucuk = 7.92 * (SOL_ETIKET_EN / genislik(doc, ad, "T", 7.92));
        if (sigarMi(sarili.length, h0) && sarili.every((s) => genislik(doc, s, "T", 7.92) <= SOL_ETIKET_EN + 0.5)) cizim = { satirlar: sarili, boy: 7.92 };
        else if (kucuk >= 6.3) cizim = { satirlar: [ad], boy: Math.floor(kucuk * 100) / 100 };
        else {
          const s2 = sarili.slice(0, 4).map((s) => sigdir(doc, s, SOL_ETIKET_EN, "T", 7.92, 6).metin);
          cizim = { satirlar: s2, boy: 7.92 };
        }
      }
      ozAdlari.push(cizim);
      if (!sigarMi(cizim.satirlar.length, h)) h = (cizim.satirlar.length - 1) * SATIR_ARALIK + 9;
    } else ozAdlari.push({ satirlar: [], boy: 7.92 });
    yukseklik.push(h);
  }
  // Sevk adresi (sag tablo 5. satir; en cok 4 satir, sola dayali degil - sablondaki degerler gibi saga dayali)
  const sevk = bol(doc, (f.sevk_adresi || "").trim(), 125, "T", 7.92);
  const sevkSatir = sevk.slice(0, 4);
  if (sevk.length > 4) sevkSatir[3] = sigdir(doc, sevk.slice(3).join(" "), 125, "T", 7.92, 7.92).metin;
  // Okuyucu degeri etiketler arasi orta noktalarla ayirir: n satirlik blok (etikete ortali) komsu etiketlere yarim
  // mesafeden yakin kalmali -> (n-1) x 5,05 < (h_onceki + h) / 4 => h > (n-1) x 20,2 - h_onceki (3 satira kadar sablon yeter)
  if (sevkSatir.length > 1) {
    const gerek = Math.max((sevkSatir.length - 1) * SATIR_ARALIK + 9, (sevkSatir.length - 1) * 20.2 - Math.min(yukseklik[3], yukseklik[5]) + 1.5);
    if (gerek > yukseklik[4]) yukseklik[4] = gerek;
  }

  // Satir cizgilerinin ustleri
  const cizgi: number[] = [BASLIK_ALT];
  yukseklik.forEach((h) => cizgi.push(cizgi[cizgi.length - 1] + h));
  const sagAlt = cizgi[SATIR_H.length];
  const solAlt = cizgi[cizgi.length - 1];
  const tabloAlt = Math.max(sagAlt, solAlt);

  // Cerceveler (sablon: sol 18..210, sag 304,7..532,3)
  yatay(doc, SOL, SOL_TABLO_SAG + CIZGI, TABLO_UST);
  yatay(doc, SAG_TABLO_SOL, SAG, TABLO_UST);
  cizgi.forEach((c) => yatay(doc, SOL, SOL_TABLO_SAG + CIZGI, c));
  cizgi.slice(0, SATIR_H.length + 1).forEach((c) => yatay(doc, SAG_TABLO_SOL, SAG, c));
  dikey(doc, SOL, TABLO_UST, solAlt + CIZGI);
  dikey(doc, SOL_TABLO_SAG, TABLO_UST, solAlt + CIZGI);
  dikey(doc, SOL_AYRAC, BASLIK_ALT + CIZGI, solAlt + CIZGI);
  dikey(doc, SAG_TABLO_SOL, TABLO_UST, sagAlt + CIZGI);
  dikey(doc, SAG_IC, TABLO_UST, sagAlt + CIZGI);
  dikey(doc, SAG_AYRAC, BASLIK_ALT + CIZGI, sagAlt + CIZGI);
  dikey(doc, ALT_AYRAC, cizgi[2] + CIZGI, cizgi[3] + CIZGI); // nakliye: Alıcıya | Satıcıya
  dikey(doc, ALT_AYRAC, cizgi[6] + CIZGI, cizgi[7] + CIZGI); // odeme: Peşin | Vadeli
  yaz(doc, "ÜRÜN ÖZELLİKLERİ", (19 + 210.1) / 2, 267.2, "AB", 10.08, "center");
  yaz(doc, "SEVKİYAT VE ÖDEME BİLGİLERİ", (305.6 + SAG) / 2, 266.9, "AB", 9.12, "center");

  const hucre = (i: number) => ({ ust: cizgi[i] + CIZGI, alt: cizgi[i + 1] });

  // Sol tablo: ozellik adi (Times Bold 7,92) | deger ortali
  oz.forEach((x, i) => {
    const { ust, alt } = hucre(i);
    const a = ozAdlari[i];
    // Cok satirli ad: sablondaki gibi degerin ~1 pt altina kayik (okuyucu ust satiri ust komsu satira baglamasin)
    const y0 = ortaTaban(ust, alt, a.satirlar.length, a.boy) + (a.satirlar.length > 1 ? 1 : 0);
    a.satirlar.forEach((s, j) => yaz(doc, s, 20.2, y0 + j * SATIR_ARALIK, "T", a.boy));
    const d = sigdir(doc, x.deger.trim(), SOL_TABLO_SAG - SOL_AYRAC - 6, "T", 7.92);
    yaz(doc, d.metin, (SOL_AYRAC + CIZGI + SOL_TABLO_SAG) / 2, ortaTaban(ust, alt, 1, d.boy), "T", d.boy, "center");
  });

  // Sag tablo
  const sagEtiketler = ["Ürün Miktarı :", "Ürün Fiyatı :", "Ürün Nakliyesi :", "Teslim Yeri :", "Sevk Adresi :", "Teslim Süresi :", "Ödeme :", "Vadeli ise :"];
  sagEtiketler.forEach((e, i) => {
    const { ust, alt } = hucre(i);
    yaz(doc, e, 306.8, ortaTaban(ust, alt, 1, 7.92), "T", 7.92);
  });
  const DEGER_SAG = 530.2;
  const DEGER_EN = SAG_IC - SAG_AYRAC - 6;
  const sagYaz = (i: number, metin: string, tip: Yazi, boy: number, hiza: "right" | "center" = "right") => {
    const { ust, alt } = hucre(i);
    const s = sigdir(doc, metin, DEGER_EN, tip, boy);
    yaz(doc, s.metin, hiza === "right" ? DEGER_SAG : (SAG_AYRAC + CIZGI + SAG_IC) / 2, ortaTaban(ust, alt, 1, s.boy), tip, s.boy, hiza);
  };
  const kg = Number(f.miktar_kg);
  const fiyat = f.birim_fiyat === null || f.birim_fiyat === undefined || f.birim_fiyat === "" ? null : Number(f.birim_fiyat);
  sagYaz(0, Number.isFinite(kg) && kg > 0 ? miktarYazi(kg) : "", "T", 10.08);
  sagYaz(1, fiyatYazi(fiyat, f.kdv_dahil), "T", 10.08);
  const ikiSecim = (i: number, a: string, b: string, secim: "a" | "b" | null) => {
    const { ust, alt } = hucre(i);
    const y = ortaTaban(ust, alt, 1, 7.92);
    secimYaz(doc, a, secim === "a", 482.5, y, "T", 7.92, "right");
    secimYaz(doc, b, secim === "b", DEGER_SAG, y, "T", 7.92, "right");
  };
  ikiSecim(2, "Alıcıya", "Satıcıya", f.nakliye === "alici" ? "a" : f.nakliye === "satici" ? "b" : null);
  sagYaz(3, (f.teslim_yeri || "").trim(), "C", 7.92);
  {
    const { ust, alt } = hucre(4);
    const y0 = ortaTaban(ust, alt, sevkSatir.length, 7.92);
    sevkSatir.forEach((s, j) => yaz(doc, s, DEGER_SAG, y0 + j * SATIR_ARALIK, "T", 7.92, "right"));
  }
  sagYaz(5, f.teslim_suresi_gun === null || f.teslim_suresi_gun === undefined ? "" : `${f.teslim_suresi_gun} Gün`, "T", 7.92);
  ikiSecim(6, "Peşin", "Vadeli", f.odeme === "pesin" ? "a" : f.odeme === "vadeli" ? "b" : null);
  sagYaz(7, f.odeme === "vadeli" && f.vade_gun ? `${f.vade_gun} GÜN` : "", "T", 7.92, "center");

  // ---- Kosullar kutusu (+ gerekirse sonraki sayfa), kapanis, imza
  const kosulSatirlari: string[] = [];
  (f.kosullar || []).map((k) => k.trim()).filter(Boolean).forEach((k, i) => {
    kosulSatirlari.push(...bol(doc, `${i + 1}.${k}`, KOSUL_EN, "A", KOSUL_BOY));
  });

  // Yerlesim (once hesap: sayfa sayisi kapanis metnine girer)
  type Kutu = { sayfa: number; ust: number; ilkY: number; satirlar: string[]; baslik: boolean };
  const kutular: Kutu[] = [];
  let sayfa = 1;
  let ust = tabloAlt + KOSUL_KUTU_USTU;
  let kalan = [...kosulSatirlari];
  let baslik = true;
  let imzaSayfa = 1;
  let kutuAlt = 0;
  for (;;) {
    const ilkY = ust + (baslik ? KOSUL_ILK_Y : 14);
    const sigan = Math.max(0, Math.floor((ALT_SINIR - KOSUL_SON_BOSLUK - ilkY) / KOSUL_ARALIK) + 1);
    const buSayfa = kalan.slice(0, sigan);
    kalan = kalan.slice(buSayfa.length);
    const sonY = ilkY + Math.max(buSayfa.length - 1, 0) * KOSUL_ARALIK;
    const alt = Math.max(baslik ? ust + KOSUL_KUTU_H : 0, sonY + KOSUL_SON_BOSLUK);
    kutular.push({ sayfa, ust, ilkY, satirlar: buSayfa, baslik });
    if (kalan.length) {
      sayfa += 1;
      ust = 40;
      baslik = false;
      continue;
    }
    if (alt + IMZA_BLOK <= ALT_SINIR) {
      imzaSayfa = sayfa;
      kutuAlt = alt;
    } else {
      // Kapanis + imza sonraki sayfanin basina (kutu alti 40 sayilir)
      sayfa += 1;
      imzaSayfa = sayfa;
      kutuAlt = 40 - KAPANIS_1 + 14;
    }
    break;
  }
  const toplamSayfa = sayfa;

  const sayfayaGec = (n: number) => {
    while (doc.getNumberOfPages() < n) {
      altBilgi(doc);
      doc.addPage();
      ortala(doc);
      filigran(doc);
      doc.setFillColor(...SIYAH);
    }
    doc.setPage(n);
  };
  for (const k of kutular) {
    sayfayaGec(k.sayfa);
    const sonY = k.ilkY + Math.max(k.satirlar.length - 1, 0) * KOSUL_ARALIK;
    const alt = Math.max(k.baslik ? k.ust + KOSUL_KUTU_H : 0, sonY + KOSUL_SON_BOSLUK);
    yatay(doc, SOL, SAG, k.ust);
    yatay(doc, SOL, SAG, alt);
    dikey(doc, SOL, k.ust, alt + CIZGI);
    dikey(doc, SAG_IC, k.ust, alt + CIZGI);
    if (k.baslik) yaz(doc, "SİPARİŞ FORMU DİĞER KOŞULLAR", 191.5, k.ust + KOSUL_BASLIK_Y, "A", 9.12);
    k.satirlar.forEach((s, i) => yaz(doc, s, 20.2, k.ilkY + i * KOSUL_ARALIK, "A", KOSUL_BOY));
  }
  sayfayaGec(imzaSayfa);
  const [k1, k2] = kapanisSatirlari(toplamSayfa);
  yaz(doc, k1, 20.2, kutuAlt + KAPANIS_1, "A", 9.12);
  yaz(doc, k2, 20.2, kutuAlt + KAPANIS_2, "A", 9.12);
  const iu = kutuAlt + IMZA_UST;
  const ia = iu + IMZA_H;
  // SATICI kutusu (18..210,1) / ALICI kutusu (352,5..532,3)
  yatay(doc, SOL, SOL_TABLO_SAG + CIZGI, iu);
  yatay(doc, SOL, SOL_TABLO_SAG + CIZGI, ia - CIZGI);
  dikey(doc, SOL, iu, ia);
  dikey(doc, SOL_TABLO_SAG, iu, ia);
  yatay(doc, 352.5, SAG, iu);
  yatay(doc, 352.5, SAG, ia - CIZGI);
  dikey(doc, 352.5, iu, ia);
  dikey(doc, SAG_IC, iu, ia);
  yaz(doc, "SATICI", (19 + 210.1) / 2, iu + 10.6, "T", 9.12, "center");
  yaz(doc, "ALICI", (352.5 + SAG) / 2 + 0.4, iu + 10.6, "T", 9.12, "center");
  yaz(doc, "UNEX GIDA SAN. VE TİC. LTD. ŞTİ.", (19 + 210.1) / 2, iu + 24.7, "AB", 10.08, "center");
  if (secenek.kase?.veri) {
    doc.addImage(secenek.kase.veri, secenek.kase.mime === "image/png" ? "PNG" : "JPEG", KASE_X, iu + KASE_UST, KASE_EN, KASE_BOY, "sf-satici-kase", "MEDIUM");
  }
  altBilgi(doc);
  return doc;
}

/** PDF baytlari (depoya yukleme / indirme) */
export function siparisFormuPdfBlob(f: PdfVerisi, secenek: { kase?: KaseGorseli | null } = {}): Blob {
  return siparisFormuPdfOlustur(f, secenek).output("blob");
}
