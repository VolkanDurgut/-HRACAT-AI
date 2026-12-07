/**
 * NAVLUN GIRISI BEKLEYEN YUKLEMELER - veri erisimi (08.12.2026). Siparis Listesi > Yukleme Plani ustundeki panel.
 * Okuma: plan_navlun_bekleyenler() (ETD son 7 gun ve sonrasi, navlunu bos, FOB / FCA / FAS / EXW haric; "proformalar" yetkisi).
 * Yazma: plan_navlun_kaydet() -> plan satiri + varsa ihracat dosyasinin navlun / lokal masrafi (rezervasyon kartindaki alanlar).
 * Bildirim: edge navlun-giris-bildirim (canli degilse YALNIZ test adresine; Ayarlar > Rapor Alicilari "Navlun Girişi").
 */
import { supabase } from "@/lib/supabase";
import { navlunBekleyenNormalize, type NavlunBekleyen } from "@/lib/siparis/plan-rezervasyon-senkron";

export async function navlunBekleyenleriOku(): Promise<NavlunBekleyen[]> {
  const { data, error } = await supabase.rpc("plan_navlun_bekleyenler");
  if (error) throw new Error(error.message);
  return navlunBekleyenNormalize(data);
}

export async function planNavlunKaydet(planId: string, navlun: number, lokal: number, para: string): Promise<{ booking_no: string; dosya_no: string | null; para: string }> {
  const { data, error } = await supabase.rpc("plan_navlun_kaydet", { p_plan_id: planId, p_navlun: navlun, p_lokal: lokal, p_para: para });
  if (error) throw new Error(error.message);
  const r = (data || {}) as { booking_no?: string; dosya_no?: string | null; para?: string };
  return { booking_no: r.booking_no || "", dosya_no: r.dosya_no ?? null, para: r.para || para };
}

export type NavlunBildirimSonucu = { gonderildi: boolean; test: boolean; mesaj: string };

/** Yukleme plani aktarimindan sonra: navlun girisi bekleyenler varsa bildirim maili (hata aktarimi bozmaz). */
export async function navlunBildirimiGonder(): Promise<NavlunBildirimSonucu> {
  const { data, error } = await supabase.functions.invoke("navlun-giris-bildirim", { body: { aktarim: true } });
  if (error) return { gonderildi: false, test: false, mesaj: "Navlun bildirimi gönderilemedi." };
  const r = (data || {}) as { gonderildi?: boolean; test?: boolean; atlandi?: string; alici?: string[] };
  if (r.gonderildi) {
    return { gonderildi: true, test: !!r.test, mesaj: r.test ? `Navlun girişi bildirimi TEST adresine gönderildi (${(r.alici || []).join(", ")}).` : `Navlun girişi bildirimi gönderildi (${(r.alici || []).join(", ")}).` };
  }
  return { gonderildi: false, test: !!r.test, mesaj: r.atlandi || "" };
}
