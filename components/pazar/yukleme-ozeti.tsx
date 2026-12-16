"use client";

import React, { useState } from "react";
import { ChevronDown } from "lucide-react";
import { CARD_BORDER, ROW_HEADER_BG, TEXT_MUTED } from "@/lib/theme";

export function Kutu({ etiket, deger, renk, testId }: { etiket: string; deger: number | string; renk?: string; testId?: string }) {
  return (
    <div className="rounded-lg border px-3 py-2.5 min-w-0" style={{ backgroundColor: ROW_HEADER_BG, borderColor: CARD_BORDER }} data-testid={testId}>
      <p className="text-[11px] leading-tight truncate" style={{ color: TEXT_MUTED }}>{etiket}</p>
      <p className="text-lg font-semibold tabular-nums mt-0.5" style={{ color: renk || "#FFFFFF" }} data-deger>{deger}</p>
    </div>
  );
}

export function Acilir({ baslik, adet, children, testId }: { baslik: string; adet: number; children: React.ReactNode; testId?: string }) {
  const [acik, setAcik] = useState(false);
  if (adet === 0) return null;
  return (
    <div className="rounded-lg border" style={{ borderColor: CARD_BORDER }} data-testid={testId}>
      <button type="button" onClick={() => setAcik(!acik)} aria-expanded={acik}
        className="w-full flex items-center justify-between gap-2 px-3 py-2 text-left text-sm text-white hover:bg-white/[0.03] rounded-lg">
        <span>{baslik} <span className="tabular-nums" style={{ color: TEXT_MUTED }}>({adet})</span></span>
        <ChevronDown size={15} className={`shrink-0 transition-transform ${acik ? "rotate-180" : ""}`} style={{ color: TEXT_MUTED }} />
      </button>
      {acik && <div className="px-3 pb-3 max-h-64 overflow-y-auto text-xs space-y-1" style={{ color: "#C9D1DC" }}>{children}</div>}
    </div>
  );
}
