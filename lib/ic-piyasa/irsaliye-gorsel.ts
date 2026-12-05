/**
 * Irsaliye GORUNTUSU yardimcilari (05.12.2026) - tarayici ve Node'da calisir (DOM / canvas YOK).
 *
 * Logo'nun tarayici surumu (GoWings) e-Irsaliye PDF'ini tek resim olarak uretiyor: sayfada metin yok,
 * FlateDecode sikistirilmis ham RGB resim (858 x 1044, ~140 dpi). Burada:
 *  - pdfGorseliCikar: PDF'in 1. sayfasindaki EN BUYUK resmi cikarir (pdf-lib ile; FlateDecode ham piksel
 *    ya da DCTDecode JPEG). Desteklenmeyen kodlama -> null (kantarci elle yazar).
 *  - griyeCevir, cizgileriSil: OCR oncesi gri ton + tablo cizgilerinin silinmesi (cizgiler Tesseract'i
 *    bozuyor; silinince net kg satiri okunuyor - 16 ornekte denendi).
 */
import type { PDFRawStream as HamAkis } from "pdf-lib";

export type HamGorsel =
  | { tur: "ham"; genislik: number; yukseklik: number; kanal: 1 | 3; veri: Uint8Array }
  | { tur: "jpeg"; veri: Uint8Array };

/** PDF metni anlamli mi (metinli e-Irsaliye) yoksa goruntu mu? */
export function metinAnlamliMi(metin: string | null | undefined): boolean {
  return (metin || "").replace(/\s+/g, "").length >= 40;
}

async function inflate(veri: Uint8Array): Promise<Uint8Array> {
  const akis = new Blob([veri as BlobPart]).stream().pipeThrough(new DecompressionStream("deflate"));
  return new Uint8Array(await new Response(akis).arrayBuffer());
}

/** PDF'in 1. sayfasindaki en buyuk resim (yoksa / desteklenmiyorsa null). */
export async function pdfGorseliCikar(pdfBaytlari: Uint8Array): Promise<HamGorsel | null> {
  const { PDFDocument, PDFName, PDFDict, PDFRawStream, PDFArray, PDFNumber } = await import("pdf-lib");
  const doc = await PDFDocument.load(pdfBaytlari, { ignoreEncryption: true, updateMetadata: false });
  if (doc.getPageCount() < 1) return null;
  const kaynaklar = doc.getPage(0).node.Resources();
  const xo = kaynaklar?.lookupMaybe(PDFName.of("XObject"), PDFDict);
  if (!xo) return null;

  let enIyi: { akis: HamAkis; alan: number } | null = null;
  for (const [, ref] of xo.entries()) {
    const akis = doc.context.lookup(ref);
    if (!(akis instanceof PDFRawStream)) continue;
    const d = akis.dict;
    if (d.get(PDFName.of("Subtype"))?.toString() !== "/Image") continue;
    const g = d.lookupMaybe(PDFName.of("Width"), PDFNumber)?.asNumber() ?? 0;
    const y = d.lookupMaybe(PDFName.of("Height"), PDFNumber)?.asNumber() ?? 0;
    if (g * y > (enIyi?.alan ?? 0)) enIyi = { akis, alan: g * y };
  }
  if (!enIyi) return null;

  const d = enIyi.akis.dict;
  const genislik = d.lookupMaybe(PDFName.of("Width"), PDFNumber)?.asNumber() ?? 0;
  const yukseklik = d.lookupMaybe(PDFName.of("Height"), PDFNumber)?.asNumber() ?? 0;
  const filtreHam = d.lookup(PDFName.of("Filter"));
  const filtreler = filtreHam instanceof PDFArray ? filtreHam.asArray().map((x) => x.toString()) : filtreHam ? [filtreHam.toString()] : [];
  const veri = enIyi.akis.getContents();

  if (filtreler.length === 1 && (filtreler[0] === "/DCTDecode")) return { tur: "jpeg", veri };
  // Yalniz: FlateDecode (ya da filtresiz), 8 bit, DeviceRGB / DeviceGray, ongorucusuz (Predictor yok)
  if (filtreler.length > 1 || (filtreler.length === 1 && filtreler[0] !== "/FlateDecode")) return null;
  if (d.get(PDFName.of("DecodeParms"))) return null;
  if ((d.lookupMaybe(PDFName.of("BitsPerComponent"), PDFNumber)?.asNumber() ?? 8) !== 8) return null;
  const renk = d.get(PDFName.of("ColorSpace"))?.toString();
  const kanal = renk === "/DeviceRGB" ? 3 : renk === "/DeviceGray" ? 1 : null;
  if (!kanal || genislik < 100 || yukseklik < 100) return null;
  const ham = filtreler.length ? await inflate(veri) : veri;
  if (ham.length < genislik * yukseklik * kanal) return null;
  return { tur: "ham", genislik, yukseklik, kanal, veri: ham };
}

/** RGB / RGBA / gri piksel -> gri (0-255), canvas ile ayni agirliklar. */
export function griyeCevir(veri: Uint8Array | Uint8ClampedArray, genislik: number, yukseklik: number, kanal: 1 | 3 | 4): Uint8Array {
  const n = genislik * yukseklik;
  const gri = new Uint8Array(n);
  if (kanal === 1) { gri.set(veri.subarray(0, n)); return gri; }
  for (let i = 0, j = 0; i < n; i++, j += kanal) {
    const a = kanal === 4 ? veri[j + 3] / 255 : 1; // saydam piksel beyaz zemin uzerinde
    const g = veri[j] * 0.299 + veri[j + 1] * 0.587 + veri[j + 2] * 0.114;
    gri[i] = Math.round(g * a + 255 * (1 - a));
  }
  return gri;
}

/**
 * Tablo cizgilerini siler: koyu piksellerden olusan yatay kosu >= yatayEsik ya da dikey kosu >= dikeyEsik
 * ise beyaza boyanir. Harf vuruslari kisa oldugu icin kalir. Esikler 858 px genislige gore; buyuk gorselde
 * oranlanir. Girdi degismez, yeni dizi doner.
 */
export function cizgileriSil(gri: Uint8Array, genislik: number, yukseklik: number, secenek: { yatayEsik?: number; dikeyEsik?: number; koyu?: number } = {}): Uint8Array {
  const oran = Math.max(1, genislik / 858);
  const yatay = Math.round((secenek.yatayEsik ?? 40) * oran);
  const dikey = Math.round((secenek.dikeyEsik ?? 25) * oran);
  const koyu = secenek.koyu ?? 160;
  const cikti = new Uint8Array(gri);
  for (let y = 0; y < yukseklik; y++) {
    const s = y * genislik;
    let x = 0;
    while (x < genislik) {
      if (gri[s + x] < koyu) {
        const b = x;
        while (x < genislik && gri[s + x] < koyu) x++;
        if (x - b >= yatay) cikti.fill(255, s + b, s + x);
      } else x++;
    }
  }
  for (let x = 0; x < genislik; x++) {
    let y = 0;
    while (y < yukseklik) {
      if (gri[y * genislik + x] < koyu) {
        const b = y;
        while (y < yukseklik && gri[y * genislik + x] < koyu) y++;
        if (y - b >= dikey) for (let k = b; k < y; k++) cikti[k * genislik + x] = 255;
      } else y++;
    }
  }
  return cikti;
}
