/**
 * SEVKIYAT AC - siparis takibindeki siparisin siradaki sevkiyat dosyasi (03.12.2026). Kod Ihracatlar "Siparise Devam Et"ten
 * DEGISTIRILMEDEN tasindi (app/ihracatlar/page.tsx handleSipariseDevamEt / handleDevamOnayla; 16.10 / 18.11 / 22.11.2026
 * kurallari aynen): Siparis Listesi (Rezervasyon bekleyen, yukleme plani) ve Ana Panel ayni pencereyi kullanir
 * (components/siparis/sevkiyat-ac-penceresi.tsx). Kullanici: "Ihracatlar sayfasinda kalan siparis olarak gozukuyor ... Siparis
 * listesinden calisan bir mantik var. Oradan yonetebilir hale getirmek".
 */
import { beklenenAvans } from "@/lib/on-odeme";
import { guncelDiibNoGetir } from "@/lib/diib/veri";
import { sevkiyatBankasi } from "@/lib/proforma-banka";
import { supabase, Dosya, AnaSiparis, SEVKIYAT_EVRAKLARI } from "@/lib/supabase";
import { siparisIlerlemesiHesapla, type SiparisKalemDurumu } from "@/lib/siparis-takip";
import { siparisTakipVerisiGetir } from "@/lib/siparis-takip-veri";
import type { DevamOnayi } from "@/components/siparis-devam-penceresi";
import { sevkiyatProformaAnahtari } from "@/lib/siparis/plan-bekleyen";


/** Proformanin ACIK (tamamlanmamis) siparis takibi; yoksa null. */
export async function acikSiparisTakibiBul(companyId: string, proformaNo: string): Promise<AnaSiparis | null> {
  const { data, error } = await supabase
    .from("ana_siparisler")
    .select("*")
    .eq("company_id", companyId)
    .order("olusturma_tarihi", { ascending: false });
  if (error) throw new Error(error.message);
  const hedef = sevkiyatProformaAnahtari(proformaNo);
  return ((data || []) as AnaSiparis[]).find((s) => !s.tamamlandi && sevkiyatProformaAnahtari(s.proforma_no) === hedef) || null;
}

/**
 * Sevkiyat Secimi penceresinin verisi: GUNCEL kalemler (marka / kalem bazli takip, lib/siparis-takip.ts) + siparisin ilk
 * dosyasi (proforma bilgileri ve ambalaj sablonu). Okunamazsa hata (pencere acilmaz; yanlis miktarla dosya olusmasin).
 */
export async function sevkiyatVerisiOku(companyId: string, siparis: AnaSiparis): Promise<{ kalemler: SiparisKalemDurumu[]; ornekDosya: Dosya | null }> {
  const { data: bagliDosyalar, error: dosyaHatasi } = await supabase
    .from("ihracat_dosyalari")
    .select("*")
    .eq("company_id", companyId)
    .eq("ana_siparis_id", siparis.id)
    .order("olusturma_tarihi", { ascending: true })
    .limit(1);
  if (dosyaHatasi) throw dosyaHatasi;
  const veri = await siparisTakipVerisiGetir(companyId, [siparis]);
  if (!veri) throw new Error("Sipariş verisi okunamadı");
  const ilerleme = siparisIlerlemesiHesapla(siparis, veri.dosyalar, veri.konteynerler);
  return { kalemler: ilerleme.kalemler, ornekDosya: ((bagliDosyalar || [])[0] as Dosya) || null };
}

/** Yeni sevkiyat dosyasi (ana_siparis_id ile). Donus: dosya id + guncel DIIB okunabildi mi. */
export async function sevkiyatDosyasiOlustur(p: { companyId: string; userId: string; siparis: AnaSiparis; ornekDosya: Dosya | null; onay: DevamOnayi }): Promise<{ id: string; diibVar: boolean }> {
  const { companyId, userId, siparis, ornekDosya, onay } = p;
  const toplamTutar = onay.kalemler.reduce((s, u) => s + parseFloat(u.toplam_tutar_usd), 0);
  const toplamMiktar = onay.kalemler.reduce((s, u) => s + parseFloat(u.miktar_mts), 0);
  // 18.11.2026: DIIB No, Proforma Yukle'deki gibi DIIB Takibi'ndeki GUNCEL DIIB'den (eskiden bu
  // yolda hic atanmiyor, 0116 / 0123'te elle giriliyordu). Banka PROFORMADAN (ilk dosyanin kolonu
  // elle degistirilmis olabilir; 0107 -> 0123): lib/proforma-banka.ts.
  const guncelDiibNo = await guncelDiibNoGetir(companyId);
  const banka = sevkiyatBankasi(ornekDosya);
  const { data: yeniDosya, error: dbError } = await supabase
    .from("ihracat_dosyalari")
    .insert({
      satici_firma: ornekDosya?.satici_firma || null,
      alici_firma: siparis.alici_firma,
      urun_tanimi: siparis.urun_tanimi,
      proforma_no: siparis.proforma_no,
      proforma_tarihi: ornekDosya?.proforma_tarihi || null,
      gecerlilik_tarihi: ornekDosya?.gecerlilik_tarihi || null,
      lot_no: ornekDosya?.lot_no || null,
      para_birimi: siparis.para_birimi || "USD",
      odeme_sekli: ornekDosya?.odeme_sekli || null,
      yuklenme_limani: ornekDosya?.yuklenme_limani || null,
      varis_limani: ornekDosya?.varis_limani || null,
      teslim_sekli: ornekDosya?.teslim_sekli || null,
      ambalaj: ornekDosya?.ambalaj || null,
      // Ilk dosyanin varis limani duzeltme notu yeni dosyaya tasinmaz (03.10.2026). Avans da TASINMAZ (16.11.2026):
      // ilk dosyanin avansi bu sevkiyatin degildir; baslangic = bu sevkiyatin tutari x odeme sartindaki yuzde,
      // proformaya on odeme girildiyse veritabani (on_odeme_dagit) havuzdan kalan paya gore duzeltir.
      ham_veri: {
        ...(ornekDosya?.ham_veri ? (({ varis_limani_duzeltme: _atla, avans_tutari: _a, avans_elle: _e, avans_dagitim: _d, ...kalan }) => kalan)(ornekDosya.ham_veri as Record<string, unknown>) : {}),
        avans_tutari: onay.kalemler.length > 0 ? beklenenAvans(toplamTutar, ornekDosya?.odeme_sekli) : null,
      },
      // Marka ve detayli ambalaj SECIMDEN gelir (pencerede onaylandi)
      marka: onay.marka || ornekDosya?.marka || null,
      sevkiyat_evraklari: ornekDosya?.sevkiyat_evraklari || SEVKIYAT_EVRAKLARI,
      alici_adresi: ornekDosya?.alici_adresi || null,
      consignee: ornekDosya?.consignee || null,
      detayli_ambalaj: onay.detayliAmbalaj || null,
      ...banka,
      diib_no: guncelDiibNo,
      urun_detaylari: onay.kalemler.length > 0 ? onay.kalemler : null,
      toplam_tutar: onay.kalemler.length > 0 ? toplamTutar : null,
      miktar: onay.kalemler.length > 0 ? String(Math.round(toplamMiktar * 100) / 100) : null,
      miktar_birimi: onay.kalemler.length > 0 ? "MTS" : null,
      durum: "Açık",
      created_by: userId,
      ana_siparis_id: siparis.id,
      company_id: companyId,
    })
    .select("id")
    .single();
  if (dbError) throw dbError;
  return { id: yeniDosya.id as string, diibVar: !!guncelDiibNo };
}

/**
 * Siparis Listesi "Siparisi tamamla" (siparis_tamamla, migration 20261203130000): kismi sevkiyatli siparisin KALANI sevk
 * edilmeyecek; satir "iptal" (+ aciklama), siparis takibi kapanir. Kayit silinmez.
 */
export async function siparisTamamla(anahtar: string): Promise<{ proforma_no: string; konteyner: number | null; takip_kapandi: number }> {
  const { data, error } = await supabase.rpc("siparis_tamamla", { p_anahtar: anahtar });
  if (error) throw new Error(error.message);
  const d = (data || {}) as Record<string, unknown>;
  return { proforma_no: String(d.proforma_no || ""), konteyner: typeof d.konteyner === "number" ? d.konteyner : null, takip_kapandi: Number(d.takip_kapandi || 0) };
}
