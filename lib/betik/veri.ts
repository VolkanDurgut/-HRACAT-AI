/**
 * Arsiv betikleri sagligi - veri erisimi (30.11.2026). SALT OKUMA: betik_nabizlari + betik_hatali_mesajlar
 * (RLS: kendi sirketi). Yazma yalniz edge arsiv-betik (service_role). Migration: 20261130090000_arsiv_betik_nabiz.sql
 */
import { supabase } from "@/lib/supabase";
import type { Nabiz } from "@/supabase/functions/_shared/betik-nabiz";

export type HataliMesaj = {
  id: string;
  kaynak: "navlun" | "pazar";
  mesaj_id: string;
  gonderen: string | null;
  konu: string | null;
  tarih: string | null;
  hata: string | null;
  olusturma: string;
};

export async function betikNabizlariOku(): Promise<Nabiz[]> {
  const { data, error } = await supabase
    .from("betik_nabizlari")
    .select("betik, son_calisma, son_basari, son_durum, son_hata, ardisik_hata, uyari_zamani");
  if (error) throw new Error(error.message);
  return (data || []) as Nabiz[];
}

/** Son 14 gunde kaydedilemeyen mailler (en yeni once, en fazla 50). */
export async function hataliMesajlarOku(kaynak?: "navlun" | "pazar"): Promise<HataliMesaj[]> {
  let q = supabase
    .from("betik_hatali_mesajlar")
    .select("id, kaynak, mesaj_id, gonderen, konu, tarih, hata, olusturma")
    .gte("olusturma", new Date(Date.now() - 14 * 86400000).toISOString())
    .order("olusturma", { ascending: false })
    .limit(50);
  if (kaynak) q = q.eq("kaynak", kaynak);
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  return (data || []) as HataliMesaj[];
}
