/**
 * Urun kalemlerindeki miktar / fiyat degerlerini guvenli sayiya cevirir
 * (duzeltme: 03.10.2026).
 *
 * Kok neden: Kalemler hem "252.45" hem de elle girilmis "252,45" bicimiyle
 * kayitli olabiliyor. parseFloat("252,45") === 252 - virgulden sonrasi
 * sessizce kayboluyordu (UNEXESF201125 siparisinde "Kalan 3,35 MTS" bundan
 * cikti; dogrusu 2,90). Kural:
 *   - sayi tipindeyse oldugu gibi
 *   - sadece virgul varsa ("252,45")        -> virgul ondalik ayirici
 *   - hem nokta hem virgul varsa ("1.250,5") -> nokta binlik, virgul ondalik
 *   - sadece nokta varsa ("252.45")          -> eski davranisla AYNI (parseFloat)
 * Okunamayan / bos deger 0 doner.
 */
export function sayiOku(deger: unknown): number {
  if (typeof deger === "number") return Number.isFinite(deger) ? deger : 0;
  if (deger === null || deger === undefined) return 0;
  let s = String(deger).trim().replace(/\s+/g, "");
  if (!s) return 0;
  if (s.includes(",")) {
    s = s.includes(".") ? s.replace(/\./g, "").replace(",", ".") : s.replace(",", ".");
  }
  const n = parseFloat(s);
  return Number.isFinite(n) ? n : 0;
}

/** Bir urun kaleminin MTS miktari (yeni "miktar_mts" ya da eski "quantity" alani). */
export function kalemMiktari(u: { miktar_mts?: unknown; quantity?: unknown } | null | undefined): number {
  if (!u) return 0;
  return sayiOku(u.miktar_mts || u.quantity || 0);
}

/**
 * 02.12.2026 PARA TUTARI (kullanici: "tutari . veya , formatiyla girdigimizde avans yanlis geliyordu"). sayiOku "22.370"i
 * 22,37 okur (eski davranis; MT gibi alanlarda korunur). Tutar alanlarinda Turk yazimi da gecerlidir:
 *   "22.370" / "1.250.000" (noktadan sonra TAM 3 hane, tekrarli) -> binlik ayirici: 22370 / 1250000
 *   "22.370,50" / "22370,5"  -> virgul ondalik       "22370.50" / "22370.5" -> nokta ondalik
 *   "22,370.50" (Ingiliz binlik) -> 22370.5
 * Bos -> null; sayi olmayan / eksi -> NaN (cagiran "gecersiz" der).
 */
export function tutarOku(deger: unknown): number | null {
  if (deger === null || deger === undefined) return null;
  if (typeof deger === "number") return Number.isFinite(deger) && deger >= 0 ? deger : NaN;
  let s = String(deger).trim().replace(/[\s ]+/g, "").replace(/^(USD|EUR|TRY|TL|\$|€|₺)|(USD|EUR|TRY|TL|\$|€|₺)$/gi, "");
  if (!s) return null;
  if (!/^\d[\d.,]*$/.test(s)) return NaN;
  const nokta = s.indexOf("."), virgul = s.indexOf(",");
  if (nokta >= 0 && virgul >= 0) {
    // son gelen ondalik ayiricidir
    s = s.lastIndexOf(",") > s.lastIndexOf(".") ? s.replace(/\./g, "").replace(",", ".") : s.replace(/,/g, "");
  } else if (virgul >= 0) {
    s = /^\d{1,3}(,\d{3}){2,}$/.test(s) ? s.replace(/,/g, "") : s.replace(",", ".");
  } else if (nokta >= 0 && /^\d{1,3}(\.\d{3})+$/.test(s)) {
    s = s.replace(/\./g, "");
  }
  if (!/^\d+(\.\d+)?$/.test(s)) return NaN;
  return Number(s);
}
