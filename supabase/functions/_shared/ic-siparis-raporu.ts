/**
 * Ic Piyasa - SATIS & ALIS SIPARIS RAPORU - ORTAK SAF HESAP (30.10.2026; 03.12.2026'da uygulama + edge ortak modulu oldu).
 * Lojistigin her gun elle tuttugu Excel'in ("27.10.2026_SİPARİŞ ALIM RAPORU") iki tablosunun sistemden uretilen hali.
 * Ekran (/ic-piyasa/rapor), Excel ve mail (edge ic-siparis-rapor: Excel + ozet PDF) AYNI satirlari kullanir.
 * Uygulamadaki yol `lib/ic-piyasa/siparis-raporu.ts` buradan ADLARIYLA yeniden disa aktarir (CLAUDE.md "ortak moduller").
 *
 * Kapsam (Excel ile ayni: "AKTIF BEKLEYEN & TAMAMLANAN"): acik siparislerin hepsi + son `tamamlananGun` gunde
 * tamamlananlar (yesil). Iptaller girmez. Toplam tutar = SIPARIS miktari x birim fiyat (Excel'deki "=+G3*J3").
 * Bu dosya Deno'da da calisir: yalniz goreli "./x.ts" importu, Node / Next bagimliligi yok.
 */

// lib/ic-piyasa/alis.ts ile AYNI kucuk yardimcilar (orada da kullaniliyor; esitlik testte: tests/ic-siparis-raporu-ozet.test.ts)
export type AlisTeslim = "adresten" | "fabrika";
export type ParaBirimi = "TRY" | "USD" | "EUR";
export const PARA_SEMBOL: Record<ParaBirimi, string> = { TRY: "TL", USD: "USD", EUR: "EUR" };
/** "BUĞDAY" + "1222" -> "BUĞDAY (1222)" */
export function alisUrunYazi(a: { urun: string; urun_kodu?: string | null }): string {
  return a.urun_kodu ? `${a.urun} (${a.urun_kodu})` : a.urun;
}
/** 0 -> "PEŞİN", 30 -> "30 GÜN" */
export function vadeExcelYazi(g: number | null | undefined): string {
  if (g === null || g === undefined) return "";
  return g === 0 ? "PEŞİN" : `${g} GÜN`;
}

export type RaporSatisGirdi = {
  id: string;
  is_emri_no: string;
  durum: "acik" | "tamamlandi" | "iptal";
  kapanis_zamani: string | null;
  olusturma: string;
  siparis_tarihi: string | null;
  musteri: string;
  musteri_siparis_no: string | null;
  urun: string;
  ambalaj: string | null;
  hedef_tur: "kg" | "arac";
  hedef_kg: number | null;
  hedef_arac: number | null;
  birim_fiyat: number | null;
  vade_gun: number | null;
  teslim: string | null;
  teslim_suresi_gun: number | null;
  /** Bu is emrine girilen araclarin net toplami + sayisi */
  sevk_kg: number;
  sevk_arac: number;
  /** En az bir araci TMO'dan dogrudan (alis teslimine bagli) mi geldi */
  dogrudan: boolean;
};

export type RaporAlisGirdi = {
  id: string;
  alis_no: string;
  durum: "acik" | "tamamlandi" | "iptal";
  kapanis_zamani: string | null;
  olusturma: string;
  siparis_tarihi: string;
  tedarikci: string;
  depo: string | null;
  tedarikci_siparis_no: string | null;
  urun: string;
  urun_kodu: string | null;
  miktar_kg: number;
  birim_fiyat: number | null;
  para_birimi: ParaBirimi;
  vade_gun: number | null;
  termin: string | null;
  teslim: AlisTeslim;
  alinan_kg: number;
  alinan_arac: number;
};

export type RaporSatisSatiri = {
  id: string;
  kayitNo: string;
  fisTarihi: string; // YYYY-MM-DD
  cari: string;
  siparisNo: string;
  malzeme: string;
  /** Yalin urun adi (ambalajsiz; ozet PDF'inde urun dagilimi - Excel'de yok) */
  urun: string;
  birim: "KG";
  siparisKg: number | null;
  /** Hedef arac sayisiyla acilan is emri ("3 araç") */
  siparisArac: number | null;
  sevkKg: number;
  /** Sevk edilen arac sayisi (arac hedefli is emrinde ilerleme; Excel'de yok) */
  sevkArac: number;
  bekleyenKg: number | null;
  birimFiyat: number | null;
  vade: string;
  tutar: number | null;
  termin: string;
  teslim: string;
  tamamlandi: boolean;
};

export type RaporAlisSatiri = {
  id: string;
  kayitNo: string;
  fisTarihi: string;
  cari: string;
  siparisNo: string;
  malzeme: string;
  urun: string;
  birim: "KG";
  siparisKg: number;
  alinanKg: number;
  bekleyenKg: number;
  birimFiyat: number | null;
  paraBirimi: ParaBirimi;
  vade: string;
  termin: string | null; // YYYY-MM-DD
  teslim: string;
  tutar: number | null;
  tamamlandi: boolean;
};

/** ISO zaman -> TR takvim gunu "YYYY-MM-DD" */
export function trGun(iso: string): string {
  return new Date(iso).toLocaleDateString("en-CA", { timeZone: "Europe/Istanbul" });
}

/** "YYYY-MM-DD" gunune n gun ekler (saat dilimi etkisiz). */
export function gunEkle(gun: string, n: number): string {
  const [y, m, d] = gun.split("-").map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + n));
  return t.toISOString().slice(0, 10);
}

/** Satis teslim yazimi Excel'deki gibi: "Adrese Teslim" -> "ADRESE", "Fabrika Teslim" -> "FABRİKA" */
export function satisTeslimYazi(teslim: string | null, dogrudan: boolean): string {
  if (dogrudan) return "TMO";
  const t = (teslim || "").trim();
  if (!t) return "";
  const k = t.toLocaleLowerCase("tr");
  if (k.startsWith("adres")) return "ADRESE";
  if (k.startsWith("fabrika")) return "FABRİKA";
  return t.toLocaleUpperCase("tr");
}

/** Raporda gorunur mu: acik hepsi; tamamlanan son `gun` gunde kapandiysa. */
function gorunur(durum: string, kapanis: string | null, bugun: string, gun: number): boolean {
  if (durum === "acik") return true;
  if (durum !== "tamamlandi") return false;
  if (gun < 0) return true; // tumu
  if (!kapanis) return false;
  return trGun(kapanis) >= gunEkle(bugun, -gun);
}

export function satisSatirlari(girdiler: RaporSatisGirdi[], bugun: string, tamamlananGun: number): RaporSatisSatiri[] {
  return girdiler
    .filter((e) => gorunur(e.durum, e.kapanis_zamani, bugun, tamamlananGun))
    .map((e) => {
      const kg = e.hedef_tur === "kg" && e.hedef_kg !== null ? Number(e.hedef_kg) : null;
      const fiyat = e.birim_fiyat === null || e.birim_fiyat === undefined ? null : Number(e.birim_fiyat);
      const sevk = Number(e.sevk_kg) || 0;
      // Tutar: siparis kg x fiyat; arac hedefli is emrinde siparis kg yok -> sevk edilen x fiyat
      const tutarTaban = kg ?? (e.hedef_tur === "arac" ? sevk : null);
      return {
        id: e.id,
        kayitNo: e.is_emri_no,
        fisTarihi: e.siparis_tarihi || trGun(e.olusturma),
        cari: e.musteri,
        siparisNo: e.musteri_siparis_no || "",
        malzeme: e.ambalaj ? `${e.urun} ${e.ambalaj}` : e.urun,
        urun: e.urun,
        birim: "KG" as const,
        siparisKg: kg,
        siparisArac: e.hedef_tur === "arac" ? e.hedef_arac : null,
        sevkKg: sevk,
        sevkArac: Number(e.sevk_arac) || 0,
        bekleyenKg: kg === null ? null : Math.max(0, kg - sevk),
        birimFiyat: fiyat,
        vade: vadeExcelYazi(e.vade_gun),
        tutar: fiyat === null || tutarTaban === null ? null : Math.round(tutarTaban * fiyat * 100) / 100,
        termin: e.teslim_suresi_gun ? `${e.teslim_suresi_gun} GÜN` : "",
        teslim: satisTeslimYazi(e.teslim, e.dogrudan),
        tamamlandi: e.durum === "tamamlandi",
      };
    })
    .sort((a, b) => a.fisTarihi.localeCompare(b.fisTarihi) || a.kayitNo.localeCompare(b.kayitNo));
}

export function alisSatirlari(girdiler: RaporAlisGirdi[], bugun: string, tamamlananGun: number): RaporAlisSatiri[] {
  return girdiler
    .filter((a) => gorunur(a.durum, a.kapanis_zamani, bugun, tamamlananGun))
    .map((a) => {
      const kg = Number(a.miktar_kg) || 0;
      const alinan = Number(a.alinan_kg) || 0;
      const fiyat = a.birim_fiyat === null || a.birim_fiyat === undefined ? null : Number(a.birim_fiyat);
      const siparisNo = [a.depo ? `DEPO: ${a.depo}` : "", a.tedarikci_siparis_no || ""].filter(Boolean).join(" · ");
      return {
        id: a.id,
        kayitNo: a.alis_no,
        fisTarihi: a.siparis_tarihi,
        cari: a.tedarikci,
        siparisNo,
        malzeme: alisUrunYazi(a),
        urun: a.urun,
        birim: "KG" as const,
        siparisKg: kg,
        alinanKg: alinan,
        bekleyenKg: Math.max(0, kg - alinan),
        birimFiyat: fiyat,
        paraBirimi: a.para_birimi,
        vade: vadeExcelYazi(a.vade_gun),
        termin: a.termin,
        teslim: a.teslim === "fabrika" ? "FABRİKAYA" : "ADRESTEN",
        tutar: fiyat === null ? null : Math.round(kg * fiyat * 100) / 100,
        tamamlandi: a.durum === "tamamlandi",
      };
    })
    .sort((a, b) => a.fisTarihi.localeCompare(b.fisTarihi) || a.kayitNo.localeCompare(b.kayitNo));
}

export type RaporToplam = { siparisKg: number; gerceklesenKg: number; bekleyenKg: number; tutar: Record<string, number>; satir: number; tamamlanan: number };

export function satisToplami(satirlar: RaporSatisSatiri[]): RaporToplam {
  const t: RaporToplam = { siparisKg: 0, gerceklesenKg: 0, bekleyenKg: 0, tutar: {}, satir: satirlar.length, tamamlanan: 0 };
  for (const s of satirlar) {
    t.siparisKg += s.siparisKg || 0;
    t.gerceklesenKg += s.sevkKg;
    if (!s.tamamlandi) t.bekleyenKg += s.bekleyenKg || 0;
    if (s.tutar !== null) t.tutar.TRY = (t.tutar.TRY || 0) + s.tutar;
    if (s.tamamlandi) t.tamamlanan += 1;
  }
  return t;
}

export function alisToplami(satirlar: RaporAlisSatiri[]): RaporToplam {
  const t: RaporToplam = { siparisKg: 0, gerceklesenKg: 0, bekleyenKg: 0, tutar: {}, satir: satirlar.length, tamamlanan: 0 };
  for (const s of satirlar) {
    t.siparisKg += s.siparisKg;
    t.gerceklesenKg += s.alinanKg;
    if (!s.tamamlandi) t.bekleyenKg += s.bekleyenKg;
    if (s.tutar !== null) t.tutar[s.paraBirimi] = (t.tutar[s.paraBirimi] || 0) + s.tutar;
    if (s.tamamlandi) t.tamamlanan += 1;
  }
  return t;
}

// ---------------------------------------------------------------------------
// Ham kayitlardan rapor girdileri (03.12.2026): /ic-piyasa/rapor sayfasindaki birlestirmenin AYNISI; ekran ve mail ayni
// rakamlari uretir. Yuklenen = arac toplami + siparisler arasi devir (04.11.2026). Bir satis araci alis teslimine bagliysa
// (TMO'dan dogrudan) is emri "dogrudan" sayilir (teslim yazisi "TMO"); bu yalniz alis kayitlari okunabildiyse bilinir.
// ---------------------------------------------------------------------------
export type HamIsEmri = Omit<RaporSatisGirdi, "musteri" | "sevk_kg" | "sevk_arac" | "dogrudan"> & {
  devir_kg?: number | string | null;
  ic_musteriler: { unvan: string } | null;
};
export type HamSevk = { id: string; is_emri_id: string; net_kg: number | string };
export type HamAlis = Omit<RaporAlisGirdi, "tedarikci" | "alinan_kg" | "alinan_arac"> & { ic_tedarikciler: { unvan: string } | null };
export type HamTeslim = { alis_id: string; net_kg: number | string; gecmis: boolean; sevk_id: string | null };

export function raporGirdileri(h: { emirler: HamIsEmri[]; sevkler: HamSevk[]; alislar: HamAlis[] | null; teslimler: HamTeslim[] | null }): {
  satis: RaporSatisGirdi[];
  alis: RaporAlisGirdi[];
} {
  const sevkKg = new Map<string, number>(h.emirler.map((e) => [e.id, Number(e.devir_kg || 0)]));
  const sevkArac = new Map<string, number>();
  const sevkEmri = new Map<string, string>();
  const emirIdleri = new Set(h.emirler.map((e) => e.id));
  for (const s of h.sevkler) {
    if (!emirIdleri.has(s.is_emri_id)) continue;
    sevkKg.set(s.is_emri_id, (sevkKg.get(s.is_emri_id) || 0) + Number(s.net_kg));
    sevkArac.set(s.is_emri_id, (sevkArac.get(s.is_emri_id) || 0) + 1);
    sevkEmri.set(s.id, s.is_emri_id);
  }
  const dogrudanEmir = new Set<string>();
  const alis: RaporAlisGirdi[] = [];
  if (h.alislar) {
    const kg = new Map<string, number>();
    const arac = new Map<string, number>();
    const alisIdleri = new Set(h.alislar.map((a) => a.id));
    for (const t of h.teslimler || []) {
      if (!alisIdleri.has(t.alis_id)) continue;
      kg.set(t.alis_id, (kg.get(t.alis_id) || 0) + Number(t.net_kg));
      if (!t.gecmis) arac.set(t.alis_id, (arac.get(t.alis_id) || 0) + 1);
      const emir = t.sevk_id ? sevkEmri.get(t.sevk_id) : undefined;
      if (emir) dogrudanEmir.add(emir);
    }
    for (const { ic_tedarikciler, ...a } of h.alislar) {
      alis.push({ ...a, tedarikci: ic_tedarikciler?.unvan || "-", alinan_kg: kg.get(a.id) || 0, alinan_arac: arac.get(a.id) || 0 });
    }
  }
  const satis = h.emirler.map(({ ic_musteriler, devir_kg: _devir, ...e }) => ({
    ...e, musteri: ic_musteriler?.unvan || "-", sevk_kg: sevkKg.get(e.id) || 0, sevk_arac: sevkArac.get(e.id) || 0, dogrudan: dogrudanEmir.has(e.id),
  }));
  return { satis, alis };
}

/** Okuma alanlari (ekran ve edge ayni sutunlari ister) */
export const RAPOR_IS_EMRI_ALANLARI = "id, is_emri_no, durum, kapanis_zamani, olusturma, siparis_tarihi, musteri_siparis_no, urun, ambalaj, hedef_tur, hedef_kg, hedef_arac, birim_fiyat, vade_gun, teslim, teslim_suresi_gun, devir_kg, ic_musteriler(unvan)";
export const RAPOR_ALIS_ALANLARI = "id, alis_no, durum, kapanis_zamani, olusturma, siparis_tarihi, depo, tedarikci_siparis_no, urun, urun_kodu, miktar_kg, birim_fiyat, para_birimi, vade_gun, termin, teslim, ic_tedarikciler(unvan)";
