"use client";

/**
 * UNEX AI ortak bilesen kiti (Faz 2, 05.12.2026) - FormCekmecesi.
 * Kural 1: olusturma / duzenleme formu ana ekranda degil, sagdan acilan cekmecede (uzun formlar genis).
 * kirli=true iken kapatma istenirse once cekmecenin icinde sorar (tarayici penceresi kullanmaz).
 * Kaydet dugmesi formun kendi <form onSubmit>'ine baglidir: Enter ile de gonderilir.
 */
import React, { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { ACCENT, CARD_BG, CARD_BORDER, METIN, UYARI, alfa } from "@/lib/theme";
import { DetayCekmecesi } from "./detay-cekmecesi";

export function FormCekmecesi({ acik, kapat, baslik, altBaslik, kaydet, kaydetEtiketi = "Kaydet", kaydediliyor, kirli, genis, children, testId }: {
  acik: boolean; kapat: () => void;
  baslik: React.ReactNode; altBaslik?: React.ReactNode;
  kaydet: () => void | Promise<void>;
  kaydetEtiketi?: string;
  kaydediliyor?: boolean;
  /** Kaydedilmemis degisiklik var */
  kirli?: boolean;
  genis?: boolean;
  children: React.ReactNode;
  testId?: string;
}) {
  const [soru, setSoru] = useState(false);
  useEffect(() => { if (!acik) setSoru(false); }, [acik]);
  const kapatIste = () => { if (kaydediliyor) return; if (kirli) setSoru(true); else kapat(); };
  const formId = `ua-form-${testId || "cekmece"}`;

  return (
    <DetayCekmecesi acik={acik} kapat={kapatIste} baslik={baslik} altBaslik={altBaslik} genis={genis} testId={testId}
      alt={soru ? (
        <div className="w-full flex flex-wrap items-center gap-2 rounded-[10px] px-3 py-2" style={{ backgroundColor: alfa(UYARI, 0.1), color: UYARI }} role="alert">
          <span className="text-sm font-medium mr-auto">Kaydedilmemiş değişiklikler var. Kapatılsın mı?</span>
          <button type="button" onClick={() => setSoru(false)} className="h-9 px-3 rounded-[9px] border text-sm" style={{ borderColor: CARD_BORDER, color: METIN, backgroundColor: CARD_BG }}>Forma dön</button>
          <button type="button" onClick={kapat} className="h-9 px-3 rounded-[9px] text-sm font-semibold text-white" style={{ backgroundColor: UYARI }}>Kaydetmeden kapat</button>
        </div>
      ) : (
        <>
          <button type="button" onClick={kapatIste} disabled={kaydediliyor} className="ml-auto h-10 px-4 rounded-[10px] border text-sm disabled:opacity-50" style={{ borderColor: CARD_BORDER, color: METIN, backgroundColor: CARD_BG }}>Vazgeç</button>
          <button type="submit" form={formId} disabled={kaydediliyor} className="h-10 px-4 rounded-[10px] text-sm font-semibold text-white inline-flex items-center gap-1.5 disabled:opacity-60" style={{ backgroundColor: ACCENT }}>
            {kaydediliyor && <Loader2 size={15} className="animate-spin" aria-hidden="true" />} {kaydetEtiketi}
          </button>
        </>
      )}>
      <form id={formId} onSubmit={(e) => { e.preventDefault(); if (!kaydediliyor) void kaydet(); }} className="flex flex-col gap-4">
        {children}
      </form>
    </DetayCekmecesi>
  );
}
