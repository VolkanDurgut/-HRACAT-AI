"use client";
/**
 * Konsimento Talimati karti: "Talimat acente sisteminden verildi" isareti (07.12.2026).
 * Kullanici: "IHR-2026-0140 konsimento talimati OCL sistem uzerinden gecildi." -> karar: dosyada isaret dugmesi (her acente).
 * Belge / Draft BL yoksa gorunur; isaret cut-off uyarisini ve "Konsimento talimati verilmedi" eksigini kapatir. Geri alinabilir.
 */
import React, { useState } from "react";
import { Globe, Loader2, CheckCircle2, Undo2 } from "lucide-react";
import { useAuth } from "@/lib/auth-context";
import { useToast } from "@/lib/toast-context";
import { cutoffUyarilariniYenile } from "@/lib/cutoff-utils";
import { formatIstanbulTarihSaat } from "@/lib/draft-onay-sure";
import { talimatHariciIsaretle, talimatHariciGeriAl } from "@/lib/konsimento/harici-veri";
import { CARD_BORDER, TEXT_MUTED, ROW_HEADER_BG } from "@/lib/theme";

type Props = {
  dosyaId: string;
  companyId: string;
  tarih: string | null | undefined;
  isaretleyen: string | null | undefined;
  onRefresh: () => void;
};

export default function KonsimentoHariciIsaret({ dosyaId, companyId, tarih, isaretleyen, onRefresh }: Props) {
  const { user } = useAuth();
  const { showToast } = useToast();
  const [kaydediliyor, setKaydediliyor] = useState(false);

  const uygula = async (isaretle: boolean) => {
    if (kaydediliyor) return;
    setKaydediliyor(true);
    const hata = isaretle
      ? await talimatHariciIsaretle(dosyaId, companyId, user?.email || null)
      : await talimatHariciGeriAl(dosyaId, companyId);
    setKaydediliyor(false);
    if (hata) {
      showToast(`Kaydedilemedi: ${hata}`, "error");
      return;
    }
    showToast(isaretle ? "Talimat acente sisteminden verildi olarak işaretlendi." : "İşaret kaldırıldı.", "success");
    onRefresh();
    cutoffUyarilariniYenile();
  };

  const ms = tarih ? new Date(tarih).getTime() : NaN;
  const zaman = Number.isNaN(ms) ? null : formatIstanbulTarihSaat(ms);

  if (tarih) {
    return (
      <div className="mt-3 flex items-center gap-2 p-3 rounded-lg border border-green-500/40" style={{ backgroundColor: ROW_HEADER_BG }} data-testid="konsimento-harici">
        <CheckCircle2 size={16} className="text-green-400 shrink-0" />
        <div className="flex-1 min-w-0">
          <p className="text-sm font-semibold text-green-400">Talimat acente sisteminden verildi</p>
          <p className="text-xs" style={{ color: TEXT_MUTED }}>{[zaman, isaretleyen].filter(Boolean).join(" · ") || "İşaretlendi"}</p>
        </div>
        <button type="button" onClick={() => uygula(false)} disabled={kaydediliyor} title="İşareti kaldır"
          className="inline-flex items-center gap-1 h-7 px-2 rounded-lg border text-[11px] font-medium hover:bg-white/5 disabled:opacity-50 shrink-0"
          style={{ borderColor: CARD_BORDER, color: TEXT_MUTED }}>
          {kaydediliyor ? <Loader2 size={12} className="animate-spin" /> : <Undo2 size={12} />} Geri al
        </button>
      </div>
    );
  }

  return (
    <div className="mt-3 flex flex-wrap items-center gap-2 p-3 rounded-lg border border-dashed" style={{ borderColor: CARD_BORDER }} data-testid="konsimento-harici">
      <Globe size={15} className="shrink-0" style={{ color: TEXT_MUTED }} />
      <p className="text-xs flex-1 min-w-[200px]" style={{ color: TEXT_MUTED }}>
        Talimat acentenin kendi sisteminden (web portalı) verildiyse belge yüklemeden işaretleyin; cut-off uyarısı kapanır.
      </p>
      <button type="button" onClick={() => uygula(true)} disabled={kaydediliyor}
        className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border text-xs font-medium text-white hover:bg-white/5 disabled:opacity-50 shrink-0"
        style={{ borderColor: CARD_BORDER }}>
        {kaydediliyor ? <Loader2 size={13} className="animate-spin" /> : <Globe size={13} />} Sistemden verildi olarak işaretle
      </button>
    </div>
  );
}
