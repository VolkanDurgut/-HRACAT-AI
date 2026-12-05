/**
 * Onayli kalemi iptal etme (05.12.2026). Kullanici: "Nevresim takimi icin onay gondermistik fakat gerek kalmadi.
 * Iptal butonu olsaydi ... teslim tamamlandi olarak gozukurdu."
 *
 * Veritabani: satin_alma_kalemleri.iptal_zamani / iptal_eden / iptal_nedeni (migration 20261205160000),
 * yazma yalniz public.sa_kalem_iptal. Karar (onaylandi) degismez; iptal edilen kalem teslim BEKLEMEZ.
 * Saf fonksiyonlar (React / Supabase yok) - tests/satin-alma-iptal.test.ts.
 */
import type { SaKalem } from "@/supabase/functions/_shared/satin-alma";

export type IptalAlanlari = { iptal_zamani?: string | null; iptal_eden?: string | null; iptal_nedeni?: string | null };
type Kalem = Pick<SaKalem, "karar" | "alindi"> & IptalAlanlari;

/** Hizli iptal nedenleri (tek tik; istenirse elle yazilir). */
export const IPTAL_NEDENLERI = ["Gerek kalmadı", "Stokta var", "Başka yerden alındı", "Tedarikçide yok"];

export const iptalMi = (k: IptalAlanlari): boolean => !!k.iptal_zamani;

/** Teslim bekleyen: onaylandi + teslim edilmedi + iptal edilmedi. */
export const teslimBekliyor = (k: Kalem): boolean => k.karar === "onaylandi" && !k.alindi && !iptalMi(k);

/** Fisin teslim ozeti: onay (onaylanan kalem), alinan, iptal, kapanan (alinan + iptal), bekleyen. */
export function teslimOzeti(kalemler: Kalem[]) {
  const onaylar = kalemler.filter((k) => k.karar === "onaylandi");
  const alinan = onaylar.filter((k) => k.alindi).length;
  const iptal = onaylar.filter((k) => !k.alindi && iptalMi(k)).length;
  return { onay: onaylar.length, alinan, iptal, kapanan: alinan + iptal, bekleyen: onaylar.length - alinan - iptal };
}

/** Fis durumu: hic onay yoksa "red"; bekleyen kalmadiysa "tamamlandi" (iptaller dahil). */
export function teslimDurumuHesapla(kalemler: Kalem[]): "red" | "bekliyor" | "tamamlandi" {
  const o = teslimOzeti(kalemler);
  if (!o.onay) return "red";
  return o.bekleyen === 0 ? "tamamlandi" : "bekliyor";
}

/** Iptal nedeni: bosluk sadelesir, 2-300 karakter (sunucuyla ayni kural). Gecersizse null. */
export function iptalNedeniDuzelt(metin: string): string | null {
  const t = (metin || "").replace(/\s+/g, " ").trim().slice(0, 300);
  return t.length >= 2 ? t : null;
}
