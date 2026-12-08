"use client";

/**
 * UNEX AI ortak bilesen kiti (Faz 2, 05.12.2026) - tema alani.
 *
 * acik=true: icindeki her sey acik temada (app/globals.css [data-ua-tema="acik"] jetonlari), zemin #F5F5F7,
 * AppShell'in ic bosluklarini kaplar. acik=false: hicbir sey eklemez, bugunku koyu ekran.
 * Bu alanin DISINDA cizilen pencereler (eski koyu formlar) koyu kalir; detay cekmecesi alanin icinde cizilir.
 */
import React, { createContext, useContext } from "react";
import { METIN, PAGE_BG } from "@/lib/theme";

const TemaBaglami = createContext<"acik" | "koyu">("koyu");
export const useUaTema = () => useContext(TemaBaglami);

/**
 * 08.12.2026 KARAR (kullanici: "Ful koyu tema yapalim"): acik tema kullanilmiyor; yeni duzen (liste + cekmece) koyu
 * temada. Acik jetonlar globals.css'te duruyor; tekrar istenirse yalniz bu bayrak true yapilir.
 */
export const ACIK_TEMA_KULLANIMDA = false;

export function TemaKapsami({ acik, children }: { acik: boolean; children: React.ReactNode }) {
  if (!acik || !ACIK_TEMA_KULLANIMDA) return <TemaBaglami.Provider value="koyu">{children}</TemaBaglami.Provider>;
  return (
    <TemaBaglami.Provider value="acik">
      <div
        data-ua-tema="acik"
        className="-mx-4 md:-mx-6 -mt-16 md:-mt-6 -mb-4 md:-mb-6 px-4 md:px-8 pt-16 md:pt-7 pb-12 min-h-screen"
        style={{ backgroundColor: PAGE_BG, color: METIN }}
      >
        {children}
      </div>
    </TemaBaglami.Provider>
  );
}
