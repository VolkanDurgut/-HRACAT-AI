/**
 * lib/siparis/tahsilat.ts — SIPARIS TAHSILAT DEFTERI (08.12.2026). Saf hesap; veri okuma lib/siparis/veri.ts.
 *
 * Kullanici: "Kalan odemeler sistemde kendini guncellemiyor. Avans geldiginde avans tutari giriliyor fakat gemi vardi,
 * on odemeyi de aldik; onu da girebilmeliyiz."
 * - Avans proforma basina siparis_on_odemeler'de (degismedi). Sonradan gelen odemeler siparis_tahsilatlari'na satir satir:
 *   SEVKIYAT (dosya) bazinda ya da proforma geneli; kayit silinmez, iptal edilir.
 * - Kalan hesabi kalanOdemeleri (supabase/functions/_shared/siparis-odeme.ts) ile; sayfa, pencere ve Excel ayni kural.
 */
import type { SiparisSatiri } from "@/lib/siparis/liste";
import type { BakiyeBilgisi, KalanOdeme, Tahsilat } from "@/lib/siparis/odeme";
import { odemeAlindiMi } from "@/lib/odeme-takibi";

export type TahsilatTuru = "bakiye" | "ara";
export const TAHSILAT_TURU_ADI: Record<TahsilatTuru, string> = { bakiye: "Bakiye", ara: "Ara ödeme" };

export type TahsilatKaydi = {
  id: string; dosya_no: string | null; tur: TahsilatTuru; tarih: string; tutar: number; para: string; aciklama: string | null;
  giren: string | null; olusturma: string; iptal: boolean; iptal_eden: string | null; iptal_tarihi: string | null; iptal_nedeni: string | null;
};

export type TahsilatOzeti = {
  proformaAnahtar: string;
  satirlar: SiparisSatiri[];
  avans: { alindi: boolean; tutar: number | null; para: string | null; tarih: string | null; giren: string | null } | null;
  tahsilatlar: TahsilatKaydi[];
  /** dosya no -> rezervasyonlarinin konsimento durumlari */
  konsimento: Record<string, (string | null)[]>;
  defter: { anahtar: string; odendi: boolean | null; tutar: number | null }[];
};

/** Kalan hesabina giden tahsilat listesi (iptal disi) */
export const aktifTahsilatlar = (o: Pick<TahsilatOzeti, "proformaAnahtar" | "tahsilatlar">): Tahsilat[] =>
  o.tahsilatlar.filter((t) => !t.iptal).map((t) => ({ proforma_anahtar: o.proformaAnahtar, dosya_no: t.dosya_no, tutar: t.tutar, para: t.para }));

export type SevkiyatOdemesi = {
  /** dosya no; null = henuz sevkiyat dosyasi olmayan kisim */
  dosya_no: string | null; booking: string | null; para: string; tutar: number; alinan: number | null; kalan: number | null;
  odendi: boolean; konsimentoSerbest: boolean; bilinmeyen: number;
};

/**
 * Pencere ozeti: proformanin satirlari sevkiyat (dosya) bazinda toplanir. Para birimi satirin para birimi (proformadan);
 * farkli para birimindeki satirlar ayri kalem olur.
 */
export function sevkiyatOdemeleri(satirlar: SiparisSatiri[], kalanlar: Map<string, KalanOdeme>, konsimentoSerbest: (dosyaNo: string) => boolean): SevkiyatOdemesi[] {
  const grup = new Map<string, SevkiyatOdemesi>();
  for (const s of satirlar) {
    if (s.durum === "iptal") continue;
    const para = s.para_birimi || "USD";
    const a = `${s.dosya_no || ""}|${para}`;
    const k = kalanlar.get(s.anahtar);
    const g = grup.get(a) || { dosya_no: s.dosya_no, booking: s.booking_no, para, tutar: 0, alinan: 0, kalan: 0, odendi: true, konsimentoSerbest: !!s.dosya_no && konsimentoSerbest(s.dosya_no), bilinmeyen: 0 };
    g.tutar = yuvarla(g.tutar + (s.tutar || 0));
    if (!k || k.kalan === null) { g.bilinmeyen++; g.odendi = false; }
    else {
      g.kalan = yuvarla((g.kalan ?? 0) + k.kalan);
      g.alinan = yuvarla((g.alinan ?? 0) + (k.alinan ?? 0));
      if (k.durum !== "odendi") g.odendi = false;
    }
    if (!g.booking && s.booking_no) g.booking = s.booking_no;
    grup.set(a, g);
  }
  return Array.from(grup.values()).sort((x, y) => (x.dosya_no ? 0 : 1) - (y.dosya_no ? 0 : 1) || (x.dosya_no || "").localeCompare(y.dosya_no || ""));
}

const yuvarla = (n: number) => Math.round(n * 100) / 100;

type HamBakiye = {
  defter?: { anahtar: string; odendi: boolean | null; tutar: number | string | null }[];
  dosyalar?: { dosya_no: string; konsimento: (string | null)[] | null }[];
  tahsilat?: { proforma_anahtar: string; dosya_no: string | null; tutar: number | string; para: string }[];
};
/** siparis_bakiye_durumu / siparis_tahsilat_ozeti cevabi -> BakiyeBilgisi (08.12.2026 tahsilat defteri dahil) */
export function bakiyeCoz(data: unknown): BakiyeBilgisi {
  const d = (data || {}) as HamBakiye;
  const defter = new Map<string, { odendi: boolean | null; tutar: number | null }>();
  for (const r of d.defter || []) defter.set(r.anahtar, { odendi: r.odendi ?? null, tutar: r.tutar === null || r.tutar === undefined || r.tutar === "" ? null : Number(r.tutar) });
  const dosyaOdendi = new Map<string, boolean>();
  for (const r of d.dosyalar || []) {
    const k = r.konsimento || [];
    dosyaOdendi.set(r.dosya_no, k.length > 0 && k.every((x) => odemeAlindiMi(x)));
  }
  const tahsilat = (d.tahsilat || []).map((t) => ({ proforma_anahtar: t.proforma_anahtar, dosya_no: t.dosya_no || null, tutar: Number(t.tutar), para: t.para }))
    .filter((t) => t.proforma_anahtar && Number.isFinite(t.tutar) && t.tutar > 0);
  return { defter, dosyaOdendi, tahsilat };
}

/**
 * 08.12.2026 ETD/ETA hatirlatmasi tahsilat defterine bagli (kullanici onayi: "odenmis musteriye Hatirlat gorunmesin").
 * Sevkiyat dosyasi basina odeme durumu; kalan hesabi Siparis Listesiyle AYNI (kalanOdemeleri). Dosyanin iptal disi
 * tum satirlari "odendi" ise odendi; bilinen kalanlar para birimine gore toplanir, kalani bilinmeyen satir sayilir.
 * Siparis listesinde satiri olmayan dosya haritada yer almaz (ekran eski kurala, yalniz konsimentoya bakar).
 */
export type DosyaOdemeDurumu = { odendi: boolean; kalan: { para: string; tutar: number }[]; bilinmeyen: number };
export function dosyaOdemeDurumlari(satirlar: Pick<SiparisSatiri, "anahtar" | "dosya_no" | "durum">[], kalanlar: Map<string, KalanOdeme>): Record<string, DosyaOdemeDurumu> {
  const sonuc: Record<string, DosyaOdemeDurumu> = {};
  const toplam: Record<string, Record<string, number>> = {};
  for (const s of satirlar) {
    if (!s.dosya_no || s.durum === "iptal") continue;
    const k = kalanlar.get(s.anahtar);
    const d = (sonuc[s.dosya_no] ||= { odendi: true, kalan: [], bilinmeyen: 0 });
    if (!k || k.kalan === null) { d.odendi = false; d.bilinmeyen++; continue; }
    if (k.durum !== "odendi") d.odendi = false;
    if (k.kalan > 0) {
      const t = (toplam[s.dosya_no] ||= {});
      t[k.para] = yuvarla((t[k.para] || 0) + k.kalan);
    }
  }
  for (const [dosya, d] of Object.entries(sonuc)) {
    d.kalan = Object.entries(toplam[dosya] || {}).filter(([, v]) => v > 0).map(([para, tutar]) => ({ para, tutar }));
    if (d.odendi) d.kalan = [];
  }
  return sonuc;
}
