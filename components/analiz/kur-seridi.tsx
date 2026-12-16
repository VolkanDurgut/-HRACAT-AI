"use client";

/**
 * Kontrol Merkezi > doviz seridi (16.12.2026, kullanici: "Kontrol merkezinde uygun bir yerde dolar ile euro canli
 * yukselis azalis gibi gozukmesi"). TCMB gunluk kuru (doviz_kurlari; edge navlun-bildirimi her 15 dk'da gunun kurunu
 * yazar) ve bir onceki gune gore degisim: yesil ▲ yukselis, kirmizi ▼ dusus, gri = degismedi. Sayfa acikken
 * 10 dakikada bir yenilenir (ust bilesen). Yanindaki metin: kur cevrimi bilgisi (varsa).
 */
import React from "react";
import { kurGostergeleri, type DovizKuru } from "@/lib/analiz-kur";
import { CARD_BORDER } from "@/lib/theme";
import { KART_ZEMINI } from "@/components/analiz-paneli";

const gun = (t: string) => `${t.slice(8, 10)}.${t.slice(5, 7)}.${t.slice(0, 4)}`;

export function KurSeridi({ kurlar, bilgi }: { kurlar: DovizKuru[]; bilgi?: React.ReactNode }) {
  const g = kurGostergeleri(kurlar);
  if (g.gostergeler.length === 0 && !bilgi) return null;
  return (
    <div className="rounded-xl border px-4 py-2 mb-4 flex flex-wrap items-center gap-x-5 gap-y-2" style={{ background: KART_ZEMINI, borderColor: CARD_BORDER }} data-kur-seridi="">
      {g.gostergeler.length > 0 && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5" role="list" aria-label="Döviz kurları">
          {g.gostergeler.map((k) => {
            const yon = k.degisim === null || Math.abs(k.degisim) < 0.005 ? 0 : k.degisim > 0 ? 1 : -1;
            const renk = yon > 0 ? "#34D399" : yon < 0 ? "#F87171" : "#B4BECC";
            return (
              <div key={k.ad} role="listitem" className="flex items-baseline gap-1.5 tabular-nums" data-kur={k.ad}
                title={k.degisim === null ? `${k.ad}: önceki gün kaydı yok` : `${k.ad}: ${g.oncekiTarih ? gun(g.oncekiTarih) : "önceki gün"} kaydına göre`}>
                <span className="text-[11px] font-semibold tracking-wide" style={{ color: "#B4BECC" }}>{k.ad}</span>
                <span className="text-sm font-bold text-white">{k.deger.toLocaleString("tr-TR", { minimumFractionDigits: k.ondalik, maximumFractionDigits: k.ondalik })}</span>
                {k.degisim !== null && (
                  <span className="text-[11px] font-semibold" style={{ color: renk }} data-kur-yon={yon > 0 ? "yukari" : yon < 0 ? "asagi" : "sabit"}>
                    {yon > 0 ? "▲" : yon < 0 ? "▼" : "■"} %{Math.abs(k.degisim).toLocaleString("tr-TR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </span>
                )}
              </div>
            );
          })}
          {g.tarih && <span className="text-[11px]" style={{ color: "#B4BECC" }}>TCMB · {gun(g.tarih)}</span>}
        </div>
      )}
      {bilgi && <div className="text-xs min-w-0 flex-1 basis-[320px] flex items-start gap-2" style={{ color: "#BAE6FD" }} data-kur-bilgisi="">{bilgi}</div>}
    </div>
  );
}
