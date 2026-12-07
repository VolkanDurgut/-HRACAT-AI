"use client";

/**
 * UNEX AI ortak bilesen kiti (Faz 2, 05.12.2026) - Rozet, BosDurum, Iskelet.
 * Renkler yalniz jetonlardan: koyu ve acik temada okunur (rozet zemini rengin %10'u, yazisi rengin kendisi;
 * acik temada her ton bu zeminde 4,5:1 ustu - olculdu).
 */
import React from "react";
import { BASARI, BILGI, CARD_BORDER, HATA, METIN, TEXT_MUTED, UYARI, VURGU_ACIK, alfa } from "@/lib/theme";

export type RozetTonu = "basari" | "uyari" | "hata" | "bilgi" | "notr";

const TON: Record<RozetTonu, string> = { basari: BASARI, uyari: UYARI, hata: HATA, bilgi: BILGI, notr: TEXT_MUTED };

export function Rozet({ ton = "notr", children, title, ikon, testId }: {
  ton?: RozetTonu; children: React.ReactNode; title?: string; ikon?: React.ReactNode; testId?: string;
}) {
  const renk = TON[ton];
  // Notr rozette yazi ana metin rengi: soluk renk kendi zemininde 4,5:1'in altinda kaliyordu
  return (
    <span
      className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap"
      style={{ backgroundColor: alfa(renk, ton === "notr" ? 0.14 : 0.1), color: ton === "notr" ? METIN : renk }}
      title={title}
      data-testid={testId}
    >
      {ikon}
      {children}
    </span>
  );
}

export function BosDurum({ ikon, baslik, aciklama, eylem }: {
  ikon?: React.ReactNode; baslik: string; aciklama?: string; eylem?: React.ReactNode;
}) {
  return (
    <div className="px-4 py-14 text-center flex flex-col items-center gap-2" role="status">
      {ikon && <span style={{ color: TEXT_MUTED }} aria-hidden="true">{ikon}</span>}
      <p className="text-sm font-semibold" style={{ color: METIN }}>{baslik}</p>
      {aciklama && <p className="text-sm max-w-md" style={{ color: TEXT_MUTED }}>{aciklama}</p>}
      {eylem && <div className="mt-2">{eylem}</div>}
    </div>
  );
}

/** Liste yuklenirken bos sayfa yerine satir iskeleti (Faz 1'in kalan isi). */
export function Iskelet({ satir = 6 }: { satir?: number }) {
  return (
    <div className="divide-y" style={{ borderColor: CARD_BORDER }} aria-busy="true" aria-label="Yükleniyor">
      {Array.from({ length: satir }, (_, i) => (
        <div key={i} className="flex items-center gap-4 px-4 py-4 animate-pulse" style={{ borderColor: CARD_BORDER }}>
          <div className="flex-1 space-y-2">
            <div className="h-3 w-24 rounded" style={{ backgroundColor: alfa(TEXT_MUTED, 0.18) }} />
            <div className="h-3.5 w-1/2 rounded" style={{ backgroundColor: alfa(TEXT_MUTED, 0.24) }} />
          </div>
          <div className="h-2 w-32 rounded-full hidden md:block" style={{ backgroundColor: alfa(VURGU_ACIK, 0.25) }} />
          <div className="h-5 w-20 rounded-full" style={{ backgroundColor: alfa(TEXT_MUTED, 0.18) }} />
        </div>
      ))}
    </div>
  );
}
