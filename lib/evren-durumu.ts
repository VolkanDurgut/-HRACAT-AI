/**
 * EVREN DURUMU (17.12.2026). Kullanici: "Bu evren temasini projeye tam anlami ile entegre etmeliyiz. Tam ekran arka
 * plan olmali. Evren suzuluyoruz."
 *
 * Tam ekran bir evren (Proforma Olustur'un asamali gorunumu) acikken kabugun (AppShell) parcalari geri cekilir:
 * - genel yildiz zemini (components/evren/evren-zemini.tsx) cizimi durdurur (tam ekranin kendi yildiz alani var;
 *   iki tuval ayni anda calismasin),
 * - kenar cubugu ve "Sorun Bildir" dugmesi gizlenir (tam ekranin alt cubugundaki Kaydet / PDF dugmeleriyle cakismasin).
 * Basit bir dis depo (useSyncExternalStore): birden fazla tam ekran ust uste acilirsa sayac ile tutulur.
 *
 * Ayrica: kenar cubugundaki alevli "Proforma Olustur" girisi, kullanici zaten Proforma sayfasindaysa (klasik
 * gorunumde) sayfayi yeniden yuklemeden tam ekran evreni acmak icin PROFORMA_EVRENI_AC olayini yayar.
 */
import { useSyncExternalStore } from "react";

let acikSayisi = 0;
const dinleyiciler = new Set<() => void>();
const yay = () => dinleyiciler.forEach((d) => d());

/** Tam ekran evren acildi; donen fonksiyon kapatir (birden fazla cagrilsa da bir kez dusulur). */
export function tamEkranEvrenAc(): () => void {
  acikSayisi++;
  yay();
  let kapandi = false;
  return () => {
    if (kapandi) return;
    kapandi = true;
    acikSayisi = Math.max(0, acikSayisi - 1);
    yay();
  };
}

export function tamEkranEvrenAcikMi(): boolean {
  return acikSayisi > 0;
}

function abone(d: () => void) {
  dinleyiciler.add(d);
  return () => { dinleyiciler.delete(d); };
}

/** Bilesende: tam ekran evren acik mi (degisince yeniden cizer). Sunucuda her zaman false. */
export function useTamEkranEvren(): boolean {
  return useSyncExternalStore(abone, tamEkranEvrenAcikMi, () => false);
}

export const PROFORMA_EVRENI_AC = "ihracatai:proforma-evreni-ac";
