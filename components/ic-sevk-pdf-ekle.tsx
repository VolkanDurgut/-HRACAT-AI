"use client";

import React, { useMemo, useRef, useState } from "react";
import { useAuth } from "@/lib/auth-context";
import { useToast } from "@/lib/toast-context";
import { CheckCircle2, FileUp, Loader2, X, AlertTriangle } from "lucide-react";
import { CARD_BG, CARD_BORDER, TEXT_MUTED, ACCENT } from "@/lib/theme";
import { kgYazi, type IcSevk } from "@/lib/ic-piyasa/is-emri";
import { satisSevkPdfEkle } from "@/lib/ic-piyasa/siparis-formu-veri";
import { irsaliyePdfOku } from "@/lib/ic-piyasa/irsaliye-oku";
import { dosyaAdindanIrsaliyeNo, pdfleriEslestir } from "@/lib/ic-piyasa/irsaliye-pdf-eslestir";

/**
 * Is Emri > "İrsaliye PDF'lerini ekle" (satis; 10.12.2026). Alistaki pencerenin satis karsiligi: PDF'siz girilmis
 * araclara (sohbetten / e-postadan islenen, sistem oncesi) irsaliye PDF'leri TOPLU eklenir. Eslesme irsaliye
 * numarasiyla: once dosya adi, yoksa PDF metni. Yazma `ic_sevk_pdf_ekle` (yalniz bos yol bir kez dolar; aracin baska
 * hicbir bilgisi degismez, bildirim gitmez). Hata olursa yuklenen PDF geri silinir. Tamamlanmis is emrinde de calisir.
 */
type Satir = { dosya: File; no: string | null; sevk: IcSevk | null; durum: "hazir" | "eslesmedi" | "eklendi" | "hata"; mesaj?: string };

export function IcSevkPdfEklePenceresi({ emir, sevkler, kapat, eklendi }: {
  emir: { id: string; is_emri_no: string };
  sevkler: IcSevk[];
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
  const eksik = useMemo(() => sevkler.filter((s) => !s.irsaliye_dosya_yolu), [sevkler]);

  const dosyalariAl = async (liste: FileList | null) => {
    if (!liste?.length) return;
    setOkuyor(true);
    const dosyalar = Array.from(liste).slice(0, 100);
    const numaralar: (string | null)[] = [];
    const pdfDegil = new Set<number>();
    for (let i = 0; i < dosyalar.length; i++) {
      const f = dosyalar[i];
      if (!/\.pdf$/i.test(f.name) || (f.type && f.type !== "application/pdf")) { pdfDegil.add(i); numaralar.push(null); continue; }
      let no = dosyaAdindanIrsaliyeNo(f.name);
      if (!no) {
        try { no = (await irsaliyePdfOku(f)).irsaliyeNo; } catch { no = null; }
      }
      numaralar.push(no);
    }
    const es = pdfleriEslestir(numaralar, sevkler);
    setSatirlar(dosyalar.map((f, i) => pdfDegil.has(i)
      ? { dosya: f, no: null, sevk: null, durum: "eslesmedi", mesaj: "PDF değil" }
      : { dosya: f, no: es[i].no, sevk: es[i].kayit, durum: es[i].kayit ? "hazir" : "eslesmedi", mesaj: es[i].mesaj }));
    setOkuyor(false);
  };

  const ekle = async () => {
    if (!companyId) return;
    setEkliyor(true);
    let tamam = 0;
    const sonuc = [...satirlar];
    for (let i = 0; i < sonuc.length; i++) {
      const s = sonuc[i];
      if (s.durum !== "hazir" || !s.sevk) continue;
      const hata = await satisSevkPdfEkle({ companyId, isEmriId: emir.id, sevkId: s.sevk.id, dosya: s.dosya });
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
      <div className="w-full max-w-2xl rounded-2xl border shadow-2xl" style={{ backgroundColor: CARD_BG, borderColor: CARD_BORDER }} data-testid="sevk-pdf-ekle">
        <div className="flex items-start gap-3 border-b px-5 py-4" style={{ borderColor: CARD_BORDER }}>
          <FileUp size={20} style={{ color: ACCENT }} />
          <div className="flex-1">
            <h2 className="text-base font-semibold text-white">İrsaliye PDF&apos;lerini ekle · {emir.is_emri_no}</h2>
            <p className="text-xs" style={{ color: TEXT_MUTED }}>{eksik.length} aracın PDF&apos;i eksik. Dosyalar irsaliye numarasıyla eşleşir (dosya adı ya da PDF metni); aracın başka hiçbir bilgisi değişmez, bildirim gitmez.</p>
          </div>
          <button onClick={kapat} disabled={ekliyor} aria-label="Kapat" className="rounded-lg p-1.5 hover:bg-white/10"><X size={16} /></button>
        </div>
        <div className="space-y-3 px-5 py-4">
          <div onDragOver={(e) => { e.preventDefault(); setSurukle(true); }} onDragLeave={() => setSurukle(false)}
            onDrop={(e) => { e.preventDefault(); setSurukle(false); dosyalariAl(e.dataTransfer.files); }}
            onClick={() => girdi.current?.click()} role="button" tabIndex={0}
            className="flex min-h-[96px] cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border border-dashed px-3 py-4 text-center"
            style={{ borderColor: surukle ? ACCENT : CARD_BORDER, backgroundColor: "#0F131A" }}>
            <input ref={girdi} type="file" accept="application/pdf" multiple className="hidden" data-testid="sevk-pdf-dosyalar" onChange={(e) => { dosyalariAl(e.target.files); e.target.value = ""; }} />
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
                      <td className="px-3 py-1.5 whitespace-nowrap text-white">{s.sevk ? `${s.sevk.plaka || "—"} · ${kgYazi(Number(s.sevk.net_kg))}` : ""}</td>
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
          <button onClick={ekle} disabled={ekliyor || hazir === 0} data-testid="sevk-pdf-ekle-onay"
            className="inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-sm font-semibold text-white disabled:opacity-40" style={{ backgroundColor: ACCENT }}>
            {ekliyor ? <Loader2 size={14} className="animate-spin" /> : <FileUp size={14} />} {hazir} PDF&apos;i ekle
          </button>
        </div>
      </div>
    </div>
  );
}
