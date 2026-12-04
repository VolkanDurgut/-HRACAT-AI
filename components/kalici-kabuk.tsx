"use client";

import React from "react";
import { usePathname } from "next/navigation";
import { KabukBaglami, KabukCercevesi } from "@/components/app-shell";
import { kabukluYol } from "@/lib/kabuk-yollari";

/**
 * KALICI KABUK (Faz 1 adim 2, 04.12.2026). app/layout.tsx'te durur. Kabuklu sayfalar arasinda gecerken
 * menu, arka plan, cut-off / export uyarilari ve yetki kapisi yeniden kurulmaz; yalniz sayfa icerigi
 * degisir. Kabuksuz yollar (giris, token sayfalari, Kantar, Kilavuz, gunluk rapor) oldugu gibi kalir.
 * Ayrinti: lib/kabuk-yollari.ts.
 */
export default function KaliciKabuk({ children }: { children: React.ReactNode }) {
  const yol = usePathname();
  if (!kabukluYol(yol)) return <>{children}</>;
  return (
    <KabukBaglami.Provider value={true}>
      <KabukCercevesi>{children}</KabukCercevesi>
    </KabukBaglami.Provider>
  );
}
