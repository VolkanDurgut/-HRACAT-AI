/**
 * ARAC ATAMA - veri erisimi (02.12.2026). Tum kurallar veritabaninda (migration 20261202100000 / 20261202110000);
 * burada yalniz RPC cagrilari. Sayfa: app/arac-atama/page.tsx.
 */
import { supabase } from "@/lib/supabase";
import { ekipmanCagir } from "@/lib/arac-atama/genel-api";

export type RpcSonucu<T = unknown> = { ok: true; veri: T } | { ok: false; hata: string };

const hataMetni = (e: unknown) => (e && typeof e === "object" && "message" in e ? String((e as { message: string }).message) : "İşlem yapılamadı.");

async function cagir<T>(ad: string, args: Record<string, unknown>): Promise<RpcSonucu<T>> {
  const { data, error } = await supabase.rpc(ad, args);
  return error ? { ok: false, hata: hataMetni(error) } : { ok: true, veri: data as T };
}

export const aracAtamaVeri = <T>(tarih: string) => cagir<T>("arac_atama_veri", { p_tarih: tarih });
export const aracAta = (tarih: string, booking: string, kapasite: 1 | 2) => cagir("arac_atama_ekle", { p_tarih: tarih, p_booking: booking, p_kapasite: kapasite });
export const aracKapasite = (id: string, kapasite: 1 | 2) => cagir("arac_atama_kapasite", { p_id: id, p_kapasite: kapasite });
export const aracKaldir = (id: string) => cagir("arac_atama_kaldir", { p_id: id });
export const depoKaydet = (booking: string, depo: string) => cagir("arac_atama_depo_kaydet", { p_booking: booking, p_depo: depo });
export const atamaTamamla = (tarih: string) => cagir("arac_atama_tamamla", { p_tarih: tarih });
export const bildirimOnayla = (id: string, konteyner: string, muhur: string, kontrolHanesiElle: boolean) =>
  cagir<{ aktarim?: string }>("ekipman_bildirim_onayla", { p_id: id, p_konteyner: konteyner, p_muhur: muhur, p_kontrol_hanesi_elle: kontrolHanesiElle });
export const bildirimReddet = (id: string, neden: string) => cagir("ekipman_bildirim_reddet", { p_id: id, p_neden: neden });
export const bildirimAktar = (id: string) => cagir<{ aktarim?: string }>("ekipman_bildirim_aktar", { p_id: id });

/** Fotograflar ozel depoda; 15 dk'lik imzali baglanti (yetki depo politikasinda). */
export async function fotoBaglantilari(yollar: string[]): Promise<string[]> {
  if (!yollar.length) return [];
  const { data } = await supabase.storage.from("ekipman-fotolari").createSignedUrls(yollar, 900);
  return (data || []).map((x) => x.signedUrl).filter(Boolean) as string[];
}

/** Paneldeki "Yeniden oku": oturumdaki kullanicinin anahtariyla (edge RLS ile yetkiyi dogrular). */
export async function yenidenOku(id: string): Promise<RpcSonucu> {
  const { data } = await supabase.auth.getSession();
  const c = await ekipmanCagir({ islem: "oku", bildirim: id }, data.session?.access_token);
  return c.ok ? { ok: true, veri: c.veri } : { ok: false, hata: c.hata };
}
