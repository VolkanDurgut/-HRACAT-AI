"use client";

import React, { useMemo, useRef, useState } from "react";
import { useAuth } from "@/lib/auth-context";
import { useToast } from "@/lib/toast-context";
import { CheckCircle2, FileUp, Loader2, X, AlertTriangle } from "lucide-react";
import { CARD_BG, CARD_BORDER, TEXT_MUTED, ACCENT } from "@/lib/theme";
import { kgYazi } from "@/lib/ic-piyasa/is-emri";
import { alisTeslimPdfEkle } from "@/lib/ic-piyasa/siparis-formu-veri";
import { irsaliyePdfOku } from "@/lib/ic-piyasa/irsaliye-oku";
import type { IcAlisTeslim } from "@/lib/ic-piyasa/alis";

/**
 * Alis > "İrsaliye PDF'lerini ekle" (02.12.2026). PDF'siz girilmis teslimlere (ornek: lojistik e-postasindan girilen
 * araclar) irsaliye PDF'leri TOPLU eklenir. Eslesme irsaliye numarasiyla: once dosya adi (ABC2026000000123, "11-DEPO-
 * ABC..." gibi), yoksa PDF metni. Eslesmeyen / zaten PDF'i olan dosya eklenmez. Yazma `ic_alis_teslim_pdf_ekle`
 * (yalniz bos yol bir kez dolar; teslimin baska hicbir alani degismez). Hata olursa yuklenen PDF geri silinir.
 */
type Satir = { dosya: File; no: string | null; teslim: IcAlisTeslim | null; durum: "hazir" | "eslesmedi" | "eklendi" | "hata"; mesaj?: string };

const NO_DESENI = /\b([A-Z]{3}\d{13})\b/;

export function IcAlisPdfEklePenceresi({ alis, teslimler, kapat, eklendi }: {
  alis: { id: string; alis_no: string };
  teslimler: IcAlisTeslim[];
  kapat: () => void;
  eklendi: () => void;
}) {
  const { companyId } = useAuth();
  const { showToast } = useToast();
  const [satirlar, setSatirlar] = useState<Satir[]>([]);
  const [okuyor, setOkuyor] = useState(false);
  const [ekliyor, setEkliyor] = useState(false);
  const [surukle, setSurukle] = useState(false);
  const girdi = useRef<HTMLInputElement>(null);
  const eksik = useMemo(() => teslimler.filter((t) => !t.irsaliye_dosya_yolu && !t.sevk_id), [teslimler]);

  const dosyalariAl = async (liste: FileList | null) => {
    if (!liste?.length) return;
    setOkuyor(true);
    const yeni: Satir[] = [];
    for (const f of Array.from(liste).slice(0, 100)) {
      if (!/\.pdf$/i.test(f.name) || (f.type && f.type !== "application/pdf")) { yeni.push({ dosya: f, no: null, teslim: null, durum: "eslesmedi", mesaj: "PDF değil" }); continue; }
      let no = f.name.toUpperCase().normalize("NFC").match(NO_DESENI)?.[1] || null;
      if (!no) {
        try { no = (await irsaliyePdfOku(f)).irsaliyeNo; } catch { no = null; }
      }
      const teslim = no ? eksik.find((t) => (t.irsaliye_no || "").toUpperCase() === no) || null : null;
      const zatenVar = no ? teslimler.some((t) => (t.irsaliye_no || "").toUpperCase() === no && t.irsaliye_dosya_yolu) : false;
      yeni.push({
        dosya: f, no, teslim, durum: teslim ? "hazir" : "eslesmedi",
        mesaj: teslim ? undefined : !no ? "İrsaliye numarası bulunamadı" : zatenVar ? "Bu irsaliyenin PDF'i zaten var" : "Bu siparişte PDF'siz böyle bir teslim yok",
      });
    }
    // Ayni teslime iki dosya: yalniz ilki
    const gorulen = new Set<string>();
    for (const s of yeni) {
      if (s.teslim) {
        if (gorulen.has(s.teslim.id)) { s.teslim = null; s.durum = "eslesmedi"; s.mesaj = "Aynı irsaliye iki kez seçildi"; }
        else gorulen.add(s.teslim.id);
      }
    }
    setSatirlar(yeni);
    setOkuyor(false);
  };

  const ekle = async () => {
    if (!companyId) return;
    setEkliyor(true);
    let tamam = 0;
    const sonuc = [...satirlar];
    for (let i = 0; i < sonuc.length; i++) {
      const s = sonuc[i];
      if (s.durum !== "hazir" || !s.teslim) continue;
      const hata = await alisTeslimPdfEkle({ companyId, alisId: alis.id, teslimId: s.teslim.id, dosya: s.dosya });
      if (hata) { sonuc[i] = { ...s, durum: "hata", mesaj: hata }; continue; }
      sonuc[i] = { ...s, durum: "eklendi" };
      tamam++;
      setSatirlar([...sonuc]);
    }
    setSatirlar(sonuc);
    setEkliyor(false);
    if (tamam) { showToast(`${tamam} irsaliye PDF'i eklendi.`, "success"); eklendi(); }
  };

  const hazir = satirlar.filter((s) => s.durum === "hazir").length;

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/60 p-4 sm:p-8" role="dialog" aria-modal="true" aria-label="İrsaliye PDF'lerini ekle">
      <div className="w-full max-w-2xl rounded-2xl border shadow-2xl" style={{ backgroundColor: CARD_BG, borderColor: CARD_BORDER }} data-testid="alis-pdf-ekle">
        <div className="flex items-start gap-3 border-b px-5 py-4" style={{ borderColor: CARD_BORDER }}>
          <FileUp size={20} style={{ color: ACCENT }} />
          <div className="flex-1">
            <h2 className="text-base font-semibold text-white">İrsaliye PDF&apos;lerini ekle · {alis.alis_no}</h2>
            <p className="text-xs" style={{ color: TEXT_MUTED }}>{eksik.length} teslimin PDF&apos;i eksik. Dosyalar irsaliye numarasıyla eşleşir (dosya adı ya da PDF metni); teslimin başka hiçbir bilgisi değişmez.</p>
          </div>
          <button onClick={kapat} disabled={ekliyor} aria-label="Kapat" className="rounded-lg p-1.5 hover:bg-white/10"><X size={16} /></button>
        </div>
        <div className="space-y-3 px-5 py-4">
          <div onDragOver={(e) => { e.preventDefault(); setSurukle(true); }} onDragLeave={() => setSurukle(false)}
            onDrop={(e) => { e.preventDefault(); setSurukle(false); dosyalariAl(e.dataTransfer.files); }}
            onClick={() => girdi.current?.click()} role="button" tabIndex={0}
            className="flex min-h-[96px] cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border border-dashed px-3 py-4 text-center"
            style={{ borderColor: surukle ? ACCENT : CARD_BORDER, backgroundColor: "#0F131A" }}>
            <input ref={girdi} type="file" accept="application/pdf" multiple className="hidden" data-testid="alis-pdf-dosyalar" onChange={(e) => { dosyalariAl(e.target.files); e.target.value = ""; }} />
            {okuyor ? <Loader2 size={18} className="animate-spin" style={{ color: ACCENT }} /> : <FileUp size={18} style={{ color: TEXT_MUTED }} />}
            <span className="text-sm text-white">İrsaliye PDF&apos;lerini bırakın ya da seçin</span>
            <span className="text-[11px]" style={{ color: TEXT_MUTED }}>Birden çok dosya seçebilirsiniz (en çok 100)</span>
          </div>
          {satirlar.length > 0 && (
            <div className="max-h-[50vh] overflow-y-auto rounded-lg border" style={{ borderColor: CARD_BORDER }}>
              <table className="w-full text-xs">
                <tbody>
                  {satirlar.map((s, i) => (
                    <tr key={i} className="border-t first:border-t-0" style={{ borderColor: CARD_BORDER }}>
                      <td className="max-w-[220px] truncate px-3 py-1.5 text-white" title={s.dosya.name}>{s.dosya.name}</td>
                      <td className="px-3 py-1.5" style={{ color: TEXT_MUTED }}>{s.no || "—"}</td>
                      <td className="px-3 py-1.5 whitespace-nowrap text-white">{s.teslim ? `${s.teslim.plaka || "—"} · ${kgYazi(Number(s.teslim.net_kg))}` : ""}</td>
                      <td className="px-3 py-1.5 whitespace-nowrap">
                        {s.durum === "hazir" && <span style={{ color: ACCENT }}>Eşleşti</span>}
                        {s.durum === "eklendi" && <span className="inline-flex items-center gap-1" style={{ color: ACCENT }}><CheckCircle2 size={12} /> Eklendi</span>}
                        {(s.durum === "eslesmedi" || s.durum === "hata") && <span className="inline-flex items-center gap-1 text-amber-400"><AlertTriangle size={12} /> {s.mesaj}</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
        <div className="flex items-center justify-end gap-2 border-t px-5 py-3" style={{ borderColor: CARD_BORDER }}>
          <button onClick={kapat} disabled={ekliyor} className="rounded-lg border px-3 py-2 text-sm" style={{ borderColor: CARD_BORDER, color: TEXT_MUTED }}>Kapat</button>
          <button onClick={ekle} disabled={ekliyor || hazir === 0} data-testid="alis-pdf-ekle-onay"
            className="inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-sm font-semibold text-white disabled:opacity-40" style={{ backgroundColor: ACCENT }}>
            {ekliyor ? <Loader2 size={14} className="animate-spin" /> : <FileUp size={14} />} {hazir} PDF&apos;i ekle
          </button>
        </div>
      </div>
    </div>
  );
}
