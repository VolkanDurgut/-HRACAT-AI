import jsPDF from "jspdf";
import { INTER_REGULAR_BASE64, INTER_SEMIBOLD_BASE64, INTER_BOLD_BASE64 } from "@/lib/fonts/inter-tr-base64";
import { UNEX_LOGO_BASE64 } from "@/lib/images/unex-logo-base64";
import { FORM_SIRKET } from "@/lib/ic-piyasa/fiyat-formu";
import {
  kapanisMetni,
  URUN_SECENEKLERI,
  fiyatYazi,
  miktarYazi,
  tarihYazi,
  urunFormYazisi,
  vergiYazi,
  type PdfVerisi,
} from "@/lib/ic-piyasa/siparis-formu-olustur";

/**
 * IC PIYASA SIPARIS FORMU PDF (02.12.2026) - Unex Excel sablonunun ("SIPARIS FORMU", ornek "<Musteri> - Razmol -
 * <tarih>") kurumsal surumu: lacivert / seftali marka renkleri, Inter (vektor, aranabilir metin).
 *
 * YERLESIM KURALI: metin, mevcut okuyucunun (`siparis-formu-oku.ts`, konuma gore okur) HIC DEGISMEDEN geri
 * okuyabilecegi yerlerde durur - birim pt, A4:
 *   - Ust bilgi etiketleri x = 40 (< 215), degerleri x = 250 (etiket + 200'un saginda), satir bantlari icinde.
 *   - "TARİH" etiketi ve gun.ay.yil degeri ayni satirda; "SİPARİŞ FORMU" sayfada TEK.
 *   - Urun cinsi: secili secenegin solunda kutu icinde tek "X" (okuyucunun isaret kurali).
 *   - Sag tablo etiketleri x = 322, degerler x >= 394 (etiket + 60); secimlerde de "X". Iki nokta yazilmaz.
 *   - Sol tablo (ozellikler) etiket x = 46, deger x = 150, sag tablonun solunda; deger TEK satir.
 *   - "SİPARİŞ FORMU DİĞER KOŞULLAR" tablolarin altinda (okuyucunun alt siniri).
 * Gidis-donus testi: tests/ic-siparis-formu.test.ts (uret -> oku -> ayni alanlar).
 */

type RGB = [number, number, number];
const LACIVERT: RGB = [40, 52, 116];
const LACIVERT_KOYU: RGB = [27, 35, 82];
const SEFTALI: RGB = [244, 160, 124];
const MUREKKEP: RGB = [29, 35, 51];
const GOVDE: RGB = [74, 81, 99];
const SOLUK: RGB = [118, 126, 143];
const CIZGI: RGB = [218, 222, 232];
const ZEMIN: RGB = [246, 247, 251];
const BEYAZ: RGB = [255, 255, 255];

const SG = 595.28;
const SY = 841.89;
const KENAR = 40;
const SAG = SG - KENAR;
const ALT_BILGI = SY - 40;

// Okuyucuyla anlasilan konumlar (yukaridaki kural)
const UST_ETIKET_X = KENAR;
const UST_DEGER_X = 250;
const SAG_ETIKET_X = 322;
const SAG_DEGER_X = 394;
const SOL_ETIKET_X = 46;
const SOL_DEGER_X = 150;
const SOL_TABLO_SAG = 306;
const IMZA_KUTU = 62;

type Yazi = "r" | "s" | "b";

function belgeOlustur(): jsPDF {
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  doc.addFileToVFS("Inter-Regular.ttf", INTER_REGULAR_BASE64);
  doc.addFont("Inter-Regular.ttf", "Inter", "normal");
  doc.addFileToVFS("Inter-SemiBold.ttf", INTER_SEMIBOLD_BASE64);
  doc.addFont("Inter-SemiBold.ttf", "InterSemi", "normal");
  doc.addFileToVFS("Inter-Bold.ttf", INTER_BOLD_BASE64);
  doc.addFont("Inter-Bold.ttf", "InterBold", "normal");
  doc.setFont("Inter", "normal");
  doc.setLineHeightFactor(1.3);
  return doc;
}

function font(doc: jsPDF, tip: Yazi, boy: number) {
  doc.setFont(tip === "b" ? "InterBold" : tip === "s" ? "InterSemi" : "Inter", "normal");
  doc.setFontSize(boy);
}

function yaz(doc: jsPDF, metin: string, x: number, y: number, o: { tip?: Yazi; boy: number; renk: RGB; hiza?: "left" | "right" | "center" }) {
  font(doc, o.tip || "r", o.boy);
  doc.setTextColor(...o.renk);
  doc.text(metin, x, y, o.hiza && o.hiza !== "left" ? { align: o.hiza } : undefined);
}

function genislik(doc: jsPDF, metin: string, tip: Yazi, boy: number): number {
  font(doc, tip, boy);
  return doc.getTextWidth(metin);
}

function bol(doc: jsPDF, metin: string, en: number, tip: Yazi, boy: number): string[] {
  font(doc, tip, boy);
  return doc.splitTextToSize(metin, en) as string[];
}

/** Tek satira sigdir: once yaziyi kucult (en az `enAz`), sigmazsa sonunu "…" ile kes */
function sigdir(doc: jsPDF, metin: string, en: number, tip: Yazi, boy: number, enAz = 6.5): { metin: string; boy: number } {
  let b = boy;
  while (b > enAz && genislik(doc, metin, tip, b) > en) b -= 0.25;
  if (genislik(doc, metin, tip, b) <= en) return { metin, boy: b };
  let m = metin;
  while (m.length > 1 && genislik(doc, m + "…", tip, b) > en) m = m.slice(0, -1);
  return { metin: m.trimEnd() + "…", boy: b };
}

/** Secim kutusu; secili ise icinde tek "X" (okuyucu isareti) */
function secimKutusu(doc: jsPDF, x: number, y: number, secili: boolean) {
  doc.setDrawColor(...(secili ? LACIVERT : CIZGI));
  doc.setLineWidth(0.8);
  doc.setFillColor(...(secili ? LACIVERT : BEYAZ));
  doc.roundedRect(x, y - 7.6, 9.4, 9.4, 1.6, 1.6, secili ? "FD" : "D");
  if (secili) yaz(doc, "X", x + 4.7, y - 0.6, { tip: "b", boy: 7.4, renk: BEYAZ, hiza: "center" });
}

function bolumBasligi(doc: jsPDF, metin: string, x: number, y: number, en: number) {
  doc.setFillColor(...LACIVERT);
  doc.roundedRect(x, y - 11, en, 16, 2.5, 2.5, "F");
  yaz(doc, metin, x + en / 2, y, { tip: "b", boy: 8.2, renk: BEYAZ, hiza: "center" });
}

// ---------------------------------------------------------------------------
export function siparisFormuPdfOlustur(f: PdfVerisi, o: { taslak?: boolean } = {}): jsPDF {
  const doc = belgeOlustur();

  // ---- Ust bant (beyaz zemin, seftali serit): logo + baslik (sol), kase (sag)
  doc.addImage(UNEX_LOGO_BASE64, "PNG", KENAR, 16, 54, 54);
  yaz(doc, "UNEX GIDA", KENAR + 66, 32, { tip: "s", boy: 8, renk: SEFTALI });
  yaz(doc, "SİPARİŞ FORMU", KENAR + 66, 53, { tip: "b", boy: 20, renk: LACIVERT });
  yaz(doc, "Yurt içi satış · Sipariş bildirimi", KENAR + 66, 67, { tip: "r", boy: 8.6, renk: SOLUK });
  const kase = [
    FORM_SIRKET.adres1,
    FORM_SIRKET.adres2,
    `T ${FORM_SIRKET.tel}  ·  F ${FORM_SIRKET.faks}`,
    `${FORM_SIRKET.eposta}  ·  ${FORM_SIRKET.web}`,
    FORM_SIRKET.vergi,
  ];
  let ky = 28;
  yaz(doc, "UNEX GIDA SAN. VE TİC. LTD. ŞTİ.", SAG, ky, { tip: "b", boy: 8.2, renk: LACIVERT, hiza: "right" });
  ky += 12;
  for (const s of kase) {
    yaz(doc, s, SAG, ky, { tip: "r", boy: 7, renk: SOLUK, hiza: "right" });
    ky += 9.2;
  }
  doc.setFillColor(...SEFTALI);
  doc.rect(0, 86, SG, 3, "F");

  // ---- Bilgi seridi: FORM NO · TARİH (okuyucu: "TARİH" + gun.ay.yil ayni satirda)
  const sy = 110;
  doc.setFillColor(...LACIVERT_KOYU);
  doc.roundedRect(KENAR, sy - 14, SG - 2 * KENAR, 22, 3, 3, "F");
  yaz(doc, "FORM NO", KENAR + 12, sy, { tip: "s", boy: 7.2, renk: [196, 203, 230] });
  yaz(doc, f.form_no || "Kaydedilmedi", KENAR + 56, sy, { tip: "b", boy: 9, renk: BEYAZ });
  const tx = SAG - 120;
  yaz(doc, "TARİH", tx, sy, { tip: "s", boy: 7.2, renk: [196, 203, 230] });
  yaz(doc, tarihYazi(f.form_tarihi), tx + 36, sy, { tip: "b", boy: 9, renk: BEYAZ });
  if (o.taslak) {
    doc.setFillColor(...SEFTALI);
    doc.roundedRect(tx - 70, sy - 9, 50, 13, 2, 2, "F");
    yaz(doc, "TASLAK", tx - 45, sy, { tip: "b", boy: 7, renk: LACIVERT_KOYU, hiza: "center" });
  }

  // ---- Alici bilgileri (etiket solda, deger x = 250)
  const ustSatirlar: { etiket: string; deger: string; cok?: boolean }[] = [
    { etiket: "ALICI FİRMA ADI", deger: f.alici_unvan },
    { etiket: "ADRES", deger: f.alici_adres || "", cok: true },
    { etiket: "VERGİ DAİRESİ-VERGİ NO/T.C. NO", deger: vergiYazi(f.alici_vergi_dairesi, f.alici_vergi_no) },
    { etiket: "YETKİLİ KİŞİ", deger: [f.alici_yetkili, f.alici_eposta].filter(Boolean).join("  ") },
    { etiket: "İLETİŞİM BİLGİLERİ", deger: f.alici_telefon || "" },
  ];
  let y = 138;
  const ustBas = y - 13;
  const degerEn = SAG - UST_DEGER_X - 8;
  const ustYukseklikler: number[] = [];
  for (const s of ustSatirlar) {
    const satirlar = s.cok ? bol(doc, s.deger, degerEn, "s", 8.6).slice(0, 2) : [sigdir(doc, s.deger, degerEn, "s", 8.6).metin];
    const h = satirlar.length > 1 ? 29 : 19;
    ustYukseklikler.push(h);
    yaz(doc, s.etiket, UST_ETIKET_X + 6, y, { tip: "s", boy: 7.6, renk: LACIVERT });
    yaz(doc, ":", UST_DEGER_X - 14, y, { tip: "s", boy: 8, renk: SOLUK });
    satirlar.forEach((sat, i) => {
      const s2 = s.cok ? sigdir(doc, sat, degerEn, "s", 8.6) : { metin: sat, boy: sigdir(doc, s.deger, degerEn, "s", 8.6).boy };
      if (s2.metin) yaz(doc, s2.metin, UST_DEGER_X, y + i * 10.5, { tip: "s", boy: s2.boy, renk: MUREKKEP });
    });
    y += h;
  }
  // cerceve + satir cizgileri
  doc.setDrawColor(...CIZGI);
  doc.setLineWidth(0.6);
  doc.roundedRect(KENAR, ustBas, SG - 2 * KENAR, y - ustBas - 6, 3, 3, "S");
  let cy = ustBas;
  for (let i = 0; i < ustYukseklikler.length - 1; i++) {
    cy += ustYukseklikler[i];
    doc.line(KENAR + 6, cy, SAG - 6, cy);
  }

  // ---- Urun cinsi
  y += 12;
  bolumBasligi(doc, "ÜRÜN CİNSİ", KENAR, y, SG - 2 * KENAR);
  y += 22;
  const secili = urunFormYazisi(f.urun);
  const secenekler = URUN_SECENEKLERI.map((s) => s.form);
  if (!secenekler.includes(secili)) secenekler.push(secili);
  const hucre = (SG - 2 * KENAR) / secenekler.length;
  secenekler.forEach((s, i) => {
    const x = KENAR + i * hucre + 12;
    secimKutusu(doc, x, y, s === secili);
    yaz(doc, s, x + 13, y, { tip: s === secili ? "b" : "r", boy: 8.6, renk: s === secili ? LACIVERT : GOVDE });
  });
  if (f.ambalaj) {
    y += 13;
    yaz(doc, `Ambalaj: ${f.ambalaj}`, KENAR + 12, y, { tip: "r", boy: 7.6, renk: SOLUK });
  }

  // ---- Iki tablo: Urun ozellikleri (sol) / Sevkiyat ve odeme (sag), basliklar ayni satirda
  y += 22;
  const sagEn = SAG - SAG_ETIKET_X + 4;
  bolumBasligi(doc, "ÜRÜN ÖZELLİKLERİ", KENAR, y, SOL_TABLO_SAG - KENAR);
  bolumBasligi(doc, "SEVKİYAT VE ÖDEME BİLGİLERİ", SAG_ETIKET_X - 4, y, sagEn);
  const tabloUst = y + 8;

  // Sag tablo
  const sagSatirlar: { etiket: string; ciz: (yy: number) => number }[] = [];
  const degerYaz = (metin: string, yy: number) => {
    const s = sigdir(doc, metin, SAG - SAG_DEGER_X - 6, "s", 8.6);
    if (s.metin) yaz(doc, s.metin, SAG_DEGER_X, yy, { tip: "s", boy: s.boy, renk: MUREKKEP });
    return 19;
  };
  const ikiSecim = (a: string, b: string, secim: "a" | "b" | null, yy: number) => {
    secimKutusu(doc, SAG_DEGER_X, yy, secim === "a");
    yaz(doc, a, SAG_DEGER_X + 13, yy, { tip: secim === "a" ? "b" : "r", boy: 8.6, renk: secim === "a" ? LACIVERT : GOVDE });
    const x2 = SAG_DEGER_X + 76;
    secimKutusu(doc, x2, yy, secim === "b");
    yaz(doc, b, x2 + 13, yy, { tip: secim === "b" ? "b" : "r", boy: 8.6, renk: secim === "b" ? LACIVERT : GOVDE });
    return 19;
  };
  const kg = Number(f.miktar_kg);
  const fiyat = f.birim_fiyat === null || f.birim_fiyat === undefined || f.birim_fiyat === "" ? null : Number(f.birim_fiyat);
  sagSatirlar.push({ etiket: "Ürün Miktarı", ciz: (yy) => degerYaz(miktarYazi(kg), yy) });
  sagSatirlar.push({ etiket: "Ürün Fiyatı", ciz: (yy) => degerYaz(fiyatYazi(fiyat, f.kdv_dahil), yy) });
  sagSatirlar.push({ etiket: "Ürün Nakliyesi", ciz: (yy) => ikiSecim("Alıcıya", "Satıcıya", f.nakliye === "alici" ? "a" : f.nakliye === "satici" ? "b" : null, yy) });
  sagSatirlar.push({ etiket: "Teslim Yeri", ciz: (yy) => degerYaz(f.teslim_yeri || "", yy) });
  sagSatirlar.push({
    etiket: "Sevk Adresi",
    ciz: (yy) => {
      // En cok 3 satir (satir araligi 9; satir yuksekligi okuyucunun bandinda kalir), sigmayan son satir "…"
      const en = SAG - SAG_DEGER_X - 6;
      const tum = bol(doc, f.sevk_adresi || "", en, "s", 7.6);
      const satirlar = tum.slice(0, 3);
      if (tum.length > 3) satirlar[2] = sigdir(doc, tum.slice(2).join(" "), en, "s", 7.6, 7.6).metin;
      satirlar.forEach((s, i) => yaz(doc, s, SAG_DEGER_X, yy + i * 9, { tip: "s", boy: 7.6, renk: MUREKKEP }));
      return 19 + Math.max(satirlar.length - 1, 0) * 10;
    },
  });
  sagSatirlar.push({ etiket: "Teslim Süresi", ciz: (yy) => degerYaz(f.teslim_suresi_gun === null || f.teslim_suresi_gun === undefined ? "" : `${f.teslim_suresi_gun} Gün`, yy) });
  sagSatirlar.push({ etiket: "Ödeme", ciz: (yy) => ikiSecim("Peşin", "Vadeli", f.odeme === "pesin" ? "a" : f.odeme === "vadeli" ? "b" : null, yy) });
  sagSatirlar.push({ etiket: "Vadeli ise", ciz: (yy) => degerYaz(f.odeme === "vadeli" && f.vade_gun ? `${f.vade_gun} GÜN` : "-", yy) });

  let ry = tabloUst + 16;
  const sagCizgiler: number[] = [];
  for (const s of sagSatirlar) {
    yaz(doc, s.etiket, SAG_ETIKET_X, ry, { tip: "s", boy: 7.8, renk: LACIVERT });
    const h = s.ciz(ry);
    sagCizgiler.push(ry + h - 13);
    ry += h;
  }
  const sagAlt = ry - 6;

  // Sol tablo (ozellikler; deger tek satir)
  const oz = (f.urun_ozellikleri || []).filter((x) => x.ad && x.deger);
  let ly = tabloUst + 16;
  const solCizgiler: number[] = [];
  const satirH = oz.length > 10 ? 15 : 19;
  if (!oz.length) {
    yaz(doc, "—", SOL_ETIKET_X, ly, { tip: "r", boy: 8, renk: SOLUK });
    ly += satirH;
  }
  for (const x of oz) {
    const ad = bol(doc, x.ad, SOL_DEGER_X - SOL_ETIKET_X - 8, "s", 7.8).slice(0, 2);
    const h = ad.length > 1 ? satirH + 8 : satirH;
    // cok satirli ad: degerle ayni hizada ilk satir, ikinci satir alta (okuyucu blogu degere baglar)
    ad.forEach((a, i) => yaz(doc, a, SOL_ETIKET_X, ly + i * 9, { tip: "s", boy: 7.8, renk: LACIVERT }));
    const d = sigdir(doc, x.deger, SOL_TABLO_SAG - SOL_DEGER_X - 8, "s", 8.4);
    yaz(doc, d.metin, SOL_DEGER_X, ly, { tip: "s", boy: d.boy, renk: MUREKKEP });
    solCizgiler.push(ly + h - 13);
    ly += h;
  }
  const solAlt = ly - 6;
  const tabloAlt = Math.max(sagAlt, solAlt);
  doc.setDrawColor(...CIZGI);
  doc.setLineWidth(0.6);
  doc.roundedRect(KENAR, tabloUst, SOL_TABLO_SAG - KENAR, tabloAlt - tabloUst, 3, 3, "S");
  doc.roundedRect(SAG_ETIKET_X - 4, tabloUst, sagEn, tabloAlt - tabloUst, 3, 3, "S");
  solCizgiler.slice(0, -1).forEach((c) => doc.line(KENAR + 4, c, SOL_TABLO_SAG - 4, c));
  sagCizgiler.slice(0, -1).forEach((c) => doc.line(SAG_ETIKET_X, c, SAG - 2, c));

  // ---- Diger kosullar (okuyucunun alt siniri)
  y = tabloAlt + 22;
  bolumBasligi(doc, "SİPARİŞ FORMU DİĞER KOŞULLAR", KENAR, y, SG - 2 * KENAR);
  y += 18;
  const kosullar = (f.kosullar || []).filter(Boolean);
  const kBoy = kosullar.length > 12 ? 6.8 : 7.3;
  const kAralik = kBoy * 1.32;
  const sayfaKontrol = (gerek: number) => {
    if (y + gerek > ALT_BILGI - 6) {
      altBilgi(doc, f.form_no);
      doc.addPage();
      y = 60;
    }
  };
  kosullar.forEach((k, i) => {
    const satirlar = bol(doc, k, SG - 2 * KENAR - 22, "r", kBoy);
    sayfaKontrol(satirlar.length * kAralik + 3);
    yaz(doc, `${i + 1}.`, KENAR + 4, y, { tip: "s", boy: kBoy, renk: LACIVERT });
    satirlar.forEach((s, j) => yaz(doc, s, KENAR + 20, y + j * kAralik, { tip: "r", boy: kBoy, renk: GOVDE }));
    y += satirlar.length * kAralik + 3;
  });

  // ---- Kapanis + imza alanlari
  // Kapanis + imza ayni sayfada; metindeki sayfa sayisi gercek sayfa sayisi (imza alani son sayfada)
  const kapanisSatir = bol(doc, kapanisMetni(doc.getNumberOfPages()), SG - 2 * KENAR, "r", 7.3).length;
  sayfaKontrol(6 + kapanisSatir * 9.6 + 12 + IMZA_KUTU + 2);
  const kapanis = bol(doc, kapanisMetni(doc.getNumberOfPages()), SG - 2 * KENAR, "r", 7.3);
  y += 6;
  kapanis.forEach((s, i) => yaz(doc, s, KENAR, y + i * 9.6, { tip: "r", boy: 7.3, renk: SOLUK }));
  y += kapanis.length * 9.6 + 12;
  const kutuEn = (SG - 2 * KENAR - 20) / 2;
  [
    { x: KENAR, baslik: "SATICI", alt: "UNEX GIDA SAN. VE TİC. LTD. ŞTİ." },
    { x: KENAR + kutuEn + 20, baslik: "ALICI", alt: f.alici_unvan },
  ].forEach((k) => {
    doc.setFillColor(...ZEMIN);
    doc.setDrawColor(...CIZGI);
    doc.roundedRect(k.x, y, kutuEn, IMZA_KUTU, 3, 3, "FD");
    yaz(doc, k.baslik, k.x + kutuEn / 2, y + 15, { tip: "b", boy: 8.4, renk: LACIVERT, hiza: "center" });
    const a = sigdir(doc, k.alt, kutuEn - 16, "s", 7.4);
    yaz(doc, a.metin, k.x + kutuEn / 2, y + 27, { tip: "s", boy: a.boy, renk: GOVDE, hiza: "center" });
    yaz(doc, "Kaşe / İmza", k.x + kutuEn / 2, y + 55, { tip: "r", boy: 6.8, renk: SOLUK, hiza: "center" });
  });

  altBilgi(doc, f.form_no);
  return doc;
}

function altBilgi(doc: jsPDF, formNo: string | null) {
  doc.setDrawColor(...SEFTALI);
  doc.setLineWidth(1.2);
  doc.line(KENAR, ALT_BILGI, SAG, ALT_BILGI);
  yaz(doc, `${FORM_SIRKET.unvan} · ${FORM_SIRKET.adres1} ${FORM_SIRKET.adres2}`, SG / 2, ALT_BILGI + 12, { tip: "r", boy: 6.4, renk: SOLUK, hiza: "center" });
  yaz(doc, `T ${FORM_SIRKET.tel} · ${FORM_SIRKET.eposta} · ${FORM_SIRKET.web} · ${FORM_SIRKET.vergi}${formNo ? " · " + formNo : ""}`, SG / 2, ALT_BILGI + 21, { tip: "r", boy: 6.4, renk: SOLUK, hiza: "center" });
}

/** PDF baytlari (depoya yukleme / indirme) */
export function siparisFormuPdfBlob(f: PdfVerisi, o: { taslak?: boolean } = {}): Blob {
  return siparisFormuPdfOlustur(f, o).output("blob");
}
