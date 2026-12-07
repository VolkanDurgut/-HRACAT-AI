/**
 * Ic Piyasa - Is Emirleri veri katmani (Faz 2, 05.12.2026).
 * Yeni (Master-Detail) gorunumun TUM sorgu ve yazmalari burada. Sorgular klasik gorunumdeki
 * (app/ic-piyasa/is-emirleri/_bilesenler/eski-gorunum.tsx) ile BIREBIR ayni; davranis degismedi.
 * Kural: once kayit, SADECE basariliysa dosya (CLAUDE.md).
 */
import { supabase, yazmaHatasi } from "@/lib/supabase";
import { gemiAdlariOku } from "@/lib/ic-piyasa/gemi-satis-veri";
import { IC_BELGE_BUCKET, hataMesaji, type IcDevir, type IcIsEmri, type IcMusteri, type IcSevk, type IsEmriDurum } from "@/lib/ic-piyasa/is-emri";

export type EmirSatiri = IcIsEmri & { ic_musteriler: { unvan: string; kisa_ad: string | null } | null };
export type IsEmriBildirimi = { is_emri_id: string; sablon: string; durum: string; kanal: string; alici: string };

export type IsEmirleriVerisi = {
  emirler: EmirSatiri[];
  musteriler: IcMusteri[];
  sevkler: IcSevk[];
  bildirimler: IsEmriBildirimi[];
  devirler: IcDevir[];
  gemiAdlari: Record<string, string>;
};

export async function isEmirleriniOku(companyId: string): Promise<{ veri: IsEmirleriVerisi } | { hata: string }> {
  const [eRes, mRes] = await Promise.all([
    supabase.from("ic_is_emirleri").select("*, ic_musteriler(unvan, kisa_ad)").eq("company_id", companyId).order("olusturma", { ascending: false }).limit(300),
    supabase.from("ic_musteriler").select("*").eq("company_id", companyId).order("unvan"),
  ]);
  if (eRes.error || mRes.error) return { hata: (eRes.error || mRes.error)!.message };
  const emirler = (eRes.data || []) as EmirSatiri[];
  let sevkler: IcSevk[] = [];
  let bildirimler: IsEmriBildirimi[] = [];
  let devirler: IcDevir[] = [];
  if (emirler.length) {
    const idler = emirler.map((x) => x.id);
    const sRes = await supabase.from("ic_sevkler").select("*").eq("company_id", companyId).in("is_emri_id", idler).order("olusturma");
    if (sRes.error) return { hata: sRes.error.message };
    sevkler = (sRes.data || []) as IcSevk[];
    // Okunamazsa bos: durum adimi gri kalir, liste bozulmaz
    const bRes = await supabase.from("ic_bildirimler").select("is_emri_id, sablon, durum, kanal, alici").eq("company_id", companyId).in("is_emri_id", idler);
    bildirimler = bRes.error ? [] : ((bRes.data || []) as IsEmriBildirimi[]);
    // Okunamazsa bos: devir miktari yine is emrindeki devir_kg'den gelir
    const dRes = await supabase.from("ic_is_emri_devirleri").select("id, kaynak_id, hedef_id, miktar_kg, aciklama, olusturan_email, olusturma, geri_alindi").eq("company_id", companyId).is("geri_alindi", null).order("olusturma");
    devirler = dRes.error ? [] : ((dRes.data || []) as IcDevir[]);
  }
  const gemiIdleri = Array.from(new Set(emirler.map((x) => x.gemi_id).filter((x): x is string => !!x)));
  const gemiAdlari = await gemiAdlariOku(companyId, gemiIdleri);
  return { veri: { emirler, musteriler: (mRes.data || []) as IcMusteri[], sevkler, bildirimler, devirler, gemiAdlari } };
}

/** Ozel depodaki belge (irsaliye / siparis formu) icin 10 dakikalik imzali baglanti. */
export async function belgeBaglantisi(yol: string): Promise<{ url: string } | { hata: string }> {
  const { data, error } = await supabase.storage.from(IC_BELGE_BUCKET).createSignedUrl(yol, 60 * 10);
  if (error || !data?.signedUrl) return { hata: error?.message || "bilinmeyen hata" };
  return { url: data.signedUrl };
}

async function dosyalariSil(yollar: string[], ne: string): Promise<void> {
  if (!yollar.length) return;
  const { error } = await supabase.storage.from(IC_BELGE_BUCKET).remove(yollar);
  if (error) console.error(`${ne} silinemedi:`, error.message);
}

export type DurumHedefi = IsEmriDurum | "sil" | "tamamen_sil";

/** Durum degistir / sil / tamamen sil. Hata metni ya da null doner. */
export async function isEmriDurumUygula(emir: EmirSatiri, hedef: DurumHedefi, companyId: string): Promise<string | null> {
  if (hedef === "tamamen_sil") {
    // Dogru sira: once kayitlar (tek islem, sunucuda), SADECE basariliysa PDF'ler
    const { data: yollar, error } = await supabase.rpc("ic_is_emri_tamamen_sil", { p_id: emir.id });
    if (error) return hataMesaji(error);
    await dosyalariSil(((yollar as (string | null)[] | null) || []).filter((y): y is string => !!y), "İrsaliye / sipariş formu dosyaları");
    return null;
  }
  const sonuc = hedef === "sil"
    ? await supabase.from("ic_is_emirleri").delete().eq("id", emir.id).eq("company_id", companyId).select("id")
    : await supabase.from("ic_is_emirleri").update({ durum: hedef }).eq("id", emir.id).eq("company_id", companyId).select("id");
  const hata = yazmaHatasi(sonuc.error, sonuc.data);
  if (hata) return hataMesaji({ message: hata });
  // Kayit silindiyse siparis formu PDF'i de silinir (once kayit, sonra dosya)
  if (hedef === "sil" && emir.siparis_formu_yolu) await dosyalariSil([emir.siparis_formu_yolu], "Sipariş formu");
  return null;
}

export type CikisIslemi = "cikti" | "planla" | "bugun_degil";

/** Yetkili ekranindan cikis isleme (lojistik baglantisina alternatif). saat: planla icin ISO. */
export async function cikisIsle(sevkId: string, islem: CikisIslemi, saat: string | null): Promise<string | null> {
  const { error } = await supabase.rpc("ic_cikis_isle_yetkili", { p_sevk: sevkId, p_islem: islem, p_saat: saat });
  return error ? hataMesaji(error) : null;
}

export async function sevkSil(sevk: IcSevk, companyId: string): Promise<string | null> {
  const { data, error } = await supabase.from("ic_sevkler").delete().eq("id", sevk.id).eq("company_id", companyId).select("id");
  const hata = yazmaHatasi(error, data);
  if (hata) return hataMesaji({ message: hata });
  // 26.11.2026: irsaliyesiz elle girilen aracin dosyasi yoktur
  if (sevk.irsaliye_dosya_yolu) await dosyalariSil([sevk.irsaliye_dosya_yolu], "İrsaliye dosyası");
  return null;
}

export async function devirGeriAl(devirId: string): Promise<string | null> {
  const { error } = await supabase.rpc("ic_is_emri_devir_geri_al", { p_id: devirId });
  return error ? hataMesaji(error) : null;
}

/** "14:30" -> bugunun (gecmisse yarinin) o saati, ISO. Bicim yanlissa null. (klasik gorunumle ayni kural) */
export function cikisSaatiIso(saat: string, simdi: number = Date.now()): string | null {
  const m = saat.match(/^(\d{1,2}):(\d{2})$/);
  if (!m || Number(m[1]) > 23 || Number(m[2]) > 59) return null;
  const bugun = new Date(simdi).toLocaleDateString("en-CA", { timeZone: "Europe/Istanbul" });
  let t = Date.parse(`${bugun}T${m[1].padStart(2, "0")}:${m[2]}:00+03:00`);
  if (t < simdi - 5 * 60 * 1000) t += 24 * 60 * 60 * 1000;
  return new Date(t).toISOString();
}
