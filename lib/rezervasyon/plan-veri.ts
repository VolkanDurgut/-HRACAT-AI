/**
 * 08.12.2026 YUKLEME PLANINDAN REZERVASYON KARTI (plan_rezervasyonu_karta_yaz). Kullanici: "Rezervasyonu girilen ana panelde is
 * emri otomatik aktif hale gelmeli. Hazir sevkiyat acilabilir halde olmali." Booking'le acilan dosyada (/dosya/<id>?booking=&fcl=;
 * Ana Panel "Karta yaz" / "Sevkiyat aç" / "Dosya aç") kart yukleme planindan yazilir. Kural veritabaninda (plan_rez_hedefi_ic;
 * Excel aktarimiyla ayni): yalniz bu dosyaya, yalniz kart acma; booking baska kartta ya da dosya rezervasyonluysa yazilmaz.
 */
import { supabase } from "@/lib/supabase";

export type KartaYazSonucu = { yazildi: boolean; dosya_no: string | null; neden: string | null };

export async function planRezervasyonuKartaYaz(dosyaId: string, booking: string): Promise<KartaYazSonucu> {
  const { data, error } = await supabase.rpc("plan_rezervasyonu_karta_yaz", { p_dosya_id: dosyaId, p_booking: booking });
  if (error) throw new Error(error.message);
  const r = (data || {}) as { yazildi?: boolean; dosya_no?: string | null; neden?: string | null };
  return { yazildi: r.yazildi === true, dosya_no: r.dosya_no ?? null, neden: r.neden ?? null };
}
