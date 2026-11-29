import { BIRIMLER, miktarYaz, tedarikciDuzelt, urunNorm, type Birim } from "@/supabase/functions/_shared/satin-alma";

/**
 * Tedarikci urun kodu (29.11.2026). Kullanici: "Urun kodlarini isimleri ile beraber sisteme ekleyelim."
 * satin_alma_urunleri (ad_norm) -> tedarikcinin urunu (kod, ad, baglanti, satis birimi, paket ici,
 * site fiyati KDV DAHIL). Siparis hesabi: birimler ayniysa miktar aynen; bizim birim "adet" ve
 * tedarikci paketi "N'li" ise yukari yuvarlanmis paket sayisi; aksi halde tutar YOK + uyari.
 * Fiyat sitedeki liste fiyatidir, TEKLIF DEGILDIR (ekranda boyle yazilir).
 * SAF: Node testinde calisir (tests/satin-alma-tedarikci-kod.test.ts).
 */
export type TedarikciUrunu = {
  ad_norm: string;
  tedarikci: string | null;
  tedarikci_kodu: string;
  tedarikci_urun_adi: string | null;
  tedarikci_url: string | null;
  tedarikci_birim: string | null;
  tedarikci_paket_ici: number | string | null;
  tedarikci_fiyat: number | string | null;
  tedarikci_fiyat_tarihi: string | null;
};

export type SiparisHesabi = {
  miktar: number;
  birim: Birim | string;
  /** KDV dahil tahmini tutar (site fiyati); hesaplanamazsa null */
  tutar: number | null;
  /** "50 adet = 1 paket (50'li)" gibi donusum notu */
  donusum: string | null;
  uyari: string | null;
};

const sayi = (x: number | string | null | undefined): number | null => {
  if (x === null || x === undefined || x === "") return null;
  const n = Number(x);
  return Number.isFinite(n) ? n : null;
};
const birimAdi = (b: string) => (BIRIMLER as Record<string, string>)[b] ?? b;

export function tedarikciUrunHaritasi(satirlar: TedarikciUrunu[]): Map<string, TedarikciUrunu> {
  return new Map(satirlar.filter((s) => s.ad_norm && s.tedarikci_kodu).map((s) => [s.ad_norm, s]));
}

/** Kalemin tedarikci urunu: ad eslesmeli ve (kalemde tedarikci yazmissa) ayni tedarikci olmali. */
export function tedarikciUrunuBul(harita: Map<string, TedarikciUrunu>, urun: string, tedarikci?: string | null): TedarikciUrunu | null {
  const u = harita.get(urunNorm(urun));
  if (!u) return null;
  const k = urunNorm(tedarikciDuzelt(tedarikci ?? null));
  if (k && u.tedarikci && urunNorm(u.tedarikci) !== k) return null;
  return u;
}

export function tedarikciSiparisHesabi(miktar: number, birim: string, u: TedarikciUrunu): SiparisHesabi {
  const fiyat = sayi(u.tedarikci_fiyat);
  const tb = u.tedarikci_birim || birim;
  const ici = sayi(u.tedarikci_paket_ici);
  const yuv = (n: number) => Math.round(n * 100) / 100;
  if (tb === birim) {
    return { miktar, birim, tutar: fiyat === null ? null : yuv(miktar * fiyat), donusum: null, uyari: null };
  }
  if (birim === "adet" && ici && ici > 1) {
    const paket = Math.ceil(miktar / ici - 1e-9);
    return {
      miktar: paket, birim: tb, tutar: fiyat === null ? null : yuv(paket * fiyat),
      donusum: `${miktarYaz(miktar)} adet → ${paket} ${birimAdi(tb).toLocaleLowerCase("tr-TR")} (${miktarYaz(ici)}'li)`, uyari: null,
    };
  }
  return {
    miktar, birim, tutar: null, donusum: null,
    uyari: `Birim farklı: talep ${birimAdi(birim).toLocaleLowerCase("tr-TR")}, ${u.tedarikci ?? "tedarikçi"} ${birimAdi(tb).toLocaleLowerCase("tr-TR")} satıyor`,
  };
}

/** Bir tedarikci grubunun tahmini toplami (hesaplanamayan satir sayisiyla). */
export function tahminiToplam(satirlar: { urun: string; miktar: number; birim: string; tedarikci?: string | null }[], harita: Map<string, TedarikciUrunu>): { toplam: number; hesaplanan: number; eksik: number } {
  let toplam = 0, hesaplanan = 0, eksik = 0;
  for (const s of satirlar) {
    const u = tedarikciUrunuBul(harita, s.urun, s.tedarikci);
    const h = u ? tedarikciSiparisHesabi(s.miktar, s.birim, u) : null;
    if (h && h.tutar !== null) { toplam += h.tutar; hesaplanan += 1; } else eksik += 1;
  }
  return { toplam: Math.round(toplam * 100) / 100, hesaplanan, eksik };
}

export const tlYaz = (n: number) => `${n.toLocaleString("tr-TR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} TL`;
