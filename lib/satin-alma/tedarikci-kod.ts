/**
 * Tedarikci urun kodu ve tahmini tutar (29.11.2026). Kullanici: "Urun kodlarini isimleri ile beraber sisteme ekleyelim."
 * 01.12.2026: hesap fonksiyonlari supabase/functions/_shared/satin-alma.ts'e tasindi (Burak Bey'e giden
 * onay maili de AYNI hesabi kullanir: tahmini tutar, tedarikci indirimi, genel toplam / net).
 * Bu dosya uygulama icindeki eski ice aktarmalar bozulmasin diye aynen yeniden disa aktarir.
 * SAF: Node testinde calisir (tests/satin-alma-tedarikci-kod.test.ts, tests/satin-alma-indirim.test.ts).
 */
export {
  birimFiyatYazi,
  INDIRIM_UST_SINIR,
  indirimBul,
  indirimleriTopla,
  indirimMetniOku,
  koddanUrun,
  sepetBul,
  sepetEkKaynagi,
  sepetEkSatirlari,
  sepetEkToplami,
  teklifKarsilastir,
  teklifYazi,
  tedarikciKatalogu,
  tahminiToplam,
  tedarikciSiparisHesabi,
  tedarikciUrunHaritasi,
  tedarikciUrunuBul,
  tlYaz,
  tutarlariTopla,
  tutarOzeti,
} from "@/supabase/functions/_shared/satin-alma";
export type { Indirimler, Sepet, SepetEki, SepetEkSatiri, SepetTedarikci, SiparisHesabi, TedarikciUrunu, TeklifKarsilastirma, TutarOzeti } from "@/supabase/functions/_shared/satin-alma";
