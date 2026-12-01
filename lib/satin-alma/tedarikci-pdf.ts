import jsPDF from "jspdf";
import { INTER_REGULAR_BASE64, INTER_SEMIBOLD_BASE64, INTER_BOLD_BASE64 } from "@/lib/fonts/inter-tr-base64";
import { UNEX_LOGO_BASE64 } from "@/lib/images/unex-logo-base64";
import { FORM_SIRKET } from "@/lib/ic-piyasa/fiyat-formu";
import { BIRIMLER, miktarYaz, tlYaz, tutarOzeti } from "@/supabase/functions/_shared/satin-alma";
import { tedarikciDosyaAdi, type TedarikciListesi } from "@/lib/satin-alma/tedarikci-liste";

/**
 * Unex logolu TEDARIKCI SIPARIS LISTESI PDF'i (28.11.2026). Avansas musteri temsilcisine
 * (ve diger tedarikcilere) eklenecek liste. Fiyat Bilgilendirme Formu ile ayni kurumsal dil:
 * beyaz ust bant + logo + firma kase bilgileri, seftali serit, lacivert tablo basligi.
 * Departman bilgisi YOK (ic bilgi). Onizlemede "ÖNİZLEME" filigrani.
 * 01.12.2026 (kullanici: "PDF on izle kisminda fiyatlar gozukmuyor"): BIRIM FIYAT + TUTAR sutunlari ve
 * altta genel toplam / indirim / indirimli toplam (site liste fiyati, KDV dahil; ekran ve onay maili ile AYNI hesap).
 */
type RGB = [number, number, number];
const LACIVERT: RGB = [40, 52, 116];
const LACIVERT_KOYU: RGB = [27, 35, 82];
const SEFTALI: RGB = [244, 160, 124];
const MUREKKEP: RGB = [29, 35, 51];
const SOLUK: RGB = [118, 126, 143];
const CIZGI: RGB = [226, 229, 237];
const ZEBRA: RGB = [247, 248, 251];
const BEYAZ: RGB = [255, 255, 255];

const SAYFA_G = 210;
const SAYFA_Y = 297;
const KENAR = 16;
const ICERIK_G = SAYFA_G - KENAR * 2;
const ALT_SINIR = 270;
type Yazi = "r" | "s" | "b";

// Sutunlar (mm): # | Kod | Urun (+ tedarikci urun adi) | Aciklama | Miktar | Birim | Birim fiyat | Tutar
const S_NO = 7, S_KOD = 15, S_MIKTAR = 14, S_BIRIM = 15, S_BFIYAT = 21, S_TUTAR = 22;
const S_URUN = 56;
const S_ACK = ICERIK_G - S_NO - S_KOD - S_URUN - S_MIKTAR - S_BIRIM - S_BFIYAT - S_TUTAR;
const tl = (n: number) => tlYaz(n);

function belge(): jsPDF {
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  doc.addFileToVFS("Inter-Regular.ttf", INTER_REGULAR_BASE64);
  doc.addFont("Inter-Regular.ttf", "Inter", "normal");
  doc.addFileToVFS("Inter-SemiBold.ttf", INTER_SEMIBOLD_BASE64);
  doc.addFont("Inter-SemiBold.ttf", "InterSemi", "normal");
  doc.addFileToVFS("Inter-Bold.ttf", INTER_BOLD_BASE64);
  doc.addFont("Inter-Bold.ttf", "InterBold", "normal");
  doc.setLineHeightFactor(1.3);
  return doc;
}
function font(doc: jsPDF, tip: Yazi, boy: number) {
  doc.setFont(tip === "b" ? "InterBold" : tip === "s" ? "InterSemi" : "Inter", "normal");
  doc.setFontSize(boy);
}
function yaz(doc: jsPDF, metin: string | string[], x: number, y: number, o: { tip?: Yazi; boy: number; renk: RGB; hiza?: "left" | "right" | "center"; aralik?: number }) {
  font(doc, o.tip || "r", o.boy);
  doc.setTextColor(...o.renk);
  const s: Record<string, unknown> = {};
  if (o.hiza && o.hiza !== "left") s.align = o.hiza;
  if (o.aralik) s.charSpace = o.aralik;
  doc.text(metin, x, y, s);
}
function bol(doc: jsPDF, metin: string, g: number, tip: Yazi, boy: number): string[] {
  font(doc, tip, boy);
  return doc.splitTextToSize(metin, g) as string[];
}

function ustBant(doc: jsPDF, tam: boolean, belgeNo: string) {
  if (!tam) {
    doc.addImage(UNEX_LOGO_BASE64, "PNG", KENAR, 5, 12, 12);
    yaz(doc, "Sipariş Listesi", KENAR + 16, 13, { tip: "b", boy: 11, renk: LACIVERT });
    yaz(doc, `${belgeNo} · devam`, SAYFA_G - KENAR, 13, { tip: "s", boy: 8.5, renk: SOLUK, hiza: "right" });
    doc.setFillColor(...SEFTALI);
    doc.rect(0, 21, SAYFA_G, 1.4, "F");
    return;
  }
  doc.addImage(UNEX_LOGO_BASE64, "PNG", KENAR + 1, 7, 28, 28);
  const sag = SAYFA_G - KENAR;
  let ky = 11.4;
  for (const s of bol(doc, FORM_SIRKET.unvan, 66, "b", 7.4)) { yaz(doc, s, sag, ky, { tip: "b", boy: 7.4, renk: LACIVERT, hiza: "right" }); ky += 3.5; }
  ky += 0.6;
  for (const s of [FORM_SIRKET.adres1, FORM_SIRKET.adres2, `T ${FORM_SIRKET.tel}  ·  F ${FORM_SIRKET.faks}`, `${FORM_SIRKET.eposta}  ·  ${FORM_SIRKET.web}`, FORM_SIRKET.vergi]) {
    yaz(doc, s, sag, ky, { boy: 6.7, renk: SOLUK, hiza: "right" }); ky += 3.45;
  }
  const x = KENAR + 34;
  yaz(doc, "UNEX GIDA", x, 15, { tip: "s", boy: 7.6, renk: SEFTALI, aralik: 1.1 });
  yaz(doc, "Sipariş Listesi", x, 23.8, { tip: "b", boy: 17, renk: LACIVERT });
  yaz(doc, "Satın Alma", x, 30.4, { boy: 9.6, renk: SOLUK });
  doc.setFillColor(...SEFTALI);
  doc.rect(0, 42, SAYFA_G, 2, "F");
}

function bilgiSeridi(doc: jsPDF, y: number, hucreler: { e: string; d: string }[]): number {
  const h = 12.5;
  doc.setFillColor(...LACIVERT_KOYU);
  doc.roundedRect(KENAR, y, ICERIK_G, h, 2, 2, "F");
  const g = ICERIK_G / hucreler.length;
  hucreler.forEach((c, i) => {
    const x = KENAR + 5 + i * g;
    yaz(doc, c.e, x, y + 4.9, { tip: "s", boy: 6.2, renk: [174, 180, 204], aralik: 0.5 });
    yaz(doc, c.d, x, y + 9.4, { tip: "b", boy: 9, renk: BEYAZ });
  });
  return y + h;
}

function tabloBasligi(doc: jsPDF, y: number): number {
  doc.setFillColor(...LACIVERT);
  doc.rect(KENAR, y, ICERIK_G, 7.5, "F");
  const ty = y + 4.9;
  let x = KENAR;
  yaz(doc, "#", x + S_NO - 2, ty, { tip: "s", boy: 7.4, renk: BEYAZ, hiza: "right" }); x += S_NO;
  yaz(doc, "KOD", x + 2, ty, { tip: "s", boy: 7.4, renk: BEYAZ, aralik: 0.4 }); x += S_KOD;
  yaz(doc, "ÜRÜN", x + 2, ty, { tip: "s", boy: 7.4, renk: BEYAZ, aralik: 0.4 }); x += S_URUN;
  yaz(doc, "AÇIKLAMA", x + 2, ty, { tip: "s", boy: 7.4, renk: BEYAZ, aralik: 0.4 }); x += S_ACK;
  yaz(doc, "MİKTAR", x + S_MIKTAR - 2, ty, { tip: "s", boy: 7.4, renk: BEYAZ, hiza: "right", aralik: 0.2 }); x += S_MIKTAR;
  yaz(doc, "BİRİM", x + 2, ty, { tip: "s", boy: 7.4, renk: BEYAZ, aralik: 0.2 }); x += S_BIRIM;
  yaz(doc, "BİRİM FİYAT", x + S_BFIYAT - 2, ty, { tip: "s", boy: 7.4, renk: BEYAZ, hiza: "right", aralik: 0.2 }); x += S_BFIYAT;
  yaz(doc, "TUTAR", x + S_TUTAR - 2, ty, { tip: "s", boy: 7.4, renk: BEYAZ, hiza: "right", aralik: 0.2 });
  return y + 7.5;
}

function filigran(doc: jsPDF) {
  const D = doc as unknown as { GState: new (o: { opacity: number }) => unknown; setGState: (g: unknown) => void };
  D.setGState(new D.GState({ opacity: 0.07 }));
  font(doc, "b", 72);
  doc.setTextColor(...LACIVERT);
  doc.text("ÖNİZLEME", SAYFA_G / 2, SAYFA_Y / 2 + 10, { align: "center", angle: 35 });
  D.setGState(new D.GState({ opacity: 1 }));
}

export type TedarikciPdfSecenek = {
  /** Toplu liste no (TSA-2026-0004) ya da "Ön onay" */
  belgeNo: string;
  tarih?: Date;
  onizleme: boolean;
  not?: string;
  /** 01.12.2026: tedarikci indirimi (TL); 0 / yok = indirim satiri basilmaz */
  indirim?: number;
};

export function tedarikciPdfOlustur(liste: TedarikciListesi, o: TedarikciPdfSecenek): jsPDF {
  const doc = belge();
  const tarih = o.tarih || new Date();
  const gun = tarih.toLocaleDateString("tr-TR", { timeZone: "Europe/Istanbul", day: "2-digit", month: "2-digit", year: "numeric" });
  ustBant(doc, true, o.belgeNo);
  let y = bilgiSeridi(doc, 52, [
    { e: "TEDARİKÇİ", d: liste.tedarikci },
    { e: "SİPARİŞ TARİHİ", d: gun },
    { e: "LİSTE NO", d: o.belgeNo },
    { e: "KALEM", d: String(liste.satirlar.length) },
  ]) + 7;
  const giris = bol(doc, `Sayın ${liste.tedarikci} yetkilisi, aşağıdaki ürünlerin tedarikini rica ederiz. Teslimat adresi: ${FORM_SIRKET.adres1}, ${FORM_SIRKET.adres2}.${o.not ? ` ${o.not}` : ""}`, ICERIK_G, "r", 8.6);
  yaz(doc, giris, KENAR, y, { boy: 8.6, renk: MUREKKEP });
  y += giris.length * 4.1 + 4;
  y = tabloBasligi(doc, y);

  liste.satirlar.forEach((s, i) => {
    const urun = bol(doc, s.urun, S_URUN - 4, "s", 8.6);
    const tAd = s.tedarikciUrunAdi ? bol(doc, s.tedarikciUrunAdi, S_URUN - 4, "r", 7.2) : [];
    const ack = s.aciklama ? bol(doc, s.aciklama, S_ACK - 4, "r", 7.8) : [];
    const h = Math.max(urun.length + tAd.length * 0.85, ack.length, 1) * 3.9 + 3.4;
    if (y + h > ALT_SINIR) {
      doc.addPage();
      ustBant(doc, false, o.belgeNo);
      y = tabloBasligi(doc, 28);
    }
    if (i % 2 === 1) { doc.setFillColor(...ZEBRA); doc.rect(KENAR, y, ICERIK_G, h, "F"); }
    doc.setDrawColor(...CIZGI); doc.setLineWidth(0.2); doc.line(KENAR, y + h, KENAR + ICERIK_G, y + h);
    const ty = y + 5;
    let x = KENAR;
    yaz(doc, String(i + 1), x + S_NO - 2, ty, { boy: 7.8, renk: SOLUK, hiza: "right" }); x += S_NO;
    if (s.kod) yaz(doc, s.kod, x + 2, ty, { tip: "b", boy: 8.2, renk: LACIVERT }); x += S_KOD;
    yaz(doc, urun, x + 2, ty, { tip: "s", boy: 8.6, renk: MUREKKEP });
    if (tAd.length) yaz(doc, tAd, x + 2, ty + urun.length * 3.9, { boy: 7.2, renk: SOLUK });
    x += S_URUN;
    if (ack.length) yaz(doc, ack, x + 2, ty, { boy: 7.8, renk: SOLUK }); x += S_ACK;
    yaz(doc, miktarYaz(s.miktar), x + S_MIKTAR - 2, ty, { tip: "b", boy: 9, renk: LACIVERT, hiza: "right" }); x += S_MIKTAR;
    yaz(doc, BIRIMLER[s.birim] ?? s.birim, x + 2, ty, { boy: 8.4, renk: MUREKKEP }); x += S_BIRIM;
    const fiyatli = s.tutar !== null && s.tutar !== undefined && s.birimFiyat !== null && s.birimFiyat !== undefined;
    yaz(doc, fiyatli ? tl(s.birimFiyat as number) : "—", x + S_BFIYAT - 2, ty, { boy: 8, renk: fiyatli ? MUREKKEP : SOLUK, hiza: "right" }); x += S_BFIYAT;
    yaz(doc, fiyatli ? tl(s.tutar as number) : "—", x + S_TUTAR - 2, ty, { tip: fiyatli ? "b" : "r", boy: 8.2, renk: fiyatli ? LACIVERT : SOLUK, hiza: "right" });
    y += h;
  });

  // 01.12.2026: tutar ozeti (genel toplam / indirim / indirimli toplam); fiyatli satir yoksa basilmaz
  const fiyatliSatirlar = liste.satirlar.filter((s) => s.tutar !== null && s.tutar !== undefined);
  if (fiyatliSatirlar.length) {
    const ozet = tutarOzeti({
      toplam: Math.round(fiyatliSatirlar.reduce((a, s) => a + (s.tutar as number), 0) * 100) / 100,
      hesaplanan: fiyatliSatirlar.length, eksik: liste.satirlar.length - fiyatliSatirlar.length,
    }, o.indirim || 0);
    const satirlar: { e: string; d: string; vurgu?: boolean; yesil?: boolean }[] = [{ e: "Genel toplam (KDV dahil)", d: tl(ozet.brut) }];
    if (ozet.indirim > 0) {
      satirlar.push({ e: "İndirim", d: `− ${tl(ozet.indirim)}`, yesil: true });
      satirlar.push({ e: "İndirimli toplam", d: tl(ozet.net), vurgu: true });
    }
    const notlar = [
      "Fiyatlar tedarikçi sitesindeki liste fiyatıdır (KDV dahil).",
      ...(ozet.eksik ? [`${ozet.eksik} satırın fiyatı yok; toplama dahil değildir.`] : []),
    ];
    const kutuG = 82, satirH = 6.4;
    const kutuH = satirlar.length * satirH + 2;
    const gerek = kutuH + notlar.length * 3.8 + 8;
    if (y + gerek > ALT_SINIR) { doc.addPage(); ustBant(doc, false, o.belgeNo); y = 30; }
    y += 4;
    const kx = KENAR + ICERIK_G - kutuG;
    doc.setDrawColor(...CIZGI); doc.setLineWidth(0.3);
    doc.roundedRect(kx, y, kutuG, kutuH, 1.5, 1.5, "S");
    let sy = y + 1;
    for (const r of satirlar) {
      if (r.vurgu) { doc.setFillColor(...ZEBRA); doc.rect(kx + 0.3, sy, kutuG - 0.6, satirH, "F"); doc.setDrawColor(...CIZGI); doc.line(kx, sy, kx + kutuG, sy); }
      yaz(doc, r.e, kx + 4, sy + 4.3, { tip: r.vurgu ? "b" : "r", boy: 8.4, renk: r.vurgu ? MUREKKEP : SOLUK });
      yaz(doc, r.d, kx + kutuG - 4, sy + 4.3, { tip: "b", boy: r.vurgu ? 9.6 : 8.6, renk: r.yesil ? [23, 112, 74] : r.vurgu ? LACIVERT : MUREKKEP, hiza: "right" });
      sy += satirH;
    }
    let ny = y + kutuH + 4.2;
    for (const n of notlar) { yaz(doc, n, KENAR + ICERIK_G, ny, { boy: 6.8, renk: SOLUK, hiza: "right" }); ny += 3.6; }
    y = ny;
  }

  const toplam = doc.getNumberOfPages();
  for (let p = 1; p <= toplam; p++) {
    doc.setPage(p);
    doc.setDrawColor(...CIZGI); doc.setLineWidth(0.3); doc.line(KENAR, 279, SAYFA_G - KENAR, 279);
    yaz(doc, `${FORM_SIRKET.unvan} · ${FORM_SIRKET.eposta} · ${FORM_SIRKET.tel}`, KENAR, 284, { boy: 6.6, renk: SOLUK });
    yaz(doc, `Sayfa ${p} / ${toplam}`, SAYFA_G - KENAR, 284, { boy: 6.6, renk: SOLUK, hiza: "right" });
    if (o.onizleme) filigran(doc);
  }
  return doc;
}

export function indirTedarikciPdf(liste: TedarikciListesi, o: TedarikciPdfSecenek): void {
  const ad = tedarikciDosyaAdi(liste.tedarikci, o.tarih);
  tedarikciPdfOlustur(liste, o).save(o.onizleme ? ad.replace(/\.pdf$/, "_ONIZLEME.pdf") : ad);
}
