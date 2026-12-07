"use client";

/**
 * Acik tema gecis anahtari (Faz 2, 05.12.2026).
 *
 * Karar (05.12.2026, Volkan Durgut): gecis suresince acik tema YALNIZ yoneticide (execution@) ve lojistik@
 * hesabinda gorunur; diger roller onay tamamlanana kadar bugunku koyu ekrani gorur. Donusmemis ekranlar
 * acik tema secili olsa da koyu acilir (yalniz donusen ekranlar useAcikTema() kullanir).
 * Izinli kullanici "Klasik görünüm" ile bugunku ekrana donebilir (tarayicida hatirlanir).
 *
 * Erisim kontrolu DEGILDIR: yalniz gorunum secer. Yetki kontrolleri (sayfa_yetkileri, RLS) aynen gecerli.
 */
import { useCallback, useEffect, useState } from "react";
import { useAuth } from "@/lib/auth-context";
import { acikTemaIzinli, yeniGorunumMu, type GorunumTercihi } from "./acik-tema-kural";

export { ACIK_TEMA_PILOT_EPOSTALARI, acikTemaIzinli, yeniGorunumMu, type GorunumTercihi } from "./acik-tema-kural";

const TERCIH_ANAHTARI = "ua-gorunum";

function tercihOku(): GorunumTercihi | null {
  try {
    const d = window.localStorage.getItem(TERCIH_ANAHTARI);
    return d === "klasik" || d === "yeni" ? d : null;
  } catch {
    return null;
  }
}

/** hazir=false iken tercih henuz okunmadi: sayfa yukleniyor gostersin (yanlis gorunum bir an parlamasin). */
export function useAcikTema(): { izinli: boolean; acik: boolean; hazir: boolean; klasigeGec: () => void; yeniyeGec: () => void } {
  const { user } = useAuth();
  const izinli = acikTemaIzinli(user?.email);
  const [tercih, setTercih] = useState<GorunumTercihi | null | undefined>(undefined);
  useEffect(() => { setTercih(tercihOku()); }, []);
  const yaz = useCallback((t: GorunumTercihi) => {
    try { window.localStorage.setItem(TERCIH_ANAHTARI, t); } catch { /* gizli pencere: yalniz bu oturumda */ }
    setTercih(t);
  }, []);
  return { izinli, acik: yeniGorunumMu(izinli, tercih), hazir: tercih !== undefined, klasigeGec: () => yaz("klasik"), yeniyeGec: () => yaz("yeni") };
}
