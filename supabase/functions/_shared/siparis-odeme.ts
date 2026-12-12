/**
 * SIPARIS LISTESI - KALAN ODEME (21.11.2026). Saf hesap (veri / ag yok); sayfa ve Excel indir ayni kurali kullanir.
 * Test: tests/siparis-kalan-odeme.test.ts.
 *
 * Kullanici: "Siparis listesinde kalan odemeler belirtilmeli. Ayni sekilde siparis listesi excelinde de."
 *
 * Kural (satir bazinda; on odeme PROFORMA bazinda tutulur ve her satira ayni tutar olarak gelir):
 *  - Proforma toplami = ayni proformanin (revize eki "R" yok sayilir) iptal disi satirlarinin tutar toplami.
 *  - Satirin on odeme payi = on odeme x satir tutari / proforma toplami (ayni para biriminde; farkliysa hesaplanmaz).
 *  - Kalan = satir tutari - on odeme payi.
 *  - Bakiye alindi -> kalan 0: Excel "Bakiye" sutunu DOGRU ya da sistem dosyasinin konsimento durumu "odeme alindi"
 *    (Telex / Seawaybill / Vesaik; tum rezervasyonlarinda).
 *  - Onay bekleyen: henuz odeme yok, kalan = tutar ("tamami").
 *  - On odemesi alindi ama tutari girilmemis: Excel'e yazilmis kalan tutar varsa o, yoksa "bilinmiyor".
 *  - 08.12.2026 TAHSILAT DEFTERI (siparis_tahsilatlari): sonradan gelen odemeler (bakiye / ara odeme). Sevkiyata (dosya)
 *    bagli odeme o dosyanin satirlarina, proforma geneli odeme proformanin satirlarina TUTAR ORANINDA dagilir (yalniz ayni
 *    para birimi). Alinan = avans payi + tahsilat payi; Kalan = tutar - alinan; kalan kurusa inince "odendi".
 */
import type { SiparisSatiri } from "./siparis-liste.ts";

export type BakiyeBilgisi = {
  /** siparis_defteri satiri ("excel:<id>") -> Excel "Bakiye" sutunu */
  defter: Map<string, { odendi: boolean | null; tutar: number | null }>;
  /** dosya no -> sistemde odeme alindi mi (konsimento) */
  dosyaOdendi: Map<string, boolean>;
  /** 08.12.2026 tahsilat defteri (iptal disi): proforma anahtari (SQL siparis_anahtar), sevkiyat dosyasi (yoksa proforma geneli) */
  tahsilat?: Tahsilat[];
};
export type Tahsilat = { proforma_anahtar: string; dosya_no: string | null; tutar: number; para: string };

export type KalanDurumu = "odendi" | "bekliyor" | "tamami" | "bilinmiyor";
export type KalanOdeme = {
  /** Satira dusen on odeme (bilinmiyorsa null) */
  onOdemePayi: number | null;
  /** Kalan tutar (satirin para biriminde; bilinmiyorsa null) */
  kalan: number | null;
  /** 08.12.2026 alinan toplam = avans payi + tahsilat payi (odendi -> satir tutari; bilinmiyorsa null) */
  alinan: number | null;
  /** 08.12.2026 tahsilat defterinden satira dusen (avans haric) */
  tahsilat: number;
  para: string;
  durum: KalanDurumu;
  /** Kisa aciklama (ipucu / Excel) */
  not: string | null;
};

/** Konsimento "odeme alindi" = Telex / Seawaybill / Vesaik (ETD-ETA Excel'i ile ayni; lib/odeme-takibi.ts buradan alir). */
const ODEME_ALINDI: ReadonlySet<string> = new Set(["telex", "seawaybill", "vesaik"]);
export function odemeAlindiMi(durum: string | null | undefined): boolean {
  return !!durum && ODEME_ALINDI.has(durum);
}

type HamBakiye = {
  defter?: { anahtar: string; odendi: boolean | null; tutar: number | string | null }[];
  dosyalar?: { dosya_no: string; konsimento: (string | null)[] | null }[];
  tahsilat?: { proforma_anahtar: string; dosya_no: string | null; tutar: number | string; para: string }[];
};
/**
 * siparis_bakiye_durumu(_veri) / siparis_tahsilat_ozeti cevabi -> BakiyeBilgisi (08.12.2026 tahsilat defteri dahil).
 * 12.12.2026: sayfa (lib/siparis/tahsilat.ts) ve siparis-rapor maili ayni cozumu kullanir.
 */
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

const yuvarla = (n: number) => Math.round(n * 100) / 100;
export const proformaGrubu = (no: string | null | undefined) => (no || "").replace(/\s/g, "").toUpperCase().replace(/(\d)R\d?$/, "$1");

type Satir = Pick<SiparisSatiri, "anahtar" | "proforma_no" | "durum" | "tutar" | "para_birimi" | "on_odeme" | "on_odeme_tutar" | "on_odeme_para" | "dosya_no">;

const tahsilatAnahtari = (no: string | null | undefined) =>
  (no || "").replace(/\s/g, "").toUpperCase().replace(/([0-9]{6})R[0-9]?$/, "$1");

export function kalanOdemeleri(liste: Satir[], bakiye: BakiyeBilgisi = { defter: new Map(), dosyaOdendi: new Map() }): Map<string, KalanOdeme> {
  const toplam = new Map<string, number>();
  const onOdeme = new Map<string, { tutar: number; para: string | null }>();
  // tahsilat dagitimi icin: proforma (SQL anahtari) ve dosya basina ayni para birimindeki satir tutari toplami
  const pkToplam = new Map<string, number>();
  const dosyaToplam = new Map<string, number>();
  for (const s of liste) {
    if (s.durum === "iptal") continue;
    const g = proformaGrubu(s.proforma_no);
    if (!g) continue;
    toplam.set(g, (toplam.get(g) || 0) + (s.tutar || 0));
    if (s.on_odeme && s.on_odeme_tutar !== null && s.on_odeme_tutar > 0 && !onOdeme.has(g)) onOdeme.set(g, { tutar: s.on_odeme_tutar, para: s.on_odeme_para });
    const para = s.para_birimi || "USD";
    const pk = `${tahsilatAnahtari(s.proforma_no)}|${para}`;
    pkToplam.set(pk, (pkToplam.get(pk) || 0) + (s.tutar || 0));
    if (s.dosya_no) dosyaToplam.set(`${s.dosya_no}|${para}`, (dosyaToplam.get(`${s.dosya_no}|${para}`) || 0) + (s.tutar || 0));
  }
  // tahsilat: dosya bazinda ve proforma geneli (ayni para birimi)
  const tDosya = new Map<string, number>();
  const tProforma = new Map<string, number>();
  for (const t of bakiye.tahsilat || []) {
    if (!(t.tutar > 0)) continue;
    if (t.dosya_no) tDosya.set(`${t.dosya_no}|${t.para}`, (tDosya.get(`${t.dosya_no}|${t.para}`) || 0) + t.tutar);
    else tProforma.set(`${tahsilatAnahtari(t.proforma_anahtar)}|${t.para}`, (tProforma.get(`${tahsilatAnahtari(t.proforma_anahtar)}|${t.para}`) || 0) + t.tutar);
  }
  const tahsilatPayi = (s: Satir, para: string): number => {
    if (!s.tutar || s.tutar <= 0) return 0;
    let p = 0;
    if (s.dosya_no) {
      const k = `${s.dosya_no}|${para}`;
      const top = dosyaToplam.get(k) || 0;
      if (top > 0) p += ((tDosya.get(k) || 0) * s.tutar) / top;
    }
    const k2 = `${tahsilatAnahtari(s.proforma_no)}|${para}`;
    const top2 = pkToplam.get(k2) || 0;
    if (top2 > 0) p += ((tProforma.get(k2) || 0) * s.tutar) / top2;
    return yuvarla(p);
  };
  const sonuc = new Map<string, KalanOdeme>();
  for (const s of liste) {
    if (s.durum === "iptal") continue;
    const para = s.para_birimi || "USD";
    const defter = bakiye.defter.get(s.anahtar);
    const tp = tahsilatPayi(s, para);
    const ekle = (k: Omit<KalanOdeme, "para" | "alinan" | "tahsilat">) => {
      // tahsilat: bilinen kalandan duser; kalan kurusa inerse odendi. Bilinmeyen kalanda tahsilat tutarin tamamini karsiliyorsa odendi.
      if (k.durum === "odendi") { sonuc.set(s.anahtar, { ...k, para, alinan: s.tutar, tahsilat: tp }); return; }
      if (tp > 0 && s.tutar !== null) {
        const pay = k.onOdemePayi ?? (k.kalan !== null ? yuvarla(s.tutar - k.kalan) : null);
        if (pay !== null || tp >= s.tutar - 0.01) {
          const alinan = yuvarla((pay ?? 0) + tp);
          const kalan = yuvarla(Math.max(0, s.tutar - alinan));
          if (kalan <= 0.01) { sonuc.set(s.anahtar, { onOdemePayi: k.onOdemePayi, kalan: 0, durum: "odendi", not: "Ödeme tamam (tahsilat)", para, alinan: s.tutar, tahsilat: tp }); return; }
          sonuc.set(s.anahtar, { onOdemePayi: k.onOdemePayi, kalan, durum: "bekliyor", not: k.not, para, alinan, tahsilat: tp });
          return;
        }
      }
      const alinan = k.onOdemePayi !== null ? yuvarla(k.onOdemePayi + tp) : k.kalan !== null && s.tutar !== null ? yuvarla(s.tutar - k.kalan + tp) : null;
      sonuc.set(s.anahtar, { ...k, para, alinan, tahsilat: tp });
    };
    if (s.tutar === null) { ekle({ onOdemePayi: null, kalan: null, durum: "bilinmiyor", not: "Satır tutarı yok" }); continue; }
    const odendi = defter?.odendi === true || (!!s.dosya_no && bakiye.dosyaOdendi.get(s.dosya_no) === true);
    if (odendi) { ekle({ onOdemePayi: null, kalan: 0, durum: "odendi", not: defter?.odendi === true ? "Bakiye alındı (Excel)" : "Bakiye alındı (konşimento)" }); continue; }
    if (s.durum === "onay_bekliyor") { ekle({ onOdemePayi: 0, kalan: yuvarla(s.tutar), durum: "tamami", not: "Ön ödeme / onay bekleniyor" }); continue; }
    const g = proformaGrubu(s.proforma_no);
    const oo = onOdeme.get(g);
    const t = toplam.get(g) || 0;
    if (s.on_odeme && oo && (!oo.para || oo.para === para) && t > 0) {
      const pay = yuvarla(Math.min(oo.tutar, (oo.tutar * s.tutar) / t));
      ekle({ onOdemePayi: pay, kalan: yuvarla(Math.max(0, s.tutar - pay)), durum: "bekliyor", not: null });
      continue;
    }
    if (defter?.tutar !== null && defter?.tutar !== undefined) {
      ekle({ onOdemePayi: yuvarla(Math.max(0, s.tutar - defter.tutar)), kalan: yuvarla(defter.tutar), durum: "bekliyor", not: "Excel bakiyesi" });
      continue;
    }
    if (s.on_odeme && oo && oo.para && oo.para !== para) {
      ekle({ onOdemePayi: null, kalan: null, durum: "bilinmiyor", not: `Ön ödeme ${oo.para}, sipariş ${para}` });
      continue;
    }
    if (s.on_odeme) { ekle({ onOdemePayi: null, kalan: null, durum: "bilinmiyor", not: "Ön ödeme tutarı girilmemiş" }); continue; }
    ekle({ onOdemePayi: 0, kalan: yuvarla(s.tutar), durum: "bekliyor", not: null });
  }
  return sonuc;
}

/** Para birimine gore kalan toplami (bilinmeyenler sayilmaz; adet ayrica). */
export function kalanToplami(satirlar: Pick<SiparisSatiri, "anahtar">[], kalanlar: Map<string, KalanOdeme>): { toplam: Record<string, number>; bilinmeyen: number } {
  const toplam: Record<string, number> = {};
  let bilinmeyen = 0;
  for (const s of satirlar) {
    const k = kalanlar.get(s.anahtar);
    if (!k) continue;
    if (k.kalan === null) { bilinmeyen++; continue; }
    if (k.kalan > 0) toplam[k.para] = yuvarla((toplam[k.para] || 0) + k.kalan);
  }
  return { toplam, bilinmeyen };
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

/** Gemi kalkti mi: ETD bugun veya once (bugun = YYYY-MM-DD). ETD yoksa kalkmamis sayilir. */
export function gemiKalktiMi(etd: string | null | undefined, bugun: string): boolean {
  return !!etd && etd.slice(0, 10) <= bugun;
}
/** Odeme hatirlatmasi gereken sevkiyat: gemi kalkmis ve konsimento "odeme alindi" degil. */
export function odemeBekliyorMu(s: { etd: string | null; konsimento_durumu: string | null }, bugun: string): boolean {
  return gemiKalktiMi(s.etd, bugun) && !odemeAlindiMi(s.konsimento_durumu);
}
/** 08.12.2026 ETD/ETA: tahsilat defteri dahil; defterde tamami odenmisse hatirlatma gerekmez (defter yoksa eski kural). */
export function odemeBekliyorDefterli(s: { etd: string | null; konsimento_durumu: string | null }, defter: { odendi: boolean } | null | undefined, bugun: string): boolean {
  return odemeBekliyorMu(s, bugun) && !defter?.odendi;
}
