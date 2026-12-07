/**
 * Konsimento talimati "acente sisteminden verildi" isareti (07.12.2026).
 * Kullanici: "IHR-2026-0140 konsimento talimati OCL sistem uzerinden gecildi." Talimat belgesi yuklenmedigi icin cut-off
 * uyarisi dusmuyordu. Isaret, belge yuklemesi yerine gecer (lib/cutoff-utils.ts talimatCutoffTamamMi, dashboard-akis,
 * gunluk rapor). Migration: 20261207170000_konsimento_harici_talimat.sql. Geri alinabilir.
 */
import { supabase, yazmaHatasi } from "@/lib/supabase";

/** Isaretler (tarih = simdi). Hata varsa Turkce mesaj, yoksa null. */
export async function talimatHariciIsaretle(dosyaId: string, companyId: string, eposta: string | null): Promise<string | null> {
  const { data, error } = await supabase
    .from("ihracat_dosyalari")
    .update({ konsimento_harici_tarihi: new Date().toISOString(), konsimento_harici_isaretleyen: eposta })
    .eq("id", dosyaId)
    .eq("company_id", companyId)
    .select("id");
  return yazmaHatasi(error, data);
}

/** Isareti kaldirir. Hata varsa Turkce mesaj, yoksa null. */
export async function talimatHariciGeriAl(dosyaId: string, companyId: string): Promise<string | null> {
  const { data, error } = await supabase
    .from("ihracat_dosyalari")
    .update({ konsimento_harici_tarihi: null, konsimento_harici_isaretleyen: null })
    .eq("id", dosyaId)
    .eq("company_id", companyId)
    .select("id");
  return yazmaHatasi(error, data);
}
