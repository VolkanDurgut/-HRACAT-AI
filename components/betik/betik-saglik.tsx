"use client";
/**
 * ARSIV BETIKLERI SAGLIGI (30.11.2026, kullanici onayi Asama 4: "Sessizce durmasin").
 * Olay: 26-29.11.2026 arsiv Gmail betikleri (navlun / Pazar) durdu, Navlun sayfasi 3 gun guncellenmedi ve fark edilmedi.
 *  - useBetikSagligi: betik_nabizlari'ni okur (5 dk'da bir, sekme gorunurken). Okunamazsa sessiz (ek bilgi).
 *  - BetikSaglikSeridi (Ana Panel): yalniz sorunlu betik varsa gorunur; kritik = kirmizi, diger = amber.
 *  - BetikSaglikPaneli (Navlun Bildirimi): uc betigin durumu + kaydedilemeyen mailler.
 * Kurallar: _shared/betik-nabiz.ts (uyari maili ile ayni) + lib/betik/gorunum.ts. Sayfa SALT OKUNUR.
 */
import React, { useEffect, useMemo, useState } from "react";
import { Activity, AlertTriangle, MailWarning } from "lucide-react";
import { CARD_BG, CARD_BORDER, TEXT_MUTED } from "@/lib/theme";
import { AcilirSerit, SERIT_TONU, useAcikTercihi } from "@/components/erp/acilir-serit";
import { betikNabizlariOku, type HataliMesaj } from "@/lib/betik/veri";
import { betikSatirlari, saatYaz, SEVIYE_TONU, sorunluBetikler, type BetikSatiri } from "@/lib/betik/gorunum";
import type { Nabiz } from "@/supabase/functions/_shared/betik-nabiz";

const YENILEME_MS = 5 * 60 * 1000;

export function useBetikSagligi(etkin: boolean): BetikSatiri[] | null {
  const [nabizlar, setNabizlar] = useState<Nabiz[] | null>(null);
  const [simdi, setSimdi] = useState(() => Date.now());
  useEffect(() => {
    if (!etkin) { setNabizlar(null); return; }
    let iptal = false;
    const getir = () => {
      betikNabizlariOku().then((l) => { if (!iptal) { setNabizlar(l); setSimdi(Date.now()); } }).catch(() => { /* ek bilgi; okunamazsa gizli */ });
    };
    getir();
    const yenile = () => { if (document.visibilityState === "visible") getir(); };
    const zamanlayici = window.setInterval(yenile, YENILEME_MS);
    document.addEventListener("visibilitychange", yenile);
    return () => { iptal = true; window.clearInterval(zamanlayici); document.removeEventListener("visibilitychange", yenile); };
  }, [etkin]);
  return useMemo(() => (nabizlar ? betikSatirlari(nabizlar, simdi) : null), [nabizlar, simdi]);
}

function SeviyeRozeti({ s }: { s: BetikSatiri }) {
  const t = SEVIYE_TONU[s.seviye];
  return (
    <span className="inline-flex h-5 items-center rounded-full px-2 text-[10.5px] font-semibold whitespace-nowrap"
      style={{ backgroundColor: t.zemin, color: t.renk, border: `1px solid ${t.kenar}` }} data-seviye={s.seviye}>{t.etiket}</span>
  );
}

function durumMetni(s: BetikSatiri): string {
  if (!s.nabiz || !s.durum) return "Betik henüz güncellenmedi; nabız gelmiyor.";
  return s.durum.baslik;
}

function NeYapilmali() {
  return (
    <p className="text-[11px] leading-relaxed" style={{ color: TEXT_MUTED }}>
      <b className="text-slate-300">Ne yapılmalı:</b> script.google.com&apos;u arşiv hesabıyla (unex.execution.arsiv) açın, &quot;Pazar Gelen Cevap&quot;
      projesinin <b className="text-slate-300">Yürütmeler</b> ekranında hata mesajına bakın. Kota hatası ertesi gün kendiliğinden düzelir; tetikleyici kapandıysa
      düzenleyicide <b className="text-slate-300">kur</b>, <b className="text-slate-300">navlunKur</b> ve <b className="text-slate-300">etiketKur</b>&apos;u çalıştırın.
      Mailler arşivde durur; betik çalışınca kaldığı yerden okunur.
    </p>
  );
}

const ACIK_ANAHTARI = "panel:betik-saglik-acik";

/** Ana Panel: sorunlu arsiv betigi varsa gorunur. */
export function BetikSaglikSeridi({ satirlar }: { satirlar: BetikSatiri[] | null }) {
  const [tercih, tercihYaz] = useAcikTercihi(ACIK_ANAHTARI);
  const acik = tercih ?? true;
  const sorunlu = satirlar ? sorunluBetikler(satirlar) : [];
  if (!sorunlu.length) return null;
  const kritik = sorunlu.some((s) => s.seviye === "kritik");
  const ton = kritik ? SERIT_TONU.kirmizi : SERIT_TONU.amber;
  return (
    <AcilirSerit acik={acik} onDegistir={() => tercihYaz(!acik)} {...ton} className="mb-4" testId="betik-saglik-seridi" kapaliEtiket="Ayrıntı"
      ikon={<Activity size={14} />}
      baslik={kritik ? "Arşiv mail okuma durdu" : "Arşiv mail okuma · dikkat"}
      rozetSinif="text-[10.5px]"
      rozetler={<>{sorunlu.map((s) => <span key={s.betik} className="rounded-full px-2 py-0.5 border" style={{ borderColor: CARD_BORDER, color: "#E2E8F0" }}>{s.ad}</span>)}</>}>
      <BetikListesi satirlar={sorunlu} />
      <div className="px-4 py-2 border-t" style={{ borderColor: CARD_BORDER }}><NeYapilmali /></div>
    </AcilirSerit>
  );
}

function BetikListesi({ satirlar }: { satirlar: BetikSatiri[] }) {
  return (
    <ul className="divide-y border-t" style={{ borderColor: CARD_BORDER }}>
      {satirlar.map((s) => (
        <li key={s.betik} className="flex flex-wrap items-center gap-x-3 gap-y-0.5 px-4 py-2" data-betik={s.betik}>
          <SeviyeRozeti s={s} />
          <span className="text-sm font-semibold text-white whitespace-nowrap">{s.ad}</span>
          <span className="text-xs" style={{ color: SEVIYE_TONU[s.seviye].renk }}>{durumMetni(s)}</span>
          <span className="text-[11px] whitespace-nowrap tabular-nums" style={{ color: TEXT_MUTED }}>
            Son çalışma {saatYaz(s.nabiz?.son_calisma)} · Son başarılı {saatYaz(s.nabiz?.son_basari)}
          </span>
          {s.seviye !== "iyi" && <span className="basis-full text-[11px]" style={{ color: TEXT_MUTED }}>{s.etki}{s.nabiz?.son_hata ? ` Hata: ${s.nabiz.son_hata.slice(0, 180)}` : ""}</span>}
        </li>
      ))}
    </ul>
  );
}

/** Navlun Bildirimi: uc betigin durumu (kompakt) + kaydedilemeyen navlun mailleri. */
export function BetikSaglikPaneli({ satirlar, hatalilar }: { satirlar: BetikSatiri[] | null; hatalilar: HataliMesaj[] }) {
  if (!satirlar) return null;
  const sorun = satirlar.some((s) => s.seviye !== "iyi");
  return (
    <section className="rounded-xl border mb-4 overflow-hidden" data-testid="betik-saglik-paneli"
      style={{ backgroundColor: CARD_BG, borderColor: sorun ? (satirlar.some((s) => s.seviye === "kritik") ? "rgba(239,68,68,0.4)" : "rgba(245,158,11,0.35)") : CARD_BORDER }}>
      <div className="px-4 py-2.5 flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <span className="flex items-center gap-1.5 text-xs font-semibold text-white"><Activity size={14} /> Arşiv mail okuma</span>
        {satirlar.map((s) => (
          <span key={s.betik} className="inline-flex items-center gap-1.5 text-[11px]" style={{ color: TEXT_MUTED }} title={durumMetni(s)}>
            <SeviyeRozeti s={s} /> <span className="text-slate-200">{s.ad}</span>
            <span className="tabular-nums">{s.nabiz ? saatYaz(s.nabiz.son_calisma) : "—"}</span>
          </span>
        ))}
      </div>
      {sorun && (
        <div className="border-t" style={{ borderColor: CARD_BORDER }}>
          <BetikListesi satirlar={satirlar.filter((s) => s.seviye !== "iyi")} />
          <div className="px-4 py-2 border-t flex items-start gap-2" style={{ borderColor: CARD_BORDER }}>
            <AlertTriangle size={14} className="shrink-0 mt-0.5 text-amber-300" /><NeYapilmali />
          </div>
        </div>
      )}
      {hatalilar.length > 0 && (
        <div className="border-t" style={{ borderColor: CARD_BORDER }} data-testid="hatali-mesajlar">
          <p className="px-4 pt-2 pb-1 text-xs font-semibold flex items-center gap-1.5" style={{ color: "#FCD34D" }}>
            <MailWarning size={14} /> Kaydedilemeyen mailler ({hatalilar.length}) — paket düşmedi, yalnız bu mailler atlandı.
          </p>
          <ul className="divide-y" style={{ borderColor: CARD_BORDER }}>
            {hatalilar.slice(0, 10).map((h) => (
              <li key={h.id} className="px-4 py-1.5 grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 text-[11px]" style={{ color: TEXT_MUTED }}>
                <span className="min-w-0 truncate"><span className="text-slate-200">{h.konu || "(konusuz)"}</span>{h.gonderen ? ` · ${h.gonderen}` : ""}</span>
                <span className="tabular-nums whitespace-nowrap">{saatYaz(h.tarih || h.olusturma)}</span>
                {h.hata && <span className="col-span-2 truncate" title={h.hata}>{h.hata}</span>}
              </li>
            ))}
          </ul>
          <p className="px-4 py-1.5 text-[10.5px]" style={{ color: TEXT_MUTED }}>
            Tekrar okutmak için sayfadaki <b className="text-slate-300">Yeniden oku</b> ile mailin tarihinden başlatın.
          </p>
        </div>
      )}
    </section>
  );
}
