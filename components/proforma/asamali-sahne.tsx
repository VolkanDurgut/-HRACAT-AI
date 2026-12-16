"use client";

/**
 * PROFORMA - ASAMALI SAHNE (16.12.2026). Kullanim Kilavuzu'nun (components/kilavuz/sunum.tsx) gorsel dili:
 * yildiz alani (YildizAlani, ayni bilesen), evren rengine gore bulutsu, logo + yorungede asama gezegenleri,
 * asamalar arasi logo portali (sahne buyuyup kaybolur, yeni asama logonun icinden dairesel acilir).
 *
 * YALNIZ SUNUM: formun alanlari, hesaplar, kaydetme ve PDF sayfada (app/proformalar/page.tsx) aynen kalir; bu bilesen
 * hangi bolumun gosterilecegini ve gecis animasyonunu yonetir. Asama verisi: lib/proforma/asamalar.ts.
 * "Hareketi azalt" acikken portal / yildiz hareketi yok, sade gecis.
 */
import React, { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Check } from "lucide-react";
import { YildizAlani } from "@/components/kilavuz/yildiz-alani";
import { ASAMALAR, SON_ASAMA } from "@/lib/proforma/asamalar";
import type { Eksik } from "@/lib/proforma/belge";
import { TEXT_MUTED } from "@/lib/theme";

const CIKIS_MS = 520;
const GIRIS_MS = 760;
type Gecis = { faz: "cikis" | "giris"; yon: 1 | -1 } | null;
const iki = (n: number) => String(n).padStart(2, "0");

export function AsamaliSahne({ asama, asamaDegis, bolum, onizleme, altCubuk, eksikler }: {
  asama: number;
  asamaDegis: (n: number) => void;
  /** Etkin asamanin icerigi (sayfadaki bolum) */
  bolum: React.ReactNode;
  /** Canli PDF onizlemesi (her asamada yanda) */
  onizleme: React.ReactNode;
  /** Kaydet / PDF indir cubugu (son asamada) */
  altCubuk: React.ReactNode;
  /** Asama basina eksikler (asamaEksikleri) */
  eksikler: Eksik[][];
}) {
  const [gecis, setGecis] = useState<Gecis>(null);
  const [azalt, setAzalt] = useState(false);
  const warpRef = useRef(0);
  const zamanlayicilar = useRef<ReturnType<typeof setTimeout>[]>([]);
  const kokRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try { setAzalt(window.matchMedia("(prefers-reduced-motion: reduce)").matches); } catch { /* eski tarayici */ }
    const z = zamanlayicilar.current;
    return () => { z.forEach(clearTimeout); };
  }, []);

  const basaKaydir = () => {
    const el = kokRef.current;
    if (el && el.getBoundingClientRect().top < 0) el.scrollIntoView({ behavior: azalt ? "auto" : "smooth", block: "start" });
  };

  const git = useCallback((hedef: number) => {
    if (gecis || hedef === asama || hedef < 0 || hedef > SON_ASAMA) return;
    const yon: 1 | -1 = hedef > asama ? 1 : -1;
    if (azalt) { asamaDegis(hedef); basaKaydir(); return; }
    setGecis({ faz: "cikis", yon });
    warpRef.current = 1;
    zamanlayicilar.current.push(setTimeout(() => {
      asamaDegis(hedef);
      basaKaydir();
      setGecis({ faz: "giris", yon });
      warpRef.current = 0.35;
      zamanlayicilar.current.push(setTimeout(() => { setGecis(null); warpRef.current = 0; }, GIRIS_MS));
    }, CIKIS_MS));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gecis, asama, azalt, asamaDegis]);

  const a = ASAMALAR[asama];
  const [r0, r1] = a.renk;
  const buEksik = eksikler[asama] || [];
  const sahneSinifi = gecis
    ? gecis.faz === "cikis" ? (gecis.yon > 0 ? "pfa-cikis-ileri" : "pfa-cikis-geri") : (gecis.yon > 0 ? "pfa-giris-ileri" : "pfa-giris-geri")
    : "";

  return (
    <div ref={kokRef} className="pfa-kok relative isolate rounded-2xl border text-white scroll-mt-4" data-testid="proforma-asamali"
      style={{ borderColor: "rgba(255,255,255,0.08)", ["--pfa-a" as string]: r0, ["--pfa-b" as string]: r1 }}>
      {/* Sabit stil metni (kullanici verisi yok); dangerouslySetInnerHTML sunucu / istemci metin farkini onler */}
      <style dangerouslySetInnerHTML={{ __html: STIL }} />
      {/* Arka plan katmani kendi icinde kirpilir: musteri listesi gibi acilir menuler sahne disina tasabilir */}
      <div className="absolute inset-0 -z-10 overflow-hidden rounded-2xl pointer-events-none" aria-hidden>
        <div className="pfa-nebula absolute inset-0" />
        <YildizAlani renk={r0} warpRef={warpRef} />
      </div>

      {/* Ust: logo + yorunge, asama basligi, gezegen gezgini */}
      <header className="relative z-10 flex flex-wrap items-center gap-x-5 gap-y-3 px-4 md:px-6 pt-5 pb-3">
        <LogoYorunge />
        <div key={`b-${asama}`} className="min-w-0 flex-1 basis-[260px]">
          <p className="pfa-yukari text-[11px] font-semibold tracking-[0.2em] uppercase flex items-center gap-2" style={{ color: r0 }}>
            <span className="inline-block w-1.5 h-1.5 rounded-full" style={{ backgroundColor: r0, boxShadow: `0 0 10px ${r0}` }} />
            Evren {iki(asama + 1)} / {iki(ASAMALAR.length)} · {a.evren}
          </p>
          <h2 className="pfa-yukari pfa-g1 mt-1 text-2xl md:text-[28px] font-bold leading-tight" data-asama-baslik>{a.baslik}</h2>
          <p className="pfa-yukari pfa-g2 mt-1.5 text-[13px] leading-relaxed italic border-l-2 pl-3 max-w-2xl" style={{ borderColor: r1, color: "#AEB8C7" }}>{a.hikaye}</p>
        </div>
        <nav className="flex items-start" aria-label="Proforma aşamaları">
          {ASAMALAR.map((x, i) => {
            const aktif = i === asama;
            const tamam = (eksikler[i] || []).length === 0;
            return (
              <React.Fragment key={x.id}>
                {i > 0 && (
                  <span className="mt-[19px] h-[2px] w-8 md:w-12 rounded-full" aria-hidden
                    style={{ background: `linear-gradient(90deg, ${ASAMALAR[i - 1].renk[0]}${i <= asama ? "" : "55"}, ${x.renk[0]}${i <= asama ? "" : "55"})` }} />
                )}
                <button type="button" onClick={() => git(i)} disabled={!!gecis} aria-current={aktif ? "step" : undefined} data-gezegen={x.id}
                  title={`${iki(i + 1)} · ${x.baslik}${tamam ? " · tamam" : ` · ${(eksikler[i] || []).length} eksik`}`}
                  className="group flex flex-col items-center gap-1.5 w-[74px] md:w-[86px]">
                  <span className={`relative flex items-center justify-center w-10 h-10 rounded-full text-[13px] font-bold transition-transform ${aktif ? "scale-110 pfa-nabiz" : "group-hover:scale-105"}`}
                    style={{
                      ["--pfa-renk" as string]: x.renk[0],
                      background: aktif ? `radial-gradient(circle at 35% 30%, #fff8, ${x.renk[0]} 45%, ${x.renk[1]})` : tamam ? `${x.renk[0]}33` : "rgba(255,255,255,0.06)",
                      color: aktif ? "#0B0F14" : tamam ? x.renk[0] : TEXT_MUTED,
                      boxShadow: aktif ? `0 0 26px ${x.renk[0]}` : tamam ? `inset 0 0 0 1px ${x.renk[0]}66` : "inset 0 0 0 1px rgba(255,255,255,0.10)",
                    }}>
                    {tamam && !aktif ? <Check size={16} strokeWidth={3} /> : i + 1}
                  </span>
                  <span className={`text-[11px] font-semibold text-center leading-tight ${aktif ? "text-white" : ""}`} style={aktif ? undefined : { color: "#94A0B2" }}>{x.baslik}</span>
                </button>
              </React.Fragment>
            );
          })}
        </nav>
      </header>

      {/* Sahne: asama paneli + canli onizleme */}
      <div className="relative z-10 grid gap-5 px-4 md:px-6 pb-5 xl:grid-cols-[minmax(0,1fr)_460px]">
        <div className="min-w-0 space-y-4">
          <section key={asama} className={`pfa-sahne rounded-2xl border p-4 md:p-5 ${sahneSinifi}`} data-asama={a.id}
            style={{ backgroundColor: "rgba(12,16,23,0.72)", borderColor: `${r0}40`, backdropFilter: "blur(14px)", WebkitBackdropFilter: "blur(14px)", boxShadow: `0 0 40px -18px ${r0}` }}>
            <div className="pfa-yukari pfa-g2">{bolum}</div>

            {buEksik.length > 0 && (
              <ul className="mt-4 space-y-1 text-xs" data-asama-eksik>
                {buEksik.map((e) => (
                  <li key={e.mesaj} className="flex items-start gap-2" style={{ color: "#FCD34D" }}>
                    <span className="mt-1 w-1.5 h-1.5 shrink-0 rounded-full" style={{ backgroundColor: "#F59E0B" }} /> {e.mesaj}
                  </li>
                ))}
              </ul>
            )}

            <div className="mt-5 flex items-center gap-2">
              <button type="button" onClick={() => git(asama - 1)} disabled={asama === 0 || !!gecis} aria-label="Önceki aşama"
                className="h-11 w-11 shrink-0 rounded-xl border flex items-center justify-center hover:bg-white/[0.06] transition-colors disabled:opacity-30" style={{ borderColor: "rgba(255,255,255,0.12)" }}>
                <ArrowLeft size={17} />
              </button>
              {asama < SON_ASAMA ? (
                <button type="button" onClick={() => git(asama + 1)} disabled={!!gecis} data-asama-ileri
                  className="h-11 flex-1 rounded-xl font-semibold text-[14px] flex items-center justify-center gap-2 transition-transform active:scale-[0.98]"
                  style={{ backgroundColor: r0, color: "#0B0F14", boxShadow: `0 8px 24px -8px ${r0}` }}>
                  {ASAMALAR[asama + 1].baslik} evrenine geç <ArrowRight size={16} />
                </button>
              ) : (
                <span className="flex-1 text-[12px]" style={{ color: TEXT_MUTED }}>Son aşama · aşağıdan kaydedin ve PDF&apos;i indirin.</span>
              )}
            </div>
          </section>
          {asama === SON_ASAMA && <div className="pfa-yukari pfa-g3">{altCubuk}</div>}
        </div>
        <div className="min-w-0">{onizleme}</div>
      </div>

      {/* Logo portali (asama gecisi) */}
      {gecis && (
        <div className="pfa-portal" aria-hidden>
          <span className={`pfa-halka ${gecis.faz === "giris" ? "pfa-halka-ac" : "pfa-halka-topla"}`} />
          {gecis.faz === "giris" && <span className="pfa-halka pfa-halka-ac pfa-halka-2" />}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/images/logo.png" alt="" className={`pfa-portal-logo ${gecis.faz === "cikis" ? (gecis.yon > 0 ? "pfa-logo-gel" : "pfa-logo-gel-geri") : (gecis.yon > 0 ? "pfa-logo-gec" : "pfa-logo-gec-geri")}`} />
        </div>
      )}
      <p className="sr-only" aria-live="polite">{`${asama + 1}. aşama: ${a.baslik}`}</p>
    </div>
  );
}

/** Kilavuz kapagindaki logo-gezegenin kucugu: yorungede asama renklerinde uc gezegen doner. */
function LogoYorunge() {
  const boyut = 64;
  return (
    <div className="relative shrink-0" style={{ width: boyut * 1.75, height: boyut * 1.75 }} aria-hidden>
      <div className="absolute inset-[4%] rounded-full border border-dashed" style={{ borderColor: "rgba(255,255,255,0.12)" }} />
      <div className="absolute inset-[18%] rounded-full" style={{ background: "radial-gradient(circle, color-mix(in srgb, var(--pfa-a) 38%, transparent), transparent 70%)" }} />
      <div className="pfa-yorunge absolute inset-0">
        {ASAMALAR.map((x, i) => {
          const aci = (i / ASAMALAR.length) * Math.PI * 2 - Math.PI / 2;
          return (
            <span key={x.id} className="absolute rounded-full" style={{
              left: `${50 + Math.cos(aci) * 46}%`, top: `${50 + Math.sin(aci) * 46}%`, width: i === 0 ? 9 : 7, height: i === 0 ? 9 : 7,
              transform: "translate(-50%,-50%)", backgroundColor: x.renk[0], boxShadow: `0 0 10px ${x.renk[0]}`,
            }} />
          );
        })}
      </div>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/images/logo.png" alt="" className="pfa-suzul absolute left-1/2 top-1/2 object-contain"
        style={{ width: boyut, height: boyut, marginLeft: -boyut / 2, marginTop: -boyut / 2, filter: "drop-shadow(0 12px 28px rgba(0,0,0,.55))" }} />
    </div>
  );
}

/* ---------------- Stiller (kilavuz ile ayni hareketler; pfa- onekli, yalniz bu sahnede gecerli) ---------------- */
const STIL = `
@property --pfa-a { syntax: '<color>'; inherits: true; initial-value: #10B981; }
@property --pfa-b { syntax: '<color>'; inherits: true; initial-value: #5EEAD4; }
.pfa-kok { background-color: #080B11; transition: --pfa-a 1.2s ease, --pfa-b 1.2s ease; }
.pfa-nebula {
  background:
    radial-gradient(55% 45% at 82% 18%, color-mix(in srgb, var(--pfa-a) 24%, transparent), transparent 72%),
    radial-gradient(50% 55% at 8% 92%, color-mix(in srgb, var(--pfa-b) 26%, transparent), transparent 70%),
    radial-gradient(80% 60% at 50% 50%, rgba(6,9,14,0.30), rgba(6,9,14,0.70));
}
.pfa-sahne { transform-origin: 50% 40%; will-change: transform, opacity; }
.pfa-cikis-ileri { animation: pfa-cikis-ileri ${CIKIS_MS}ms cubic-bezier(.55,0,.85,.35) both; }
.pfa-cikis-geri  { animation: pfa-cikis-geri  ${CIKIS_MS}ms cubic-bezier(.55,0,.85,.35) both; }
.pfa-giris-ileri { animation: pfa-giris-ileri ${GIRIS_MS}ms cubic-bezier(.16,.84,.3,1) both; }
.pfa-giris-geri  { animation: pfa-giris-geri  ${GIRIS_MS}ms cubic-bezier(.16,.84,.3,1) both; }
@keyframes pfa-cikis-ileri { to { transform: scale(1.6); opacity: 0; } }
@keyframes pfa-cikis-geri  { to { transform: scale(.6);  opacity: 0; } }
@keyframes pfa-giris-ileri {
  from { transform: scale(.78); opacity: 0; clip-path: circle(0% at 50% 40%); }
  55%  { opacity: 1; }
  to   { transform: scale(1); opacity: 1; clip-path: circle(150% at 50% 40%); }
}
@keyframes pfa-giris-geri { from { transform: scale(1.4); opacity: 0; } to { transform: scale(1); opacity: 1; } }

.pfa-portal { position: fixed; inset: 0; z-index: 80; display: flex; align-items: center; justify-content: center; pointer-events: none; }
.pfa-portal-logo { position: absolute; width: 140px; height: 140px; object-fit: contain; filter: drop-shadow(0 0 40px var(--pfa-a)); }
.pfa-logo-gel      { animation: pfa-logo-gel ${CIKIS_MS}ms cubic-bezier(.25,.75,.3,1) both; }
.pfa-logo-gel-geri { animation: pfa-logo-gel-geri ${CIKIS_MS}ms cubic-bezier(.25,.75,.3,1) both; }
.pfa-logo-gec      { animation: pfa-logo-gec ${GIRIS_MS}ms cubic-bezier(.6,0,.9,.45) both; }
.pfa-logo-gec-geri { animation: pfa-logo-gec-geri ${GIRIS_MS}ms cubic-bezier(.4,0,.6,1) both; }
@keyframes pfa-logo-gel      { from { transform: scale(.12) rotate(-30deg); opacity: 0; } to { transform: scale(1) rotate(0); opacity: 1; } }
@keyframes pfa-logo-gel-geri { from { transform: scale(6); opacity: 0; } to { transform: scale(1); opacity: 1; } }
@keyframes pfa-logo-gec      { from { transform: scale(1); opacity: 1; } 35% { opacity: 1; } to { transform: scale(18); opacity: 0; } }
@keyframes pfa-logo-gec-geri { from { transform: scale(1) rotate(0); opacity: 1; } to { transform: scale(.05) rotate(40deg); opacity: 0; } }
.pfa-halka { position: absolute; width: 170px; height: 170px; border-radius: 9999px; border: 2px solid var(--pfa-a);
  box-shadow: 0 0 40px var(--pfa-a), inset 0 0 30px color-mix(in srgb, var(--pfa-a) 40%, transparent); }
.pfa-halka-topla { animation: pfa-halka-topla ${CIKIS_MS}ms ease-out both; }
.pfa-halka-ac    { animation: pfa-halka-ac ${GIRIS_MS}ms cubic-bezier(.2,.7,.3,1) both; }
.pfa-halka-2     { animation-delay: 120ms; border-color: var(--pfa-b); box-shadow: 0 0 40px var(--pfa-b); }
@keyframes pfa-halka-topla { from { transform: scale(3); opacity: 0; } to { transform: scale(1); opacity: .9; } }
@keyframes pfa-halka-ac    { from { transform: scale(1); opacity: .95; } to { transform: scale(14); opacity: 0; } }

.pfa-yukari { animation: pfa-yukari .7s cubic-bezier(.2,.8,.3,1) both; }
.pfa-g1 { animation-delay: .08s; } .pfa-g2 { animation-delay: .16s; } .pfa-g3 { animation-delay: .24s; }
@keyframes pfa-yukari { from { opacity: 0; transform: translateY(14px); } to { opacity: 1; transform: none; } }
.pfa-nabiz::after { content: ''; position: absolute; inset: -5px; border-radius: 9999px; border: 2px solid var(--pfa-renk); animation: pfa-nabiz 1.6s ease-out infinite; }
@keyframes pfa-nabiz { from { transform: scale(.8); opacity: .9; } to { transform: scale(1.7); opacity: 0; } }
.pfa-yorunge { animation: pfa-don 40s linear infinite; }
@keyframes pfa-don { to { transform: rotate(360deg); } }
.pfa-suzul { animation: pfa-suzul 6s ease-in-out infinite; }
@keyframes pfa-suzul { 0%,100% { transform: translateY(-3px); } 50% { transform: translateY(4px); } }

@media (prefers-reduced-motion: reduce) {
  .pfa-kok { transition: none; }
  .pfa-yukari, .pfa-nabiz::after, .pfa-yorunge, .pfa-suzul { animation: none; }
}
`;
