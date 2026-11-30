/**
 * Arsiv betikleri sagligi - gorunum kurallari (30.11.2026). SAF (Node testi: tests/betik-nabiz.test.ts).
 * Kurallar _shared/betik-nabiz.ts'te (mail kontroluyle AYNI kaynak). Nabzi hic gelmemis betik "kurulum bekliyor":
 * 30.11.2026 betik guncellemesi arsiv projesine yapistirilip kur / navlunKur / etiketKur calistirilana kadar.
 */
import { BETIK_SIRASI, BETIKLER, nabizDurumu, type BetikAdi, type Nabiz, type NabizDurumu } from "@/supabase/functions/_shared/betik-nabiz";

export type BetikSatiri = {
  betik: BetikAdi;
  ad: string;
  etki: string;
  nabiz: Nabiz | null;
  /** null = nabiz hic gelmedi (kurulum bekliyor) */
  durum: NabizDurumu | null;
  seviye: "iyi" | "uyari" | "kritik" | "kurulum";
};

export function betikSatirlari(nabizlar: Nabiz[], simdi: number): BetikSatiri[] {
  return BETIK_SIRASI.map((betik) => {
    const n = nabizlar.find((x) => x.betik === betik) || null;
    const durum = n ? nabizDurumu(n, simdi) : null;
    return { betik, ad: BETIKLER[betik].ad, etki: BETIKLER[betik].etki, nabiz: n, durum, seviye: durum ? durum.seviye : "kurulum" };
  });
}

/** Ana Panel seridi: sorunlu betikler (iyi olanlar gizli). Hepsi iyiyse bos. */
export function sorunluBetikler(satirlar: BetikSatiri[]): BetikSatiri[] {
  return satirlar.filter((s) => s.seviye !== "iyi");
}

export const SEVIYE_TONU: Record<BetikSatiri["seviye"], { renk: string; zemin: string; kenar: string; etiket: string }> = {
  iyi: { renk: "#6EE7B7", zemin: "rgba(16,185,129,0.12)", kenar: "rgba(16,185,129,0.35)", etiket: "Çalışıyor" },
  uyari: { renk: "#FCD34D", zemin: "rgba(245,158,11,0.12)", kenar: "rgba(245,158,11,0.35)", etiket: "Dikkat" },
  kritik: { renk: "#FCA5A5", zemin: "rgba(239,68,68,0.12)", kenar: "rgba(239,68,68,0.4)", etiket: "Çalışmıyor" },
  kurulum: { renk: "#CBD5E1", zemin: "rgba(148,163,184,0.12)", kenar: "rgba(148,163,184,0.35)", etiket: "Kurulum bekliyor" },
};

/** "30.11 09:42" (Istanbul) */
export function saatYaz(iso: string | null | undefined): string {
  if (!iso) return "—";
  const p = new Intl.DateTimeFormat("tr-TR", { timeZone: "Europe/Istanbul", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }).formatToParts(new Date(iso));
  const g = (t: string) => p.find((x) => x.type === t)?.value || "";
  return `${g("day")}.${g("month")} ${g("hour")}:${g("minute")}`;
}
