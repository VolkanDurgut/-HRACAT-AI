/**
 * 12.12.2026 ODEME HATIRLATMA LISTESI MAILI (edge odeme-hatirlatma-listesi). Kullanici: "ETD/ETA raporu yuklendiginde
 * hatirlatilacak musteriler mail olarak gonderilmeli; ilk etapta test, ben onay verdikten sonra canliya." (ic liste maili)
 * ETD/ETA Excel yuklemesi kaydedildikten SONRA cagrilir; hata yuklemeyi bozmaz. Canli degilken mail YALNIZ test adresine gider
 * (Ayarlar > Rapor Alicilari "Ödeme Hatırlatma Listesi").
 */
import { supabase } from "@/lib/supabase";

export type OdemeListeSonucu = { gonderildi: boolean; test: boolean; mesaj: string };

export async function odemeListesiGonder(yuklemeId: string): Promise<OdemeListeSonucu> {
  const { data, error } = await supabase.functions.invoke("odeme-hatirlatma-listesi", { body: { yukleme_id: yuklemeId } });
  if (error) return { gonderildi: false, test: false, mesaj: "Ödeme hatırlatma listesi maili gönderilemedi." };
  const r = (data || {}) as { gonderildi?: boolean; test?: boolean; atlandi?: string; alici?: string[]; satir?: number };
  if (r.gonderildi) {
    const kime = (r.alici || []).join(", ");
    return { gonderildi: true, test: !!r.test, mesaj: r.test ? `Ödeme hatırlatma listesi (${r.satir ?? 0} sevkiyat) TEST adresine gönderildi (${kime}).` : `Ödeme hatırlatma listesi (${r.satir ?? 0} sevkiyat) gönderildi (${kime}).` };
  }
  return { gonderildi: false, test: !!r.test, mesaj: r.atlandi || "" };
}
