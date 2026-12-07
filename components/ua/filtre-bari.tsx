"use client";

/**
 * UNEX AI ortak bilesen kiti (Faz 2, 05.12.2026) - FiltreBari.
 * Arama + istege bagli 1-2 filtre (children) + sagda tek satir ozet. Telefonda alt alta.
 */
import React from "react";
import { Search, X } from "lucide-react";
import { CARD_BORDER, METIN, PAGE_BG, TEXT_MUTED } from "@/lib/theme";

export function FiltreBari({ arama, setArama, yerTutucu, ozet, children }: {
  arama: string; setArama: (s: string) => void; yerTutucu: string; ozet?: React.ReactNode; children?: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2.5 px-3 sm:px-4 py-3 border-b" style={{ borderColor: CARD_BORDER }}>
      <label className="flex-1 min-w-[220px] max-w-md flex items-center gap-2 h-9 px-3 rounded-[9px]" style={{ backgroundColor: PAGE_BG, color: TEXT_MUTED }}>
        <Search size={15} aria-hidden="true" />
        <span className="sr-only">Ara</span>
        <input value={arama} onChange={(e) => setArama(e.target.value)} placeholder={yerTutucu} type="search"
          className="flex-1 min-w-0 bg-transparent text-sm focus:outline-none" style={{ color: METIN }} data-testid="liste-arama" />
        {arama && (
          <button type="button" onClick={() => setArama("")} aria-label="Aramayı temizle" className="p-0.5 rounded hover:opacity-70" style={{ color: TEXT_MUTED }}>
            <X size={14} aria-hidden="true" />
          </button>
        )}
      </label>
      {children}
      {ozet && <span className="ml-auto text-[13px]" style={{ color: TEXT_MUTED }} aria-live="polite">{ozet}</span>}
    </div>
  );
}
