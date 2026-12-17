"use client";

/**
 * PDF INDIRILDI PENCERESI (17.12.2026). Kullanici: "Sayfa PDF indir dedikten sonra ne yapiyor? Ben goremedim."
 * Eskiden: proforma kaydedilip PDF tarayicinin Indirilenler klasorune sessizce iniyor, yalniz kosede kisa bir bildirim
 * cikiyordu. Simdi ekranin ortasinda acik bir sonuc: dosya adi, nereye indigi, kaydin nerede gorunecegi ve sonraki
 * adimlar (PDF'i ac, tekrar indir, Siparis Listesi, yeni proforma). Tam ekran evrenin ve klasik gorunumun ustunde.
 */
import React, { useEffect } from "react";
import Link from "next/link";
import { CheckCircle2, Download, ExternalLink, FilePlus2, ClipboardList, X } from "lucide-react";
import { CARD_BORDER, TEXT_MUTED } from "@/lib/theme";

export type IndirilenPdf = { dosyaAdi: string; url: string; proformaNo: string; alici: string };

export function IndirmeSonucu({ pdf, onKapat, onYeni, siparisListesi }: {
  pdf: IndirilenPdf; onKapat: () => void; onYeni: () => void; siparisListesi: boolean;
}) {
  useEffect(() => {
    const tus = (e: KeyboardEvent) => { if (e.key === "Escape") onKapat(); };
    window.addEventListener("keydown", tus);
    return () => window.removeEventListener("keydown", tus);
  }, [onKapat]);

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-labelledby="pdf-indirildi-baslik" data-testid="pdf-indirildi">
      <div className="absolute inset-0 bg-black/60 backdrop-blur-[2px]" onClick={onKapat} />
      <div className="indirme-kart relative w-full max-w-md rounded-2xl border p-6 text-white shadow-2xl"
        style={{ backgroundColor: "rgba(14,19,27,0.96)", borderColor: "rgba(16,185,129,0.45)", boxShadow: "0 0 60px -18px rgba(16,185,129,0.7)" }}>
        <button type="button" onClick={onKapat} aria-label="Kapat" className="absolute top-3 right-3 p-1.5 rounded-lg hover:bg-white/[0.06]" style={{ color: TEXT_MUTED }}><X size={16} /></button>
        <div className="flex items-center gap-3">
          <span className="indirme-tik flex items-center justify-center w-12 h-12 rounded-full" style={{ backgroundColor: "rgba(16,185,129,0.16)", boxShadow: "0 0 24px rgba(16,185,129,0.45)" }}>
            <CheckCircle2 size={26} className="text-emerald-400" />
          </span>
          <div className="min-w-0">
            <h2 id="pdf-indirildi-baslik" className="text-lg font-bold leading-tight">Proforma kaydedildi, PDF indirildi</h2>
            <p className="text-[13px] truncate" style={{ color: TEXT_MUTED }}>{pdf.proformaNo} · {pdf.alici}</p>
          </div>
        </div>

        <div className="mt-4 rounded-xl border px-3.5 py-3 text-[13px] space-y-1.5" style={{ borderColor: CARD_BORDER, backgroundColor: "rgba(255,255,255,0.03)" }}>
          <p className="flex items-start gap-2"><Download size={14} className="mt-0.5 shrink-0 text-emerald-400" />
            <span><b className="font-mono text-[12.5px] break-all">{pdf.dosyaAdi}</b><br /><span style={{ color: TEXT_MUTED }}>Bilgisayarınızın <b className="text-white">İndirilenler</b> klasörüne kaydedildi (Harun Bey imzalı, 3 sayfa).</span></span>
          </p>
          <p className="flex items-start gap-2"><ClipboardList size={14} className="mt-0.5 shrink-0 text-sky-400" />
            <span style={{ color: TEXT_MUTED }}>Kayıt <b className="text-white">Kayıtlı Proformalar</b>&apos;da; <b className="text-white">Sipariş Listesi</b>&apos;nde &quot;Onay bekleyen&quot; olarak görünür.</span>
          </p>
        </div>

        <div className="mt-5 grid grid-cols-2 gap-2">
          <a href={pdf.url} target="_blank" rel="noreferrer" data-testid="pdf-ac"
            className="inline-flex items-center justify-center gap-1.5 h-10 rounded-xl text-[13px] font-semibold" style={{ backgroundColor: "#10B981", color: "#0B0F14" }}>
            <ExternalLink size={15} /> PDF&apos;i aç
          </a>
          <a href={pdf.url} download={pdf.dosyaAdi}
            className="inline-flex items-center justify-center gap-1.5 h-10 rounded-xl border text-[13px] font-semibold hover:bg-white/[0.06]" style={{ borderColor: "rgba(255,255,255,0.14)" }}>
            <Download size={15} /> Tekrar indir
          </a>
          {siparisListesi && (
            <Link href="/siparisler" className="inline-flex items-center justify-center gap-1.5 h-10 rounded-xl border text-[13px] hover:bg-white/[0.06]" style={{ borderColor: "rgba(255,255,255,0.14)", color: "#CBD5E1" }}>
              <ClipboardList size={15} /> Sipariş Listesi
            </Link>
          )}
          <button type="button" onClick={onYeni} className={`inline-flex items-center justify-center gap-1.5 h-10 rounded-xl border text-[13px] hover:bg-white/[0.06] ${siparisListesi ? "" : "col-span-2"}`} style={{ borderColor: "rgba(255,255,255,0.14)", color: "#CBD5E1" }}>
            <FilePlus2 size={15} /> Yeni proforma
          </button>
        </div>
      </div>
      <style dangerouslySetInnerHTML={{ __html: `
.indirme-kart { animation: indirme-gel 420ms cubic-bezier(.16,.84,.3,1) both; }
.indirme-tik { animation: indirme-tik 700ms cubic-bezier(.2,.9,.3,1.3) 120ms both; }
@keyframes indirme-gel { from { opacity: 0; transform: translateY(12px) scale(.96); } to { opacity: 1; transform: none; } }
@keyframes indirme-tik { from { transform: scale(.3); opacity: 0; } to { transform: scale(1); opacity: 1; } }
@media (prefers-reduced-motion: reduce) { .indirme-kart, .indirme-tik { animation: none; } }
` }} />
    </div>
  );
}
