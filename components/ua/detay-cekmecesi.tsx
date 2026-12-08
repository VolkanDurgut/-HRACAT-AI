"use client";

/**
 * UNEX AI ortak bilesen kiti (Faz 2, 05.12.2026) - DetayCekmecesi.
 * Kural 2 + 4: satira tiklayinca sagdan acilan panel (480 px; genis=720 px), telefonda tam sayfa. Altta "sonraki adim"
 * dugmeleri (alt). Esc ve perdeye tiklama kapatir; acilinca odak kapat dugmesine gider, kapaninca geri doner.
 *
 * Bilerek portal YOK: cekmece cagiran sayfanin tema alaninin (tema-kapsami) icinde cizilir, acik/koyu jetonlari
 * oradan alir. z-40: eski koyu pencereler (z-50) ve onay pencereleri her zaman cekmecenin USTUNDE acilir.
 */
import React, { useEffect, useId, useRef } from "react";
import { X } from "lucide-react";
import { CARD_BG, CARD_BORDER, METIN, ROW_HEADER_BG, TEXT_MUTED } from "@/lib/theme";

export function DetayCekmecesi({ acik, kapat, ust, baslik, altBaslik, alt, genis, children, testId }: {
  acik: boolean; kapat: () => void;
  /** Basligin ustunde kucuk satir (kayit no + rozetler) */
  ust?: React.ReactNode;
  baslik: React.ReactNode;
  altBaslik?: React.ReactNode;
  /** Sabit alt bant: sonraki adim dugmeleri */
  alt?: React.ReactNode;
  genis?: boolean;
  children: React.ReactNode;
  testId?: string;
}) {
  const id = useId();
  const panel = useRef<HTMLDivElement>(null);
  const kapatDugme = useRef<HTMLButtonElement>(null);
  const kapatRef = useRef(kapat);
  kapatRef.current = kapat;

  useEffect(() => {
    if (!acik) return;
    const onceki = document.activeElement as HTMLElement | null;
    const govdeTasma = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    // 08.12.2026: acik cekmece sayisi; "Sorun Bildir" dugmesi cekmecenin alt bandini (Kaydet) ortmesin diye gizlenir
    const govde = document.body.dataset;
    govde.uaCekmece = String(Number(govde.uaCekmece || 0) + 1);
    kapatDugme.current?.focus();
    // Esc yalniz odak cekmecenin icindeyken: ustte acilan eski pencerenin Esc'i cekmeceyi kapatmasin
    const tus = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !e.defaultPrevented && panel.current?.contains(document.activeElement)) kapatRef.current();
    };
    document.addEventListener("keydown", tus);
    return () => {
      document.removeEventListener("keydown", tus);
      document.body.style.overflow = govdeTasma;
      const kalan = Number(govde.uaCekmece || 1) - 1;
      if (kalan > 0) govde.uaCekmece = String(kalan); else delete govde.uaCekmece;
      if (onceki && document.contains(onceki)) onceki.focus();
    };
  }, [acik]);

  if (!acik) return null;
  return (
    <div className="fixed inset-0 z-40" data-testid={testId}>
      <button type="button" aria-label="Detayı kapat" tabIndex={-1} onClick={kapat} className="ua-perde-gir absolute inset-0 w-full h-full cursor-default" style={{ backgroundColor: "rgba(0,0,0,0.22)" }} />
      <div ref={panel} role="dialog" aria-modal="true" aria-labelledby={`${id}-baslik`}
        className={`ua-cekmece-gir absolute inset-y-0 right-0 w-full ${genis ? "md:w-[720px]" : "md:w-[480px]"} max-w-full flex flex-col shadow-[-12px_0_32px_rgba(0,0,0,0.14)]`}
        style={{ backgroundColor: CARD_BG, color: METIN }}>
        <div className="flex items-start justify-between gap-3 px-5 sm:px-6 pt-5 pb-4 border-b" style={{ borderColor: CARD_BORDER }}>
          <div className="min-w-0 flex flex-col gap-1.5">
            {ust && <div className="flex flex-wrap items-center gap-2 text-[13px]" style={{ color: TEXT_MUTED }}>{ust}</div>}
            <h2 id={`${id}-baslik`} className="text-[19px] leading-snug font-bold break-words">{baslik}</h2>
            {altBaslik && <div className="text-[13px]" style={{ color: TEXT_MUTED }}>{altBaslik}</div>}
          </div>
          <button ref={kapatDugme} type="button" onClick={kapat} aria-label="Kapat"
            className="shrink-0 w-8 h-8 rounded-full inline-flex items-center justify-center hover:opacity-80 focus:outline-none focus-visible:ring-2"
            style={{ backgroundColor: ROW_HEADER_BG, color: TEXT_MUTED, border: `1px solid ${CARD_BORDER}` }}>
            <X size={15} aria-hidden="true" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto overscroll-contain px-5 sm:px-6 py-5 flex flex-col gap-5">{children}</div>
        {alt && (
          <div className="flex flex-wrap items-center gap-2 px-5 sm:px-6 py-3.5 border-t" style={{ borderColor: CARD_BORDER, backgroundColor: ROW_HEADER_BG }}>
            {alt}
          </div>
        )}
      </div>
    </div>
  );
}
