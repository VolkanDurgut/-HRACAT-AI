"use client";

/**
 * UNEX AI ortak bilesen kiti (Faz 2, 05.12.2026) - OzetListe / OzetSatir.
 * Kural 2 (kademeli acilim): satirda yalniz karar verdiren 4-5 bilgi; satira tiklayinca detay cekmecesi acilir.
 * Satir bir <button>: hucrelerde baska tiklanabilir oge OLMAZ (detaydaki eylemler cekmecede).
 * Telefonda yalniz `mobil: true` sutunlar gorunur (ilk sutun + durum), digerleri masaustunde.
 */
import React, { createContext, useContext } from "react";
import { ChevronRight } from "lucide-react";
import { CARD_BORDER, METIN, ROW_HEADER_BG, TEXT_MUTED, UST_KATMAN, VURGU_ACIK, alfa } from "@/lib/theme";

export type OzetSutun = {
  baslik: string;
  /** CSS grid izi, or. "minmax(0,2fr)" ya da "150px" */
  iz: string;
  hizala?: "sol" | "sag";
  /** Telefonda da gorunsun */
  mobil?: boolean;
};

const SutunBaglami = createContext<OzetSutun[]>([]);

function izgara(sutunlar: OzetSutun[]): string {
  return [...sutunlar.map((s) => s.iz), "20px"].join(" ");
}

export function OzetListe({ sutunlar, etiket, children }: { sutunlar: OzetSutun[]; etiket: string; children: React.ReactNode }) {
  return (
    <SutunBaglami.Provider value={sutunlar}>
      <div role="list" aria-label={etiket}>
        <div aria-hidden="true" className="hidden md:grid gap-4 px-4 py-2.5 text-xs font-semibold border-b"
          style={{ gridTemplateColumns: izgara(sutunlar), color: TEXT_MUTED, backgroundColor: ROW_HEADER_BG, borderColor: CARD_BORDER }}>
          {sutunlar.map((s) => <span key={s.baslik} className={s.hizala === "sag" ? "text-right" : ""}>{s.baslik}</span>)}
          <span />
        </div>
        {children}
      </div>
    </SutunBaglami.Provider>
  );
}

export function OzetSatir({ secili, onSec, etiket, children, testId, veri }: {
  secili?: boolean; onSec: () => void; etiket: string; children: React.ReactNode; testId?: string;
  /** data-* oznitelikleri (or. kaydirma hedefi icin data-is-emri-id) */
  veri?: Record<string, string>;
}) {
  const sutunlar = useContext(SutunBaglami);
  const hucreler = React.Children.toArray(children);
  const mobilIz = sutunlar.map((s) => (s.mobil ? (s === sutunlar[0] ? "minmax(0,1fr)" : "auto") : null)).filter(Boolean).join(" ");
  const ekler = Object.fromEntries(Object.entries(veri || {}).map(([k, v]) => [`data-${k}`, v]));
  return (
    <div role="listitem">
      <button type="button" onClick={onSec} aria-label={etiket} aria-current={secili ? "true" : undefined} data-testid={testId} {...ekler}
        className="ua-ozet-satir w-full grid gap-3 md:gap-4 items-center px-4 py-3 text-left border-b transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-inset"
        style={{
          ["--ua-izgara" as string]: izgara(sutunlar),
          ["--ua-izgara-mobil" as string]: `${mobilIz} 20px`,
          borderColor: CARD_BORDER,
          color: METIN,
          backgroundColor: secili ? alfa(VURGU_ACIK, 0.08) : undefined,
        } as React.CSSProperties}
        onMouseEnter={(e) => { if (!secili) e.currentTarget.style.backgroundColor = alfa(UST_KATMAN, 0.03); }}
        onMouseLeave={(e) => { if (!secili) e.currentTarget.style.backgroundColor = ""; }}>
        {hucreler.map((h, i) => (
          <span key={i} className={`min-w-0 ${sutunlar[i]?.mobil ? "" : "hidden md:block"} ${sutunlar[i]?.hizala === "sag" ? "text-right" : ""}`}>{h}</span>
        ))}
        <ChevronRight size={16} aria-hidden="true" style={{ color: TEXT_MUTED }} />
      </button>
    </div>
  );
}
