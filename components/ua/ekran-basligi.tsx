"use client";

/**
 * UNEX AI ortak bilesen kiti (Faz 2, 05.12.2026) - EkranBasligi.
 * Kural 1: yeni kayit formu ana ekranda acik durmaz; sag ustte sabit "+ Yeni ..." dugmesi (form cekmecede/pencerede).
 */
import React from "react";
import { Plus } from "lucide-react";
import { ACCENT, CARD_BG, CARD_BORDER, METIN, TEXT_MUTED } from "@/lib/theme";

export function EkranBasligi({ ust, baslik, aciklama, yeni, ekEylemler }: {
  /** Ustte kucuk bolum adi (or. "İç Piyasa") */
  ust?: string;
  baslik: string;
  aciklama?: React.ReactNode;
  /** Sag ustteki ana eylem; yetkisi olmayana verilmez */
  yeni?: { etiket: string; onClick: () => void; testId?: string };
  /** Yeni dugmesinin solunda ikincil eylemler (yenile, klasik gorunum vb.) */
  ekEylemler?: React.ReactNode;
}) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-4 mb-5">
      <div className="min-w-0 flex flex-col gap-1">
        {ust && <span className="text-[13px]" style={{ color: TEXT_MUTED }}>{ust}</span>}
        <h1 className="text-[26px] leading-tight font-bold tracking-tight" style={{ color: METIN }}>{baslik}</h1>
        {aciklama && <p className="text-sm max-w-3xl" style={{ color: TEXT_MUTED }}>{aciklama}</p>}
      </div>
      {(yeni || ekEylemler) && (
        <div className="flex flex-wrap items-center gap-2">
          {ekEylemler}
          {yeni && (
            <button type="button" onClick={yeni.onClick} data-testid={yeni.testId}
              className="inline-flex items-center gap-1.5 h-10 px-4 rounded-[10px] text-sm font-semibold text-white hover:brightness-110 focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2"
              style={{ backgroundColor: ACCENT }}>
              <Plus size={16} aria-hidden="true" /> {yeni.etiket}
            </button>
          )}
        </div>
      )}
    </header>
  );
}

/** Baslik yanindaki ikincil dugme (ince kenarli). */
export function IkincilDugme({ onClick, children, title, etiket, testId, href }: {
  onClick?: () => void; children: React.ReactNode; title?: string;
  /** Yalniz ikonlu dugmede ekran okuyucu etiketi */
  etiket?: string; testId?: string; href?: string;
}) {
  const sinif = "inline-flex items-center gap-1.5 h-10 px-3.5 rounded-[10px] border text-sm font-medium hover:opacity-80 focus:outline-none focus-visible:ring-2";
  const stil = { borderColor: CARD_BORDER, color: METIN, backgroundColor: CARD_BG };
  if (href) return <a href={href} className={sinif} style={stil} title={title} aria-label={etiket} data-testid={testId}>{children}</a>;
  return <button type="button" onClick={onClick} className={sinif} style={stil} title={title} aria-label={etiket} data-testid={testId}>{children}</button>;
}
