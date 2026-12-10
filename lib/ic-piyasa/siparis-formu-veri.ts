/**
 * Ic Piyasa > Siparis Formu Olustur (02.12.2026; migration 20261202230000) - VERI ERISIMI (CLAUDE.md "Veri erisimi":
 * sorgu arayuzde yazilmaz). Sirket filtresi her sorguda; yetki RLS + fonksiyonlarda (ic_piyasa / ic_alis).
 */
import { supabase, yazmaHatasi } from "@/lib/supabase";
import { IC_BELGE_BUCKET, hataMesaji, type HedefTur, type IcMusteri } from "./is-emri";
import { siparisFormuYolu } from "./siparis-formu";
import type { KayitVerisi, OzellikliKayit, SiparisFormuDurum, SiparisFormuKaydi } from "./siparis-formu-olustur";

export type Sonuc<T> = { tamam: true; veri: T } | { tamam: false; hata: string };

/**
 * Formlar (en yeni 500) + is emri numaralari + musteri kartlari + is emirlerindeki urun ozellikleri (03.12.2026: urun
 * secilince ozellik tablosu ayni urunun son is emrinden dolar; imzali formdan okunmus degerler).
 */
export async function siparisFormuSayfasiOku(companyId: string): Promise<{ formlar: SiparisFormuKaydi[]; isEmriNo: Record<string, string>; isEmriOzellikleri: OzellikliKayit[]; musteriler: IcMusteri[]; hata: string | null }> {
  const [f, m, ie] = await Promise.all([
    supabase.from("ic_siparis_formlari").select("*").eq("company_id", companyId).order("olusturma", { ascending: false }).limit(500),
    supabase.from("ic_musteriler").select("*").eq("company_id", companyId).order("unvan"),
    supabase.from("ic_is_emirleri").select("id, is_emri_no, urun, urun_ozellikleri, siparis_tarihi, olusturma").eq("company_id", companyId)
      .neq("durum", "iptal").order("olusturma", { ascending: false }).limit(500),
  ]);
  const isEmriNo: Record<string, string> = {};
  const isEmriOzellikleri: OzellikliKayit[] = [];
  type IeSatiri = { id: string; is_emri_no: string; urun: string; urun_ozellikleri: unknown; siparis_tarihi: string | null; olusturma: string };
  for (const x of (ie.data as IeSatiri[]) || []) {
    isEmriNo[x.id] = x.is_emri_no;
    if (Array.isArray(x.urun_ozellikleri) && x.urun_ozellikleri.length) {
      isEmriOzellikleri.push({ no: x.is_emri_no, urun: x.urun, urun_ozellikleri: x.urun_ozellikleri, tarih: x.siparis_tarihi || x.olusturma.slice(0, 10) });
    }
  }
  return {
    formlar: (f.data as SiparisFormuKaydi[]) || [],
    isEmriNo,
    isEmriOzellikleri,
    musteriler: (m.data as IcMusteri[]) || [],
    hata: f.error ? hataMesaji(f.error) : null,
  };
}

export async function icMusterileriOku(companyId: string): Promise<IcMusteri[]> {
  const { data } = await supabase.from("ic_musteriler").select("*").eq("company_id", companyId).order("unvan");
  return (data as IcMusteri[]) || [];
}

/** Yeni form (taslak / gonderildi) ya da mevcut formun guncellenmesi */
export async function siparisFormuKaydet(companyId: string, id: string | null, veri: KayitVerisi, durum?: "gonderildi"): Promise<Sonuc<SiparisFormuKaydi>> {
  const govde: Record<string, unknown> = { ...veri };
  if (durum) govde.durum = durum;
  const { data, error } = id
    ? await supabase.from("ic_siparis_formlari").update(govde).eq("id", id).eq("company_id", companyId).select("*")
    : await supabase.from("ic_siparis_formlari").insert({ ...govde, company_id: companyId, durum: durum || "taslak" }).select("*");
  const hata = yazmaHatasi(error, data);
  if (hata) return { tamam: false, hata: hataMesaji({ message: hata }) };
  return { tamam: true, veri: (data as SiparisFormuKaydi[])[0] };
}

/** Durum: taslak <-> iptal (onaylandi YALNIZ is emri acilisinda, veritabani engeller) */
export async function siparisFormuDurumYaz(companyId: string, id: string, durum: Exclude<SiparisFormuDurum, "onaylandi">): Promise<Sonuc<SiparisFormuKaydi>> {
  const { data, error } = await supabase.from("ic_siparis_formlari").update({ durum }).eq("id", id).eq("company_id", companyId).select("*");
  const hata = yazmaHatasi(error, data);
  if (hata) return { tamam: false, hata: hataMesaji({ message: hata }) };
  return { tamam: true, veri: (data as SiparisFormuKaydi[])[0] };
}

/** Yalniz taslak / iptal form silinir (veritabani is emirli formu engeller) */
export async function siparisFormuSil(companyId: string, id: string): Promise<string | null> {
  const { error } = await supabase.from("ic_siparis_formlari").delete().eq("id", id).eq("company_id", companyId);
  return error ? hataMesaji(error) : null;
}

export type YeniMusteriKarti = { unvan: string; vergi_dairesi: string | null; vergi_no: string | null; adres: string | null; yetkili_ad: string | null; telefon: string | null; eposta: string | null; whatsapp_izin: boolean };

export async function icMusteriKartiOlustur(companyId: string, k: YeniMusteriKarti): Promise<Sonuc<string>> {
  const { data, error } = await supabase.from("ic_musteriler").insert({ company_id: companyId, ...k }).select("id");
  const hata = yazmaHatasi(error, data);
  if (hata) return { tamam: false, hata: hataMesaji({ message: hata }) };
  return { tamam: true, veri: (data as { id: string }[])[0].id };
}

/**
 * "Onay geldi": PDF depoya (<sirket>/siparis/<uuid>.pdf) -> ic_siparis_formu_is_emri_ac (tek islemde is emri + form
 * onayi). Fonksiyon hata verirse yuklenen PDF GERI SILINIR (sahipsiz dosya kalmaz).
 */
export async function siparisFormuIsEmriAc(p: { companyId: string; formId: string; musteriId: string; dosya: File; ad: string; imzali: boolean }): Promise<Sonuc<{ isEmriNo: string; isEmriId: string }>> {
  const yol = siparisFormuYolu(p.companyId);
  const { error: yHata } = await supabase.storage.from(IC_BELGE_BUCKET).upload(yol, p.dosya, { contentType: "application/pdf", upsert: false });
  if (yHata) return { tamam: false, hata: `Form yüklenemedi: ${yHata.message}` };
  const { data, error } = await supabase.rpc("ic_siparis_formu_is_emri_ac", {
    p_form_id: p.formId, p_musteri_id: p.musteriId, p_yol: yol, p_ad: p.ad.slice(0, 255), p_imzali: p.imzali,
  });
  if (error || !data) {
    await supabase.storage.from(IC_BELGE_BUCKET).remove([yol]);
    return { tamam: false, hata: hataMesaji(error || { message: "Cevap yok" }) };
  }
  const r = data as { is_emri_no: string; is_emri_id: string };
  return { tamam: true, veri: { isEmriNo: r.is_emri_no, isEmriId: r.is_emri_id } };
}

/**
 * Onayli formu SONRADAN ekle (03.12.2026; migration 20261203120000): PDF depoya -> ic_siparis_formu_onayli_ekle (form +
 * is emri ayni belgeye; bir kez). Hata olursa yuklenen PDF geri silinir.
 */
export async function siparisFormuOnayliEkle(p: { companyId: string; formId: string; dosya: File; ad: string }): Promise<string | null> {
  const yol = siparisFormuYolu(p.companyId);
  const { error: yHata } = await supabase.storage.from(IC_BELGE_BUCKET).upload(yol, p.dosya, { contentType: "application/pdf", upsert: false });
  if (yHata) return `Belge yüklenemedi: ${yHata.message}`;
  const { error } = await supabase.rpc("ic_siparis_formu_onayli_ekle", { p_form_id: p.formId, p_yol: yol, p_ad: p.ad });
  if (error) {
    await supabase.storage.from(IC_BELGE_BUCKET).remove([yol]);
    return hataMesaji(error);
  }
  return null;
}

// ---------------------------------------------------------------------------
// Satici kase + imza (03.12.2026): imzali kase KODDA / DEPODA YOK (repo herkese acik); `ic_belge_gorselleri` tablosunda,
// yalniz ic_piyasa yetkilisi kendi sirketininkini okur. Oturum boyunca bir kez okunur.
// ---------------------------------------------------------------------------
export type SaticiKase = { veri: string; mime: "image/png" | "image/jpeg" };
const kaseOnbellek = new Map<string, Promise<SaticiKase | null>>();
export function saticiKaseOku(companyId: string): Promise<SaticiKase | null> {
  let p = kaseOnbellek.get(companyId);
  if (!p) {
    p = (async () => {
      const { data, error } = await supabase.from("ic_belge_gorselleri").select("veri, mime")
        .eq("company_id", companyId).eq("ad", "satici_kase_imza").maybeSingle();
      if (error) throw new Error(hataMesaji(error));
      const r = data as { veri: string; mime: string } | null;
      return r && (r.mime === "image/png" || r.mime === "image/jpeg") ? { veri: r.veri, mime: r.mime } : null;
    })();
    // Hata onbellekte kalmasin (sonraki denemede yeniden okunur)
    p.catch(() => kaseOnbellek.delete(companyId));
    kaseOnbellek.set(companyId, p);
  }
  return p;
}

// ---------------------------------------------------------------------------
// Ana Panel > Ic Piyasa bolumu
// ---------------------------------------------------------------------------
export type PanelEmir = {
  id: string; is_emri_no: string; urun: string; hedef_tur: HedefTur; hedef_kg: number | null; hedef_arac: number | null;
  devir_kg: number | string | null; olusturma: string; ic_musteriler: { unvan: string; kisa_ad: string | null } | null;
};
export type PanelSevk = { is_emri_id: string; net_kg: number | string; olusturma: string };
export type PanelForm = Pick<SiparisFormuKaydi, "id" | "form_no" | "alici_unvan" | "urun" | "miktar_kg" | "birim_fiyat" | "kdv_dahil" | "odeme" | "vade_gun" | "gonderim_zamani" | "form_tarihi">;

/** Acik is emirleri + sevkleri + onay bekleyen (gonderildi) formlar. Is emirleri okunamazsa null (bolum gizlenir). */
export async function icPiyasaPanelOku(companyId: string): Promise<{ emirler: PanelEmir[]; sevkler: PanelSevk[]; formlar: PanelForm[] } | null> {
  const [e, f] = await Promise.all([
    supabase.from("ic_is_emirleri").select("id, is_emri_no, urun, hedef_tur, hedef_kg, hedef_arac, devir_kg, olusturma, ic_musteriler(unvan, kisa_ad)")
      .eq("company_id", companyId).eq("durum", "acik").order("olusturma", { ascending: false }).limit(100),
    supabase.from("ic_siparis_formlari").select("id, form_no, alici_unvan, urun, miktar_kg, birim_fiyat, kdv_dahil, odeme, vade_gun, gonderim_zamani, form_tarihi")
      .eq("company_id", companyId).eq("durum", "gonderildi").order("gonderim_zamani", { ascending: false }).limit(20),
  ]);
  if (e.error) return null;
  const emirler = (e.data || []) as unknown as PanelEmir[];
  let sevkler: PanelSevk[] = [];
  if (emirler.length) {
    const r = await supabase.from("ic_sevkler").select("is_emri_id, net_kg, olusturma").eq("company_id", companyId).in("is_emri_id", emirler.map((x) => x.id));
    sevkler = (r.data || []) as PanelSevk[];
  }
  return { emirler, sevkler, formlar: f.error ? [] : ((f.data || []) as PanelForm[]) };
}

// ---------------------------------------------------------------------------
// Alis > Irsaliye PDF'lerini ekle
// ---------------------------------------------------------------------------
/** PDF depoya (<sirket>/alis/<alis>/...) -> ic_alis_teslim_pdf_ekle; hata olursa PDF geri silinir */
export async function alisTeslimPdfEkle(p: { companyId: string; alisId: string; teslimId: string; dosya: File }): Promise<string | null> {
  const yol = `${p.companyId}/alis/${p.alisId}/${Date.now()}-${Math.random().toString(16).slice(2, 8)}.pdf`;
  const { error: yHata } = await supabase.storage.from(IC_BELGE_BUCKET).upload(yol, p.dosya, { contentType: "application/pdf", upsert: false });
  if (yHata) return `Yüklenemedi: ${yHata.message}`;
  const { error } = await supabase.rpc("ic_alis_teslim_pdf_ekle", { p_teslim_id: p.teslimId, p_yol: yol, p_ad: p.dosya.name.slice(0, 255) });
  if (error) {
    await supabase.storage.from(IC_BELGE_BUCKET).remove([yol]);
    return hataMesaji(error);
  }
  return null;
}

// ---------------------------------------------------------------------------
// Is Emri > Irsaliye PDF'lerini ekle (satis; 10.12.2026, migration 20261210150000)
// ---------------------------------------------------------------------------
/** PDF depoya (<sirket>/irsaliye/<is emri>/...) -> ic_sevk_pdf_ekle; hata olursa PDF geri silinir */
export async function satisSevkPdfEkle(p: { companyId: string; isEmriId: string; sevkId: string; dosya: File }): Promise<string | null> {
  const yol = `${p.companyId}/irsaliye/${p.isEmriId}/${Date.now()}-${Math.random().toString(16).slice(2, 8)}.pdf`;
  const { error: yHata } = await supabase.storage.from(IC_BELGE_BUCKET).upload(yol, p.dosya, { contentType: "application/pdf", upsert: false });
  if (yHata) return `Yüklenemedi: ${yHata.message}`;
  const { error } = await supabase.rpc("ic_sevk_pdf_ekle", { p_sevk_id: p.sevkId, p_yol: yol, p_ad: p.dosya.name.slice(0, 255) });
  if (error) {
    await supabase.storage.from(IC_BELGE_BUCKET).remove([yol]);
    return hataMesaji(error);
  }
  return null;
}
