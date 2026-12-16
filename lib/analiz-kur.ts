/**
 * Kontrol Merkezi kur cevrimi (16.12.2026). Kullanici: "EUR ve USD'yi dogrudan toplamak finansal acidan hatali bir KPI
 * uretir. Islem tarihindeki TCMB kuru ile otomatik USD donusumu yapilmalidir."
 * Kaynak: doviz_kurlari (gunluk TCMB; edge navlun-bildirimi her calismada gunun kurunu yazar; RLS: authenticated okur).
 * Kural: dosyanin islem tarihi = proforma tarihi (yoksa dosyanin olusturulma gunu); o gun ya da ONCEKI en yakin TCMB kuru.
 * Tablodaki ilk kurdan eski tarihte ilk kayitli kur kullanilir ve "yaklasik" isaretlenir. Tanimsiz para birimi (or. GBP)
 * cevrilmez: toplama GIRMEZ, sayfada ayrica uyarilir (sessizce yanlis toplam yok).
 * SAF modul (test edilir); okuma lib/analiz-harita-veri.ts dovizKurlariOku.
 */
export type DovizKuru = { tarih: string; eur_usd: number; try_usd: number; kaynak: string };
export type UsdKarsiligi = { usd: number | null; kur: DovizKuru | null; cevrildi: boolean; yaklasik: boolean };

/** 'USD' / 'EUR' / 'TRY' (TL de TRY sayilir); bos -> USD (sistemdeki varsayilan). */
export function paraKodu(para: string | null | undefined): string {
  const p = (para || "USD").trim().toUpperCase();
  return p === "TL" ? "TRY" : p;
}

/** gun (YYYY-MM-DD) icin o gun ya da onceki en yakin kur; hic onceki yoksa ilk kur (yaklasik). kurlar tarihe gore sirali. */
export function kurBul(kurlar: DovizKuru[], gun: string): { kur: DovizKuru | null; yaklasik: boolean } {
  if (kurlar.length === 0) return { kur: null, yaklasik: false };
  let sec: DovizKuru | null = null;
  for (const k of kurlar) { if (k.tarih <= gun) sec = k; else break; }
  return sec ? { kur: sec, yaklasik: false } : { kur: kurlar[0], yaklasik: true };
}

export function usdKarsiligi(tutar: number | null | undefined, para: string | null | undefined, gun: string, kurlar: DovizKuru[]): UsdKarsiligi {
  const t = Number(tutar) || 0;
  const p = paraKodu(para);
  if (p === "USD") return { usd: t, kur: null, cevrildi: false, yaklasik: false };
  if (p !== "EUR" && p !== "TRY") return { usd: null, kur: null, cevrildi: false, yaklasik: false };
  const { kur, yaklasik } = kurBul(kurlar, gun);
  if (!kur) return { usd: null, kur: null, cevrildi: false, yaklasik: false };
  const oran = p === "EUR" ? kur.eur_usd : kur.try_usd;
  return { usd: Math.round(t * oran * 100) / 100, kur, cevrildi: true, yaklasik };
}

/** Dosyanin islem (kur) gunu: proforma tarihi, yoksa olusturulma gunu. */
export function islemGunu(d: { proforma_tarihi?: string | null; olusturma_tarihi?: string | null }): string {
  return (d.proforma_tarihi || d.olusturma_tarihi || "").slice(0, 10);
}
