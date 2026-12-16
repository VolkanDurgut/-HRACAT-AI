/**
 * Kontrol Merkezi > Sevkiyat Haritasi veri okuma (17.11.2026). Yukleme plani (sevkiyat_plani) satirlari: sistemde
 * ihracat dosyasi acilmamis booking'ler de haritada gorunsun ("Butun limanlar gozukmeli"). Hesap: lib/sevkiyat-aktif.ts.
 * RLS: sevkiyat_plani_oku (proformalar / analiz / navlun sayfa yetkisi). Yetki yoksa bos liste (harita dosyalarla calisir).
 */
import { supabase } from "@/lib/supabase";
import type { PlanHaritaSatiri } from "@/lib/sevkiyat-aktif";
import type { DovizKuru } from "@/lib/analiz-kur";

export async function haritaPlaniOku(): Promise<PlanHaritaSatiri[]> {
  const sonuc: PlanHaritaSatiri[] = [];
  for (let bas = 0; ; bas += 1000) {
    const { data, error } = await supabase
      .from("sevkiyat_plani")
      .select("id,booking_no,varis_limani,liman,etd,konteyner,dosya_id,rezervasyon_id")
      .order("id")
      .range(bas, bas + 999);
    if (error) return sonuc;
    sonuc.push(...((data || []) as PlanHaritaSatiri[]));
    if (!data || data.length < 1000) break;
  }
  return sonuc;
}

/** 16.12.2026: TCMB kurlari (tarih sirali; kur cevrimi lib/analiz-kur.ts). Okunamazsa bos (USD disi dosyalar uyarilir). */
export async function dovizKurlariOku(): Promise<DovizKuru[]> {
  const { data, error } = await supabase.from("doviz_kurlari").select("tarih,eur_usd,try_usd,kaynak").order("tarih");
  if (error || !data) return [];
  return (data as { tarih: string; eur_usd: number | string; try_usd: number | string; kaynak: string }[])
    .map((k) => ({ tarih: k.tarih, eur_usd: Number(k.eur_usd), try_usd: Number(k.try_usd), kaynak: k.kaynak }))
    .filter((k) => k.eur_usd > 0 && k.try_usd > 0);
}
