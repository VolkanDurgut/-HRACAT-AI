"use client";

/**
 * "Excel'den içeri aktar" (11.11.2026) — operasyonun YÜKLEME PLANI Excel'i (yıl sayfası, ör. "2026").
 * ETD-ETA aktarımıyla aynı akış: dosya TARAYICIDA okunur (sunucuya yüklenmez, makro çalışmaz) -> önizleme
 * (yeni / değişecek / aynı / uyarılar) -> "Aktar" -> yukleme_plani_aktar() tek işlemde yazar.
 * Kurallar: hiçbir kayıt silinmez; Excel'de boş hücre sistemdeki bilgiyi silmez; rezervasyon bağlantısı ve
 * navlun bilgisi korunur.
 * 08.12.2026 (kullanici: "Yukleme plani eklendiginde rezervasyonlar otomatik girilsin"; karar "Plan esas, onizlemede goster"):
 * onizlemede REZERVASYON KARTLARI bolumu (yukleme_plani_rez_onizle): acilacak kartlar ve mevcut kartta plandan farkli alanlar
 * (eski -> yeni). Booking basina "Karta yaz" isareti kaldirilabilir. Aktarimdan sonra: kart acilan / adedi degisen dosyalarda
 * siparis takibi tutar senkronu (rezervasyon kartiyla ayni kod) ve navlun girisi bildirimi (edge navlun-giris-bildirim).
 */

import React from "react";
import { AlertTriangle, CalendarPlus, CheckCircle2, FileSpreadsheet, Info, Loader2, RefreshCw, X } from "lucide-react";
import { useAuth } from "@/lib/auth-context";
import { syncDevamEdenDosyaTutari } from "@/lib/rezervasyon/kayit";
import { ACCENT, CARD_BG, CARD_BORDER, ROW_HEADER_BG, TEXT_MUTED } from "@/lib/theme";
import { gosterim, planExceliOku, planOnizleme, type PlanExcelSatiri, type PlanOnizleme } from "@/lib/siparis/plan-excel";
import { planAktar, planKayitlariOku, planRezOnizle } from "@/lib/siparis/veri";
import { navlunBildirimiGonder } from "@/lib/siparis/navlun-veri";
import {
  aktarimMesaji, bookingAnahtari, gonderilecekSatirlar, rezDegerGoster, rezIslemleri, type RezOnizleme,
} from "@/lib/siparis/plan-rezervasyon-senkron";

export function PlanExcelAktar({ onKapat, onAktarildi }: { onKapat: () => void; onAktarildi: (mesaj: string) => void }) {
  const input = React.useRef<HTMLInputElement>(null);
  const [okunuyor, setOkunuyor] = React.useState(false);
  const [hata, setHata] = React.useState<string | null>(null);
  const [dosyaAdi, setDosyaAdi] = React.useState<string | null>(null);
  const [toplam, setToplam] = React.useState(0);
  const [uyarilar, setUyarilar] = React.useState<string[]>([]);
  const [onizleme, setOnizleme] = React.useState<PlanOnizleme | null>(null);
  const [aktariliyor, setAktariliyor] = React.useState(false);
  const [uyariAcik, setUyariAcik] = React.useState(false);
  const { companyId } = useAuth();
  const [excelSatirlari, setExcelSatirlari] = React.useState<PlanExcelSatiri[]>([]);
  // 08.12.2026 rezervasyon karti onizlemesi; null = okunamadi (aktarimda kartlara dokunulmaz)
  const [rez, setRez] = React.useState<RezOnizleme[] | null>([]);
  const [rezHaric, setRezHaric] = React.useState<Set<string>>(new Set());
  const [nedenAcik, setNedenAcik] = React.useState(false);

  const dosyaSec = async (f: File | undefined) => {
    if (!f) return;
    setHata(null); setOnizleme(null); setUyarilar([]); setDosyaAdi(f.name); setOkunuyor(true); setRez([]); setRezHaric(new Set());
    try {
      const [excel, mevcut] = await Promise.all([planExceliOku(f), planKayitlariOku()]);
      const rezSonuc = await planRezOnizle(excel.satirlar).catch(() => null);
      setToplam(excel.satirlar.length);
      setUyarilar(excel.uyarilar);
      setExcelSatirlari(excel.satirlar);
      setRez(rezSonuc);
      setOnizleme(planOnizleme(excel.satirlar, mevcut));
    } catch (e) {
      setHata(e instanceof Error ? e.message : "Dosya okunamadı.");
    } finally {
      setOkunuyor(false);
    }
  };

  const aktar = async () => {
    if (!onizleme || !dosyaAdi) return;
    setAktariliyor(true); setHata(null);
    try {
      // Kart onizlemesi okunamadiysa kartlara dokunulmaz (onizlenmeyen degisiklik yazilmaz)
      const haric = rez === null ? excelSatirlari.map((s) => s.booking_no) : Array.from(rezHaric);
      const gonder: PlanExcelSatiri[] = gonderilecekSatirlar(excelSatirlari, onizleme, rez || [], new Set(haric.map(bookingAnahtari)));
      if (!gonder.length) { onAktarildi("Yükleme planı Excel ile zaten aynı; değişiklik yok."); return; }
      const r = await planAktar(dosyaAdi, gonder, haric);
      const notlar: string[] = [aktarimMesaji(r)];
      // Kart acilan / adedi degisen dosyalarda siparis takibi tutarlari (rezervasyon kartiyla ayni adim)
      if (companyId) {
        for (const id of r.rez_dosyalar) {
          const t = await syncDevamEdenDosyaTutari(id, companyId).catch(() => ({ basarili: false, uyari: null }));
          if (!t.basarili) notlar.push("Bir dosyanın ürün tutarları güncellenemedi; rezervasyon kartını açıp kaydedin.");
          else if (t.uyari) notlar.push(t.uyari);
        }
      }
      const b = await navlunBildirimiGonder();
      if (b.mesaj) notlar.push(b.mesaj);
      onAktarildi(notlar.join(" "));
    } catch (e) {
      setHata(e instanceof Error ? e.message : "Aktarılamadı.");
    } finally {
      setAktariliyor(false);
    }
  };

  const degisecek = onizleme ? onizleme.yeni.length + onizleme.degisen.length : 0;
  const kartIslemleri = rez ? rezIslemleri(rez) : [];
  const kartYazilacak = kartIslemleri.filter((r) => !rezHaric.has(bookingAnahtari(r.booking_no))).length;
  const acilamayan = rez ? rez.filter((r) => r.tur === "yok" && r.neden) : [];
  const haricDegistir = (booking: string) => setRezHaric((h) => {
    const y = new Set(h); const k = bookingAnahtari(booking);
    if (y.has(k)) y.delete(k); else y.add(k);
    return y;
  });

  return (
    <div className="fixed inset-0 z-50 flex items-start sm:items-center justify-center p-4 bg-black/60 overflow-y-auto" role="dialog" aria-modal="true" aria-labelledby="plan-excel-baslik"
      onMouseDown={(e) => { if (e.target === e.currentTarget && !aktariliyor) onKapat(); }} data-testid="plan-aktar">
      <div className="w-full max-w-4xl my-6 rounded-xl border shadow-xl" style={{ backgroundColor: CARD_BG, borderColor: CARD_BORDER }}>
        <div className="flex items-start justify-between gap-3 px-5 py-4 border-b" style={{ borderColor: CARD_BORDER }}>
          <div>
            <p id="plan-excel-baslik" className="text-sm font-semibold text-white flex items-center gap-2"><FileSpreadsheet size={15} style={{ color: ACCENT }} /> Yükleme planını Excel&apos;den içeri aktar</p>
            <p className="text-xs mt-0.5" style={{ color: TEXT_MUTED }}>
              Operasyonun yükleme planı dosyasını seçin (yıl sayfası, ör. &quot;2026&quot;). Önizlemeyi onaylamadan hiçbir şey değişmez.
              Hiçbir kayıt silinmez; Excel&apos;de boş hücre sistemdeki bilgiyi silmez.
            </p>
          </div>
          <button onClick={onKapat} disabled={aktariliyor} className="hover:text-white disabled:opacity-50" style={{ color: TEXT_MUTED }} aria-label="Kapat"><X size={16} /></button>
        </div>

        <div className="px-5 py-4 space-y-4">
          <div role="button" tabIndex={0} onClick={() => input.current?.click()}
            onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); input.current?.click(); } }}
            onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); dosyaSec(e.dataTransfer.files?.[0]); }}
            className="rounded-xl border-2 border-dashed px-4 py-5 text-center cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/50 hover:bg-white/[0.02]"
            style={{ borderColor: CARD_BORDER }} data-testid="plan-excel-sec">
            {okunuyor ? (
              <p className="text-sm text-white inline-flex items-center gap-2"><Loader2 size={15} className="animate-spin" style={{ color: ACCENT }} /> Excel okunuyor…</p>
            ) : (
              <>
                <p className="text-[13px] font-semibold text-white">{dosyaAdi || "Yükleme planı Excel dosyasını seçin veya buraya bırakın"}</p>
                <p className="text-[11px] mt-0.5" style={{ color: TEXT_MUTED }}>.xlsx / .xlsm · dosya bilgisayarınızda okunur, sisteme yüklenmez</p>
              </>
            )}
          </div>
          <input ref={input} type="file" accept=".xlsx,.xlsm,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel.sheet.macroEnabled.12"
            className="hidden" onChange={(e) => { dosyaSec(e.target.files?.[0]); e.target.value = ""; }} data-testid="plan-excel-input" />

          {hata && <p className="text-xs text-red-400 flex items-start gap-1.5" role="alert"><AlertTriangle size={13} className="shrink-0 mt-0.5" />{hata}</p>}

          {onizleme && (
            <>
              <div className="flex flex-wrap gap-2 text-[11.5px]" data-testid="plan-ozet">
                {([
                  ["Dosyadaki booking", toplam, null],
                  ["Yeni", onizleme.yeni.length, "yeni"],
                  ["Değişecek", onizleme.degisen.length, "degisen"],
                  ["Zaten aynı", onizleme.ayni, "ayni"],
                  ["Sistemde var, dosyada yok (dokunulmaz)", onizleme.sistemdeDosyadaYok, "yok"],
                ] as const).map(([ad, n, k]) => (
                  <span key={ad} className="px-2.5 py-1 rounded-full border" style={{ borderColor: CARD_BORDER, color: TEXT_MUTED }} data-sayi={k ?? undefined}>
                    {ad}: <b className="text-white tabular-nums">{n}</b>
                  </span>
                ))}
              </div>

              {uyarilar.length > 0 && (
                <div className="rounded-lg border px-3 py-2 text-[11.5px]" style={{ borderColor: "rgba(245,158,11,0.35)", backgroundColor: "rgba(245,158,11,0.06)" }} data-testid="plan-uyarilar">
                  <button type="button" onClick={() => setUyariAcik((v) => !v)} className="text-amber-300 flex items-center gap-1.5 font-medium">
                    <Info size={12} /> Dosyada dikkat edilecek {uyarilar.length} nokta {uyariAcik ? "▲" : "▼"}
                  </button>
                  {uyariAcik && <ul className="mt-1.5 space-y-0.5 list-disc pl-5" style={{ color: "#FCD34D" }}>{uyarilar.map((u) => <li key={u}>{u}</li>)}</ul>}
                </div>
              )}

              {degisecek === 0 ? (
                <p className="text-sm text-white flex items-center gap-2"><CheckCircle2 size={15} className="text-emerald-400" /> {kartIslemleri.length ? "Yükleme planı bu dosyayla güncel; aşağıdaki rezervasyon kartları değişecek." : "Sistem bu dosyayla güncel; değişecek satır yok."}</p>
              ) : (
                <div className="rounded-lg border overflow-hidden" style={{ borderColor: CARD_BORDER }}>
                  <div className="overflow-auto max-h-[48vh]">
                    <table className="w-full text-xs">
                      <thead className="sticky top-0 z-10" style={{ backgroundColor: ROW_HEADER_BG }}>
                        <tr className="border-b" style={{ borderColor: CARD_BORDER }}>
                          {["", "Hafta", "Booking No", "Müşteri", "Değişiklik"].map((b, i) => (
                            <th key={i} className="text-left px-2.5 py-2 text-[10px] font-semibold uppercase tracking-wide whitespace-nowrap" style={{ color: TEXT_MUTED }}>{b}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {onizleme.yeni.map((s) => (
                          <tr key={"y" + s.booking_no} className="border-b last:border-0 align-top" style={{ borderColor: CARD_BORDER }} data-testid="plan-yeni">
                            <td className="px-2.5 py-1.5"><span className="px-1.5 py-0.5 rounded text-[10.5px] font-medium bg-emerald-500/15 text-emerald-300">Yeni</span></td>
                            <td className="px-2.5 py-1.5 whitespace-nowrap" style={{ color: TEXT_MUTED }}>{s.hafta ?? "—"}</td>
                            <td className="px-2.5 py-1.5 font-mono whitespace-nowrap text-white">{s.booking_no}</td>
                            <td className="px-2.5 py-1.5 text-white max-w-[200px] truncate" title={s.musteri || ""}>{s.musteri || "—"}</td>
                            <td className="px-2.5 py-1.5" style={{ color: "#C9D1DC" }}>
                              {s.konteyner ?? "—"} kont. · {s.varis_limani || "—"} · ETD {gosterim("etd", s.etd)} · {s.gemi || "—"}
                            </td>
                          </tr>
                        ))}
                        {onizleme.degisen.map(({ satir: s, degisiklikler }) => (
                          <tr key={"d" + s.booking_no} className="border-b last:border-0 align-top" style={{ borderColor: CARD_BORDER }} data-testid="plan-degisen">
                            <td className="px-2.5 py-1.5"><span className="px-1.5 py-0.5 rounded text-[10.5px] font-medium bg-amber-500/15 text-amber-300">Değişecek</span></td>
                            <td className="px-2.5 py-1.5 whitespace-nowrap" style={{ color: TEXT_MUTED }}>{s.hafta ?? "—"}</td>
                            <td className="px-2.5 py-1.5 font-mono whitespace-nowrap text-white">{s.booking_no}</td>
                            <td className="px-2.5 py-1.5 text-white max-w-[200px] truncate" title={s.musteri || ""}>{s.musteri || "—"}</td>
                            <td className="px-2.5 py-1.5">
                              <ul className="space-y-0.5">
                                {degisiklikler.map((d) => (
                                  <li key={d.alan} className="leading-snug">
                                    <span style={{ color: TEXT_MUTED }}>{d.alan}: </span>
                                    <span className="line-through" style={{ color: TEXT_MUTED }}>{d.eski}</span>
                                    <span style={{ color: TEXT_MUTED }}> → </span>
                                    <span className="text-white">{d.yeni}</span>
                                  </li>
                                ))}
                              </ul>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
              <RezervasyonKartlari islemler={kartIslemleri} acilamayan={acilamayan} okunamadi={rez === null} haric={rezHaric}
                onDegistir={haricDegistir} nedenAcik={nedenAcik} onNedenAc={() => setNedenAcik((v) => !v)} />
              <p className="text-[11px]" style={{ color: TEXT_MUTED }}>
                Rezervasyona bağlı satırlarda gemi / ETD / cut-off / konteyner planda rezervasyondan gösterilmeye devam eder (canlı kaynak).
                Plan esastır: işaretli kartlara plandaki dolu alanlar yazılır; boş plan alanı kartı silmez, gemisi kalkmış karta dokunulmaz.
              </p>
            </>
          )}

          <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
            <button type="button" onClick={onKapat} disabled={aktariliyor} className="px-3 py-2 rounded-lg border text-xs font-medium hover:bg-white/[0.04] disabled:opacity-50"
              style={{ borderColor: CARD_BORDER, color: TEXT_MUTED }}>Kapat</button>
            {onizleme && (
              <button type="button" onClick={aktar} disabled={aktariliyor} data-testid="plan-aktar-onayla"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50" style={{ backgroundColor: ACCENT }}>
                {aktariliyor && <Loader2 size={13} className="animate-spin" />}
                {degisecek > 0 || kartYazilacak > 0
                  ? [degisecek > 0 ? `${degisecek} satırı aktar` : "Aktar", kartYazilacak > 0 ? `${kartYazilacak} rezervasyon kartı` : ""].filter(Boolean).join(" + ")
                  : onizleme.gonderilecek.length ? "Hafta / sıra bilgisini güncelle" : "Kapat ve yenile"}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

/** 08.12.2026 onizleme: plan esas rezervasyon kartlari (acilacak / guncellenecek; booking basina kaldirilabilir) */
function RezervasyonKartlari({ islemler, acilamayan, okunamadi, haric, onDegistir, nedenAcik, onNedenAc }: {
  islemler: RezOnizleme[]; acilamayan: RezOnizleme[]; okunamadi: boolean; haric: ReadonlySet<string>;
  onDegistir: (booking: string) => void; nedenAcik: boolean; onNedenAc: () => void;
}) {
  if (okunamadi) {
    return (
      <p className="text-xs text-amber-300 flex items-start gap-1.5" data-testid="plan-rez-okunamadi">
        <AlertTriangle size={13} className="shrink-0 mt-0.5" /> Rezervasyon kartı önizlemesi okunamadı; bu aktarımda kartlara dokunulmaz (yalnız plan yazılır).
      </p>
    );
  }
  if (!islemler.length && !acilamayan.length) return null;
  const acilacak = islemler.filter((r) => r.tur === "olustur").length;
  return (
    <div className="rounded-lg border overflow-hidden" style={{ borderColor: CARD_BORDER }} data-testid="plan-rez-onizleme">
      <div className="px-3 py-2 text-[12px] font-semibold text-white flex flex-wrap items-center gap-x-3 gap-y-0.5" style={{ backgroundColor: ROW_HEADER_BG, borderLeft: `3px solid ${ACCENT}` }}>
        <span className="inline-flex items-center gap-1.5"><CalendarPlus size={13} style={{ color: ACCENT }} /> REZERVASYON KARTLARI</span>
        <span className="font-normal text-[11px]" style={{ color: TEXT_MUTED }}>
          {acilacak} kart açılacak · {islemler.length - acilacak} kart güncellenecek · işareti kaldırılan karta dokunulmaz
        </span>
      </div>
      {islemler.length > 0 && (
        <div className="overflow-auto max-h-[40vh]">
          <table className="w-full text-xs">
            <thead className="sticky top-0 z-10" style={{ backgroundColor: ROW_HEADER_BG }}>
              <tr className="border-b" style={{ borderColor: CARD_BORDER }}>
                {["Karta yaz", "Booking · Müşteri", "Dosya", "Değişiklik"].map((b) => (
                  <th key={b} className="text-left px-2.5 py-2 text-[10px] font-semibold uppercase tracking-wide whitespace-nowrap" style={{ color: TEXT_MUTED }}>{b}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {islemler.map((r) => {
                const secili = !haric.has(bookingAnahtari(r.booking_no));
                return (
                  <tr key={r.booking_no} className="border-b last:border-0 align-top" style={{ borderColor: CARD_BORDER, opacity: secili ? 1 : 0.5 }}
                    data-testid="plan-rez-satiri" data-tur={r.tur}>
                    <td className="px-2.5 py-1.5">
                      <label className="inline-flex items-center gap-1.5 cursor-pointer">
                        <input type="checkbox" checked={secili} onChange={() => onDegistir(r.booking_no)} className="accent-emerald-500"
                          aria-label={`${r.booking_no} karta yaz`} />
                        {r.tur === "olustur"
                          ? <span className="px-1.5 py-0.5 rounded text-[10.5px] font-medium bg-emerald-500/15 text-emerald-300 whitespace-nowrap">Kart açılacak</span>
                          : <span className="px-1.5 py-0.5 rounded text-[10.5px] font-medium bg-amber-500/15 text-amber-300 whitespace-nowrap inline-flex items-center gap-1"><RefreshCw size={10} /> Güncellenecek</span>}
                      </label>
                    </td>
                    <td className="px-2.5 py-1.5">
                      <span className="font-mono text-white whitespace-nowrap">{r.booking_no}</span>
                      <span className="block text-[11px] max-w-[200px] truncate" style={{ color: TEXT_MUTED }} title={r.musteri || ""}>{r.musteri || "—"}</span>
                    </td>
                    <td className="px-2.5 py-1.5 whitespace-nowrap text-white">{r.dosya_no || "—"}{r.proforma_no ? <span className="block text-[11px]" style={{ color: TEXT_MUTED }}>{r.proforma_no}</span> : null}</td>
                    <td className="px-2.5 py-1.5">
                      <ul className="space-y-0.5">
                        {r.alanlar.map((a) => (
                          <li key={a.kolon} className="leading-snug">
                            <span style={{ color: TEXT_MUTED }}>{a.alan}: </span>
                            {r.tur === "guncelle" && (
                              <><span className="line-through" style={{ color: TEXT_MUTED }}>{rezDegerGoster(a.kolon, a.eski)}</span><span style={{ color: TEXT_MUTED }}> → </span></>
                            )}
                            <span className="text-white">{rezDegerGoster(a.kolon, a.yeni)}</span>
                          </li>
                        ))}
                      </ul>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {acilamayan.length > 0 && (
        <div className="px-3 py-2 border-t text-[11.5px]" style={{ borderColor: CARD_BORDER }} data-testid="plan-rez-acilamayan">
          <button type="button" onClick={onNedenAc} className="flex items-center gap-1.5" style={{ color: TEXT_MUTED }}>
            <Info size={12} /> Kartı açılamayan {acilamayan.length} booking (dosya açılınca Ana Panel / Sipariş Listesi&apos;nden eklenir) {nedenAcik ? "▲" : "▼"}
          </button>
          {nedenAcik && (
            <ul className="mt-1.5 space-y-0.5 list-disc pl-5" style={{ color: "#C9D1DC" }}>
              {acilamayan.map((r) => <li key={r.booking_no}><span className="font-mono">{r.booking_no}</span>{r.musteri ? ` · ${r.musteri}` : ""} — {r.neden}</li>)}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
