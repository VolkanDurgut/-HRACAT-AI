"use client";

/**
 * Siparis formlari ozet listesi (Faz 2 adim 2, 08.12.2026). Kural 2: satirda 5 bilgi (form no + tarih, musteri,
 * urun, miktar, durum); ayrinti satira tiklayinca detay cekmecesinde.
 */
import React from "react";
import { OzetListe, OzetSatir, Rozet, type OzetSutun } from "@/components/ua";
import { TEXT_MUTED } from "@/lib/theme";
import { tarihYazi, type SiparisFormuKaydi } from "@/lib/ic-piyasa/siparis-formu-olustur";
import { durumRozeti, onayliFormEksik, tonYazi } from "@/lib/ic-piyasa/siparis-formu-gorunum";

const SUTUNLAR: OzetSutun[] = [
  { baslik: "Form", iz: "150px", mobil: true },
  { baslik: "Müşteri", iz: "minmax(0,2fr)" },
  { baslik: "Ürün", iz: "minmax(0,1fr)" },
  { baslik: "Miktar", iz: "100px", hizala: "sag" },
  { baslik: "Durum", iz: "170px", mobil: true },
];

export function SiparisFormuListesi({ liste, isEmirNo, seciliId, sec }: {
  liste: SiparisFormuKaydi[]; isEmirNo: Record<string, string>; seciliId: string | null; sec: (id: string) => void;
}) {
  return (
    <OzetListe sutunlar={SUTUNLAR} etiket="Sipariş formları">
      {liste.map((f) => {
        const r = durumRozeti(f);
        const ie = f.is_emri_id ? isEmirNo[f.is_emri_id] : null;
        return (
          <OzetSatir key={f.id} secili={seciliId === f.id} onSec={() => sec(f.id)} etiket={`${f.form_no} ${f.alici_unvan}`} testId="sf-liste-satir" veri={{ "form-id": f.id }}>
            <span className="flex flex-col">
              <span className="font-semibold tabular-nums">{f.form_no}</span>
              <span className="text-xs md:hidden truncate" style={{ color: TEXT_MUTED }}>{f.alici_unvan}</span>
              <span className="text-xs tabular-nums" style={{ color: TEXT_MUTED }}>{tarihYazi(f.form_tarihi)}</span>
            </span>
            <span className="block truncate font-medium" title={f.alici_unvan}>{f.alici_unvan}</span>
            <span className="block truncate" style={{ color: TEXT_MUTED }}>{f.urun || "—"}</span>
            <span className="block tabular-nums">{tonYazi(f.miktar_kg)}</span>
            <span className="flex flex-wrap items-center gap-1">
              <Rozet ton={r.ton}>{r.etiket}</Rozet>
              {ie && <span className="text-xs tabular-nums" style={{ color: TEXT_MUTED }}>{ie}</span>}
              {onayliFormEksik(f) && <Rozet ton="uyari" title="Müşterinin onaylı formu eklenmedi">Onaylı form yok</Rozet>}
            </span>
          </OzetSatir>
        );
      })}
    </OzetListe>
  );
}
