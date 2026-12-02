/**
 * ARAC ATAMA - veri erisimi (02.12.2026). Tum kurallar veritabaninda (migration 20261202100000 / 110000 / 120000 / 130000);
 * burada yalniz RPC cagrilari. Sayfa: app/arac-atama/page.tsx.
 */
import { supabase } from "@/lib/supabase";
import { ekipmanCagir } from "@/lib/arac-atama/genel-api";
import type { IcKaynak } from "@/lib/arac-atama/kurallar";

export type RpcSonucu<T = unknown> = { ok: true; veri: T } | { ok: false; hata: string };

const hataMetni = (e: unknown) => (e && typeof e === "object" && "message" in e ? String((e as { message: string }).message) : "İşlem yapılamadı.");

async function cagir<T>(ad: string, args: Record<string, unknown>): Promise<RpcSonucu<T>> {
  const { data, error } = await supabase.rpc(ad, args);
  return error ? { ok: false, hata: hataMetni(error) } : { ok: true, veri: data as T };
}

export const aracAtamaVeri = <T>(tarih: string) => cagir<T>("arac_atama_veri", { p_tarih: tarih });
/** v2: filodaki araci ihracat booking'ine ya da ic piyasa / gemi isine atar (migration 20261202120000). */
export const aracAta = (tarih: string, filoId: string, hedef: { tur: "ihracat"; booking: string; kapasite: 1 | 2 } | { tur: "ic_piyasa"; kaynak: IcKaynak; id: string }) =>
  cagir<{ id: string; plaka: string }>("arac_atama_ata", hedef.tur === "ihracat"
    ? { p_tarih: tarih, p_filo_id: filoId, p_tur: "ihracat", p_booking: hedef.booking, p_ic_kaynak: null, p_ic_id: null, p_kapasite: hedef.kapasite }
    : { p_tarih: tarih, p_filo_id: filoId, p_tur: "ic_piyasa", p_booking: null, p_ic_kaynak: hedef.kaynak, p_ic_id: hedef.id, p_kapasite: 1 });
/** Filo kaydi: yeni (id null; plaka + sofor ad soyad zorunlu) ya da guncelle. Silme yok, pasife alinir. */
export const filoKaydet = (k: { id: string | null; plaka: string; dorse: string; soforAd: string; soforTel: string; ikiEkipman: boolean; aktif: boolean }) =>
  cagir<{ id: string }>("arac_filo_kaydet", { p_id: k.id, p_plaka: k.plaka, p_dorse: k.dorse || null, p_sofor_ad: k.soforAd, p_sofor_tel: k.soforTel || null, p_iki_ekipman: k.ikiEkipman, p_aktif: k.aktif });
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
