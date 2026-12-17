"use client";

/**
 * PROFORMA OLUSTUR - TAM EKRAN EVREN (17.12.2026). Kullanim Kilavuzu'nun (components/kilavuz/sunum.tsx) gorsel dili
 * tam ekranda: dunya haritasi + bulutsu + 3B yildiz alani (ayni YildizAlani), ustte logo ve asama gezegenleri,
 * asamalar arasi logo portali, acilista logonun icinden dairesel acilma.
 *
 * Kullanici: "her evren tek ekrana sigabilmeli. Kaydetmek icin asagiya kaydirmak zorunda kalmamaliyiz."
 * -> Sayfa kaymaz (100dvh): ust cubuk + sahne + ALT CUBUK. Alt cubukta Geri / Ileri; Kaydet / PDF son asamada (17.12.2026). Sag ustte Kayitli / Silinen listeleri ve Ana Panel (cikis).
 *    Asama icerigi ekrana sigmazsa (cok urun satiri, "Diger ayrintilar" acik) yalniz asama paneli kendi icinde kayar;
 *    canli PDF yanda tam yukseklikte.
 *
 * YALNIZ SUNUM: alanlar, hesaplar, kaydetme ve PDF sayfada (app/proformalar/page.tsx) aynen; bu bilesen hangi bolumun
 * gosterilecegini ve gecisleri yonetir. Asama verisi: lib/proforma/asamalar.ts. Acikken kabuk geri cekilir
 * (lib/evren-durumu.ts: kenar cubugu, genel yildiz zemini ve "Sorun Bildir" gizli). "Hareketi azalt": portal yok.
 */
import React, { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Check, CheckCircle2, AlertCircle, ExternalLink, FolderOpen, FilePlus2, History, Loader2, LogOut } from "lucide-react";
import { ArkaPlanGorseli } from "@/components/arka-plan-gorseli";
import { YildizAlani } from "@/components/kilavuz/yildiz-alani";
import { ASAMALAR, SON_ASAMA } from "@/lib/proforma/asamalar";
import type { Eksik } from "@/lib/proforma/belge";
import { tamEkranEvrenAc } from "@/lib/evren-durumu";
import { SAYFA_GECISI_BITTI, sayfaGecisiSuruyor } from "@/lib/sayfa-gecisi-olay";
import { PAGE_BG, TEXT_MUTED } from "@/lib/theme";

const CIKIS_MS = 520;
const GIRIS_MS = 760;
const ACILIS_MS = 900;
type Gecis = { faz: "cikis" | "giris"; yon: 1 | -1 } | null;
const iki = (n: number) => String(n).padStart(2, "0");
// 17.12.2026 performans: buzlu cam (backdrop-filter) YOK. Hareketli yildiz tuvalinin ustunde her karede yeniden
// bulaniklastirilan buyuk paneller kasmaya yol aciyordu; yerine neredeyse opak koyu cam.
const CAM: React.CSSProperties = { backgroundColor: "rgba(12,16,23,0.9)" };

export type ProformaEvreniProps = {
  asama: number;
  asamaDegis: (n: number) => void;
  /** Etkin asamanin icerigi (sayfadaki bolum) */
  bolum: React.ReactNode;
  /** Asama basina eksikler (asamaEksikleri) */
  eksikler: Eksik[][];
  /** Ust cubuk: proforma no ve kayit durumu */
  baslik: string;
  altBaslik: React.ReactNode;
  /** Alt cubuk: genel durum ozeti (durumOzeti) ve Kaydet / PDF dugmeleri */
  durum: { hazir: boolean; metin: string };
  eylemler: React.ReactNode;
  /** Canli onizleme */
  onizleme: { url: string | null; hata: string | null; sayfa: number; sayfaDegis: (n: number) => void };
  /** Kayitli / Silinen proformalar katmani (sahnenin ustunde acilir); null = kapali */
  liste: React.ReactNode;
  listeTuru: "kayitli" | "silinen" | null;
  onKayitli: () => void;
  onSilinen: () => void;
  onYeni: () => void;
  /** Evrenden cik, Ana Panel'e don (kaydedilmemis degisiklik varsa sayfa onay sorar). */
  onCik: () => void;
  kayitSayisi: number;
  silinenSayisi: number;
};

export function ProformaEvreni(p: ProformaEvreniProps) {
  const { asama, asamaDegis } = p;
  const [gecis, setGecis] = useState<Gecis>(null);
  const [acilis, setAcilis] = useState<"bekle" | "oynat" | null>("bekle");
  const [azalt, setAzalt] = useState(false);
  const warpRef = useRef(0);
  const zamanlayicilar = useRef<ReturnType<typeof setTimeout>[]>([]);
  const panelRef = useRef<HTMLDivElement>(null);

  // Kabugu geri cek (kenar cubugu / genel zemin / Sorun Bildir) ve sayfa kaydirmasini kilitle
  useEffect(() => {
    const kapat = tamEkranEvrenAc();
    const html = document.documentElement;
    const onceki = html.style.overflow;
    html.style.overflow = "hidden";
    return () => { kapat(); html.style.overflow = onceki; };
  }, []);

  // Acilis: logolu sayfa gecisi suruyorsa perde kalkinca, degilse hemen; logonun icinden dairesel acilma + yildiz hizi
  useEffect(() => {
    let a = false;
    try { a = window.matchMedia("(prefers-reduced-motion: reduce)").matches; } catch { /* eski tarayici */ }
    setAzalt(a);
    const z = zamanlayicilar.current;
    const oynat = () => {
      if (a) { setAcilis(null); return; }
      setAcilis("oynat");
      warpRef.current = 0.7;
      z.push(setTimeout(() => { warpRef.current = 0; }, 450));
      z.push(setTimeout(() => setAcilis(null), ACILIS_MS));
    };
    if (sayfaGecisiSuruyor()) {
      const bitti = () => { window.removeEventListener(SAYFA_GECISI_BITTI, bitti); oynat(); };
      window.addEventListener(SAYFA_GECISI_BITTI, bitti);
      z.push(setTimeout(bitti, 3600)); // emniyet: olay gelmezse
      return () => { window.removeEventListener(SAYFA_GECISI_BITTI, bitti); z.forEach(clearTimeout); };
    }
    oynat();
    return () => { z.forEach(clearTimeout); };
  }, []);

  const git = useCallback((hedef: number) => {
    if (gecis || hedef === asama || hedef < 0 || hedef > SON_ASAMA) return;
    const yon: 1 | -1 = hedef > asama ? 1 : -1;
    const basa = () => panelRef.current?.scrollTo({ top: 0 });
    if (azalt) { asamaDegis(hedef); basa(); return; }
    setGecis({ faz: "cikis", yon });
    warpRef.current = 1;
    zamanlayicilar.current.push(setTimeout(() => {
      asamaDegis(hedef);
      basa();
      setGecis({ faz: "giris", yon });
      warpRef.current = 0.35;
      zamanlayicilar.current.push(setTimeout(() => { setGecis(null); warpRef.current = 0; }, GIRIS_MS));
    }, CIKIS_MS));
  }, [gecis, asama, azalt, asamaDegis]);

  const a = ASAMALAR[asama];
  const [r0, r1] = a.renk;
  const buEksik = p.eksikler[asama] || [];
  const sahneSinifi = gecis
    ? gecis.faz === "cikis" ? (gecis.yon > 0 ? "pfe-cikis-ileri" : "pfe-cikis-geri") : (gecis.yon > 0 ? "pfe-giris-ileri" : "pfe-giris-geri")
    : "";
  const ust = "rgba(255,255,255,0.12)";
  const durumMetni = asama < SON_ASAMA
    ? p.durum.hazir ? "Tüm bilgiler tamam · Kaydet ve PDF İndir son aşamada" : p.durum.metin
    : p.durum.metin;

  return (
    <div className={`pfe-kok fixed inset-0 z-40 isolate flex flex-col text-white ${acilis === "bekle" ? "pfe-gizli" : acilis === "oynat" ? "pfe-acilis" : ""}`}
      data-testid="proforma-evreni" data-sg-haric="" role="region" aria-label="Proforma oluştur"
      style={{ backgroundColor: PAGE_BG, ["--pfe-a" as string]: r0, ["--pfe-b" as string]: r1, height: "100dvh" }}>
      {/* Sabit stil metni (kullanici verisi yok): sunucu / istemci metin farki olmasin diye dangerouslySetInnerHTML */}
      <style dangerouslySetInnerHTML={{ __html: STIL }} />
      <ArkaPlanGorseli tur="uygulama" />
      <div className="pfe-nebula absolute inset-0 -z-10 pointer-events-none" aria-hidden />
      <div className="absolute inset-0 -z-10 pointer-events-none" aria-hidden><YildizAlani renk={r0} warpRef={warpRef} sayi={320} dprUst={1.5} kareMs={16} /></div>

      {/* ------------------------------------------------------------------ UST CUBUK --- */}
      <header className="relative z-20 shrink-0 flex items-center gap-3 px-3 md:px-5 h-[72px]">
        <div className="flex items-center gap-2.5 min-w-0 shrink-0 lg:shrink lg:flex-1 lg:basis-0">
          <LogoYorunge />
          <div className="min-w-0 hidden sm:block">
            <p className="text-[10px] font-semibold tracking-[0.18em] uppercase leading-tight whitespace-nowrap" style={{ color: TEXT_MUTED }}>Proforma Oluştur</p>
            <p className="text-sm font-semibold leading-tight truncate" data-testid="evren-baslik">{p.baslik}</p>
            <p className="text-[11px] leading-tight truncate" style={{ color: TEXT_MUTED }}>{p.altBaslik}</p>
          </div>
        </div>

        <nav className="flex-1 lg:flex-none flex items-start justify-center" aria-label="Proforma aşamaları">
          {ASAMALAR.map((x, i) => {
            const aktif = i === asama;
            const tamam = (p.eksikler[i] || []).length === 0;
            return (
              <React.Fragment key={x.id}>
                {i > 0 && (
                  <span className="mt-[17px] h-[2px] w-4 sm:w-10 lg:w-16 rounded-full" aria-hidden
                    style={{ background: `linear-gradient(90deg, ${ASAMALAR[i - 1].renk[0]}${i <= asama ? "" : "55"}, ${x.renk[0]}${i <= asama ? "" : "55"})` }} />
                )}
                <button type="button" onClick={() => git(i)} disabled={!!gecis} aria-current={aktif ? "step" : undefined} data-gezegen={x.id}
                  title={`${iki(i + 1)} · ${x.baslik}${tamam ? " · tamam" : ` · ${(p.eksikler[i] || []).length} eksik`}`}
                  className="group flex flex-col items-center gap-1 min-w-[44px] sm:min-w-[84px] px-1">
                  <span className={`relative flex items-center justify-center w-9 h-9 rounded-full text-[13px] font-bold transition-transform ${aktif ? "scale-110 pfe-nabiz" : "group-hover:scale-105"}`}
                    style={{
                      ["--pfe-renk" as string]: x.renk[0],
                      background: aktif ? `radial-gradient(circle at 35% 30%, #fff8, ${x.renk[0]} 45%, ${x.renk[1]})` : tamam ? `${x.renk[0]}33` : "rgba(255,255,255,0.06)",
                      color: aktif ? "#0B0F14" : tamam ? x.renk[0] : TEXT_MUTED,
                      boxShadow: aktif ? `0 0 24px ${x.renk[0]}` : tamam ? `inset 0 0 0 1px ${x.renk[0]}66` : "inset 0 0 0 1px rgba(255,255,255,0.10)",
                    }}>
                    {tamam && !aktif ? <Check size={15} strokeWidth={3} /> : i + 1}
                  </span>
                  <span className={`hidden sm:block text-[11px] font-semibold text-center leading-tight whitespace-nowrap ${aktif ? "text-white" : ""}`} style={aktif ? undefined : { color: "#94A0B2" }}>{x.baslik}</span>
                </button>
              </React.Fragment>
            );
          })}
        </nav>

        <div className="flex items-center justify-end gap-1.5 shrink-0 lg:flex-1 lg:basis-0">
          <button type="button" onClick={p.onKayitli} title="Kayıtlı proformalar" aria-label="Kayıtlı proformalar" aria-expanded={p.listeTuru === "kayitli"} data-testid="evren-kayitli"
            className="inline-flex items-center gap-1.5 h-9 px-2.5 rounded-lg border text-[13px] whitespace-nowrap hover:bg-white/[0.06]"
            style={{ borderColor: p.listeTuru === "kayitli" ? r0 : ust, color: p.listeTuru === "kayitli" ? "#fff" : "#CBD5E1" }}>
            <FolderOpen size={14} /> <span className="hidden lg:inline">Kayıtlı{p.kayitSayisi ? ` (${p.kayitSayisi})` : ""}</span>
          </button>
          <button type="button" onClick={p.onSilinen} title="Silinen proformalar (geri yükleme)" aria-label="Silinen proformalar" aria-expanded={p.listeTuru === "silinen"} data-testid="evren-silinen"
            className="hidden sm:inline-flex items-center gap-1.5 h-9 px-2.5 rounded-lg border text-[13px] whitespace-nowrap hover:bg-white/[0.06]"
            style={{ borderColor: p.listeTuru === "silinen" ? r0 : ust, color: p.listeTuru === "silinen" ? "#fff" : "#CBD5E1" }}>
            <History size={14} /> <span className="hidden 2xl:inline">Silinen{p.silinenSayisi ? ` (${p.silinenSayisi})` : ""}</span>
          </button>
          <button type="button" onClick={p.onYeni} title="Yeni proforma" aria-label="Yeni proforma"
            className="hidden sm:inline-flex items-center gap-1.5 h-9 px-2.5 rounded-lg border text-[13px] whitespace-nowrap hover:bg-white/[0.06]" style={{ borderColor: ust, color: "#CBD5E1" }}>
            <FilePlus2 size={14} /> <span className="hidden 2xl:inline">Yeni</span>
          </button>
          {/* 17.12.2026 Kullanici: "iptal etmek istedigimde sayfadan ayrilamiyorum? Geri don gibi bir sey olmali" */}
          <button type="button" onClick={p.onCik} title="Proformadan çık, Ana Panel'e dön" aria-label="Ana Panel'e dön" data-testid="evren-cik"
            className="inline-flex items-center gap-1.5 h-9 px-2.5 rounded-lg border text-[13px] font-medium whitespace-nowrap hover:bg-red-500/10 hover:border-red-400/60 transition-colors" style={{ borderColor: "rgba(248,113,113,0.35)", color: "#FECACA" }}>
            <LogOut size={14} /> <span className="hidden md:inline">Ana Panel</span>
          </button>
        </div>
      </header>

      {/* ------------------------------------------------------------------ SAHNE --- */}
      <main className="relative z-10 flex-1 min-h-0 grid gap-3 px-3 md:px-5 pb-3 overflow-y-auto lg:overflow-hidden lg:grid-cols-[minmax(0,1fr)_minmax(380px,36vw)] xl:grid-cols-[minmax(0,1fr)_minmax(420px,34vw)]">
        <section key={asama} className={`pfe-sahne pfe-acilis-sahne lg:min-h-0 flex flex-col rounded-2xl border ${sahneSinifi}`} data-asama={a.id}
          style={{ ...CAM, borderColor: `${r0}45`, boxShadow: `0 0 44px -20px ${r0}` }}>
          <div className="shrink-0 px-4 md:px-6 pt-4 pb-3 [@media(max-height:780px)]:pt-2.5 [@media(max-height:780px)]:pb-2 border-b" style={{ borderColor: "rgba(255,255,255,0.06)" }}>
            <p className="pfe-yukari text-[11px] font-semibold tracking-[0.2em] uppercase flex items-center gap-2" style={{ color: r0 }}>
              <span className="inline-block w-1.5 h-1.5 rounded-full" style={{ backgroundColor: r0, boxShadow: `0 0 10px ${r0}` }} />
              Evren {iki(asama + 1)} / {iki(ASAMALAR.length)} · {a.evren}
            </p>
            <h2 className="pfe-yukari pfe-g1 mt-1 text-[22px] md:text-[26px] font-bold leading-tight" data-asama-baslik>{a.baslik}</h2>
            {/* Kisa ekranda (dizustu) hikaye satiri gizlenir: form ekrana sigsin */}
            <p className="pfe-yukari pfe-g2 mt-1 text-[12.5px] leading-relaxed italic border-l-2 pl-3 [@media(max-height:780px)]:hidden" style={{ borderColor: r1, color: "#AEB8C7" }}>{a.hikaye}</p>
          </div>
          <div ref={panelRef} className="lg:flex-1 lg:min-h-0 lg:overflow-y-auto overscroll-contain px-4 md:px-6 py-4" data-asama-icerik>
            <div className="pfe-yukari pfe-g2">{p.bolum}</div>
            {buEksik.length > 0 && (
              <ul className="mt-4 space-y-1 text-xs" data-asama-eksik>
                {buEksik.map((e) => (
                  <li key={e.mesaj} className="flex items-start gap-2" style={{ color: "#FCD34D" }}>
                    <span className="mt-1 w-1.5 h-1.5 shrink-0 rounded-full" style={{ backgroundColor: "#F59E0B" }} /> {e.mesaj}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>

        <aside className="pfe-acilis-onizleme min-h-[70vh] lg:min-h-0 flex flex-col rounded-2xl border p-3" style={{ ...CAM, borderColor: "rgba(255,255,255,0.10)" }} aria-label="Canlı önizleme">
          <div className="shrink-0 flex items-center justify-between mb-2">
            <h2 className="text-[11px] font-semibold uppercase tracking-wider text-white">Canlı Önizleme</h2>
            <div className="flex items-center gap-1">
              {[1, 2, 3].map((n) => (
                <button key={n} type="button" onClick={() => p.onizleme.sayfaDegis(n)}
                  className={`px-2.5 py-1 rounded-md text-xs ${p.onizleme.sayfa === n ? "text-[#0B0F14] font-semibold" : "hover:bg-white/5"}`}
                  style={p.onizleme.sayfa === n ? { backgroundColor: r0 } : { color: TEXT_MUTED }}>
                  Sayfa {n}
                </button>
              ))}
              {p.onizleme.url && (
                <a href={p.onizleme.url} target="_blank" rel="noreferrer" title="Yeni sekmede aç" className="ml-1 p-1.5 rounded hover:bg-white/5" style={{ color: TEXT_MUTED }}><ExternalLink size={14} /></a>
              )}
            </div>
          </div>
          <div className="flex-1 min-h-0">
            {p.onizleme.hata ? (
              <p className="text-sm text-red-400 p-4">Önizleme oluşturulamadı: {p.onizleme.hata}</p>
            ) : p.onizleme.url ? (
              <iframe key={`${p.onizleme.url}-${p.onizleme.sayfa}`} src={`${p.onizleme.url}#page=${p.onizleme.sayfa}&toolbar=0&navpanes=0&view=FitH`}
                title="Proforma önizleme" className="w-full h-full rounded-lg bg-white" />
            ) : (
              <div className="h-full flex items-center justify-center"><Loader2 size={24} className="animate-spin" style={{ color: r0 }} /></div>
            )}
          </div>
        </aside>
      </main>

      {/* Kayitli / Silinen proformalar: sahnenin ustunde; ust cubuk (dugmeler, Ana Panel) gorunur kalir */}
      {p.liste && (
        <div className="absolute inset-x-0 top-[72px] bottom-0 z-30 overflow-y-auto overscroll-contain px-3 md:px-5 pt-1 pb-6"
          style={{ backgroundColor: "rgba(8,11,16,0.94)" }} data-testid="evren-liste" role="dialog" aria-label={p.listeTuru === "silinen" ? "Silinen proformalar" : "Kayıtlı proformalar"}>
          <div className="mx-auto max-w-6xl">{p.liste}</div>
        </div>
      )}

      {/* ------------------------------------------------------------------ ALT CUBUK --- */}
      <footer className="relative z-20 shrink-0 border-t px-3 md:px-5 py-2.5 flex flex-wrap items-center gap-x-3 gap-y-2"
        style={{ ...CAM, backgroundColor: "rgba(10,14,20,0.82)", borderColor: "rgba(255,255,255,0.08)" }} data-testid="evren-alt-cubuk">
        <button type="button" onClick={() => git(asama - 1)} disabled={asama === 0 || !!gecis} aria-label="Önceki aşama" data-asama-geri
          className="h-10 w-10 shrink-0 rounded-xl border flex items-center justify-center hover:bg-white/[0.06] transition-colors disabled:opacity-30" style={{ borderColor: ust }}>
          <ArrowLeft size={17} />
        </button>
        {asama < SON_ASAMA ? (
          <button type="button" onClick={() => git(asama + 1)} disabled={!!gecis} data-asama-ileri
            className="h-10 px-4 rounded-xl font-semibold text-[13.5px] inline-flex items-center gap-2 transition-transform active:scale-[0.98]"
            style={{ backgroundColor: r0, color: "#0B0F14", boxShadow: `0 8px 24px -8px ${r0}` }}>
            {ASAMALAR[asama + 1].baslik} <ArrowRight size={16} />
          </button>
        ) : null}
        <p className={`min-w-0 flex-1 basis-[200px] text-xs flex items-center gap-1.5 ${p.durum.hazir ? "text-emerald-400" : "text-amber-400"}`} data-testid="evren-durum">
          {p.durum.hazir ? <CheckCircle2 size={14} className="shrink-0" /> : <AlertCircle size={14} className="shrink-0" />}
          <span className="truncate" title={durumMetni}>{durumMetni}</span>
        </p>
        {/* 17.12.2026 Kullanici: "kaydet ve kaydet ve pdf indir kismi proformanin son asamasinda gozukmeli" */}
        {asama === SON_ASAMA && (
          <div key="eylem" className="pfe-eylem-gel flex flex-wrap items-center gap-2 ml-auto" data-testid="evren-eylemler">{p.eylemler}</div>
        )}
      </footer>

      {/* Logo portali (asama gecisi) */}
      {gecis && (
        <div className="pfe-portal" aria-hidden>
          <span className={`pfe-halka ${gecis.faz === "giris" ? "pfe-halka-ac" : "pfe-halka-topla"}`} />
          {gecis.faz === "giris" && <span className="pfe-halka pfe-halka-ac pfe-halka-2" />}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/images/logo.png" alt="" className={`pfe-portal-logo ${gecis.faz === "cikis" ? (gecis.yon > 0 ? "pfe-logo-gel" : "pfe-logo-gel-geri") : (gecis.yon > 0 ? "pfe-logo-gec" : "pfe-logo-gec-geri")}`} />
        </div>
      )}
      <p className="sr-only" aria-live="polite">{`${asama + 1}. aşama: ${a.baslik}`}</p>
    </div>
  );
}

/** Kilavuz kapagindaki logo-gezegenin kucugu: yorungede asama renklerinde uc gezegen doner. */
function LogoYorunge() {
  const boyut = 34;
  return (
    <div className="relative shrink-0" style={{ width: 52, height: 52 }} aria-hidden>
      <div className="absolute inset-0 rounded-full border border-dashed" style={{ borderColor: "rgba(255,255,255,0.14)" }} />
      <div className="absolute inset-[14%] rounded-full" style={{ background: "radial-gradient(circle, color-mix(in srgb, var(--pfe-a) 40%, transparent), transparent 70%)" }} />
      <div className="pfe-yorunge absolute inset-0">
        {ASAMALAR.map((x, i) => {
          const aci = (i / ASAMALAR.length) * Math.PI * 2 - Math.PI / 2;
          return (
            <span key={x.id} className="absolute rounded-full" style={{
              left: `${50 + Math.cos(aci) * 50}%`, top: `${50 + Math.sin(aci) * 50}%`, width: 6, height: 6,
              transform: "translate(-50%,-50%)", backgroundColor: x.renk[0], boxShadow: `0 0 8px ${x.renk[0]}`,
            }} />
          );
        })}
      </div>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/images/logo.png" alt="" className="pfe-suzul absolute left-1/2 top-1/2 object-contain"
        style={{ width: boyut, height: boyut, marginLeft: -boyut / 2, marginTop: -boyut / 2, filter: "drop-shadow(0 8px 18px rgba(0,0,0,.55))" }} />
    </div>
  );
}

/* ---------------- Stiller (kilavuz ile ayni hareketler; pfe- onekli, yalniz bu ekranda gecerli) ---------------- */
const STIL = `
@property --pfe-a { syntax: '<color>'; inherits: true; initial-value: #10B981; }
@property --pfe-b { syntax: '<color>'; inherits: true; initial-value: #5EEAD4; }
.pfe-kok { transition: --pfe-a 1.2s ease, --pfe-b 1.2s ease; }
.pfe-nebula {
  background:
    radial-gradient(55% 45% at 82% 18%, color-mix(in srgb, var(--pfe-a) 26%, transparent), transparent 72%),
    radial-gradient(50% 55% at 8% 92%, color-mix(in srgb, var(--pfe-b) 28%, transparent), transparent 70%),
    radial-gradient(80% 60% at 50% 50%, rgba(6,9,14,0.30), rgba(6,9,14,0.72));
}
.pfe-gizli > header, .pfe-gizli > main, .pfe-gizli > footer { opacity: 0; }
.pfe-acilis > header { animation: pfe-yukari .7s cubic-bezier(.2,.8,.3,1) both; }
.pfe-acilis > footer { animation: pfe-asagi .7s cubic-bezier(.2,.8,.3,1) .15s both; }
.pfe-acilis .pfe-acilis-sahne { animation: pfe-portal-ac ${ACILIS_MS}ms cubic-bezier(.16,.84,.3,1) both; }
.pfe-acilis .pfe-acilis-onizleme { animation: pfe-portal-ac ${ACILIS_MS}ms cubic-bezier(.16,.84,.3,1) .12s both; }
@keyframes pfe-portal-ac {
  from { transform: scale(.86); opacity: 0; clip-path: circle(0% at 50% 45%); }
  50%  { opacity: 1; }
  to   { transform: scale(1); opacity: 1; clip-path: circle(150% at 50% 45%); }
}
@keyframes pfe-asagi { from { opacity: 0; transform: translateY(14px); } to { opacity: 1; transform: none; } }

.pfe-sahne { transform-origin: 50% 40%; }
.pfe-cikis-ileri { animation: pfe-cikis-ileri ${CIKIS_MS}ms cubic-bezier(.55,0,.85,.35) both; }
.pfe-cikis-geri  { animation: pfe-cikis-geri  ${CIKIS_MS}ms cubic-bezier(.55,0,.85,.35) both; }
.pfe-giris-ileri { animation: pfe-giris-ileri ${GIRIS_MS}ms cubic-bezier(.16,.84,.3,1) both; }
.pfe-giris-geri  { animation: pfe-giris-geri  ${GIRIS_MS}ms cubic-bezier(.16,.84,.3,1) both; }
@keyframes pfe-cikis-ileri { to { transform: scale(1.45); opacity: 0; } }
@keyframes pfe-cikis-geri  { to { transform: scale(.65); opacity: 0; } }
@keyframes pfe-giris-ileri {
  from { transform: scale(.8); opacity: 0; clip-path: circle(0% at 50% 40%); }
  55%  { opacity: 1; }
  to   { transform: scale(1); opacity: 1; clip-path: circle(150% at 50% 40%); }
}
@keyframes pfe-giris-geri { from { transform: scale(1.35); opacity: 0; } to { transform: scale(1); opacity: 1; } }

.pfe-portal { position: fixed; inset: 0; z-index: 45; display: flex; align-items: center; justify-content: center; pointer-events: none; }
.pfe-portal-logo { position: absolute; width: 140px; height: 140px; object-fit: contain; filter: drop-shadow(0 0 40px var(--pfe-a)); }
.pfe-logo-gel      { animation: pfe-logo-gel ${CIKIS_MS}ms cubic-bezier(.25,.75,.3,1) both; }
.pfe-logo-gel-geri { animation: pfe-logo-gel-geri ${CIKIS_MS}ms cubic-bezier(.25,.75,.3,1) both; }
.pfe-logo-gec      { animation: pfe-logo-gec ${GIRIS_MS}ms cubic-bezier(.6,0,.9,.45) both; }
.pfe-logo-gec-geri { animation: pfe-logo-gec-geri ${GIRIS_MS}ms cubic-bezier(.4,0,.6,1) both; }
@keyframes pfe-logo-gel      { from { transform: scale(.12) rotate(-30deg); opacity: 0; } to { transform: scale(1) rotate(0); opacity: 1; } }
@keyframes pfe-logo-gel-geri { from { transform: scale(6); opacity: 0; } to { transform: scale(1); opacity: 1; } }
@keyframes pfe-logo-gec      { from { transform: scale(1); opacity: 1; } 35% { opacity: 1; } to { transform: scale(18); opacity: 0; } }
@keyframes pfe-logo-gec-geri { from { transform: scale(1) rotate(0); opacity: 1; } to { transform: scale(.05) rotate(40deg); opacity: 0; } }
.pfe-halka { position: absolute; width: 170px; height: 170px; border-radius: 9999px; border: 2px solid var(--pfe-a);
  box-shadow: 0 0 40px var(--pfe-a), inset 0 0 30px color-mix(in srgb, var(--pfe-a) 40%, transparent); }
.pfe-halka-topla { animation: pfe-halka-topla ${CIKIS_MS}ms ease-out both; }
.pfe-halka-ac    { animation: pfe-halka-ac ${GIRIS_MS}ms cubic-bezier(.2,.7,.3,1) both; }
.pfe-halka-2     { animation-delay: 120ms; border-color: var(--pfe-b); box-shadow: 0 0 40px var(--pfe-b); }
@keyframes pfe-halka-topla { from { transform: scale(3); opacity: 0; } to { transform: scale(1); opacity: .9; } }
@keyframes pfe-halka-ac    { from { transform: scale(1); opacity: .95; } to { transform: scale(14); opacity: 0; } }

.pfe-yukari { animation: pfe-yukari .7s cubic-bezier(.2,.8,.3,1) both; }
.pfe-g1 { animation-delay: .08s; } .pfe-g2 { animation-delay: .16s; }
@keyframes pfe-yukari { from { opacity: 0; transform: translateY(14px); } to { opacity: 1; transform: none; } }
.pfe-nabiz::after { content: ''; position: absolute; inset: -5px; border-radius: 9999px; border: 2px solid var(--pfe-renk); animation: pfe-nabiz 1.6s ease-out infinite; }
@keyframes pfe-nabiz { from { transform: scale(.8); opacity: .9; } to { transform: scale(1.7); opacity: 0; } }
.pfe-eylem-gel { animation: pfe-eylem-gel .55s cubic-bezier(.2,.8,.3,1) both; }
@keyframes pfe-eylem-gel { from { opacity: 0; transform: translateY(18px); } to { opacity: 1; transform: none; } }
.pfe-yorunge { animation: pfe-don 40s linear infinite; }
@keyframes pfe-don { to { transform: rotate(360deg); } }
.pfe-suzul { animation: pfe-suzul 6s ease-in-out infinite; }
@keyframes pfe-suzul { 0%,100% { transform: translateY(-2px); } 50% { transform: translateY(3px); } }

@media (prefers-reduced-motion: reduce) {
  .pfe-kok { transition: none; }
  .pfe-yukari, .pfe-eylem-gel, .pfe-nabiz::after, .pfe-yorunge, .pfe-suzul, .pfe-acilis > header, .pfe-acilis > footer,
  .pfe-acilis .pfe-acilis-sahne, .pfe-acilis .pfe-acilis-onizleme { animation: none; }
}
`;
