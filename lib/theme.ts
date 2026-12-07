/**
 * TEMA RENKLERI (Faz 0, 04.12.2026).
 *
 * Renkler artik tek merkezden, CSS degiskenlerinden gelir (app/globals.css ":root" blogu, "--ua-*").
 * Sabitlerin adlari ve ekrandaki karsiliklari DEGISMEDI; yalniz deger "rgb(var(--ua-...))" oldu.
 * Boylece ileride acik tema yalniz CSS degiskenlerini degistirerek gelir (Faz 2).
 *
 * Kurallar:
 * - Saydamlik icin `${ACCENT}55` gibi hex ekleme ARTIK CALISMAZ -> alfa(ACCENT, "55") kullanin.
 * - Canvas, PDF, SVG ozniteligi gibi CSS degiskeni okuyamayan yerlerde HAM.<AD> (hex) kullanin.
 */

export const HAM = {
  PAGE_BG: "#0B0F14",
  CARD_BG: "#12161F",
  CARD_BORDER: "#1E2530",
  ROW_HEADER_BG: "#0F131A",
  TEXT_MUTED: "#8B95A5",
  ACCENT: "#10B981",
} as const;

const tok = (ad: string) => `rgb(var(--ua-${ad}))`;

export const PAGE_BG = tok("sayfa");
export const CARD_BG = tok("kart");
export const CARD_BORDER = tok("cizgi");
export const ROW_HEADER_BG = tok("satir-baslik");
export const TEXT_MUTED = tok("soluk");
export const ACCENT = tok("vurgu");

/* Faz 2 (05.12.2026) ek jetonlar. Koyu temada bugunku sabit renklerle ayni; acik tema yalniz
   [data-ua-tema="acik"] alaninda (components/ua/tema-kapsami.tsx). */
export const METIN = tok("metin");
export const VURGU_ACIK = tok("vurgu-acik");
export const BASARI = tok("basari");
export const UYARI = tok("uyari");
export const HATA = tok("hata");
export const BILGI = tok("bilgi");
export const BILGI_2 = tok("bilgi-2");
export const IZ = tok("iz");
export const UST_KATMAN = tok("ust-katman");

/**
 * Tema rengine saydamlik verir. `opaklik`: eski hex ek ("55", "1A") ya da 0-1 arasi sayi.
 * alfa(ACCENT, "55") -> "rgb(var(--ua-vurgu) / 0.3333)" (eski `${ACCENT}55` ile ayni goruntu).
 * Tema sabiti olmayan duz hex renk verilirse eski davranis korunur ("#10B981" + "55").
 */
export function alfa(renk: string, opaklik: string | number): string {
  const a = typeof opaklik === "number" ? opaklik : parseInt(opaklik, 16) / 255;
  const m = /^rgb\(var\((--[a-z0-9-]+)\)\)$/.exec(renk);
  if (m) return `rgb(var(${m[1]}) / ${Number(Math.min(1, Math.max(0, a)).toFixed(4))})`;
  if (/^#[0-9a-fA-F]{6}$/.test(renk)) {
    const ek = typeof opaklik === "number" ? Math.round(Math.min(1, Math.max(0, opaklik)) * 255).toString(16).padStart(2, "0") : opaklik;
    return `${renk}${ek}`;
  }
  return renk;
}
