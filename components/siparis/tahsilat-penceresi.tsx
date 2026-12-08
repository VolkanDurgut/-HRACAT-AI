"use client";

/**
 * 08.12.2026 SIPARIS ODEMELERI penceresi (tahsilat defteri). Siparis listesi (Kalan hucresi) ve ETD-ETA (odeme bekleyen)
 * ayni pencereyi acar. Avans (ön ödeme) + sonradan gelen odemeler + sevkiyat bazinda kalan; yeni odeme girisi ve iptal.
 * Hesap: kalanOdemeleri (sayfa / Excel ile ayni). Kayit silinmez; iptal nedeniyle.
 */
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { AlertTriangle, CheckCircle2, Loader2, X } from "lucide-react";
import { kalanOdemeleri, type BakiyeBilgisi } from "@/lib/siparis/odeme";
import { aktifTahsilatlar, sevkiyatOdemeleri, TAHSILAT_TURU_ADI, type TahsilatOzeti, type TahsilatTuru } from "@/lib/siparis/tahsilat";
import { tahsilatEkle, tahsilatIptal, tahsilatOzetiOku } from "@/lib/siparis/veri";
import { odemeAlindiMi } from "@/lib/odeme-takibi";
import { bugunIst, trTarih } from "@/lib/siparis/liste";
import { tutarOku } from "@/lib/sayi-oku";
import { ACCENT, CARD_BG, CARD_BORDER, TEXT_MUTED } from "@/lib/theme";

const para2 = (n: number | null | undefined, p: string | null) =>
  n === null || n === undefined ? "—" : `${n.toLocaleString("tr-TR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${p || ""}`.trim();
const GENEL = "__genel__";

export function TahsilatPenceresi({ proformaNo, dosyaNo, yazabilir, onKapat, onDegisti }: {
  proformaNo: string | null; dosyaNo?: string | null; yazabilir: boolean; onKapat: () => void; onDegisti?: () => void;
}) {
  const [ozet, setOzet] = useState<TahsilatOzeti | null>(null);
  const [hata, setHata] = useState<string | null>(null);
  const [bilgi, setBilgi] = useState<string | null>(null);
  const [kaydediliyor, setKaydediliyor] = useState(false);
  const [sevkiyat, setSevkiyat] = useState<string>(dosyaNo || GENEL);
  const [tur, setTur] = useState<TahsilatTuru>("bakiye");
  const [tutar, setTutar] = useState("");
  const [para, setPara] = useState("USD");
  const [tarih, setTarih] = useState(bugunIst());
  const [aciklama, setAciklama] = useState("");
  const [iptalId, setIptalId] = useState<string | null>(null);
  const [iptalNeden, setIptalNeden] = useState("");
  const bugun = bugunIst();

  const yukle = useCallback(async () => {
    setHata(null);
    try { setOzet(await tahsilatOzetiOku(proformaNo, dosyaNo || null)); }
    catch (e) { setHata(e instanceof Error ? e.message : "Ödemeler okunamadı."); }
  }, [proformaNo, dosyaNo]);
  useEffect(() => { yukle(); }, [yukle]);

  const konsimentoSerbest = useCallback((d: string) => {
    const k = ozet?.konsimento[d] || [];
    return k.length > 0 && k.every((x) => odemeAlindiMi(x));
  }, [ozet]);
  const kalanlar = useMemo(() => {
    if (!ozet) return new Map();
    const bakiye: BakiyeBilgisi = {
      defter: new Map(ozet.defter.map((r) => [r.anahtar, { odendi: r.odendi, tutar: r.tutar }])),
      dosyaOdendi: new Map(Object.keys(ozet.konsimento).map((d) => [d, konsimentoSerbest(d)])),
      tahsilat: aktifTahsilatlar(ozet),
    };
    return kalanOdemeleri(ozet.satirlar, bakiye);
  }, [ozet, konsimentoSerbest]);
  const sevkiyatlar = useMemo(() => (ozet ? sevkiyatOdemeleri(ozet.satirlar, kalanlar, konsimentoSerbest) : []), [ozet, kalanlar, konsimentoSerbest]);
  const dosyalar = useMemo(() => Array.from(new Set(sevkiyatlar.map((x) => x.dosya_no).filter((x): x is string => !!x))), [sevkiyatlar]);
  const secili = sevkiyatlar.find((x) => (x.dosya_no || GENEL) === sevkiyat) || null;
  const proformaParasi = ozet?.satirlar.find((s) => s.para_birimi)?.para_birimi || "USD";
  useEffect(() => { setPara(secili?.para || proformaParasi); }, [secili?.para, proformaParasi]);
  const firma = ozet?.satirlar.find((s) => s.firma)?.firma || "";
  const pNo = ozet?.satirlar.find((s) => s.proforma_no)?.proforma_no || proformaNo || ozet?.proformaAnahtar || "";

  const kaydet = async (e: React.FormEvent) => {
    e.preventDefault();
    const sayi = tutarOku(tutar);
    if (sayi === null || !Number.isFinite(sayi) || sayi <= 0) { setHata("Ödeme tutarını girin."); return; }
    if (!tarih || tarih > bugun) { setHata("Ödeme tarihi bugünden sonra olamaz."); return; }
    setKaydediliyor(true); setHata(null); setBilgi(null);
    try {
      await tahsilatEkle({ proformaNo: pNo || null, dosyaNo: sevkiyat === GENEL ? null : sevkiyat, tur, tutar: sayi, para, tarih, aciklama: aciklama.trim() || undefined });
      setTutar(""); setAciklama("");
      setBilgi(`${para2(sayi, para)} ödeme kaydedildi.`);
      await yukle();
      onDegisti?.();
    } catch (er) { setHata(er instanceof Error ? er.message : "Ödeme kaydedilemedi."); }
    finally { setKaydediliyor(false); }
  };
  const iptalEt = async (id: string) => {
    if (!iptalNeden.trim()) { setHata("İptal nedenini yazın."); return; }
    setKaydediliyor(true); setHata(null); setBilgi(null);
    try { await tahsilatIptal(id, iptalNeden.trim()); setIptalId(null); setIptalNeden(""); setBilgi("Ödeme kaydı iptal edildi."); await yukle(); onDegisti?.(); }
    catch (er) { setHata(er instanceof Error ? er.message : "İptal edilemedi."); }
    finally { setKaydediliyor(false); }
  };

  const girilen = tutarOku(tutar);
  const fazla = secili && secili.kalan !== null && girilen !== null && girilen > secili.kalan + 0.01 && para === secili.para;
  const kutu = "mt-1 h-9 w-full rounded-lg border bg-transparent px-3 text-sm text-white";
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60" role="dialog" aria-modal="true" aria-labelledby="tahsilat-baslik"
      onMouseDown={(e) => { if (e.target === e.currentTarget && !kaydediliyor) onKapat(); }} data-testid="tahsilat-penceresi">
      <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-xl border shadow-xl" style={{ backgroundColor: CARD_BG, borderColor: CARD_BORDER }}>
        <div className="px-5 py-4 border-b flex items-start gap-3" style={{ borderColor: CARD_BORDER }}>
          <div className="flex-1 min-w-0">
            <p id="tahsilat-baslik" className="text-sm font-semibold text-white">Ödemeler</p>
            <p className="text-xs mt-0.5 truncate" style={{ color: TEXT_MUTED }}>{[pNo, firma].filter(Boolean).join(" · ") || "—"}</p>
          </div>
          <button type="button" onClick={onKapat} disabled={kaydediliyor} aria-label="Kapat" className="p-1 rounded hover:bg-white/5" style={{ color: TEXT_MUTED }}><X size={16} /></button>
        </div>
        {!ozet && !hata ? (
          <div className="px-5 py-10 flex justify-center" style={{ color: TEXT_MUTED }}><Loader2 size={18} className="animate-spin" /></div>
        ) : (
          <div className="px-5 py-4 space-y-4">
            {ozet && (
              <>
                <table className="w-full text-xs" data-testid="tahsilat-sevkiyatlar">
                  <thead>
                    <tr className="text-[10px] uppercase tracking-wide" style={{ color: TEXT_MUTED }}>
                      <th className="text-left font-medium pb-1">Sevkiyat</th><th className="text-right font-medium pb-1">Tutar</th>
                      <th className="text-right font-medium pb-1">Alınan</th><th className="text-right font-medium pb-1">Kalan</th>
                    </tr>
                  </thead>
                  <tbody>
                    {sevkiyatlar.map((g) => (
                      <tr key={`${g.dosya_no}|${g.para}`} className="border-t align-top" style={{ borderColor: CARD_BORDER }} data-sevkiyat={g.dosya_no || "genel"}>
                        <td className="py-1.5 text-white">
                          {g.dosya_no || "Sevkiyatı açılmamış kısım"}
                          {g.booking && <span className="block text-[11px]" style={{ color: TEXT_MUTED }}>{g.booking}</span>}
                          {g.odendi && g.dosya_no && !g.konsimentoSerbest && (
                            <span className="block text-[11px] text-amber-300" data-konsimento-uyari>Ödeme tamam; konşimento serbest bırakılabilir (ETD-ETA).</span>
                          )}
                        </td>
                        <td className="py-1.5 text-right tabular-nums text-white">{para2(g.tutar, g.para)}</td>
                        <td className="py-1.5 text-right tabular-nums text-sky-300">{para2(g.alinan, g.para)}</td>
                        <td className="py-1.5 text-right tabular-nums">
                          {g.odendi ? <span className="inline-flex items-center gap-1 text-emerald-300"><CheckCircle2 size={12} /> Ödendi</span>
                            : g.bilinmeyen ? <span className="text-amber-300" title="Ön ödeme tutarı girilmemiş satır var">?</span>
                            : <span className="text-amber-200 font-medium">{para2(g.kalan, g.para)}</span>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>

                <div className="text-xs space-y-1.5" data-testid="tahsilat-kayitlari">
                  <p className="text-[10px] uppercase tracking-wide" style={{ color: TEXT_MUTED }}>Ödeme kayıtları</p>
                  {ozet.avans?.alindi ? (
                    <div className="flex items-center gap-2 rounded-md border px-2.5 py-1.5" style={{ borderColor: CARD_BORDER }}>
                      <span className="text-white w-20 shrink-0">{ozet.avans.tarih ? trTarih(ozet.avans.tarih) : "—"}</span>
                      <span className="w-24 shrink-0" style={{ color: TEXT_MUTED }}>Avans</span>
                      <span className="flex-1" style={{ color: TEXT_MUTED }}>Proforma geneli</span>
                      <span className="tabular-nums text-sky-300">{ozet.avans.tutar !== null ? para2(ozet.avans.tutar, ozet.avans.para) : "Tutar girilmemiş"}</span>
                    </div>
                  ) : null}
                  {ozet.tahsilatlar.map((t) => (
                    <div key={t.id} className="rounded-md border px-2.5 py-1.5" style={{ borderColor: CARD_BORDER, opacity: t.iptal ? 0.55 : 1 }} data-tahsilat={t.id}>
                      <div className="flex items-center gap-2">
                        <span className={`text-white w-20 shrink-0 ${t.iptal ? "line-through" : ""}`}>{trTarih(t.tarih)}</span>
                        <span className="w-24 shrink-0" style={{ color: TEXT_MUTED }}>{TAHSILAT_TURU_ADI[t.tur]}</span>
                        <span className="flex-1 truncate" style={{ color: TEXT_MUTED }} title={[t.aciklama, t.giren].filter(Boolean).join(" · ")}>
                          {t.dosya_no || "Proforma geneli"}{t.aciklama ? ` · ${t.aciklama}` : ""}
                        </span>
                        <span className={`tabular-nums ${t.iptal ? "line-through" : "text-sky-300"}`}>{para2(t.tutar, t.para)}</span>
                        {yazabilir && !t.iptal && iptalId !== t.id && (
                          <button type="button" onClick={() => { setIptalId(t.id); setIptalNeden(""); }} className="text-[11px] underline ml-1" style={{ color: TEXT_MUTED }} data-tahsilat-iptal>İptal</button>
                        )}
                      </div>
                      {t.iptal && <p className="text-[11px] mt-0.5 text-red-300">İptal: {t.iptal_nedeni}{t.iptal_eden ? ` · ${t.iptal_eden}` : ""}</p>}
                      {iptalId === t.id && (
                        <div className="flex items-center gap-2 mt-1.5">
                          <input autoFocus value={iptalNeden} onChange={(e) => setIptalNeden(e.target.value)} maxLength={300} placeholder="İptal nedeni (ör. yanlış tutar)"
                            aria-label="İptal nedeni" className="h-8 flex-1 rounded-md border bg-transparent px-2 text-xs text-white" style={{ borderColor: CARD_BORDER }} />
                          <button type="button" onClick={() => iptalEt(t.id)} disabled={kaydediliyor} className="h-8 px-2.5 rounded-md text-xs font-semibold text-red-200 bg-red-500/15 disabled:opacity-50" data-tahsilat-iptal-onay>İptal et</button>
                          <button type="button" onClick={() => setIptalId(null)} className="text-xs" style={{ color: TEXT_MUTED }}>Vazgeç</button>
                        </div>
                      )}
                    </div>
                  ))}
                  {!ozet.avans?.alindi && !ozet.tahsilatlar.length && <p style={{ color: TEXT_MUTED }}>Henüz ödeme kaydı yok.</p>}
                </div>

                {yazabilir && (
                  <form onSubmit={kaydet} className="rounded-lg border p-3 space-y-2.5" style={{ borderColor: CARD_BORDER }} data-testid="tahsilat-formu">
                    <p className="text-xs font-semibold text-white">Ödeme gir</p>
                    <div className="grid grid-cols-2 gap-2">
                      <label className="text-xs" style={{ color: TEXT_MUTED }}>Sevkiyat
                        <select value={sevkiyat} onChange={(e) => setSevkiyat(e.target.value)} aria-label="Sevkiyat" className={kutu} style={{ borderColor: CARD_BORDER, backgroundColor: CARD_BG }}>
                          {dosyalar.map((d) => <option key={d} value={d}>{d}{sevkiyatlar.find((x) => x.dosya_no === d)?.booking ? ` · ${sevkiyatlar.find((x) => x.dosya_no === d)!.booking}` : ""}</option>)}
                          <option value={GENEL}>Proforma geneli (ara ödeme)</option>
                        </select>
                      </label>
                      <label className="text-xs" style={{ color: TEXT_MUTED }}>Tür
                        <select value={tur} onChange={(e) => setTur(e.target.value as TahsilatTuru)} aria-label="Ödeme türü" className={kutu} style={{ borderColor: CARD_BORDER, backgroundColor: CARD_BG }}>
                          <option value="bakiye">Bakiye</option><option value="ara">Ara ödeme</option>
                        </select>
                      </label>
                    </div>
                    <div className="grid grid-cols-[1fr_96px_150px] gap-2">
                      <label className="text-xs" style={{ color: TEXT_MUTED }}>Alınan tutar
                        <input autoFocus inputMode="decimal" value={tutar} onChange={(e) => setTutar(e.target.value)} aria-label="Alınan tutar"
                          placeholder={secili?.kalan ? `kalan ${para2(secili.kalan, "")}` : "ör. 50.120,20"} className={`${kutu} tabular-nums`} style={{ borderColor: CARD_BORDER }} />
                      </label>
                      <label className="text-xs" style={{ color: TEXT_MUTED }}>Para birimi
                        <select value={para} onChange={(e) => setPara(e.target.value)} aria-label="Para birimi" className={kutu} style={{ borderColor: CARD_BORDER, backgroundColor: CARD_BG }}>
                          <option value="USD">USD</option><option value="EUR">EUR</option><option value="TRY">TRY</option>
                        </select>
                      </label>
                      <label className="text-xs" style={{ color: TEXT_MUTED }}>Ödeme tarihi
                        <input type="date" value={tarih} max={bugun} onChange={(e) => setTarih(e.target.value)} aria-label="Ödeme tarihi" className={kutu} style={{ borderColor: CARD_BORDER, colorScheme: "dark" }} />
                      </label>
                    </div>
                    <label className="block text-xs" style={{ color: TEXT_MUTED }}>Not (isteğe bağlı)
                      <input value={aciklama} onChange={(e) => setAciklama(e.target.value)} maxLength={300} placeholder="ör. Swift / dekont no" aria-label="Not" className={kutu} style={{ borderColor: CARD_BORDER }} />
                    </label>
                    {secili && para !== secili.para && (
                      <p className="text-[11px] text-amber-300 flex items-start gap-1"><AlertTriangle size={12} className="mt-0.5 shrink-0" /> Sevkiyat {secili.para}; farklı para birimindeki ödeme kalandan düşülmez.</p>
                    )}
                    {fazla && <p className="text-[11px] text-amber-300 flex items-start gap-1" data-fazla-odeme><AlertTriangle size={12} className="mt-0.5 shrink-0" /> Tutar bu sevkiyatın kalanından ({para2(secili!.kalan, secili!.para)}) fazla.</p>}
                    <div className="flex justify-end">
                      <button type="submit" disabled={kaydediliyor} className="h-9 px-4 rounded-lg text-sm font-semibold text-white disabled:opacity-50 inline-flex items-center gap-1.5" style={{ backgroundColor: ACCENT }} data-tahsilat-kaydet>
                        {kaydediliyor && <Loader2 size={14} className="animate-spin" />} Ödemeyi kaydet
                      </button>
                    </div>
                  </form>
                )}
              </>
            )}
            {hata && <p className="text-xs text-red-300" role="alert">{hata}</p>}
            {bilgi && <p className="text-xs text-emerald-300" role="status">{bilgi}</p>}
          </div>
        )}
      </div>
    </div>
  );
}
