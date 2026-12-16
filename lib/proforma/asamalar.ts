/**
 * PROFORMA - ASAMALI OLUSTURMA (16.12.2026). Saf modul (test: tests/proforma-asamali.test.ts).
 *
 * Kullanici: "Proforma olusturucuyu canli gezegen gibi yapsak nasil olur? Kullanim kilavuzundaki gibi. 3 asamada proforma
 * olusturabilecek." Kararlar (16.12.2026): asamali gorunum VARSAYILAN, klasik tek ekran dugmeyle geri gelir (secim
 * tarayicida hatirlanir); canli PDF her asamada yanda; gorsel Kullanim Kilavuzu'nun aynisi (yildiz alani, logo + gezegenler,
 * asama gecisinde logo portali). Kayitli proforma acilinca klasik gorunum (duzenleme tum alanlari ayni anda ister).
 * Formun mantigi, alanlari, kaydetme ve PDF DEGISMEZ: yalniz ayni bolumler (Musteri / Urunler / Odeme ve Sevkiyat)
 * birer "evren" olarak sirayla gosterilir.
 */
import type { Eksik } from "@/lib/proforma/belge";

export type Gorunum = "asamali" | "klasik";
export const GORUNUM_ANAHTARI = "proforma-gorunum";

export type Asama = {
  id: "musteri" | "urunler" | "odeme";
  baslik: string;
  evren: string;
  hikaye: string;
  /** [ana renk, ikinci renk] - kilavuzdaki evren renkleri gibi */
  renk: [string, string];
  /** eksikler() alanlarindan bu asamaya dusenler */
  alanlar: string[];
};

export const ASAMALAR: Asama[] = [
  {
    id: "musteri", baslik: "Müşteri", evren: "Alıcının evreni",
    hikaye: "Her proforma bir alıcıyla başlar. Müşteriyi seçin; son proformasından adres, ilgili kişi ve koşullar kendiliğinden gelir.",
    renk: ["#10B981", "#5EEAD4"], alanlar: ["musteri", "no"],
  },
  {
    id: "urunler", baslik: "Ürünler", evren: "Yükün evreni",
    hikaye: "Ürün, miktar ve fiyatı yazın. Tutar, FCL, çuval sayısı, paketleme ve marka satırı siz yazdıkça hesaplanır.",
    renk: ["#F59E0B", "#FB7185"], alanlar: ["urun"],
  },
  {
    id: "odeme", baslik: "Ödeme ve Sevkiyat", evren: "Yolculuğun evreni",
    hikaye: "Teslim, sevkiyat, ödeme ve banka. Kontrol edin, kaydedin ve Harun Bey imzalı PDF'i indirin.",
    renk: ["#38BDF8", "#818CF8"], alanlar: ["teslim", "odeme", "banka", "ikinci", "ek"],
  },
];

export const SON_ASAMA = ASAMALAR.length - 1;

/** Asama numarasini 0..SON_ASAMA araligina sabitler (bozuk deger -> 0). */
export function asamaSinirla(n: unknown): number {
  const s = Math.trunc(Number(n));
  return Number.isFinite(s) ? Math.max(0, Math.min(SON_ASAMA, s)) : 0;
}

/** Tarayicida saklanan gorunum: yalniz "klasik" acikca secildiyse klasik; diger her durum asamali (varsayilan). */
export function gorunumOku(ham: string | null | undefined): Gorunum {
  return ham === "klasik" ? "klasik" : "asamali";
}

/** eksikler() listesini asamalara boler (bilinmeyen alan son asamaya; hicbir uyari kaybolmaz). */
export function asamaEksikleri(eksik: Eksik[]): Eksik[][] {
  const sonuc: Eksik[][] = ASAMALAR.map(() => []);
  for (const e of eksik) {
    const i = ASAMALAR.findIndex((a) => a.alanlar.includes(e.alan));
    sonuc[i >= 0 ? i : SON_ASAMA].push(e);
  }
  return sonuc;
}
