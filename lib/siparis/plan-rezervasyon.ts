/**
 * YUKLEME PLANI - REZERVASYON GIR / DUZENLE (02.12.2026). Saf hesap (veri / ag yok). Test: tests/plan-rezervasyon.test.ts.
 *
 * Kullanici: "Rezervasyon bekleyen kisimda rezervasyon bilgisi girildiginde yukleme plani cikmali. Olay budur. Ama ilgili
 * bilgiler revize de edilebilmeli." Pencere rezervasyon kartiyla AYNI alanlari tasir (+ navlun para birimi, free time,
 * transit). Kaydin nereye yazilacagi satirdan belirlenir (rezervasyonHedefi):
 *
 *   plan_yeni    rezervasyon bekleyen, ihracat dosyasi YOK  -> plan_rezervasyon_kaydet('siparis:...') (plan satiri, siparise bagli)
 *   dosya_yeni   rezervasyon bekleyen, dosyasi VAR          -> dosyaya rezervasyon (kartla ayni kod) + plan_rezervasyon_kaydet('rez:<id>')
 *   plan_duzenle plan satiri, dosya rezervasyonu yok        -> plan_rezervasyon_kaydet('excel:<plan>')
 *   rez_duzenle  dosya rezervasyonuna bagli satir           -> rezervasyon + dosya (kartla ayni kod) + plan satiri (ayna)
 *
 * Tutar: "1.780" Turk yaziminda bin yedi yuz seksendir (parseFloat 1,78 okur); tutarCoz bunu dogru okur.
 */
import type { PlanSatiri } from "@/lib/siparis/liste";
import type { BekleyenDurum, LimanNavlunu } from "@/lib/siparis/plan-bekleyen";
import { tutarOku } from "@/lib/sayi-oku";
import type { RezervasyonOkuma } from "@/supabase/functions/_shared/rezervasyon-okuma";

export type PlanRezForm = {
  booking_no: string; gemi_adi: string; sefer_no: string; acente_ismi: string; gemi_kalkis_tarihi: string;
  talimat_cutoff: string; talimat_cutoff_saat: string; beyanname_cutoff: string; beyanname_cutoff_saat: string;
  ekipman_alim_yeri: string; ekipman_alim_tarihi: string; yuklenme_limani: string; varis_limani: string; konteyner_adedi: number;
  ardiyesiz_giris: string; navlun_tutari: string; lokal_masraf_tutari: string;
  navlun_para: string; free_time_gun: string; transit_gun: string;
};

export const BOS_PLAN_REZ_FORMU: PlanRezForm = {
  booking_no: "", gemi_adi: "", sefer_no: "", acente_ismi: "", gemi_kalkis_tarihi: "", talimat_cutoff: "", talimat_cutoff_saat: "",
  beyanname_cutoff: "", beyanname_cutoff_saat: "", ekipman_alim_yeri: "", ekipman_alim_tarihi: "", yuklenme_limani: "", varis_limani: "",
  konteyner_adedi: 0, ardiyesiz_giris: "", navlun_tutari: "", lokal_masraf_tutari: "", navlun_para: "USD", free_time_gun: "", transit_gun: "",
};

export type PlanRezHedef =
  | { tur: "plan_yeni"; hedef: string }
  | { tur: "dosya_yeni"; dosyaId: string }
  | { tur: "plan_duzenle"; hedef: string }
  | { tur: "rez_duzenle"; rezervasyonId: string; planHedef: string }
  | { tur: "yok"; neden: string };

/** Satirin kaydinin nereye yazilacagi. durum: Rezervasyon Bekleyen paneli aksiyon bilgisi (proformanin acik dosyasi). */
export function rezervasyonHedefi(p: PlanSatiri, durum?: BekleyenDurum | null): PlanRezHedef {
  if (p.kaynak === "siparis") {
    const dosyaId = p.dosya_id || durum?.dosya?.id || null;
    if (dosyaId) return { tur: "dosya_yeni", dosyaId };
    if (/^siparis:(excel|proforma):[0-9a-f-]{36}$/i.test(p.anahtar)) return { tur: "plan_yeni", hedef: p.anahtar };
    // 08.12.2026 kismi rezervasyonun kalani (dosyali siparisin '#kalan' satiri): siparis takibinden yeni sevkiyat dosyasi acilir
    if (p.anahtar.endsWith("#kalan")) return { tur: "yok", neden: "Kalan konteynerler sipariş takibinde: önce \"Sevkiyat aç\" ile dosyasını açın, rezervasyon dosyaya girilir." };
    return { tur: "yok", neden: "Bu siparişin dosyası bulunamadı; sayfayı yenileyin." };
  }
  if (p.kaynak === "sistem") {
    const id = p.rezervasyon_id || (p.anahtar.startsWith("rez:") ? p.anahtar.slice(4) : null);
    return id ? { tur: "rez_duzenle", rezervasyonId: id, planHedef: `rez:${id}` } : { tur: "yok", neden: "Rezervasyon bulunamadı." };
  }
  if (p.rezervasyon_id) return { tur: "rez_duzenle", rezervasyonId: p.rezervasyon_id, planHedef: p.anahtar };
  if (/^excel:[0-9a-f-]{36}$/i.test(p.anahtar)) return { tur: "plan_duzenle", hedef: p.anahtar };
  return { tur: "yok", neden: "Bu satır düzenlenemez." };
}

/** Dosyaya yazilan yol mu (rezervasyon karti kurallari: tum alanlar zorunlu, FOB'da navlun opsiyonel) */
export const dosyaYolu = (h: PlanRezHedef) => h.tur === "dosya_yeni" || h.tur === "rez_duzenle";

const tarihKismi = (iso: string | null | undefined) => (iso ? iso.slice(0, 10) : "");
/** Cut-off saati (yerel saat UTC etiketiyle saklanir): "2026-12-08T10:00:00+00:00" -> "10:00"; 00:00 -> "" */
export function cutoffSaati(iso: string | null | undefined): string {
  const m = iso ? iso.match(/[T ](\d{2}):(\d{2})/) : null;
  return m && !(m[1] === "00" && m[2] === "00") ? `${m[1]}:${m[2]}` : "";
}
const yaz = (n: number | null | undefined) => (n === null || n === undefined ? "" : String(n));

/** Plan satirindan dolu form (duzenleme / bekleyen: siparisin musteri-limani-adedi) */
export function plandanForm(p: PlanSatiri): PlanRezForm {
  return {
    ...BOS_PLAN_REZ_FORMU,
    booking_no: p.kaynak === "siparis" ? "" : p.booking_no || "",
    gemi_adi: p.gemi || "", sefer_no: p.sefer || "", acente_ismi: p.acente || "",
    gemi_kalkis_tarihi: tarihKismi(p.etd),
    talimat_cutoff: tarihKismi(p.talimat_cutoff), talimat_cutoff_saat: cutoffSaati(p.talimat_cutoff),
    beyanname_cutoff: tarihKismi(p.beyan_cutoff), beyanname_cutoff_saat: cutoffSaati(p.beyan_cutoff),
    ekipman_alim_yeri: p.ekipman_alim_yeri || p.ekipman || "", ekipman_alim_tarihi: tarihKismi(p.bos_ekipman_tarihi),
    yuklenme_limani: p.liman || "", varis_limani: p.varis_limani || "", konteyner_adedi: p.konteyner || 0,
    ardiyesiz_giris: tarihKismi(p.ardiyesiz_giris),
    navlun_tutari: yaz(p.navlun), lokal_masraf_tutari: yaz(p.lokal), navlun_para: p.navlun_para === "EUR" ? "EUR" : "USD",
    free_time_gun: yaz(p.free_time_gun), transit_gun: yaz(p.transit_gun),
  };
}

/** Secilen navlun teklifini forma uygular (acente, navlun, para, free time, transit; "28-32" transitte ilk sayi) */
export function teklifiUygula(f: PlanRezForm, n: LimanNavlunu): PlanRezForm {
  const tt = n.transit ? n.transit.match(/^\d{1,3}/)?.[0] || "" : "";
  return {
    ...f, acente_ismi: n.acente, navlun_tutari: String(n.tutar), navlun_para: n.para === "EUR" ? "EUR" : "USD",
    free_time_gun: n.freeTime !== null && n.freeTime !== undefined ? String(n.freeTime) : f.free_time_gun, transit_gun: tt || f.transit_gun,
  };
}

/** Tutar: bos -> null; gecersiz -> NaN. Ortak kural: _shared/sayi-oku.ts tutarOku ("1.780" = 1780, "1780.5" / "1780,5" ondalik). */
export const tutarCoz = (deger: string | number | null | undefined): number | null => tutarOku(deger);

const SAAT = /^([01]\d|2[0-3]):[0-5]\d$/;
const TARIH = /^\d{4}-\d{2}-\d{2}$/;
const tamSayi = (s: string, en: number, ek: number): boolean => /^\d{1,3}$/.test(s.trim()) && Number(s) >= en && Number(s) <= ek;

/**
 * Plan yolunun (dosyasiz) alan denetimi. Zorunlu: booking, konteyner, acente, ardiyesiz giris ya da ETD (bilgiler
 * sonradan tamamlanabilir; kart yolunda ise rezervasyon kartinin tum zorunlu alanlari aranir). enFazlaKonteyner: yeni
 * kayitta siparisin bekleyen adedi.
 */
export function planFormHatalari(f: PlanRezForm, enFazlaKonteyner?: number | null): Record<string, string> {
  const e: Record<string, string> = {};
  const bk = f.booking_no.trim();
  if (!bk) e.booking_no = "Zorunlu alan";
  else if (bk.length < 3 || bk.length > 60) e.booking_no = "3-60 karakter";
  if (!f.konteyner_adedi || f.konteyner_adedi < 1) e.konteyner_adedi = "Zorunlu alan";
  else if (f.konteyner_adedi > 1000) e.konteyner_adedi = "Geçersiz";
  else if (enFazlaKonteyner && f.konteyner_adedi > enFazlaKonteyner) e.konteyner_adedi = `Bekleyen ${enFazlaKonteyner} konteyner`;
  if (!f.acente_ismi.trim()) e.acente_ismi = "Zorunlu alan";
  if (!f.ardiyesiz_giris && !f.gemi_kalkis_tarihi) e.ardiyesiz_giris = "Ardiyesiz giriş ya da ETD girin";
  return { ...e, ...ortakHatalar(f) };
}

/** Iki yolda da gecerli bicim denetimi (tarih, saat, tutar, free time, transit) */
export function ortakHatalar(f: PlanRezForm): Record<string, string> {
  const e: Record<string, string> = {};
  for (const k of ["gemi_kalkis_tarihi", "talimat_cutoff", "beyanname_cutoff", "ekipman_alim_tarihi", "ardiyesiz_giris"] as const) {
    if (f[k] && !TARIH.test(f[k])) e[k] = "Geçersiz tarih";
  }
  if (f.talimat_cutoff_saat && !SAAT.test(f.talimat_cutoff_saat)) e.talimat_cutoff_saat = "SS:DD";
  if (f.beyanname_cutoff_saat && !SAAT.test(f.beyanname_cutoff_saat)) e.beyanname_cutoff_saat = "SS:DD";
  if (f.talimat_cutoff_saat && !f.talimat_cutoff) e.talimat_cutoff = "Saatin tarihi yok";
  if (f.beyanname_cutoff_saat && !f.beyanname_cutoff) e.beyanname_cutoff = "Saatin tarihi yok";
  const n = tutarCoz(f.navlun_tutari), l = tutarCoz(f.lokal_masraf_tutari);
  if (n !== null && (!Number.isFinite(n) || n < 0 || n >= 100000)) e.navlun_tutari = "Geçersiz tutar";
  if (l !== null && (!Number.isFinite(l) || l < 0 || l >= 100000)) e.lokal_masraf_tutari = "Geçersiz tutar";
  if (f.navlun_para !== "USD" && f.navlun_para !== "EUR") e.navlun_para = "USD / EUR";
  if (f.free_time_gun.trim() && !tamSayi(f.free_time_gun, 0, 90)) e.free_time_gun = "0-90 gün";
  if (f.transit_gun.trim() && !tamSayi(f.transit_gun, 0, 120)) e.transit_gun = "0-120 gün";
  return e;
}

const cutoff = (t: string, s: string) => (t ? `${t}T${s || "00:00"}` : null);
const bosNull = (s: string) => s.trim() || null;

/** plan_rezervasyon_kaydet p_veri (sunucu ayni kurallari yeniden denetler) */
export function planVerisi(f: PlanRezForm): Record<string, string | number | null> {
  return {
    booking_no: f.booking_no.trim(), konteyner: f.konteyner_adedi, acente: f.acente_ismi.trim(),
    liman: bosNull(f.yuklenme_limani), ekipman: bosNull(f.ekipman_alim_yeri), gemi: bosNull(f.gemi_adi), sefer: bosNull(f.sefer_no),
    varis_limani: bosNull(f.varis_limani), etd: f.gemi_kalkis_tarihi || null, ardiyesiz_giris: f.ardiyesiz_giris || null,
    bos_ekipman_tarihi: f.ekipman_alim_tarihi || null,
    talimat_cutoff: cutoff(f.talimat_cutoff, f.talimat_cutoff_saat), beyan_cutoff: cutoff(f.beyanname_cutoff, f.beyanname_cutoff_saat),
    navlun: tutarCoz(f.navlun_tutari), lokal: tutarCoz(f.lokal_masraf_tutari), navlun_para: f.navlun_para,
    free_time_gun: f.free_time_gun.trim() ? Number(f.free_time_gun) : null, transit_gun: f.transit_gun.trim() ? Number(f.transit_gun) : null,
  };
}

/** Kart yoluna giden form: tutarlar sade yaziya ("1.780" -> "1780"; kartin sayi okuyucusu noktayi ondalik sayar) */
export function kartFormu(f: PlanRezForm): PlanRezForm {
  const sade = (s: string) => { const n = tutarCoz(s); return n === null || !Number.isFinite(n) ? s : String(n); };
  return { ...f, navlun_tutari: sade(f.navlun_tutari), lokal_masraf_tutari: sade(f.lokal_masraf_tutari) };
}

/** Teklif duzeltme alanlari (panel): tutar zorunlu; free time 0-90; transit "28" ya da "28-32" */
export function teklifHatasi(tutar: string, freeTime: string, transit: string): string | null {
  const t = tutarCoz(tutar);
  if (t === null || !Number.isFinite(t) || t <= 0 || t >= 100000) return "Tutar geçersiz.";
  if (freeTime.trim() && !tamSayi(freeTime, 0, 90)) return "Free time 0-90 gün olmalı.";
  if (transit.trim() && !/^\d{1,3}(-\d{1,3})?$/.test(transit.trim())) return "Transit: 28 ya da 28-32 gibi yazın.";
  return null;
}

/**
 * 02.12.2026 Booking onayi okumasini (rezervasyon-oku) forma uygular. Okunan her alan yazilir (booking'in gercegi);
 * yalniz VARIS LIMANI doluysa korunur (siparisin / dosyanin evraklara basilan yazimi). Donus: yeni form + dolan alanlar
 * (pencere bunlari isaretler; kullanici kontrol edip kaydeder).
 */
export function okumayiFormaUygula(f: PlanRezForm, o: RezervasyonOkuma): { form: PlanRezForm; dolan: Array<keyof PlanRezForm> } {
  const yeni: PlanRezForm = { ...f };
  const dolan: Array<keyof PlanRezForm> = [];
  const yaz = (alan: keyof PlanRezForm, deger: string | number | null) => {
    if (deger === null || deger === "") return;
    (yeni as Record<string, unknown>)[alan] = deger;
    dolan.push(alan);
  };
  const cut = (v: string | null): [string | null, string | null] => (v ? [v.slice(0, 10), v.length > 10 ? v.slice(11, 16) : null] : [null, null]);
  yaz("booking_no", o.booking_no);
  yaz("gemi_adi", o.gemi);
  yaz("sefer_no", o.sefer);
  yaz("acente_ismi", o.acente);
  yaz("yuklenme_limani", o.yukleme_limani);
  if (!f.varis_limani.trim()) yaz("varis_limani", o.varis_limani);
  yaz("konteyner_adedi", o.konteyner_adedi);
  yaz("gemi_kalkis_tarihi", o.etd);
  yaz("ardiyesiz_giris", o.ardiyesiz_giris);
  yaz("ekipman_alim_tarihi", o.bos_ekipman_tarihi);
  yaz("ekipman_alim_yeri", o.ekipman_alim_yeri);
  const [tt, ts] = cut(o.talimat_cutoff);
  yaz("talimat_cutoff", tt); yaz("talimat_cutoff_saat", ts);
  const [bt, bs] = cut(o.beyan_cutoff);
  yaz("beyanname_cutoff", bt); yaz("beyanname_cutoff_saat", bs);
  yaz("free_time_gun", o.free_time_gun === null ? null : String(o.free_time_gun));
  yaz("transit_gun", o.transit_gun === null ? null : String(o.transit_gun));
  return { form: yeni, dolan };
}
