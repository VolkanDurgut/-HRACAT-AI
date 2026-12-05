import { supabase } from "@/lib/supabase";
import type { Sepet, TedarikciUrunu } from "@/lib/satin-alma/tedarikci-kod";

/**
 * Satin alma veritabani okumalari (21.11.2026). CLAUDE.md: yeni sorgular yalniz burada.
 * Tablolar istemciye SADECE okunur (RLS: "satin_alma" yetkisi); yazmalar edge function ile.
 */
export type TopluSatiri = {
  id: string;
  toplu_no: string;
  test: boolean;
  olusturma: string;
  olusturan_email: string | null;
  onay_maili: "gonderildi" | "hata" | null;
  onay_maili_hata: string | null;
  /** 01.12.2026: tedarikci indirimi {"AVANSAS": 500} (bos = yok) */
  indirimler: Record<string, number> | null;
  /** 01.12.2026 sepet mutabakati (onceden onayli sepet kalemleri + tedarikci teklifi) ve Burak Bey'e not */
  sepet: Sepet | null;
  sunum_notu: string | null;
};

/** Haftalik toplu listeler (son 100). */
export async function topluListeleriOku(companyId: string): Promise<{ veri: TopluSatiri[]; hata: string | null }> {
  const { data, error } = await supabase
    .from("satin_alma_toplu")
    .select("id, toplu_no, test, olusturma, olusturan_email, onay_maili, onay_maili_hata, indirimler, sepet, sunum_notu")
    .eq("company_id", companyId)
    .order("olusturma", { ascending: false })
    .limit(100);
  return { veri: (data || []) as TopluSatiri[], hata: error ? error.message : null };
}

/** 29.11.2026: tedarikci urun kodlari (satin_alma_urunleri, kodu olanlar). Okunamazsa bos (sayfa bozulmaz). */
export async function tedarikciKodlariOku(companyId: string): Promise<TedarikciUrunu[]> {
  const { data, error } = await supabase
    .from("satin_alma_urunleri")
    .select("ad_norm, tedarikci, tedarikci_kodu, tedarikci_urun_adi, tedarikci_url, tedarikci_birim, tedarikci_paket_ici, tedarikci_fiyat, tedarikci_fiyat_tarihi")
    .eq("company_id", companyId)
    .not("tedarikci_kodu", "is", null)
    .limit(2000);
  return error ? [] : ((data || []) as TedarikciUrunu[]);
}

/**
 * 05.12.2026: onayli (teslim edilmemis) kalemi iptal et / iptali geri al. Yetki ve kurallar sunucuda
 * (public.sa_kalem_iptal: satin_alma yetkisi, neden zorunlu, teslim edilmis kalem iptal edilemez).
 * Basariliysa null, degilse hata metni.
 */
export async function kalemIptalEt(kalemId: string, iptal: boolean, neden?: string | null): Promise<string | null> {
  const { error } = await supabase.rpc("sa_kalem_iptal", { p_kalem_id: kalemId, p_iptal: iptal, p_neden: iptal ? neden ?? null : null });
  return error ? error.message || "İptal işlemi yapılamadı." : null;
}
