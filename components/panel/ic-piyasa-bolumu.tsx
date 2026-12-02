"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ChevronDown, ChevronRight, Wheat, FileSignature, ArrowRight } from "lucide-react";
import { icPiyasaPanelOku, type PanelEmir as Emir, type PanelForm as Form, type PanelSevk as Sevk } from "@/lib/ic-piyasa/siparis-formu-veri";
import { CARD_BG, CARD_BORDER, TEXT_MUTED } from "@/lib/theme";
import { hedefYazi, ilerlemeOrani, ilerlemeYazi, yuklenenKg } from "@/lib/ic-piyasa/is-emri";
import { formOzeti, tarihYazi, type KayitVerisi } from "@/lib/ic-piyasa/siparis-formu-olustur";

/**
 * Ana Panel > IC PIYASA (02.12.2026). Kullanici: "Siparis formu olusturulduktan sonra otomatik olarak tek seferlik dosya
 * acilarak devam etmeli ve bizim ana panele dahil etmeliyiz." Acik is emirleri (yukleme ilerlemesi) + onay bekleyen
 * siparis formlari. Ihracat listesinden AYRI kutu; kendi verisini okur (ihracat sayilarini / filtrelerini degistirmez).
 * Yalniz "ic_piyasa" yetkilisine gorunur (cagiran karar verir). Okunamazsa sessizce gizlenir.
 */
const RENK = "#A78BFA"; // mor: ihracat gruplarindan (yesil / mavi / sari) ayri
const KAPALI_ANAHTAR = "panel-ic-piyasa-kapali";

export function IcPiyasaPanelBolumu({ companyId, yenileme }: { companyId: string; yenileme?: number }) {
  const [emirler, setEmirler] = useState<Emir[] | null>(null);
  const [sevkler, setSevkler] = useState<Sevk[]>([]);
  const [formlar, setFormlar] = useState<Form[]>([]);
  const [kapali, setKapali] = useState(false);

  useEffect(() => {
    try { setKapali(localStorage.getItem(KAPALI_ANAHTAR) === "1"); } catch { /* yoksay */ }
  }, []);

  useEffect(() => {
    let iptal = false;
    icPiyasaPanelOku(companyId).then((r) => {
      if (iptal) return;
      if (!r) { setEmirler(null); return; }
      setEmirler(r.emirler);
      setSevkler(r.sevkler);
      setFormlar(r.formlar);
    }).catch(() => { if (!iptal) setEmirler(null); });
    return () => { iptal = true; };
  }, [companyId, yenileme]);

  if (!emirler || (emirler.length === 0 && formlar.length === 0)) return null;

  const degistir = () => {
    setKapali((k) => {
      try { localStorage.setItem(KAPALI_ANAHTAR, k ? "0" : "1"); } catch { /* yoksay */ }
      return !k;
    });
  };

  const satirlar = emirler.map((e) => {
    const ss = sevkler.filter((s) => s.is_emri_id === e.id);
    const kg = yuklenenKg(e, ss);
    const son = ss.reduce<string | null>((m, s) => (!m || s.olusturma > m ? s.olusturma : m), null);
    return { e, kg, arac: ss.length, oran: ilerlemeOrani(e, kg, ss.length), son };
  });

  return (
    <section className="rounded-xl overflow-hidden animate-fade-up" data-testid="panel-ic-piyasa"
      style={{ backgroundColor: CARD_BG, border: `1px solid ${RENK}55`, borderLeft: `4px solid ${RENK}` }}>
      <button type="button" onClick={degistir} aria-expanded={!kapali}
        className="w-full flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2.5 text-left hover:brightness-125 transition"
        style={{ backgroundColor: "rgba(167,139,250,0.08)", borderBottom: kapali ? "none" : `1px solid ${RENK}40` }}>
        <span style={{ color: RENK }} className="inline-flex items-center gap-2">
          {kapali ? <ChevronRight size={16} /> : <ChevronDown size={16} />}
          <Wheat size={15} />
          <span className="text-sm font-bold uppercase tracking-wide">İç Piyasa</span>
        </span>
        <span className="text-sm font-bold text-white tabular-nums">{emirler.length} açık iş emri</span>
        {formlar.length > 0 && <span className="text-xs tabular-nums text-amber-300">· {formlar.length} sipariş formu onay bekliyor</span>}
        <span className="text-[11px] ml-auto max-md:w-full max-md:ml-0" style={{ color: TEXT_MUTED }}>{kapali ? "Göstermek için tıklayın" : "Yurt içi satış iş emirleri ve onay bekleyen sipariş formları"}</span>
      </button>
      {!kapali && (
        <div className="divide-y" style={{ borderColor: CARD_BORDER }}>
          {formlar.map((f) => (
            <Link key={f.id} href={`/ic-piyasa/siparis-formu?form=${encodeURIComponent(f.id)}`} data-testid="panel-ic-form"
              className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2 hover:bg-white/[0.03]" style={{ borderColor: CARD_BORDER }}>
              <FileSignature size={14} className="text-amber-300" />
              <span className="text-xs font-semibold text-amber-300 whitespace-nowrap">{f.form_no}</span>
              <span className="text-[10px] px-1.5 py-0.5 rounded-full font-semibold bg-amber-500/15 text-amber-300 whitespace-nowrap">Onay bekliyor</span>
              <span className="min-w-0 flex-1 truncate text-sm text-white">{f.alici_unvan}</span>
              <span className="text-xs" style={{ color: TEXT_MUTED }}>{formOzeti(f as unknown as KayitVerisi)} · {tarihYazi(f.form_tarihi)}</span>
              <ArrowRight size={14} style={{ color: TEXT_MUTED }} />
            </Link>
          ))}
          {satirlar.slice(0, 12).map(({ e, kg, arac, oran, son }) => (
            <Link key={e.id} href={`/ic-piyasa/is-emirleri?is_emri=${encodeURIComponent(e.id)}`} data-testid="panel-ic-emir"
              className="grid grid-cols-[auto_minmax(0,1fr)] sm:grid-cols-[110px_minmax(0,1.4fr)_minmax(0,1fr)_minmax(140px,1fr)_auto] items-center gap-x-3 gap-y-1 px-4 py-2 hover:bg-white/[0.03]" style={{ borderColor: CARD_BORDER }}>
              <span className="text-xs font-semibold whitespace-nowrap" style={{ color: RENK }}>{e.is_emri_no}</span>
              <span className="truncate text-sm text-white">{e.ic_musteriler?.kisa_ad || e.ic_musteriler?.unvan || "-"}</span>
              <span className="truncate text-xs" style={{ color: TEXT_MUTED }}>{e.urun} · {hedefYazi(e)}</span>
              <span className="flex items-center gap-2">
                <span className="h-1.5 flex-1 overflow-hidden rounded-full" style={{ backgroundColor: "#0F131A" }}>
                  <span className="block h-full rounded-full" style={{ width: `${Math.min(100, Math.round(oran * 100))}%`, backgroundColor: RENK }} />
                </span>
                <span className="text-[11px] tabular-nums whitespace-nowrap" style={{ color: TEXT_MUTED }}>{ilerlemeYazi(e, kg, arac)}</span>
              </span>
              <span className="text-[11px] whitespace-nowrap" style={{ color: TEXT_MUTED }}>{son ? `son yükleme ${new Date(son).toLocaleDateString("tr-TR")}` : arac ? "" : "henüz araç yok"}</span>
            </Link>
          ))}
          {satirlar.length > 12 && (
            <Link href="/ic-piyasa/is-emirleri" className="block px-4 py-2 text-xs hover:bg-white/[0.03]" style={{ color: RENK }}>Tüm iş emirleri ({satirlar.length}) →</Link>
          )}
        </div>
      )}
    </section>
  );
}
