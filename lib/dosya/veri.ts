/**
 * IHRACAT DOSYASI - veri erisimi (08.12.2026).
 * Ayni proformadan TEK SEFERLIK (siparis takibine bagli olmayan) ACIK dosya: Proforma Yukle ekraninda ikinci dosya
 * acilmadan once uyari (kullanici: Centre Ville UNEXMIK231126 icin 45 sn arayla IHR-2026-0151 + IHR-2026-0152 acilmisti).
 */
import { supabase } from "@/lib/supabase";

export type AcikTekDosya = { id: string; dosya_no: string; mts: number | null };

export async function ayniProformaAcikTekDosyalar(companyId: string, proformaNo: string): Promise<AcikTekDosya[]> {
  const no = (proformaNo || "").trim();
  if (!companyId || !no) return [];
  const { data, error } = await supabase
    .from("ihracat_dosyalari")
    .select("id, dosya_no, miktar, durum, ana_siparis_id")
    .eq("company_id", companyId)
    .eq("proforma_no", no)
    .is("ana_siparis_id", null)
    .limit(20);
  if (error || !data) return []; // uyari yalniz bilgi: okunamazsa akis eskisi gibi
  return (data as { id: string; dosya_no: string | null; miktar: string | number | null; durum: string | null }[])
    .filter((d) => d.dosya_no && (d.durum || "").toLocaleLowerCase("tr-TR").startsWith("a")) // Açık / Acik
    .map((d) => ({ id: d.id, dosya_no: d.dosya_no as string, mts: d.miktar === null || d.miktar === "" ? null : Number(d.miktar) || null }));
}
