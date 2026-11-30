/**
 * Veritabaninin (jsonb / text) reddettigi karakterleri temizleme (30.11.2026).
 * Olay: arsiv betiginden gelen bir mail paketi 25.11.2026'dan itibaren sunucuda hata verdi; Postgres
 *  - \u0000 (NUL) iceren metni ("\u0000 cannot be converted to text"),
 *  - eslesmemis UTF-16 yarisini (Apps Script metni 1500 karakterde keserken emoji ortadan bolunur)
 * kabul etmez ve TUM paketi reddeder. Bu modul metni kaydetmeden once temizler.
 * Korunanlar: sekme, satir sonu, satir basi (\t \n \r) ve tum gecerli Unicode (Turkce, emoji ciftleri).
 * SAF: Deno ve Node testinde calisir (tests/metin-temizle.test.ts).
 */

// Kontrol karakterleri (\t \n \r haric) + DEL; eslesmemis yuksek / alcak yari
const KONTROL = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;
const YARIM_YUKSEK = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])/g;
const YARIM_ALCAK = /(^|[^\uD800-\uDBFF])[\uDC00-\uDFFF]/g;

export function metinTemizle(s: string): string {
  if (!s) return s;
  return s.replace(KONTROL, "").replace(YARIM_YUKSEK, "").replace(YARIM_ALCAK, "$1");
}

/** Metni en fazla n UTF-16 biriminde keser; bir emoji ciftini ortadan bolmez. Sonra temizler. */
export function guvenliKes(s: unknown, n: number): string {
  if (typeof s !== "string") return "";
  let t = s.length > n ? s.slice(0, n) : s;
  if (t.length && /[\uD800-\uDBFF]/.test(t[t.length - 1])) t = t.slice(0, -1);
  return metinTemizle(t);
}

/** Bir JSON degerindeki TUM metinleri (anahtarlar dahil) temizler; diger degerler aynen kalir. Derinlik sinirli. */
export function derinTemizle<T>(v: T, derinlik = 0): T {
  if (derinlik > 8) return v;
  if (typeof v === "string") return metinTemizle(v) as unknown as T;
  if (Array.isArray(v)) return v.map((x) => derinTemizle(x, derinlik + 1)) as unknown as T;
  if (v && typeof v === "object") {
    const o: Record<string, unknown> = {};
    for (const [k, x] of Object.entries(v as Record<string, unknown>)) o[metinTemizle(k)] = derinTemizle(x, derinlik + 1);
    return o as T;
  }
  return v;
}
