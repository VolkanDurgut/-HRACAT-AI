"use client";

/**
 * EVREN ZEMINI (17.12.2026). Kullanici: "Bu evren temasini projeye tam anlami ile entegre etmeliyiz. Tam ekran arka
 * plan olmali. Evren suzuluyoruz. ... kullanim kilavuzundaki temayi projeye tam anlamiyla entegre etmeliyiz."
 *
 * Kilavuzun zemini (dunya haritasi + bulutsu + 3B yildiz alani) artik tum kabuklu sayfalarin arkasinda: harita
 * (ArkaPlanGorseli) zaten vardi; ustune ayni bulutsu ve ayni YildizAlani (components/kilavuz/yildiz-alani.tsx)
 * eklenir. Ekrana sabit (kaydirmada yeniden cizilmez), tiklamayi engellemez, kartlarin ARKASINDA kalir
 * (kartlar opak; okunurluk degismez).
 *
 * Performans (04.12.2026 "program gibi hizli akmali" karari korunur): kilavuza gore hafif ayar - 240 yildiz,
 * piksel yogunlugu en fazla 1,5, ~30 kare/sn; sekme gizliyken cizim durur; "hareketi azalt" acikken tek kare.
 * Tam ekran bir evren (Proforma Olustur) acikken hic cizmez (lib/evren-durumu.ts) - o ekranin kendi yildizlari var.
 */
import React, { useRef } from "react";
import { YildizAlani } from "@/components/kilavuz/yildiz-alani";
import { useTamEkranEvren } from "@/lib/evren-durumu";

/** Uygulamanin evren rengi (marka yesili); ikinci renk bulutsunun alt kosesi. */
export const EVREN_RENGI = "#10B981";
const EVREN_IKINCI = "#6366F1";

export function EvrenZemini() {
  const warpRef = useRef(0);
  const tamEkran = useTamEkranEvren();
  if (tamEkran) return null;
  return (
    <div aria-hidden="true" data-evren-zemini="" className="sabit-zemin -z-10 pointer-events-none">
      <div className="absolute inset-0" style={{
        background: [
          `radial-gradient(52% 42% at 82% 14%, color-mix(in srgb, ${EVREN_RENGI} 16%, transparent), transparent 72%)`,
          `radial-gradient(48% 52% at 6% 96%, color-mix(in srgb, ${EVREN_IKINCI} 18%, transparent), transparent 70%)`,
        ].join(", "),
      }} />
      <YildizAlani renk={EVREN_RENGI} warpRef={warpRef} sayi={240} dprUst={1.5} kareMs={33} />
    </div>
  );
}
