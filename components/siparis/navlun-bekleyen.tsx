"use client";
/**
 * Yukleme Plani ustu: NAVLUN GIRISI BEKLEYEN YUKLEMELER (08.12.2026). Kullanici: "yukleme planinda olan acente ve varis limanlari
 * musteri ismi ve konteyner adeti bilgisi ile beraber gozuksun ve guncel navlunlar girilebilsin. Lokaller otomatik olarak 400
 * gelsin. Manuel olarak da degistirilebilsin." Navlunu operation@ girer (bildirim maili bu panele baglanir: #navlun-bekleyen).
 * Liste: plan_navlun_bekleyenler (ETD son 7 gun ve sonrasi, navlunu bos; FOB / FCA / FAS / EXW haric). Kayit: plan_navlun_kaydet
 * (plan + varsa dosyanin navlun / lokal masrafi = rezervasyon kartindaki alanlar). Navlun konteyner basinadir (kartla ayni).
 * Liman teklifleri (son 120 gun, ucuzdan; ayni acente once) "Kullan" ile tutara yazilir; kayit kullanicinin "Kaydet"iyle.
 */
import React, { useMemo, useState } from "react";
import { Anchor, Check, Loader2, Ship } from "lucide-react";
import { ACCENT, CARD_BG, CARD_BORDER, ROW_HEADER_BG, TEXT_MUTED } from "@/lib/theme";
import { limanNavlunlari, type LimanNavlunu, type NavlunTeklifi } from "@/lib/siparis/plan-bekleyen";
import { tutarCoz } from "@/lib/siparis/plan-rezervasyon";
import { LOKAL_VARSAYILAN, acenteOncelikli, navlunGirdiHatasi, type NavlunBekleyen } from "@/lib/siparis/plan-rezervasyon-senkron";

const trTarih = (iso: string | null | undefined) => (iso ? `${iso.slice(8, 10)}.${iso.slice(5, 7)}.${iso.slice(0, 4)}` : "—");
const paraIsareti = (p: string) => (p === "USD" ? "$" : p === "EUR" ? "€" : p);
const tutarYaz = (n: number, p: string) => `${n.toLocaleString("tr-TR", { maximumFractionDigits: 2 })} ${paraIsareti(p)}`;

function Satir({ s, teklifler, yetkili, onKaydet }: {
  s: NavlunBekleyen; teklifler: LimanNavlunu[] | null; yetkili: boolean;
  onKaydet: (s: NavlunBekleyen, navlun: number, lokal: number, para: string) => Promise<void>;
}) {
  const [navlun, setNavlun] = useState("");
  const [lokal, setLokal] = useState(String(s.lokal ?? LOKAL_VARSAYILAN));
  const [para, setPara] = useState(s.para || "USD");
  const [hata, setHata] = useState<string | null>(null);
  const [kaydediliyor, setKaydediliyor] = useState(false);
  const paraSabit = !!s.dosya_id; // dosyanin para birimi
  const kaydet = async () => {
    const n = tutarCoz(navlun);
    const l = tutarCoz(lokal);
    const h = navlunGirdiHatasi(n, l);
    if (h) { setHata(h); return; }
    setKaydediliyor(true); setHata(null);
    try { await onKaydet(s, n as number, l as number, para); }
    catch (e) { setHata(e instanceof Error ? e.message : "Kaydedilemedi."); setKaydediliyor(false); }
  };
  const kutu = "h-8 px-2 border rounded-md text-[12.5px] text-white tabular-nums outline-none focus:ring-2 focus:ring-emerald-500/40";
  const stil = { borderColor: CARD_BORDER, backgroundColor: CARD_BG } as const;
  return (
    <tr className="border-t align-top" style={{ borderColor: CARD_BORDER }} data-testid="navlun-bekleyen-satiri" data-booking={s.booking_no}>
      <td className="px-3 py-2">
        <span className="block text-white font-medium break-words">{s.musteri || "—"}</span>
        <span className="block font-mono text-[11px] break-all" style={{ color: "#C9D1DC" }}>{s.booking_no}</span>
        <span className="block text-[11px]" style={{ color: TEXT_MUTED }}>{s.dosya_no || "Dosya açılmadı"}</span>
      </td>
      <td className="px-2 py-2">
        <span className="flex items-start gap-1 text-white break-words"><Anchor size={11} className="shrink-0 mt-0.5" style={{ color: ACCENT }} />{s.varis_limani || "—"}</span>
        <span className="block text-[11px] mt-0.5" style={{ color: "#C9D1DC" }}>{s.acente || "Acente —"}</span>
      </td>
      <td className="px-2 py-2 tabular-nums" style={{ color: "#C9D1DC" }}>
        <span className="block text-white font-semibold">{s.konteyner ?? "—"} kont.</span>
        <span className="block text-[11px]" style={{ color: TEXT_MUTED }}>ETD {trTarih(s.etd)}</span>
      </td>
      <td className="px-2 py-2">
        {teklifler === null ? <span style={{ color: TEXT_MUTED }}>—</span> : teklifler.length === 0 ? (
          <span className="text-[11px]" style={{ color: TEXT_MUTED }}>Son 120 günde bu limana teklif yok</span>
        ) : (
          <ul className="space-y-0.5">
            {teklifler.map((t) => (
              <li key={t.id || t.acente} className="flex flex-wrap items-baseline gap-x-1.5 tabular-nums">
                <span className="text-white">{tutarYaz(t.tutar, t.para)}</span>
                <span style={{ color: "#C9D1DC" }}>{t.acente}</span>
                <span className="text-[11px]" style={{ color: TEXT_MUTED }}>{trTarih(t.tarih).slice(0, 5)}</span>
                {yetkili && (!paraSabit || t.para === para) ? (
                  <button type="button" onClick={() => { setNavlun(String(t.tutar).replace(".", ",")); if (!paraSabit) setPara(t.para); setHata(null); }}
                    className="text-[11px] underline hover:text-white" style={{ color: ACCENT }} data-teklif-kullan>Kullan</button>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </td>
      <td className="px-2 py-2">
        {yetkili ? (
          <div className="flex flex-wrap items-center gap-1.5">
            <input value={navlun} onChange={(e) => setNavlun(e.target.value)} inputMode="decimal" placeholder="Navlun / kont."
              className={`${kutu} w-[104px]`} style={stil} aria-label={`${s.booking_no} navlun`} data-navlun-girdi />
            {paraSabit ? (
              <span className="text-[12px] w-9" style={{ color: TEXT_MUTED }} title="Dosyanın para birimi">{para}</span>
            ) : (
              <select value={para} onChange={(e) => setPara(e.target.value)} className={`${kutu} w-[64px]`} style={stil} aria-label="Para birimi">
                <option value="USD">USD</option><option value="EUR">EUR</option>
              </select>
            )}
            <span className="text-[11px]" style={{ color: TEXT_MUTED }}>Lokal</span>
            <input value={lokal} onChange={(e) => setLokal(e.target.value)} inputMode="decimal"
              className={`${kutu} w-[64px]`} style={stil} aria-label={`${s.booking_no} lokal masraf`} data-lokal-girdi />
            <button type="button" onClick={kaydet} disabled={kaydediliyor} data-navlun-kaydet
              className="inline-flex items-center gap-1 h-8 px-3 rounded-lg text-xs font-semibold text-white hover:brightness-110 disabled:opacity-50" style={{ backgroundColor: ACCENT }}>
              {kaydediliyor ? <Loader2 size={13} className="animate-spin" /> : <Check size={13} />} Kaydet
            </button>
          </div>
        ) : <span style={{ color: TEXT_MUTED }}>—</span>}
        {hata ? <span className="block text-[11px] text-red-400 mt-1" role="alert">{hata}</span> : null}
      </td>
    </tr>
  );
}

export function NavlunBekleyenPaneli({ satirlar, teklifler, yetkili, onKaydet }: {
  /** null = okunamadi (panel gorunmez) */
  satirlar: NavlunBekleyen[] | null;
  teklifler: NavlunTeklifi[] | null;
  yetkili: boolean;
  onKaydet: (s: NavlunBekleyen, navlun: number, lokal: number, para: string) => Promise<void>;
}) {
  const liste = useMemo(() => satirlar || [], [satirlar]);
  const teklifHaritasi = useMemo(() => new Map(liste.map((s) => [s.plan_id,
    teklifler ? acenteOncelikli(limanNavlunlari(teklifler, s.varis_limani, 6), s.acente).slice(0, 3) : null])), [liste, teklifler]);
  if (!liste.length) return null;
  const konteyner = liste.reduce((t, s) => t + (s.konteyner || 0), 0);
  return (
    <section id="navlun-bekleyen" className="rounded-xl border overflow-hidden mb-3 scroll-mt-20" style={{ backgroundColor: CARD_BG, borderColor: CARD_BORDER }} data-testid="navlun-bekleyen">
      <div className="px-4 py-2 text-sm font-semibold flex flex-wrap items-center gap-x-3 gap-y-0.5" style={{ backgroundColor: ROW_HEADER_BG, color: "#FFFFFF", borderLeft: `3px solid ${ACCENT}` }}>
        <Ship size={14} style={{ color: ACCENT }} /> <span>NAVLUN GİRİŞİ BEKLEYEN YÜKLEMELER</span>
        <span className="text-xs font-normal" style={{ color: TEXT_MUTED }}>
          {liste.length} booking · {konteyner} konteyner · navlun konteyner başına · lokal masraf varsayılan {LOKAL_VARSAYILAN}
        </span>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[980px] text-[12px] table-fixed">
          <colgroup>
            <col style={{ width: "19%" }} /><col style={{ width: "17%" }} /><col style={{ width: "10%" }} /><col style={{ width: "24%" }} /><col style={{ width: "30%" }} />
          </colgroup>
          <thead>
            <tr className="text-left text-[10px] uppercase tracking-wide" style={{ color: TEXT_MUTED }}>
              <th className="px-3 py-2 font-semibold">Müşteri · Booking</th>
              <th className="px-2 py-2 font-semibold">Varış limanı · Acente</th>
              <th className="px-2 py-2 font-semibold">Kont. · ETD</th>
              <th className="px-2 py-2 font-semibold">Son navlun teklifleri <span className="font-normal normal-case">(aynı acente önce)</span></th>
              <th className="px-2 py-2 font-semibold">Navlun · Lokal</th>
            </tr>
          </thead>
          <tbody>
            {liste.map((s) => <Satir key={s.plan_id} s={s} teklifler={teklifHaritasi.get(s.plan_id) ?? null} yetkili={yetkili} onKaydet={onKaydet} />)}
          </tbody>
        </table>
      </div>
    </section>
  );
}
