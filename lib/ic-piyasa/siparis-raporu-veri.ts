/**
 * Sipariş Raporu (/ic-piyasa/rapor) VERI ERISIMI (03.12.2026; CLAUDE.md "Veri erisimi": sorgu arayuzde yazilmaz).
 * Okunan alanlar ve birlestirme edge ic-siparis-rapor ile ORTAK (_shared/ic-siparis-raporu.ts) -> ekran = mail.
 * Alis tablosu yalniz `ic_alis` yetkisinde okunur (RLS de ayni kurali uygular).
 */
import { supabase } from "@/lib/supabase";
import {
  RAPOR_ALIS_ALANLARI, RAPOR_IS_EMRI_ALANLARI, raporGirdileri,
  type HamAlis, type HamIsEmri, type HamSevk, type HamTeslim, type RaporAlisGirdi, type RaporSatisGirdi,
} from "./siparis-raporu";

export async function siparisRaporuOku(companyId: string, alisYetki: boolean): Promise<
  { tamam: true; satis: RaporSatisGirdi[]; alis: RaporAlisGirdi[]; alisOkunamadi: boolean } | { tamam: false; hata: string }
> {
  const eRes = await supabase.from("ic_is_emirleri").select(RAPOR_IS_EMRI_ALANLARI)
    .eq("company_id", companyId).neq("durum", "iptal").order("olusturma").limit(1000);
  if (eRes.error) return { tamam: false, hata: eRes.error.message };
  const emirler = (eRes.data || []) as unknown as HamIsEmri[];
  let sevkler: HamSevk[] = [];
  if (emirler.length) {
    const sRes = await supabase.from("ic_sevkler").select("id, is_emri_id, net_kg").eq("company_id", companyId).in("is_emri_id", emirler.map((e) => e.id));
    if (sRes.error) return { tamam: false, hata: sRes.error.message };
    sevkler = (sRes.data || []) as HamSevk[];
  }
  let alislar: HamAlis[] | null = null;
  let teslimler: HamTeslim[] | null = null;
  let alisOkunamadi = false;
  if (alisYetki) {
    const aRes = await supabase.from("ic_alis_siparisleri").select(RAPOR_ALIS_ALANLARI)
      .eq("company_id", companyId).neq("durum", "iptal").order("siparis_tarihi").limit(1000);
    if (aRes.error) alisOkunamadi = true;
    else {
      alislar = (aRes.data || []) as unknown as HamAlis[];
      if (alislar.length) {
        const tRes = await supabase.from("ic_alis_teslimler").select("alis_id, net_kg, gecmis, sevk_id").eq("company_id", companyId).in("alis_id", alislar.map((a) => a.id));
        if (tRes.error) alisOkunamadi = true;
        teslimler = (tRes.data || []) as HamTeslim[];
      }
    }
  }
  const g = raporGirdileri({ emirler, sevkler, alislar, teslimler });
  return { tamam: true, satis: g.satis, alis: g.alis, alisOkunamadi };
}
