"use client";

import React, { useRef, useState } from "react";
import { FileUp, Loader2, ScanText, X, ClipboardPaste, Sparkles } from "lucide-react";
import { CARD_BORDER, TEXT_MUTED, ACCENT, METIN, ROW_HEADER_BG } from "@/lib/theme";
import { GELEN_DOSYA_TURLERI, GELEN_EN_FAZLA_BAYT, gelenFormuOku, type GelenOkuma } from "@/lib/ic-piyasa/siparis-formu-gelen";

/**
 * Gelen sipariş formunu oku (02.12.2026): PDF (metinli ya da taranmış), fotoğraf / ekran görüntüsü (sürükle, seç ya da
 * Ctrl+V) veya mail / WhatsApp metni. Metinli PDF ücretsiz yerel okuyucuyla, diğerleri yapay zekâ ile okunur
 * (lib/ic-piyasa/siparis-formu-gelen.ts). Sonuç yalnız ÖNERİDİR; çağıran forma uygular, kullanıcı kontrol edip kaydeder.
 */
export function IcGelenFormPaneli({ okundu, aciklama, dugme = "Oku ve forma uygula" }: {
  okundu: (sonuc: GelenOkuma, dosya: File | null) => void;
  aciklama?: string;
  dugme?: string;
}) {
  const [dosya, setDosya] = useState<File | null>(null);
  const [metin, setMetin] = useState("");
  const [okuyor, setOkuyor] = useState(false);
  const [hata, setHata] = useState<string | null>(null);
  const [surukle, setSurukle] = useState(false);
  const girdi = useRef<HTMLInputElement>(null);

  const dosyaAl = (f: File | null | undefined) => {
    setHata(null);
    if (!f) return;
    if (!GELEN_DOSYA_TURLERI.includes(f.type)) { setHata("Dosya PDF, PNG, JPG ya da WEBP olmalı."); return; }
    if (f.size > GELEN_EN_FAZLA_BAYT) { setHata("Dosya en fazla 6 MB olabilir."); return; }
    setDosya(f);
  };

  const yapistir = (e: React.ClipboardEvent) => {
    const resim = Array.from(e.clipboardData.files).find((f) => f.type.startsWith("image/"));
    if (resim) {
      e.preventDefault();
      dosyaAl(new File([resim], `yapistirilan-${Date.now()}.png`, { type: resim.type }));
    }
  };

  const oku = async () => {
    setHata(null);
    setOkuyor(true);
    try {
      const s = await gelenFormuOku({ dosya, metin });
      okundu(s, dosya);
    } catch (e) {
      setHata(e instanceof Error ? e.message : "Okunamadı.");
    } finally {
      setOkuyor(false);
    }
  };

  return (
    <div className="space-y-3" onPaste={yapistir}>
      {aciklama && <p className="text-xs" style={{ color: TEXT_MUTED }}>{aciklama}</p>}
      <div className="grid gap-3 md:grid-cols-2">
        <div
          onDragOver={(e) => { e.preventDefault(); setSurukle(true); }}
          onDragLeave={() => setSurukle(false)}
          onDrop={(e) => { e.preventDefault(); setSurukle(false); dosyaAl(e.dataTransfer.files?.[0]); }}
          onClick={() => girdi.current?.click()}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") girdi.current?.click(); }}
          data-testid="gelen-form-birak"
          className="flex min-h-[112px] cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border border-dashed px-3 py-4 text-center transition-colors"
          style={{ borderColor: surukle ? ACCENT : CARD_BORDER, backgroundColor: surukle ? "rgba(16,185,129,0.06)" : ROW_HEADER_BG }}
        >
          <input ref={girdi} type="file" accept={GELEN_DOSYA_TURLERI.join(",")} className="hidden" data-testid="gelen-form-dosya"
            onChange={(e) => { dosyaAl(e.target.files?.[0]); e.target.value = ""; }} />
          {dosya ? (
            <div className="flex items-center gap-2 text-sm" style={{ color: METIN }}>
              <FileUp size={16} style={{ color: ACCENT }} />
              <span className="max-w-[220px] truncate">{dosya.name}</span>
              <button type="button" onClick={(e) => { e.stopPropagation(); setDosya(null); }} aria-label="Dosyayı kaldır" className="rounded p-0.5 hover:bg-white/10"><X size={14} /></button>
            </div>
          ) : (
            <>
              <FileUp size={20} style={{ color: TEXT_MUTED }} />
              <span className="text-sm" style={{ color: METIN }}>Formu bırakın ya da seçin</span>
              <span className="text-[11px]" style={{ color: TEXT_MUTED }}>PDF, fotoğraf, ekran görüntüsü · Ctrl+V ile yapıştırabilirsiniz</span>
            </>
          )}
        </div>
        <textarea
          value={metin}
          onChange={(e) => setMetin(e.target.value)}
          rows={5}
          placeholder={"Mail / WhatsApp metni (isteğe bağlı)\nÖrnek: 25 ton razmol, 13,50 TL/kg + KDV, 30 gün vade, alıcı nakliyesi"}
          aria-label="Sipariş metni"
          data-testid="gelen-form-metin"
          className="w-full rounded-lg border px-3 py-2 text-sm placeholder:text-slate-600 focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
          style={{ backgroundColor: ROW_HEADER_BG, borderColor: CARD_BORDER, color: METIN }}
        />
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" onClick={oku} disabled={okuyor || (!dosya && !metin.trim())} data-testid="gelen-form-oku"
          className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-semibold text-white disabled:opacity-40" style={{ backgroundColor: ACCENT }}>
          {okuyor ? <Loader2 size={14} className="animate-spin" /> : <ScanText size={14} />} {okuyor ? "Okunuyor…" : dugme}
        </button>
        <span className="inline-flex items-center gap-1 text-[11px]" style={{ color: TEXT_MUTED }}>
          <ClipboardPaste size={12} /> Metinli PDF ücretsiz okunur; görsel / taranmış form ve metin <Sparkles size={11} /> yapay zekâ ile okunur. Sonuç öneridir, kontrol edin.
        </span>
      </div>
      {hata && <p className="text-xs text-red-400" role="alert">{hata}</p>}
    </div>
  );
}
