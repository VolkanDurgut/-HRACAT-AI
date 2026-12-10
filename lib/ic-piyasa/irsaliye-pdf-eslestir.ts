/**
 * Irsaliye PDF'i <-> PDF'siz kayit eslestirmesi (10.12.2026). Alis teslimleri ve satis sevkleri icin ortak, saf
 * (arayuzsuz) kurallar; testleri tests/irsaliye-pdf-eslestir.test.ts.
 *  - Numara once dosya adindan okunur (ABC2026000000123, "11-DEPO-ABC...", "BANDIRMALI-KEPEK-IRS...", "IRS...-1.pdf").
 *  - Yalniz PDF'i OLMAYAN kayitla eslesir; PDF'i olan kayit icin "zaten var" denir.
 *  - Ayni kayda iki dosya: yalniz ilki eslesir.
 */
export const IRSALIYE_NO_DESENI = /\b([A-Z]{3}\d{13})\b/;

/** Dosya adindan irsaliye numarasi (buyuk harf); bulunamazsa null */
export function dosyaAdindanIrsaliyeNo(ad: string): string | null {
  return ad.toUpperCase().normalize("NFC").match(IRSALIYE_NO_DESENI)?.[1] || null;
}

export type PdfKaydi = { id: string; irsaliye_no: string | null; irsaliye_dosya_yolu: string | null };
export type PdfEslesme<T extends PdfKaydi> = { no: string | null; kayit: T | null; mesaj?: string };

/** Her dosya numarasi icin eslesen PDF'siz kayit (sirayla; ayni kayda ikinci dosya eslesmez) */
export function pdfleriEslestir<T extends PdfKaydi>(numaralar: (string | null)[], kayitlar: T[]): PdfEslesme<T>[] {
  const norm = (s: string | null) => (s || "").toUpperCase().replace(/\s/g, "");
  const gorulen = new Set<string>();
  return numaralar.map((no) => {
    if (!no) return { no, kayit: null, mesaj: "İrsaliye numarası bulunamadı" };
    const n = norm(no);
    const kayit = kayitlar.find((k) => !k.irsaliye_dosya_yolu && norm(k.irsaliye_no) === n) || null;
    if (!kayit) {
      const zatenVar = kayitlar.some((k) => k.irsaliye_dosya_yolu && norm(k.irsaliye_no) === n);
      return { no, kayit: null, mesaj: zatenVar ? "Bu irsaliyenin PDF'i zaten var" : "Bu iş emrinde PDF'siz böyle bir araç yok" };
    }
    if (gorulen.has(kayit.id)) return { no, kayit: null, mesaj: "Aynı irsaliye iki kez seçildi" };
    gorulen.add(kayit.id);
    return { no, kayit };
  });
}
