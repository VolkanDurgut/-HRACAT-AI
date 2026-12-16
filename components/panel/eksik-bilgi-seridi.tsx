"use client";
/**
 * Ana Panel "Eksik bilgi" seridi (16.12.2026, Ana Panel denetimi). YALNIZ GORUNTU: kayda dokunmaz; satir dosyanin
 * Rezervasyon sekmesini acar. Kurallar: lib/panel/eksik-bilgi.ts. Eksik yoksa gorunmez.
 */
import React from "react";
import Link from "next/link";
import { ClipboardList } from "lucide-react";
import { CARD_BORDER, TEXT_MUTED } from "@/lib/theme";
import { AcilirSerit, SERIT_TONU, useAcikTercihi } from "@/components/erp/acilir-serit";
import type { EksikBilgi } from "@/lib/panel/eksik-bilgi";

const ACIK_ANAHTARI = "panel:eksik-bilgi-acik";

export function EksikBilgiSeridi({ liste }: { liste: EksikBilgi[] }) {
  const [tercih, tercihYaz] = useAcikTercihi(ACIK_ANAHTARI);
  const acik = tercih ?? true;
  if (liste.length === 0) return null;
  const sorunSayisi = liste.reduce((t, x) => t + x.sorunlar.length, 0);

  return (
    <AcilirSerit acik={acik} onDegistir={() => tercihYaz(!acik)} {...SERIT_TONU.amber} className="mb-4" testId="eksik-bilgi-seridi" kapaliEtiket="Ayrıntı"
      ikon={<ClipboardList size={14} />}
      baslik={`Eksik bilgi · ${liste.length} dosya`}
      rozetSinif="text-[10.5px]"
      rozetler={<span className="rounded-full px-2 py-0.5" style={{ backgroundColor: "rgba(245,158,11,0.15)", color: "#FCD34D" }}>{sorunSayisi} alan</span>}>
      <ul className="divide-y border-t" style={{ borderColor: CARD_BORDER }}>
        {liste.map((x) => (
          <li key={x.dosyaId} style={{ borderColor: CARD_BORDER }}>
            <Link href={`/dosya/${x.dosyaId}?tab=rezervasyon`} data-eksik-bilgi={x.dosyaNo} title="Dosyanın Rezervasyon sekmesini aç"
              className="w-full flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2 text-left hover:bg-white/[0.03]">
              <span className="text-sm font-semibold text-white whitespace-nowrap">{x.dosyaNo}</span>
              <span className="text-xs truncate min-w-0 flex-1" style={{ color: "#C9D1DC" }}>{x.musteri || "—"}</span>
              <span className="flex flex-wrap gap-1.5">
                {x.sorunlar.map((s) => (
                  <span key={s} className="rounded px-1.5 py-0.5 text-[10.5px] font-medium border" style={{ borderColor: "rgba(245,158,11,0.35)", color: "#FCD34D" }}>{s}</span>
                ))}
              </span>
            </Link>
          </li>
        ))}
      </ul>
      <p className="px-4 py-2 border-t text-[10.5px]" style={{ borderColor: CARD_BORDER, color: TEXT_MUTED }}>
        Cut-off tarihi boş olan iş cut-off uyarılarına girmez. Düzeltme dosyanın Rezervasyon sekmesinden yapılır; bilgi girilince satır kendiliğinden kalkar.
      </p>
    </AcilirSerit>
  );
}
