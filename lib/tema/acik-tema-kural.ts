/**
 * Acik tema gecis kurali (Faz 2, 05.12.2026) - saf; testler: tests/acik-tema.test.ts.
 * Karar (05.12.2026, Volkan Durgut): gecis suresince acik tema YALNIZ yoneticide (execution@) ve lojistik@ hesabinda;
 * diger roller onay tamamlanana kadar bugunku koyu ekrani gorur. Erisim kontrolu DEGILDIR, yalniz gorunum secer.
 */

/** Pilot kullanicilari (kucuk harf). Onaydan sonra liste kalkar ve acik tema herkese acilir. */
export const ACIK_TEMA_PILOT_EPOSTALARI = ["execution@unex.com.tr", "lojistik@unex.com.tr"] as const;

export type GorunumTercihi = "yeni" | "klasik";

export function acikTemaIzinli(email: string | null | undefined): boolean {
  if (!email) return false;
  return (ACIK_TEMA_PILOT_EPOSTALARI as readonly string[]).includes(email.trim().toLowerCase());
}

/** Izinli kullanici + tercihi "klasik" degil -> yeni (acik, Master-Detail) gorunum. */
export function yeniGorunumMu(izinli: boolean, tercih: GorunumTercihi | null | undefined): boolean {
  return izinli && tercih !== "klasik";
}
