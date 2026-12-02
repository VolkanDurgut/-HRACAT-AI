/**
 * REZERVASYON KAYDI - ortak yardimcilar (02.12.2026). Dosyanin Rezervasyon karti (components/rezervasyon-tab.tsx) ile
 * Yukleme Plani "Rezervasyon gir / Duzenle" penceresi (components/siparis/plan-rezervasyon-penceresi.tsx) AYNI kodu
 * kullanir: rezervasyon alanlari, dosya alanlari (varis limani / navlun / lokal), zorunlu alan kurali (FOB'da navlun
 * opsiyonel) ve siparis takibindeki dosyada tutar senkronu. Kod rezervasyon-tab.tsx'ten degistirilmeden tasindi.
 */
import { supabase, Rezervasyon, Dosya, MTS_PER_KONTEYNER, yazmaHatasi } from "@/lib/supabase";
import { kalemMiktari, sayiOku } from "@/lib/sayi-oku";
import { oransalYenidenYazilabilirMi } from "@/lib/siparis-takip";
import { detayliAmbalajiOlcekle } from "@/lib/siparis-devam";
import { varisLimaniSorunu, VARIS_LIMANI_SORUN_METNI } from "@/lib/varis-limani-kontrol";

export const emptyForm = {
  booking_no: "", gemi_adi: "", sefer_no: "", acente_ismi: "", gemi_kalkis_tarihi: "", talimat_cutoff: "", talimat_cutoff_saat: "",
  beyanname_cutoff: "", beyanname_cutoff_saat: "", ekipman_alim_yeri: "", ekipman_alim_tarihi: "",
  yuklenme_limani: "", varis_limani: "", konteyner_adedi: 0,
  ardiyesiz_giris: "",
  navlun_tutari: "", lokal_masraf_tutari: "",
};

export const formatSaatInput = (value: string) => {
  const digits = value.replace(/[^0-9]/g, "").slice(0, 4);
  if (digits.length <= 2) return digits;
  return digits.slice(0, 2) + ":" + digits.slice(2);
};

export const buildFormFromRez = (rez: Rezervasyon, dosya: Dosya) => ({
  booking_no: rez.booking_no || "",
  gemi_adi: (rez as any).gemi_adi || "",
  sefer_no: (rez as any).sefer_no || "",
  acente_ismi: (rez as any).acente_ismi || "",
  gemi_kalkis_tarihi: rez.gemi_kalkis_tarihi ? rez.gemi_kalkis_tarihi.split("T")[0] : "",
  talimat_cutoff: rez.talimat_cutoff ? rez.talimat_cutoff.split("T")[0] : "",
  talimat_cutoff_saat: rez.talimat_cutoff && rez.talimat_cutoff.includes("T") ? rez.talimat_cutoff.split("T")[1].slice(0, 5) : "",
  beyanname_cutoff: rez.beyanname_cutoff ? rez.beyanname_cutoff.split("T")[0] : "",
  beyanname_cutoff_saat: rez.beyanname_cutoff && rez.beyanname_cutoff.includes("T") ? rez.beyanname_cutoff.split("T")[1].slice(0, 5) : "",
  ekipman_alim_yeri: rez.ekipman_alim_yeri || "",
  ekipman_alim_tarihi: rez.ekipman_alim_tarihi ? rez.ekipman_alim_tarihi.split("T")[0] : "",
  yuklenme_limani: rez.yuklenme_limani || "",
  // Varis limani DOSYAYA aittir (navlun gibi): Lojistik karti, Commercial
  // Invoice, fatura talimati ve rapor ayni alani kullanir (08.10.2026).
  varis_limani: dosya.varis_limani || "",
  konteyner_adedi: rez.konteyner_adedi || 0,
  ardiyesiz_giris: (rez as any).ardiyesiz_giris ? (rez as any).ardiyesiz_giris.split("T")[0] : "",
  navlun_tutari: dosya.navlun_tutari?.toString() || "",
  lokal_masraf_tutari: dosya.lokal_masraf_tutari?.toString() || "",
});

// Bas/son bosluklar kirpilir (03.10.2026): " YM WREATH", "KUMPORT " gibi
// degerler evraklara aynen basiliyor ve analizde ayri kayit gibi sayiliyordu.
export const kirp = (v: string | null | undefined) => (v || "").trim();

export function buildPayload(form: typeof emptyForm) {
  return {
    booking_no: kirp(form.booking_no),
    gemi_adi: kirp(form.gemi_adi) || null,
    sefer_no: kirp(form.sefer_no) || null,
    acente_ismi: kirp(form.acente_ismi) || null,
    gemi_kalkis_tarihi: form.gemi_kalkis_tarihi || null,
    talimat_cutoff: form.talimat_cutoff ? `${form.talimat_cutoff}T${form.talimat_cutoff_saat || "00:00"}:00` : null,
    beyanname_cutoff: form.beyanname_cutoff ? `${form.beyanname_cutoff}T${form.beyanname_cutoff_saat || "00:00"}:00` : null,
    ekipman_alim_yeri: form.ekipman_alim_yeri || null,
    ekipman_alim_tarihi: form.ekipman_alim_tarihi || null,
    yuklenme_limani: kirp(form.yuklenme_limani) || null,
    konteyner_adedi: form.konteyner_adedi,
    ardiyesiz_giris: form.ardiyesiz_giris || null,
  };
}

export function buildDosyaPayload(form: typeof emptyForm) {
  return {
    // Varis limani dosyanin alanidir; girilen yazim aynen korunur (evraklara
    // basildigi icin buyuk harfe cevrilmez), sadece bas/son bosluk kirpilir.
    varis_limani: kirp(form.varis_limani) || null,
    // "1250,50" eskiden 1250 kaydediliyordu (parseFloat virgulde durur) - 03.10.2026
    navlun_tutari: form.navlun_tutari.trim() ? sayiOku(form.navlun_tutari) : null,
    lokal_masraf_tutari: form.lokal_masraf_tutari.trim() ? sayiOku(form.lokal_masraf_tutari) : null,
  };
}

/**
 * Tum alanlar doldurulmadan kayit yapilamaz. ISTISNA (05.10.2026): FOB / FCA /
 * FAS / EXW teslimde navlunu alici oder -> Navlun ve Lokal Masraf opsiyonel
 * (bkz. lib/teslim-sekli.ts).
 */
export function validateForm(form: typeof emptyForm, navlunOpsiyonel: boolean): Record<string, string> {
  const e: Record<string, string> = {};
  const zorunlu = "Zorunlu alan";
  if (!form.booking_no.trim()) e.booking_no = zorunlu;
  else if (form.booking_no.length > 50) e.booking_no = "Maksimum 50 karakter";
  if (!form.gemi_adi.trim()) e.gemi_adi = zorunlu;
  if (!form.sefer_no.trim()) e.sefer_no = zorunlu;
  if (!form.acente_ismi.trim()) e.acente_ismi = zorunlu;
  if (!form.yuklenme_limani.trim()) e.yuklenme_limani = zorunlu;
  // Lojistik karti ile ayni kural: bos olamaz, yukleme limaniyla ayni olamaz,
  // Turkiye limani olamaz (lib/varis-limani-kontrol.ts).
  const varisSorunu = varisLimaniSorunu(form.varis_limani, [form.yuklenme_limani]);
  if (varisSorunu) e.varis_limani = varisSorunu === "bos" ? zorunlu : VARIS_LIMANI_SORUN_METNI[varisSorunu];
  if (!form.konteyner_adedi || form.konteyner_adedi <= 0) e.konteyner_adedi = zorunlu;
  if (!form.gemi_kalkis_tarihi) e.gemi_kalkis_tarihi = zorunlu;
  if (!form.talimat_cutoff) e.talimat_cutoff = zorunlu;
  if (!form.talimat_cutoff_saat) e.talimat_cutoff_saat = zorunlu;
  if (!form.beyanname_cutoff) e.beyanname_cutoff = zorunlu;
  if (!form.beyanname_cutoff_saat) e.beyanname_cutoff_saat = zorunlu;
  if (!form.ekipman_alim_tarihi) e.ekipman_alim_tarihi = zorunlu;
  if (!form.ardiyesiz_giris) e.ardiyesiz_giris = zorunlu;
  if (!form.ekipman_alim_yeri) e.ekipman_alim_yeri = zorunlu;
  if (!navlunOpsiyonel) {
    if (!form.navlun_tutari) e.navlun_tutari = zorunlu;
    if (!form.lokal_masraf_tutari) e.lokal_masraf_tutari = zorunlu;
  }
  return e;
}

/**
 * Siparis takibi baslatilmis bir dosyada (ana_siparis_id dolu) rezervasyon
 * kaydedildiginde, dosyadaki TUM rezervasyonlarin konteyner adedi toplamina
 * gore, ana siparisin ORIJINAL urun listesi (urun_detaylari_master) oransal
 * olarak olceklenir. Birden fazla urun/fiyat olsa bile her urunun kendi
 * birim fiyati korunur, sadece miktarlar o partide gonderilen orana gore
 * kuculur. Boylece Commercial Invoice, siparisin tamami yerine o partide
 * gonderilen MTS uzerinden dogru tutari gosterir.
 * ana_siparis_id olmayan (tek seferlik) dosyalara hic dokunulmaz.
 *
 * SINIR (07.10.2026): Kalemler SADECE hala "otomatik" haldeyse yeniden yazilir
 * (oransalYenidenYazilabilirMi). Kullanici markaya ozel parti yaptiysa
 * (0083: sadece SAAD), kalem ekleyip sildiyse, fiyat degistirdiyse veya kalemi
 * bir siparise etiketlediyse DOKUNULMAZ - eskiden her rezervasyon kaydinda bu
 * duzeltmeler sessizce siliniyor, faturadaki tutar degisiyordu. Bu durumda
 * kalem tonaji konteyner adedini tutmuyorsa sadece uyari doner.
 *
 * Donus: basarili=false ise tutar guncellemesi BASARISIZ (cagiran kullaniciyi
 * uyarir - 01.10.2026); uyari doluysa kayit basarili ama kullanici bilmeli.
 */
export async function syncDevamEdenDosyaTutari(dosyaId: string, companyId: string): Promise<{ basarili: boolean; uyari: string | null }> {
  const TAMAM = { basarili: true, uyari: null };
  if (!companyId) return TAMAM;
  const { data: dosya } = await supabase
    .from("ihracat_dosyalari")
    .select("ana_siparis_id, urun_detaylari, detayli_ambalaj")
    .eq("id", dosyaId)
    .eq("company_id", companyId)
    .maybeSingle();
  if (!dosya?.ana_siparis_id) return TAMAM;

  const { data: anaSiparis } = await supabase
    .from("ana_siparisler")
    .select("toplam_mts, urun_detaylari_master")
    .eq("id", dosya.ana_siparis_id)
    .eq("company_id", companyId)
    .maybeSingle();
  const masterUrunler = (anaSiparis?.urun_detaylari_master as any[]) || [];
  const toplamSiparisMts = anaSiparis?.toplam_mts || 0;
  if (masterUrunler.length === 0 || toplamSiparisMts <= 0) return TAMAM;

  const { data: tumRezervasyonlar } = await supabase
    .from("rezervasyonlar")
    .select("konteyner_adedi")
    .eq("dosya_id", dosyaId)
    .eq("company_id", companyId);
  const toplamKonteynerAdedi = (tumRezervasyonlar || []).reduce((s, r: any) => s + (r.konteyner_adedi || 0), 0);
  if (toplamKonteynerAdedi <= 0) return TAMAM;

  const buPartininMts = toplamKonteynerAdedi * MTS_PER_KONTEYNER;

  if (!oransalYenidenYazilabilirMi(dosya.urun_detaylari, masterUrunler)) {
    const kalemMts = ((dosya.urun_detaylari as any[]) || []).reduce((s, u) => s + kalemMiktari(u), 0);
    const uyari = Math.abs(kalemMts - buPartininMts) > 0.5
      ? `Ürün Detayları'ndaki toplam (${kalemMts.toLocaleString("tr-TR", { maximumFractionDigits: 2 })} MTS) rezervasyondaki ${toplamKonteynerAdedi} konteynerle (${buPartininMts.toLocaleString("tr-TR")} MTS) uyuşmuyor. Elle düzenlenmiş kalemlere dokunulmadı; Ürün Detayları kartını kontrol edin.`
      : null;
    return { basarili: true, uyari };
  }
  const oran = buPartininMts / toplamSiparisMts;

  const urunDetaylari = masterUrunler.map((u: any) => {
    const urunAdi = u.urun_adi || u.description || "";
    const ambalajBoyutu = u.ambalaj_boyutu || u.packaging_size || "";
    const urunToplamMts = kalemMiktari(u);
    const birimFiyat = parseFloat(String(u.birim_fiyat_usd || u.unit_price || 0));
    const buPartiMts = urunToplamMts * oran;
    const buPartiTutar = buPartiMts * birimFiyat;
    return {
      urun_adi: urunAdi,
      ambalaj_boyutu: ambalajBoyutu,
      miktar_mts: buPartiMts.toFixed(2),
      birim_fiyat_usd: String(birimFiyat),
      toplam_tutar_usd: buPartiTutar.toFixed(2),
    };
  });

  const toplamTutar = urunDetaylari.reduce((s, u) => s + parseFloat(u.toplam_tutar_usd), 0);
  const toplamMiktar = urunDetaylari.reduce((s, u) => s + parseFloat(u.miktar_mts), 0);
  // 18.11.2026: miktar ve detayli ambalajdaki kap adedi de ayni partiye gore guncellenir (eskiden
  // proformanin TOPLAM tonaji / kap adedi kaliyor, elle 2 konteynere gore duzeltiliyordu). Detayli
  // ambalaj yalniz kalemlerle tutarliysa olceklenir; elle yazilmis farkli metne dokunulmaz.
  const yeniAmbalaj = detayliAmbalajiOlcekle(dosya.detayli_ambalaj, dosya.urun_detaylari, urunDetaylari);

  const { data, error } = await supabase
    .from("ihracat_dosyalari")
    .update({
      urun_detaylari: urunDetaylari,
      toplam_tutar: toplamTutar,
      miktar: String(Math.round(toplamMiktar * 100) / 100),
      ...(yeniAmbalaj ? { detayli_ambalaj: yeniAmbalaj } : {}),
    })
    .eq("id", dosyaId)
    .eq("company_id", companyId)
    .select("id");
  const hata = yazmaHatasi(error, data);
  if (hata) {
    console.error("Urun tutarlari guncellenemedi:", hata);
    return { basarili: false, uyari: null };
  }
  return TAMAM;
}

/**
 * Rezervasyon kaydedildikten SONRA calisan ikincil adimlarin (navlun/lokal
 * masraf ve siparis tutari) sonucuna gore dogru mesaji gosterir. Ana kayit
 * zaten basarili oldugu icin bu adimlarin hatasi "kaydedildi ANCAK ..." diye
 * acikca soylenir, sessizce yutulmaz (01.10.2026).
 */
export function ikincilAdimMesaji(navlunHatasi: string | null, tutar: { basarili: boolean; uyari: string | null }, basariMesaji: string): { mesaj: string; tur: "success" | "error" } {
  if (navlunHatasi) return { mesaj: `Rezervasyon kaydedildi ancak varış limanı / navlun / lokal masraf kaydedilemedi: ${navlunHatasi}`, tur: "error" };
  if (!tutar.basarili) return { mesaj: "Rezervasyon kaydedildi ancak ürün tutarları güncellenemedi. Lütfen rezervasyonu tekrar kaydedin.", tur: "error" };
  if (tutar.uyari) return { mesaj: `${basariMesaji} ${tutar.uyari}`, tur: "error" };
  return { mesaj: basariMesaji, tur: "success" };
}

/**
 * 02.12.2026: Yukleme Plani penceresinin dosya yolu - kartin handleSaveNew / handleSave adimlariyla BIREBIR ayni sira:
 * rezervasyon (ekle / guncelle) -> dosya alanlari (varis limani / navlun / lokal) -> siparis takibi tutar senkronu.
 * anaHata: rezervasyon yazilamadi (hicbir sey degismedi). Aksi halde rezId dolu; mesaj ikincil adimlarin sonucudur.
 * Alan denetimi cagiranda (validateForm).
 */
export async function rezervasyonDosyayaKaydet(o: {
  companyId: string; dosyaId: string; rezervasyonId: string | null; form: typeof emptyForm;
}): Promise<{ anaHata: string | null; rezId: string | null; mesaj: string; tur: "success" | "error" }> {
  const yeni = !o.rezervasyonId;
  const sorgu = yeni
    ? supabase.from("rezervasyonlar").insert({ company_id: o.companyId, dosya_id: o.dosyaId, ...buildPayload(o.form) }).select("id")
    : supabase.from("rezervasyonlar").update(buildPayload(o.form)).eq("id", o.rezervasyonId as string).eq("company_id", o.companyId).select("id");
  const { data: rezData, error: rezError } = await sorgu;
  const rezHata = yazmaHatasi(rezError, rezData);
  if (rezHata) return { anaHata: rezHata, rezId: null, mesaj: `Rezervasyon kaydedilemedi: ${rezHata}`, tur: "error" };
  const rezId = (((rezData || []) as Array<{ id: string }>)[0] || { id: o.rezervasyonId as string }).id;
  const { data: dosyaData, error: dosyaError } = await supabase
    .from("ihracat_dosyalari").update(buildDosyaPayload(o.form)).eq("id", o.dosyaId).eq("company_id", o.companyId).select("id");
  const tutarBasarili = await syncDevamEdenDosyaTutari(o.dosyaId, o.companyId);
  const sonuc = ikincilAdimMesaji(yazmaHatasi(dosyaError, dosyaData), tutarBasarili, yeni ? "Rezervasyon eklendi." : "Rezervasyon güncellendi.");
  return { anaHata: null, rezId, mesaj: sonuc.mesaj, tur: sonuc.tur };
}

export type RezDosyaOzeti = Pick<Dosya, "id" | "dosya_no" | "teslim_sekli" | "para_birimi" | "varis_limani" | "navlun_tutari" | "lokal_masraf_tutari">;

/** 02.12.2026 Yukleme Plani penceresi: duzenlenecek rezervasyon (varsa) ve dosyasi (teslim sekli, para, navlun, varis) */
export async function rezervasyonVeDosyaOku(companyId: string, rezervasyonId: string | null, dosyaId: string | null):
  Promise<{ rez: Rezervasyon | null; dosya: RezDosyaOzeti }> {
  let rez: Rezervasyon | null = null;
  let did = dosyaId;
  if (rezervasyonId) {
    const { data, error } = await supabase.from("rezervasyonlar").select("*").eq("id", rezervasyonId).eq("company_id", companyId).maybeSingle();
    if (error) throw new Error(error.message);
    if (!data) throw new Error("Rezervasyon bulunamadı (silinmiş olabilir; sayfayı yenileyin).");
    rez = data as Rezervasyon;
    did = rez.dosya_id;
  }
  if (!did) throw new Error("Rezervasyonun dosyası bulunamadı.");
  const { data: d, error: de } = await supabase.from("ihracat_dosyalari")
    .select("id,dosya_no,teslim_sekli,para_birimi,varis_limani,navlun_tutari,lokal_masraf_tutari").eq("id", did).eq("company_id", companyId).maybeSingle();
  if (de) throw new Error(de.message);
  if (!d) throw new Error("İhracat dosyası bulunamadı.");
  return { rez, dosya: d as RezDosyaOzeti };
}
