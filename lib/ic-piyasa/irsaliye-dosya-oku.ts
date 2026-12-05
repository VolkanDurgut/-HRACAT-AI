/**
 * Irsaliye dosyasini oku (05.12.2026) - TARAYICIDA.
 * Kullanici: "Suleyman beyin kantar panelinden irsaliye yukleyebilmesi icin cozum uretmemiz gerekiyor.
 * Irsaliyeler logodan goruntu olarak indiriyorlar."
 *
 * Akis:
 *  1) PDF metinliyse (eski Logo / Print to PDF): mevcut ucretsiz okuyucu (irsaliye-oku.ts), degisiklik yok.
 *  2) PDF metinsizse (Logo GoWings: tek resim) ya da dosya PNG / JPG ise: resim -> gri -> tablo cizgileri
 *     silinir -> 3 kat buyutulur -> Tesseract OCR (tarayicida, ucretsiz, sunucuya / yapay zekaya gitmez;
 *     cuval OCR'i ile ayni motor) -> irsaliye-ocr-ayristir.ts.
 *  3) Depo yalniz PDF kabul eder: PNG / JPG tek sayfalik PDF'e cevrilip yuklenir (gorunum ayni).
 * Goruntuden okunan degerler kesin degildir: ekran bunlari DUZENLENEBILIR alanlara doldurur, kantarci
 * irsaliyeyle karsilastirip onaylar. ETTN goruntuden alinmaz (irsaliye-ocr-ayristir.ts).
 */
import { irsaliyeMetniniAyristir, irsaliyePdfMetni, type IrsaliyeOkuma } from "./irsaliye-oku";
import { irsaliyeOcrMetniniAyristir } from "./irsaliye-ocr-ayristir";
import { cizgileriSil, griyeCevir, metinAnlamliMi, pdfGorseliCikar } from "./irsaliye-gorsel";

/** input accept */
export const IRSALIYE_DOSYA_KABUL = "application/pdf,.pdf,image/png,image/jpeg,.png,.jpg,.jpeg";
export const IRSALIYE_AZAMI_BAYT = 10 * 1024 * 1024;

export type IrsaliyeDosyaTuru = "pdf" | "png" | "jpeg";
export function irsaliyeDosyaTuru(f: { name: string; type: string }): IrsaliyeDosyaTuru | null {
  const ad = f.name.toLowerCase();
  if (f.type === "application/pdf" || ad.endsWith(".pdf")) return "pdf";
  if (f.type === "image/png" || ad.endsWith(".png")) return "png";
  if (f.type === "image/jpeg" || /\.jpe?g$/.test(ad)) return "jpeg";
  return null;
}

export type IrsaliyeDosyaSonucu = {
  okuma: IrsaliyeOkuma;
  /** metin: PDF metninden (kesin) · goruntu: OCR (kontrol edilmeli) · okunamadi: hicbir alan yok */
  kaynak: "metin" | "goruntu" | "okunamadi";
  /** Depoya yuklenecek PDF (resim secildiyse PDF'e cevrilmis hali) */
  yuklenecek: File;
};

const BOS: IrsaliyeOkuma = { irsaliyeNo: null, tarih: null, ettn: null, plaka: null, dorsePlaka: null, soforAd: null, aliciVkn: null, aliciUnvan: null, kalemler: [], netKg: null, urun: null };

function tuval(en: number, boy: number) {
  const t = document.createElement("canvas");
  t.width = en; t.height = boy;
  const c = t.getContext("2d", { willReadFrequently: true });
  if (!c) throw new Error("Görsel işlenemedi.");
  return { t, c };
}

/** Bitmap -> gri piksel (cok buyuk fotograf 3000 px'e indirilir). */
async function bitmapGri(kaynak: Blob): Promise<{ gri: Uint8Array; genislik: number; yukseklik: number }> {
  const bmp = await createImageBitmap(kaynak);
  try {
    const oran = Math.min(1, 3000 / Math.max(bmp.width, bmp.height));
    const en = Math.max(1, Math.round(bmp.width * oran)), boy = Math.max(1, Math.round(bmp.height * oran));
    const { c } = tuval(en, boy);
    c.fillStyle = "#FFFFFF"; c.fillRect(0, 0, en, boy);
    c.drawImage(bmp, 0, 0, en, boy);
    return { gri: griyeCevir(c.getImageData(0, 0, en, boy).data, en, boy, 4), genislik: en, yukseklik: boy };
  } finally { bmp.close?.(); }
}

/** Cizgisi silinmis gri goruntu -> OCR icin buyutulmus PNG (genislik ~2600 px; denemelerde en iyi sonuc). */
async function ocrGirdisi(gri: Uint8Array, genislik: number, yukseklik: number): Promise<Blob> {
  const temiz = cizgileriSil(gri, genislik, yukseklik);
  const kaynak = tuval(genislik, yukseklik);
  const v = kaynak.c.createImageData(genislik, yukseklik);
  for (let i = 0, j = 0; i < temiz.length; i++, j += 4) { v.data[j] = v.data[j + 1] = v.data[j + 2] = temiz[i]; v.data[j + 3] = 255; }
  kaynak.c.putImageData(v, 0, 0);
  const olcek = Math.min(3, Math.max(1, 2600 / genislik));
  const en = Math.round(genislik * olcek), boy = Math.round(yukseklik * olcek);
  const hedef = tuval(en, boy);
  hedef.c.imageSmoothingEnabled = true;
  hedef.c.imageSmoothingQuality = "high";
  hedef.c.drawImage(kaynak.t, 0, 0, en, boy);
  return await new Promise<Blob>((ok, hata) => hedef.t.toBlob((b) => (b ? ok(b) : hata(new Error("Görsel işlenemedi."))), "image/png"));
}

async function ocrMetni(girdi: Blob, ilerleme?: (m: string) => void): Promise<string> {
  // Tarayici paketi (dist): sunucu derlemesine Node isci kodu girmez (lib/cuval-ocr.ts ile ayni)
  const Tesseract = (await import(/* webpackChunkName: "tesseract" */ "tesseract.js/dist/tesseract.esm.min.js")).default;
  ilerleme?.("OCR hazırlanıyor… (ilk kullanımda birkaç saniye sürer)");
  const isci = await Tesseract.createWorker("eng");
  try {
    // Otomatik sayfa yerlesimi ("3" = PSM.AUTO): tek blok (6) modunda plakalar daha bozuk okundu (denendi).
    // PSM enum'una DEGERLE erisilmez (ambient enum + isolatedModules derleme riski); yalniz tip donusumu.
    await isci.setParameters({ tessedit_pageseg_mode: "3" } as unknown as Parameters<typeof isci.setParameters>[0]);
    ilerleme?.("İrsaliye görüntüsü okunuyor…");
    const { data } = await isci.recognize(girdi);
    return data.text || "";
  } finally {
    await isci.terminate();
  }
}

/** PNG / JPG -> tek sayfalik PDF (depo yalniz PDF kabul ediyor). */
export async function gorseliPdfYap(f: File, tur: "png" | "jpeg"): Promise<File> {
  const { PDFDocument } = await import("pdf-lib");
  const doc = await PDFDocument.create();
  const baytlar = new Uint8Array(await f.arrayBuffer());
  const resim = tur === "png" ? await doc.embedPng(baytlar) : await doc.embedJpg(baytlar);
  const en = 595.28; // A4 genisligi (pt); oran korunur
  const boy = Math.round((en * resim.height) / resim.width * 100) / 100;
  doc.addPage([en, boy]).drawImage(resim, { x: 0, y: 0, width: en, height: boy });
  const pdf = await doc.save();
  const ad = f.name.replace(/\.(png|jpe?g)$/i, "") + ".pdf";
  return new File([pdf as BlobPart], ad, { type: "application/pdf" });
}

function anlamli(o: IrsaliyeOkuma): boolean {
  return !!(o.irsaliyeNo || o.plaka || o.netKg || o.tarih);
}

export async function irsaliyeDosyasiniOku(f: File, ilerleme?: (m: string) => void): Promise<IrsaliyeDosyaSonucu> {
  const tur = irsaliyeDosyaTuru(f);
  if (!tur) throw new Error("Lütfen irsaliyenin PDF, PNG ya da JPG dosyasını seçin.");

  if (tur === "pdf") {
    let metin = "";
    try { metin = await irsaliyePdfMetni(f); } catch (e) { console.error("İrsaliye metni okunamadı:", e); }
    if (metinAnlamliMi(metin)) return { okuma: irsaliyeMetniniAyristir(metin), kaynak: "metin", yuklenecek: f };
    ilerleme?.("PDF görüntü; resim çıkarılıyor…");
    let gorsel: Awaited<ReturnType<typeof pdfGorseliCikar>> = null;
    try { gorsel = await pdfGorseliCikar(new Uint8Array(await f.arrayBuffer())); } catch (e) { console.error("PDF resmi çıkarılamadı:", e); }
    if (!gorsel) return { okuma: BOS, kaynak: "okunamadi", yuklenecek: f };
    const g = gorsel.tur === "ham"
      ? { gri: griyeCevir(gorsel.veri, gorsel.genislik, gorsel.yukseklik, gorsel.kanal), genislik: gorsel.genislik, yukseklik: gorsel.yukseklik }
      : await bitmapGri(new Blob([gorsel.veri as BlobPart], { type: "image/jpeg" }));
    const okuma = irsaliyeOcrMetniniAyristir(await ocrMetni(await ocrGirdisi(g.gri, g.genislik, g.yukseklik), ilerleme));
    return { okuma, kaynak: anlamli(okuma) ? "goruntu" : "okunamadi", yuklenecek: f };
  }

  ilerleme?.("Görsel PDF'e çevriliyor…");
  const yuklenecek = await gorseliPdfYap(f, tur);
  const g = await bitmapGri(f);
  const okuma = irsaliyeOcrMetniniAyristir(await ocrMetni(await ocrGirdisi(g.gri, g.genislik, g.yukseklik), ilerleme));
  return { okuma, kaynak: anlamli(okuma) ? "goruntu" : "okunamadi", yuklenecek };
}
