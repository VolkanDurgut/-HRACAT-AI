/**
 * Satis & Alis Siparis Raporu -> .xlsx (30.10.2026). Sayfa duzeni 03.12.2026'dan beri ORTAK modulde
 * (supabase/functions/_shared/ic-siparis-raporu-xlsx.ts; mail eki ayni sayfayi kullanir). Burada yalniz tarayici paketi.
 */
import { xlsxOlustur } from "@/lib/xlsx-yaz";
import { raporSayfasi } from "@/supabase/functions/_shared/ic-siparis-raporu-xlsx";
import type { RaporAlisSatiri, RaporSatisSatiri } from "./siparis-raporu";

export { raporSayfasi, raporExcelAdi } from "@/supabase/functions/_shared/ic-siparis-raporu-xlsx";

export async function raporXlsx(gun: string, satis: RaporSatisSatiri[], alis: RaporAlisSatiri[], alisDahil: boolean): Promise<Blob> {
  return xlsxOlustur([raporSayfasi(gun, satis, alis, alisDahil)]);
}
