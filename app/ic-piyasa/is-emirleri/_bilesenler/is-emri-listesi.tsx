"use client";

/**
 * Is emri ozet listesi (Faz 2, 05.12.2026). Kural 2: satirda yalniz karar verdiren bilgi - is emri/musteri, urun,
 * yukleme ilerlemesi, araclar, durum. Satira tiklayinca detay cekmecesi acilir.
 */
import React from "react";
import { AlertTriangle, Anchor } from "lucide-react";
import { OzetListe, OzetSatir, Rozet, type OzetSutun } from "@/components/ua";
import { KantarliCubuk } from "@/components/kantar-canli-seridi";
import { TEXT_MUTED, UYARI } from "@/lib/theme";
import { hedefYazi, ilerlemeYazi, type IcSevk } from "@/lib/ic-piyasa/is-emri";
import type { KantarBekleyenIs } from "@/lib/kantar-canli";
import { durumRozeti, emirHesabi, farkVar, kapanisCikisUyarisi } from "@/lib/ic-piyasa/is-emri-gorunum";
import type { EmirSatiri } from "@/lib/ic-piyasa/is-emri-veri";

const SUTUNLAR: OzetSutun[] = [
  { baslik: "İş emri · Müşteri", iz: "minmax(0,2.2fr)", mobil: true },
  { baslik: "Ürün", iz: "minmax(0,1fr)" },
  { baslik: "Yükleme", iz: "minmax(0,1.6fr)" },
  { baslik: "Araçlar", iz: "120px" },
  { baslik: "Durum", iz: "minmax(140px,auto)", mobil: true },
];

export function IsEmriListesi({ liste, sevkMap, kantarBekleyen, gemiAdlari, seciliId, sec }: {
  liste: EmirSatiri[];
  sevkMap: Map<string, IcSevk[]>;
  kantarBekleyen: Map<string, KantarBekleyenIs> | null;
  gemiAdlari: Record<string, string>;
  seciliId: string | null;
  sec: (id: string) => void;
}) {
  return (
    <OzetListe sutunlar={SUTUNLAR} etiket="İş emirleri">
      {liste.map((e) => {
        const ss = sevkMap.get(e.id) || [];
        const h = emirHesabi(e, ss, kantarBekleyen?.get(e.id));
        const rozet = durumRozeti(e, h, farkVar(e, ss), ss);
        const cikisUyari = kapanisCikisUyarisi(e, ss);
        const musteri = e.ic_musteriler?.kisa_ad || e.ic_musteriler?.unvan || "-";
        return (
          <OzetSatir key={e.id} secili={seciliId === e.id} onSec={() => sec(e.id)} etiket={`${e.is_emri_no} ${musteri} ayrıntısı`} testId="is-emri-satiri" veri={{ "is-emri-id": e.id }}>
            <span className="flex flex-col gap-0.5 min-w-0">
              <span className="text-xs tabular-nums flex items-center gap-1.5" style={{ color: TEXT_MUTED }}>
                {e.is_emri_no}
                {e.gemi_id && <span className="inline-flex items-center gap-0.5" title="Gemiden satış"><Anchor size={11} aria-hidden="true" /> {gemiAdlari[e.gemi_id] || "Gemi"}</span>}
              </span>
              <span className="text-sm font-semibold truncate" title={e.ic_musteriler?.unvan}>{musteri}</span>
              <span className="md:hidden text-xs truncate" style={{ color: TEXT_MUTED }}>{e.urun} · {ilerlemeYazi(e, h.kd.kg, h.kd.arac)} / {hedefYazi(e)}</span>
            </span>
            <span className="flex flex-col gap-0.5 min-w-0">
              <span className="text-sm truncate">{e.urun}</span>
              {e.ambalaj && <span className="text-xs truncate" style={{ color: TEXT_MUTED }}>{e.ambalaj}</span>}
            </span>
            <span className="flex flex-col gap-1.5 min-w-0 max-w-[260px]">
              <span className="text-[13px] tabular-nums whitespace-nowrap">{ilerlemeYazi(e, h.kd.kg, h.kd.arac)} <span style={{ color: TEXT_MUTED }}>/ {hedefYazi(e)}</span></span>
              <KantarliCubuk oranIrsaliye={h.oranIrs} oranToplam={h.oran} renk={h.tamam ? "#10B981" : "#38BDF8"} />
            </span>
            <span className="flex flex-col gap-0.5">
              <span className="text-[13px]">{ss.length ? `${ss.length} araç` : "—"}</span>
              {h.bekleyenCikis > 0 && <span className="text-xs" style={{ color: UYARI }}>{h.bekleyenCikis} çıkış bekliyor</span>}
            </span>
            <span className="flex items-center justify-end md:justify-start gap-1.5">
              <Rozet ton={rozet.ton}>{rozet.etiket}</Rozet>
              {(cikisUyari || h.irsaliyeUyarisi) && (
                <span style={{ color: UYARI }} title={cikisUyari?.metin || "İrsaliye uyarısı"} data-testid="satir-uyari">
                  <AlertTriangle size={15} aria-hidden="true" />
                  <span className="sr-only">{cikisUyari?.metin || "İrsaliye uyarısı"}</span>
                </span>
              )}
            </span>
          </OzetSatir>
        );
      })}
    </OzetListe>
  );
}
