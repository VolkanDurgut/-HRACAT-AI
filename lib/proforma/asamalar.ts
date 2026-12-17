/**
 * PROFORMA - TAM EKRAN EVREN (16.12.2026 ilk deneme; 17.12.2026 tam ekran). Saf modul (test: tests/proforma-evreni.test.ts).
 *
 * Kullanici (16.12): "Proforma olusturucuyu canli gezegen gibi yapsak nasil olur? Kullanim kilavuzundaki gibi. 3 asamada."
 * Kullanici (17.12): "Tam ekran arka plan olmali. Evren suzuluyoruz. Proforma olustur ... tikladiginda unex logo gecisi
 * ile beraber acilmali ve her evren tek ekrana sigabilmeli. Kaydetmek icin asagiya kaydirmak zorunda kalmamaliyiz."
 * Kararlar: Proforma Olustur her acilista TAM EKRAN evrenle gelir (kenar cubugu yok, kilavuz gibi); ust cubukta asama
 * gezegenleri, alt cubukta Geri / Ileri; Kaydet / PDF son asamada; canli PDF her asamada yanda. Klasik gorunum
 * 17.12.2026'da kaldirildi: Kayitli / Silinen proformalar evrenin icinde liste katmani (?silinen=1 Silinen'i acik getirir).
 * Formun mantigi, alanlari, kaydetme ve PDF DEGISMEZ: ayni bolumler (Musteri / Urunler / Odeme ve Sevkiyat) birer evren.
 */
import type { Eksik } from "@/lib/proforma/belge";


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
    hikaye: "Teslim, sevkiyat, ödeme ve banka. Kontrol edin; Kaydet ve PDF İndir alt çubukta.",
    renk: ["#38BDF8", "#818CF8"], alanlar: ["teslim", "odeme", "banka", "ikinci", "ek"],
  },
];

export const SON_ASAMA = ASAMALAR.length - 1;

/** Asama numarasini 0..SON_ASAMA araligina sabitler (bozuk deger -> 0). */
export function asamaSinirla(n: unknown): number {
  const s = Math.trunc(Number(n));
  return Number.isFinite(s) ? Math.max(0, Math.min(SON_ASAMA, s)) : 0;
}

/** Alt cubuk durum ozeti: eksik varsa ilk eksik + kalan sayisi, yoksa hazir. */
export function durumOzeti(eksik: Eksik[]): { hazir: boolean; metin: string } {
  if (!eksik.length) return { hazir: true, metin: "Proforma hazır · önizlemeyi kontrol edip indirin" };
  return { hazir: false, metin: eksik.length > 1 ? `${eksik[0].mesaj} · +${eksik.length - 1} eksik` : eksik[0].mesaj };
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
