"use client";

/**
 * UNEX AI ortak bilesen kiti (Faz 2, 05.12.2026) - DurumSekmeleri.
 * Kural 3: surec tasiyan her listenin ustunde canli sayili durum sekmeleri. Sol/sag ok tuslariyla gezilir.
 */
import React, { useRef } from "react";
import { ACCENT, CARD_BORDER, METIN, TEXT_MUTED, UYARI, alfa } from "@/lib/theme";

export type DurumSekmesi<K extends string> = {
  anahtar: K;
  etiket: string;
  sayi?: number;
  /** Sayi sifirdan buyukse dikkat rengiyle gosterilsin (or. "Eksik / Fazla") */
  dikkat?: boolean;
  title?: string;
};

export function DurumSekmeleri<K extends string>({ sekmeler, secili, sec, etiket }: {
  sekmeler: DurumSekmesi<K>[]; secili: K; sec: (k: K) => void; etiket: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const tus = (ev: React.KeyboardEvent, i: number) => {
    if (ev.key !== "ArrowRight" && ev.key !== "ArrowLeft") return;
    ev.preventDefault();
    const j = (i + (ev.key === "ArrowRight" ? 1 : -1) + sekmeler.length) % sekmeler.length;
    sec(sekmeler[j].anahtar);
    ref.current?.querySelectorAll<HTMLButtonElement>("[role=tab]")[j]?.focus();
  };
  return (
    <div ref={ref} role="tablist" aria-label={etiket} className="flex gap-1 px-3 sm:px-4 pt-2 border-b overflow-x-auto" style={{ borderColor: CARD_BORDER, scrollbarWidth: "none" }}>
      {sekmeler.map((t, i) => {
        const aktif = t.anahtar === secili;
        const dikkat = !aktif && t.dikkat && (t.sayi ?? 0) > 0;
        return (
          <button key={t.anahtar} type="button" role="tab" aria-selected={aktif} tabIndex={aktif ? 0 : -1}
            onClick={() => sec(t.anahtar)} onKeyDown={(ev) => tus(ev, i)} title={t.title} data-testid={`sekme-${t.anahtar}`}
            className="shrink-0 inline-flex items-center gap-1.5 px-2.5 pt-2.5 pb-3 text-sm whitespace-nowrap border-b-2 -mb-px focus:outline-none focus-visible:ring-2 rounded-t-md"
            style={{ borderBottomColor: aktif ? ACCENT : "transparent", color: aktif ? ACCENT : METIN, fontWeight: aktif ? 600 : 400 }}>
            {t.etiket}
            {t.sayi !== undefined && (
              <span className="min-w-[22px] px-1.5 rounded-full text-xs font-semibold text-center tabular-nums"
                style={aktif ? { backgroundColor: alfa(ACCENT, 0.1), color: ACCENT } : dikkat ? { backgroundColor: alfa(UYARI, 0.12), color: UYARI } : { backgroundColor: alfa(TEXT_MUTED, 0.14), color: METIN }}>
                {t.sayi}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
