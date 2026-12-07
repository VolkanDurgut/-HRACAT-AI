/**
 * YUKLEME PLANI -> REZERVASYON KARTI + NAVLUN GIRISI (08.12.2026). Saf hesap (veri / ag yok). Test: tests/plan-rezervasyon-senkron.test.ts.
 *
 * Kullanici: "Yukleme plani eklendiginde rezervasyonlar otomatik girilsin. Daha sonrasinda ilgili acentelerin navlun tutarlarinin
 * girilebilmesi icin operation@unex.com.tr adresine mail gonderilsin ... Lokaller otomatik olarak 400 gelsin. Manuel olarak da
 * degistirilebilsin." Karar: "Plan esas, onizlemede goster".
 *
 * Kural veritabaninda TEK yerde (plan_rez_hedefi_ic; migration 20261208090000): onizleme (yukleme_plani_rez_onizle) ve aktarim
 * (yukleme_plani_aktar) ayni fonksiyonu kullanir. Buradaki kod yalniz gosterim ve gonderilecek satir secimidir.
 *   guncelle: ayni booking'li kartta plandan FARKLI alanlar (bos plan alani karti silmez; kalkmis gemiye dokunulmaz)
 *   olustur : kart yok, ETD bugun / sonra, proformanin acik ve booking'siz dosyasi var -> kart acilir
 *   yok     : kart acilamadi (neden yazilir; or. dosya acilmamis)
 */
import type { PlanExcelSatiri, PlanOnizleme } from "@/lib/siparis/plan-excel";
import type { LimanNavlunu } from "@/lib/siparis/plan-bekleyen";

export type RezAlan = { alan: string; kolon: string; eski: string | null; yeni: string | null };
export type RezOnizleme = {
  booking_no: string;
  musteri: string | null;
  tur: "guncelle" | "olustur" | "yok";
  dosya_no: string | null;
  proforma_no: string | null;
  neden: string | null;
  etd: string | null;
  konteyner: number | null;
  alanlar: RezAlan[];
};

const metinMi = (v: unknown): string | null => (v === null || v === undefined || v === "" ? null : String(v));
const bk = (s: string) => s.replace(/\s/g, "").toUpperCase();

export function rezOnizlemeNormalize(data: unknown): RezOnizleme[] {
  if (!Array.isArray(data)) return [];
  return data.flatMap((x): RezOnizleme[] => {
    const r = (x || {}) as Record<string, unknown>;
    const tur = r.tur === "guncelle" || r.tur === "olustur" ? r.tur : "yok";
    const booking = metinMi(r.booking_no);
    if (!booking) return [];
    const alanlar = Array.isArray(r.alanlar) ? (r.alanlar as Record<string, unknown>[]).map((a) => ({
      alan: String(a.alan ?? ""), kolon: String(a.kolon ?? ""), eski: metinMi(a.eski), yeni: metinMi(a.yeni),
    })) : [];
    const k = Number(r.konteyner);
    return [{
      booking_no: booking, musteri: metinMi(r.musteri), tur, dosya_no: metinMi(r.dosya_no), proforma_no: metinMi(r.proforma_no),
      neden: metinMi(r.neden), etd: metinMi(r.etd), konteyner: Number.isFinite(k) && r.konteyner !== null ? k : null, alanlar,
    }];
  });
}

/** "2026-12-05" -> "05.12.2026"; "2026-12-08 10:00" -> "08.12.2026 10:00" (00:00 yazilmaz); tutar -> "1.450" */
export function rezDegerGoster(kolon: string, v: string | null): string {
  if (v === null || v === "") return "—";
  const m = v.match(/^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?/);
  if (m) return `${m[3]}.${m[2]}.${m[1]}${m[4] && !(m[4] === "00" && m[5] === "00") ? ` ${m[4]}:${m[5]}` : ""}`;
  if (kolon === "dosya_navlun" || kolon === "dosya_lokal") {
    const n = Number(v);
    if (Number.isFinite(n)) return n.toLocaleString("tr-TR", { maximumFractionDigits: 2 });
  }
  return v;
}

/** Kart islemi olan (guncelle / olustur) onizleme satirlari */
export const rezIslemleri = (l: RezOnizleme[]) => l.filter((r) => r.tur === "guncelle" || r.tur === "olustur");

/**
 * Aktarima gidecek satirlar: plandaki degisiklikler (planOnizleme.gonderilecek) + plani ayni olsa da karti degisecek booking'ler
 * (onizlemede kaldirilanlar haric). Sira Excel sirasidir.
 */
export function gonderilecekSatirlar(excel: PlanExcelSatiri[], plan: PlanOnizleme, rez: RezOnizleme[], haric: ReadonlySet<string>): PlanExcelSatiri[] {
  const planda = new Set(plan.gonderilecek.map((s) => bk(s.booking_no)));
  const kartta = new Set(rezIslemleri(rez).map((r) => bk(r.booking_no)).filter((k) => !haric.has(k)));
  return excel.filter((s) => planda.has(bk(s.booking_no)) || kartta.has(bk(s.booking_no)));
}
export const bookingAnahtari = bk;

export type PlanAktarSonucu = {
  eklenen: number; guncellenen: number; ayni: number;
  rez_guncellenen: number; rez_eklenen: number; rez_dosyalar: string[];
  rez: Array<{ booking_no: string; tur: string; dosya_no: string | null }>;
};

export function aktarSonucuNormalize(data: unknown): PlanAktarSonucu {
  const r = (data || {}) as Record<string, unknown>;
  const n = (v: unknown) => (Number.isFinite(Number(v)) ? Number(v) : 0);
  return {
    eklenen: n(r.eklenen), guncellenen: n(r.guncellenen), ayni: n(r.ayni),
    rez_guncellenen: n(r.rez_guncellenen), rez_eklenen: n(r.rez_eklenen),
    rez_dosyalar: Array.isArray(r.rez_dosyalar) ? (r.rez_dosyalar as unknown[]).map(String) : [],
    rez: Array.isArray(r.rez) ? (r.rez as Record<string, unknown>[]).map((x) => ({ booking_no: String(x.booking_no ?? ""), tur: String(x.tur ?? ""), dosya_no: metinMi(x.dosya_no) })) : [],
  };
}

export function aktarimMesaji(r: PlanAktarSonucu): string {
  const parca = [`Yükleme planı aktarıldı: ${r.eklenen} yeni, ${r.guncellenen} güncellendi, ${r.ayni} aynı.`];
  if (r.rez_eklenen || r.rez_guncellenen) {
    const yeni = r.rez.filter((x) => x.tur === "olustur").map((x) => `${x.booking_no}${x.dosya_no ? ` (${x.dosya_no})` : ""}`);
    parca.push(`Rezervasyon: ${r.rez_eklenen} kart açıldı${yeni.length ? ` [${yeni.join(", ")}]` : ""}, ${r.rez_guncellenen} kart güncellendi.`);
  }
  return parca.join(" ");
}

// --------------------------------------------------------------------------- navlun girisi

/** Kullanici: "Lokaller otomatik olarak 400 gelsin. Manuel olarak da degistirilebilsin." */
export const LOKAL_VARSAYILAN = 400;

export type NavlunBekleyen = {
  plan_id: string; booking_no: string; musteri: string | null; varis_limani: string | null; acente: string | null;
  konteyner: number | null; etd: string | null; dosya_id: string | null; dosya_no: string | null; para: string;
  lokal: number | null; bildirim_tarihi: string | null;
};

export function navlunBekleyenNormalize(data: unknown): NavlunBekleyen[] {
  if (!Array.isArray(data)) return [];
  return (data as Record<string, unknown>[]).filter((r) => r && r.plan_id).map((r) => {
    const sayi = (v: unknown) => (v === null || v === undefined || v === "" || !Number.isFinite(Number(v)) ? null : Number(v));
    return {
      plan_id: String(r.plan_id), booking_no: String(r.booking_no ?? ""), musteri: metinMi(r.musteri), varis_limani: metinMi(r.varis_limani),
      acente: metinMi(r.acente), konteyner: sayi(r.konteyner), etd: metinMi(r.etd), dosya_id: metinMi(r.dosya_id), dosya_no: metinMi(r.dosya_no),
      para: metinMi(r.para) || "USD", lokal: sayi(r.lokal), bildirim_tarihi: metinMi(r.bildirim_tarihi),
    };
  });
}

/** Navlun / lokal girdisi denetimi (plan_navlun_kaydet ile ayni sinirlar). tutar: lib/sayi-oku tutarOku sonucu. */
export function navlunGirdiHatasi(navlun: number | null, lokal: number | null): string | null {
  if (navlun === null || !(navlun > 0)) return "Navlun tutarını girin.";
  if (navlun >= 100000) return "Navlun tutarı çok yüksek.";
  if (lokal === null || lokal < 0) return "Lokal masrafı girin (0 olabilir).";
  if (lokal >= 100000) return "Lokal masraf çok yüksek.";
  return null;
}

const kat = (s: string | null | undefined) => (s || "").toLocaleUpperCase("tr").replace(/[^A-Z0-9İŞĞÜÖÇ]/g, "");

/** Panelde liman teklifleri: ayni acentenin teklifi once (DRAFT/MAERSK -> MAERSK teklifi), sonra ucuzdan */
export function acenteOncelikli(teklifler: LimanNavlunu[], acente: string | null): LimanNavlunu[] {
  const a = kat(acente);
  if (!a) return teklifler;
  const uyar = (t: LimanNavlunu) => { const k = kat(t.acente); return !!k && (a.includes(k) || k.includes(a)); };
  return [...teklifler.filter(uyar), ...teklifler.filter((t) => !uyar(t))];
}
