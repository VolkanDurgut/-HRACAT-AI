/**
 * EKRAN BELLEGI (Faz 1 adim 3, 04.12.2026). Kullanici: "Tarayici ama sanki bir program gibi hizli olmasi."
 * Plan kabul kriteri: "Donuste veri aninda gorunur."
 *
 * useBellekDurumu, useState gibi calisir; tek farki degerin oturum boyunca (sayfa yenilenene ya da cikis
 * yapilana kadar) tarayici hafizasinda kalmasidir. Ekrana geri donuldugunde son veri ANINDA gorunur,
 * sayfanin mevcut okuma kodu yine calisir ve veriyi sessizce tazeler ("once goster, sonra guncelle").
 *
 * - Anahtar kullanici + sirket + ekran parcasi icerir (baska kullanicinin verisi asla gorunmez); anahtar
 *   null ise duz useState gibi davranir.
 * - Yalniz bu sekmenin hafizasi: diske / localStorage'a YAZILMAZ; sayfa yenilenince bosalir.
 * - Cikis yapilinca (lib/auth-context.tsx) bellegiTemizle() ile tamamen silinir.
 * - Veritabanina hicbir sey yazmaz; okuma kodu degismez.
 */
import { useCallback, useRef, useState, type Dispatch, type SetStateAction } from "react";

const bellek = new Map<string, unknown>();

export function bellekteVar(anahtar: string | null | undefined): boolean {
  return !!anahtar && bellek.has(anahtar);
}

export function bellekOku<T>(anahtar: string | null | undefined): T | undefined {
  return anahtar ? (bellek.get(anahtar) as T | undefined) : undefined;
}

export function bellegeYaz<T>(anahtar: string | null | undefined, deger: T): void {
  if (anahtar) bellek.set(anahtar, deger);
}

/** Cikista ya da kullanici degisince: tum ekran bellegi silinir. */
export function bellegiTemizle(): void {
  bellek.clear();
}

/** Kullanici + sirket + parca adindan bellek anahtari; kimlik yoksa null (bellek kullanilmaz). */
export function bellekAnahtari(kullaniciId: string | null | undefined, sirketId: string | null | undefined, parca: string): string | null {
  return kullaniciId && sirketId ? `${kullaniciId}:${sirketId}:${parca}` : null;
}

/**
 * useState + oturum bellegi. Ilk deger bellekte varsa ondan gelir; her guncelleme bellege de yazilir.
 * Ucuncu deger: ilk degerin bellekten gelip gelmedigi (yukleniyor gostergesini atlamak icin).
 */
export function useBellekDurumu<T>(anahtar: string | null, ilk: T | (() => T)): [T, Dispatch<SetStateAction<T>>, boolean] {
  const bellektenRef = useRef<boolean | null>(null);
  if (bellektenRef.current === null) bellektenRef.current = bellekteVar(anahtar);
  const [deger, setDeger] = useState<T>(() => {
    if (anahtar && bellek.has(anahtar)) return bellek.get(anahtar) as T;
    return typeof ilk === "function" ? (ilk as () => T)() : ilk;
  });
  const anahtarRef = useRef(anahtar);
  anahtarRef.current = anahtar;
  const ayarla = useCallback<Dispatch<SetStateAction<T>>>((eylem) => {
    setDeger((onceki) => {
      const yeni = typeof eylem === "function" ? (eylem as (o: T) => T)(onceki) : eylem;
      if (anahtarRef.current) bellek.set(anahtarRef.current, yeni);
      return yeni;
    });
  }, []);
  return [deger, ayarla, bellektenRef.current];
}
