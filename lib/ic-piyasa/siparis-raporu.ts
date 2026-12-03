/**
 * Ic Piyasa - SATIS & ALIS SIPARIS RAPORU (30.10.2026). Hesap 03.12.2026'dan beri uygulama + edge ORTAK modulunde:
 * supabase/functions/_shared/ic-siparis-raporu.ts (mail: edge ic-siparis-rapor). Bu dosya eski yolu korur ve adlari
 * TEK TEK yeniden disa aktarir (CLAUDE.md "Uygulama + edge ortak modulleri": `export *` kullanilmaz).
 */
export {
  trGun,
  gunEkle,
  satisTeslimYazi,
  satisSatirlari,
  alisSatirlari,
  satisToplami,
  alisToplami,
  raporGirdileri,
  RAPOR_IS_EMRI_ALANLARI,
  RAPOR_ALIS_ALANLARI,
  type RaporSatisGirdi,
  type RaporAlisGirdi,
  type RaporSatisSatiri,
  type RaporAlisSatiri,
  type RaporToplam,
  type HamIsEmri,
  type HamSevk,
  type HamAlis,
  type HamTeslim,
} from "@/supabase/functions/_shared/ic-siparis-raporu";
