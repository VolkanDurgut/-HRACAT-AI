"use client";

/**
 * Analiz > Sevkiyat Haritasi (26.10.2026, kullanicinin ornek panelindeki harita fikri).
 * Turkiye cikis limani -> varis limani DENIZ YOLU rotalari (lib/deniz-rotasi.ts: bogazlar /
 * kanallar uzerinden en kisa yol, yaklasik; aga bagli olmayan liman icin temsili egri), varis limaninda konteynere gore
 * buyuyen daire, uzerine gelince / odaklaninca ayrinti karti. Harita SVG'si onceden
 * uretilmis yol verisidir (lib/dunya-haritasi.ts), yeni paket yok. Hesap YAPMAZ.
 * 16.11.2026 (kullanici: "su an sevkiyati olan limanlar yesil olarak belirtilmeli"): YESIL = su an sevkiyati olan
 * liman (yolda / yuklemede; lib/sevkiyat-aktif.ts), GRI = sevkiyati tamamlanmis liman; rotalar da ayni renkte.
 * 17.11.2026: yukleme planindaki dosyasi acilmamis booking'ler de (app/analiz haritaLimanlari); aktif sayilar "sevkiyat".
 * 16.12.2026 (kullanici: "Bati Afrika bolgesinde (Freetown, Tema, Bata) etiketler ve noktalar birbirinin uzerine binmis.
 * Haritaya yakinlastirma (zoom/pan) ozelligi eklenmeli"): YAKINLASTIRMA / KAYDIRMA. +/- / sifirla dugmeleri, cift tik
 * (o noktaya 2x), Ctrl/Cmd + tekerlek (duz tekerlek sayfayi kaydirir; ipucu gosterilir), surukleyerek kaydirma.
 * Gorunum harita kirpmasinin bir alt penceresidir (viewBox + piksel izdusumu ayni pencereden): yakinlastikca noktalar
 * acilir, etiket yerlestirme yeniden hesaplanir ve cakisma yuzunden gizlenen etiketler gorunur. Veri / hesap degismez.
 */

import React, { useEffect, useMemo, useRef, useState } from "react";
import { KARA_YOLU, SINIR_YOLU } from "@/lib/dunya-haritasi";
import { haritaKirpmasi, hatYolu, izdusum, limanKonumu, type CikisMerkezi, type LimanKonumu } from "@/lib/liman-koordinat";
import { denizRotasi, rotaYolu } from "@/lib/deniz-rotasi";
import { ACCENT, CARD_BORDER, TEXT_MUTED } from "@/lib/theme";
import { Panel } from "@/components/analiz-paneli";
import type { LimanAktifligi } from "@/lib/sevkiyat-aktif";

/** ulke: liman listede yoksa ulkenin ana limanina yaklasik konum icin (05.11.2026). */
/** konteyner = dosyalar + yukleme plani; planKonteyner = yalniz yukleme planindaki (dosyasi acilmamis) booking'ler. */
export type HaritaLimani = { ad: string; konteyner: number; planKonteyner?: number; dosya: number; satirlar: string[]; ulke?: string | null; aktif?: LimanAktifligi | null };
export type HaritaHatti = { cikis: CikisMerkezi; liman: string; konteyner: number };

const MARKA_TURUNCU = "#F4A07C";
/** Sevkiyati tamamlanmis liman / rota (16.11.2026). */
const PASIF = "#64748B";
const tarihKisa = (t: string) => `${t.slice(8, 10)}.${t.slice(5, 7)}`;

/** Yakinlastirma penceresi: z = katsayi (1 = tum harita), fx / fy = sol-ust kose (kirpmaya gore 0-1). */
export type HaritaGorunumu = { z: number; fx: number; fy: number };
export const HARITA_EN_COK_YAKIN = 8;
const sinirla = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

/** (px, py) ekran noktasi (0-1, kutuya gore) sabit kalacak sekilde katsayiyi `carpan` kadar degistirir. */
export function yakinlastir(g: HaritaGorunumu, carpan: number, px = 0.5, py = 0.5): HaritaGorunumu {
  const z = sinirla(g.z * carpan, 1, HARITA_EN_COK_YAKIN);
  const ux = g.fx + px / g.z, uy = g.fy + py / g.z;
  return { z, fx: sinirla(ux - px / z, 0, 1 - 1 / z), fy: sinirla(uy - py / z, 0, 1 - 1 / z) };
}

/** Kutu oranina gore (dx, dy: 0-1) kaydirir; pencere haritanin disina tasmaz. */
export function kaydir(g: HaritaGorunumu, dx: number, dy: number): HaritaGorunumu {
  return { z: g.z, fx: sinirla(g.fx - dx / g.z, 0, 1 - 1 / g.z), fy: sinirla(g.fy - dy / g.z, 0, 1 - 1 / g.z) };
}

type Etiket = { ad: string; x: number; y: number; yon: "sag" | "sol" | "ust" | "alt" };

/** Etiketleri cakismayacak sekilde yerlestirir (buyukten kucuge); sigmayan etiket gizlenir. */
export function etiketYerlestir(noktalar: { ad: string; x: number; y: number; r: number; metin: string }[], w: number, h: number): Etiket[] {
  const kutular: { x0: number; y0: number; x1: number; y1: number }[] = noktalar.map((n) => ({ x0: n.x - n.r, y0: n.y - n.r, x1: n.x + n.r, y1: n.y + n.r }));
  const sonuc: Etiket[] = [];
  for (const n of noktalar) {
    const gen = n.metin.length * 6.4 + 10, yuk = 18;
    const adaylar: [Etiket["yon"], number, number][] = [
      ["sag", n.x + n.r + 4, n.y - yuk / 2],
      ["sol", n.x - n.r - 4 - gen, n.y - yuk / 2],
      ["ust", n.x - gen / 2, n.y - n.r - 4 - yuk],
      ["alt", n.x - gen / 2, n.y + n.r + 4],
    ];
    for (const [yon, x0, y0] of adaylar) {
      const k = { x0, y0, x1: x0 + gen, y1: y0 + yuk };
      if (k.x0 < 2 || k.y0 < 2 || k.x1 > w - 2 || k.y1 > h - 2) continue;
      if (kutular.some((b) => !(k.x1 < b.x0 || k.x0 > b.x1 || k.y1 < b.y0 || k.y0 > b.y1))) continue;
      kutular.push(k);
      sonuc.push({ ad: n.ad, x: x0, y: y0, yon });
      break;
    }
  }
  return sonuc;
}

/**
 * dosyaKonteyneri: ustteki "Toplam Konteyner" kartiyla AYNI sayi (16.12.2026, kullanici: "KPI kartinda 486, harita
 * basliginda 1.327 ... filtrelerin senkronize oldugundan emin olunmali"). Baslik once bu sayiyi, sonra yukleme planindan
 * (sistem oncesi / dosyasi acilmamis) gelen konteyneri AYRI yazar; varis limani taninmadigi icin haritaya giremeyen
 * dosya konteyneri de belirtilir.
 */
export function SevkiyatHaritasi({ limanlar, hatlar, dosyaKonteyneri, className = "" }: { limanlar: HaritaLimani[]; hatlar: HaritaHatti[]; dosyaKonteyneri?: number; className?: string }) {
  const kutuRef = useRef<HTMLDivElement>(null);
  const [boyut, setBoyut] = useState<{ w: number; h: number }>({ w: 0, h: 0 });
  const [secili, setSecili] = useState<string | null>(null);
  const [gorunum, setGorunum] = useState<HaritaGorunumu>({ z: 1, fx: 0, fy: 0 });
  const [tekerlekIpucu, setTekerlekIpucu] = useState(false);
  const surukle = useRef<{ x: number; y: number; id: number; oynadi: boolean } | null>(null);
  const [surukleniyor, setSurukleniyor] = useState(false);

  // Ctrl / Cmd + tekerlek: imlecin oldugu noktaya yakinlastir. Duz tekerlek sayfayi kaydirir (ipucu gosterilir).
  // React'in onWheel'i pasif oldugu icin preventDefault icin yerel dinleyici.
  useEffect(() => {
    const el = kutuRef.current;
    if (!el) return;
    let zamanlayici = 0;
    const tekerlek = (e: WheelEvent) => {
      if (!(e.ctrlKey || e.metaKey)) {
        setTekerlekIpucu(true);
        window.clearTimeout(zamanlayici);
        zamanlayici = window.setTimeout(() => setTekerlekIpucu(false), 1400);
        return;
      }
      e.preventDefault();
      const k = el.getBoundingClientRect();
      setGorunum((g) => yakinlastir(g, e.deltaY < 0 ? 1.25 : 0.8, (e.clientX - k.left) / k.width, (e.clientY - k.top) / k.height));
    };
    el.addEventListener("wheel", tekerlek, { passive: false });
    return () => { el.removeEventListener("wheel", tekerlek); window.clearTimeout(zamanlayici); };
  }, []);

  useEffect(() => {
    const el = kutuRef.current;
    if (!el) return;
    const olc = () => setBoyut({ w: el.clientWidth, h: el.clientHeight });
    olc();
    const ro = new ResizeObserver(olc);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Konum: listede birebir / ad icinde bilinen liman / ulkenin ana limani (yaklasik) - 05.11.2026
  const konumlar = useMemo(() => {
    const m = new Map<string, LimanKonumu>();
    limanlar.forEach((l) => { const k = limanKonumu(l.ad, l.ulke); if (k) m.set(l.ad, k); });
    return m;
  }, [limanlar]);
  const cizilenler = useMemo(
    () => limanlar
      .map((l) => { const kn = konumlar.get(l.ad); return { ...l, k: kn?.k ?? null, yaklasik: !!kn?.yaklasik, vekil: kn?.yaklasik ? kn.anahtar : null }; })
      .filter((l): l is HaritaLimani & { k: [number, number]; yaklasik: boolean; vekil: string | null } => l.k !== null && l.konteyner >= 0)
      // Aktif (su an sevkiyati olan) limanlar once: etiket onceligi; cizimde pasifler alta (asagida ters sira)
      .sort((a, b) => Number(!!b.aktif) - Number(!!a.aktif) || b.konteyner - a.konteyner),
    [limanlar, konumlar]
  );
  const aktifLimanlar = useMemo(() => new Set(limanlar.filter((l) => l.aktif).map((l) => l.ad)), [limanlar]);
  const haritadaYok = limanlar.filter((l) => !konumlar.has(l.ad)).map((l) => l.ad);
  const yaklasikVar = cizilenler.some((l) => l.yaklasik);
  const cikislar = useMemo(() => {
    const m = new Map<string, CikisMerkezi>();
    hatlar.forEach((h) => m.set(h.cikis.ad, h.cikis));
    return Array.from(m.values());
  }, [hatlar]);

  // Her hat icin deniz rotasi (yoksa temsili egri); liman basina en kisa rota ipucunda gosterilir.
  const rotalar = useMemo(() => hatlar.map((h) => {
    const kn = konumlar.get(h.liman);
    if (!kn) return null;
    const k = kn.k;
    const r = denizRotasi(h.cikis.ad, [h.cikis.enlem, h.cikis.boylam], kn.anahtar, k);
    return r
      ? { hat: h, d: rotaYolu(r.noktalar), nm: r.nm, gecisler: r.gecisler, noktalar: r.noktalar, temsili: false }
      : { hat: h, d: hatYolu(izdusum(h.cikis.enlem, h.cikis.boylam), izdusum(k[0], k[1])), nm: null, gecisler: [] as string[], noktalar: [] as [number, number][], temsili: true };
  }).filter((x): x is NonNullable<typeof x> => x !== null), [hatlar, konumlar]);
  const limanRotasi = useMemo(() => {
    const m = new Map<string, (typeof rotalar)[number]>();
    rotalar.forEach((r) => { const o = m.get(r.hat.liman); if (!o || r.hat.konteyner > o.hat.konteyner) m.set(r.hat.liman, r); });
    return m;
  }, [rotalar]);
  const temsiliVar = rotalar.some((r) => r.temsili);

  const kirpma = useMemo(() => {
    const noktalar = [
      ...cizilenler.map((l) => izdusum(l.k[0], l.k[1])),
      ...cikislar.map((c) => izdusum(c.enlem, c.boylam)),
      // rotanin uzandigi yerler de gorunsun (Atlantik, Umit Burnu…)
      ...rotalar.flatMap((r) => r.noktalar.map(([e, b]) => izdusum(e, b))),
    ];
    return haritaKirpmasi(noktalar, boyut.w > 0 && boyut.h > 0 ? boyut.w / boyut.h : 2.2);
  }, [cizilenler, cikislar, rotalar, boyut]);
  // Veri / filtre degisince (kirpma degisir) tum haritaya don
  useEffect(() => { setGorunum({ z: 1, fx: 0, fy: 0 }); }, [kirpma.x, kirpma.y, kirpma.g, kirpma.y2]);
  // Ekrandaki pencere: kirpmanin yakinlastirilmis alt penceresi (SVG viewBox ve piksel izdusumu AYNI pencere)
  const pencere = { x: kirpma.x + gorunum.fx * kirpma.g, y: kirpma.y + gorunum.fy * kirpma.y2, g: kirpma.g / gorunum.z, y2: kirpma.y2 / gorunum.z };
  const yakin = gorunum.z > 1.001;

  const pikselde = (enlem: number, boylam: number) => {
    const [x, y] = izdusum(enlem, boylam);
    return { x: ((x - pencere.x) / pencere.g) * boyut.w, y: ((y - pencere.y) / pencere.y2) * boyut.h };
  };

  const maxK = Math.max(1, ...cizilenler.map((l) => l.konteyner));
  const yaricap = (k: number) => 5 + 13 * Math.sqrt(Math.max(0, k) / maxK);
  const noktalar = cizilenler.map((l) => {
    const p = pikselde(l.k[0], l.k[1]);
    return { ...l, x: p.x, y: p.y, r: yaricap(l.konteyner) };
  });
  const etiketler = boyut.w > 0
    ? etiketYerlestir(
        [
          ...cikislar.map((c) => ({ ad: `__cikis_${c.ad}`, ...pikselde(c.enlem, c.boylam), r: 5, metin: c.ad })),
          ...noktalar.map((n) => ({ ad: n.ad, x: n.x, y: n.y, r: n.r, metin: `${n.ad} · ${n.konteyner}` })),
        ],
        boyut.w,
        boyut.h
      )
    : [];
  const etiketHaritasi = new Map(etiketler.map((e) => [e.ad, e]));
  // Ekranda olup etiketi cakisma yuzunden gizlenen limanlar: yakinlastirma ipucu (16.12.2026)
  const gizliEtiket = noktalar.filter((n) => n.x >= 0 && n.y >= 0 && n.x <= boyut.w && n.y <= boyut.h && !etiketHaritasi.has(n.ad));
  const toplamK = cizilenler.reduce((t, l) => t + l.konteyner, 0);
  const planK = cizilenler.reduce((t, l) => t + (l.planKonteyner || 0), 0);
  const haritadakiDosyaK = toplamK - planK;
  const haritaDisiK = dosyaKonteyneri !== undefined ? Math.max(0, dosyaKonteyneri - haritadakiDosyaK) : 0;
  const ust = (n: number) => n.toLocaleString("tr-TR");
  const seciliNokta = noktalar.find((n) => n.ad === secili) || null;
  const maxHat = Math.max(1, ...hatlar.map((h) => h.konteyner));

  return (
    <Panel
      baslik="Sevkiyat Haritası"
      ikon={<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden><circle cx="12" cy="12" r="10" /><path d="M2 12h20M12 2a15 15 0 0 1 0 20M12 2a15 15 0 0 0 0 20" /></svg>}
      sag={<span data-harita-ozet="">{cizilenler.length} liman · {cizilenler.filter((l) => l.aktif).length} aktif · <b className="text-white font-semibold">{ust(dosyaKonteyneri ?? haritadakiDosyaK)}</b> konteyner{planK > 0 ? <> · <span title="Yükleme planındaki, sistemde dosyası açılmamış booking'ler (sistem öncesi sevkiyatlar dahil). Üstteki kartlara katılmaz.">+{ust(planK)} yükleme planı</span></> : null}</span>}
      className={className}
      govdeSinifi="flex flex-col"
      data-sevkiyat-haritasi=""
    >
      <div
        ref={kutuRef}
        className="relative flex-1 min-h-[240px] sm:min-h-[320px] overflow-hidden select-none"
        style={{ background: "radial-gradient(120% 90% at 50% 40%, rgba(16,185,129,0.06), rgba(0,0,0,0) 70%)", cursor: surukleniyor ? "grabbing" : yakin ? "grab" : undefined, touchAction: yakin ? "none" : "pan-y" }}
        onMouseLeave={() => setSecili(null)}
        onPointerDown={(e) => {
          if (!yakin || e.button !== 0 || (e.target as HTMLElement).closest("[data-harita-kontrol]")) return;
          surukle.current = { x: e.clientX, y: e.clientY, id: e.pointerId, oynadi: false };
        }}
        onPointerMove={(e) => {
          const s0 = surukle.current;
          if (!s0 || s0.id !== e.pointerId || boyut.w === 0) return;
          const dx = e.clientX - s0.x, dy = e.clientY - s0.y;
          if (!s0.oynadi && Math.hypot(dx, dy) < 3) return;
          if (!s0.oynadi) { s0.oynadi = true; setSurukleniyor(true); setSecili(null); (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); }
          s0.x = e.clientX; s0.y = e.clientY;
          setGorunum((g) => kaydir(g, dx / boyut.w, dy / boyut.h));
        }}
        onPointerUp={() => { surukle.current = null; setSurukleniyor(false); }}
        onPointerCancel={() => { surukle.current = null; setSurukleniyor(false); }}
        onDoubleClick={(e) => {
          if ((e.target as HTMLElement).closest("[data-harita-kontrol]") || boyut.w === 0) return;
          const k = e.currentTarget.getBoundingClientRect();
          setGorunum((g) => yakinlastir(g, 2, (e.clientX - k.left) / k.width, (e.clientY - k.top) / k.height));
        }}
        data-yakinlik={gorunum.z.toFixed(2)}
      >
        {boyut.w > 0 && (
          <svg className="absolute inset-0 w-full h-full" viewBox={`${pencere.x} ${pencere.y} ${pencere.g} ${pencere.y2}`} preserveAspectRatio="none" role="img" aria-label="Sevkiyat haritası: çıkış limanından varış limanlarına temsili hatlar">
            {/* enlem / boylam cizgileri (20 derece) */}
            <g stroke="rgba(255,255,255,0.035)" strokeWidth="1" vectorEffect="non-scaling-stroke">
              {Array.from({ length: 17 }, (_, i) => i * 20 + 20).map((x) => <line key={`b${x}`} x1={x} x2={x} y1={0} y2={180} vectorEffect="non-scaling-stroke" />)}
              {Array.from({ length: 8 }, (_, i) => i * 20 + 10).map((y) => <line key={`e${y}`} x1={0} x2={360} y1={y} y2={y} vectorEffect="non-scaling-stroke" />)}
            </g>
            <path d={KARA_YOLU} fill="rgba(16,185,129,0.09)" stroke="rgba(16,185,129,0.28)" strokeWidth="0.8" vectorEffect="non-scaling-stroke" />
            <path d={SINIR_YOLU} fill="none" stroke="rgba(255,255,255,0.07)" strokeWidth="0.6" vectorEffect="non-scaling-stroke" />
            <g className="analiz-harita-hatlar" fill="none" strokeLinecap="round">
              {/* Secili rota en ustte cizilsin: secili olmayanlar once */}
              {[...rotalar].sort((a, b) => Number(a.hat.liman === secili) - Number(b.hat.liman === secili) || Number(aktifLimanlar.has(a.hat.liman)) - Number(aktifLimanlar.has(b.hat.liman))).map((r) => {
                const h = r.hat;
                const vurgu = secili === null || secili === h.liman;
                const aktif = aktifLimanlar.has(h.liman);
                return (
                  <g key={`${h.cikis.ad}-${h.liman}`} opacity={vurgu ? (aktif || secili === h.liman ? 1 : 0.55) : 0.15} data-hat={h.liman} data-rota={r.temsili ? "temsili" : "deniz"} data-aktif={aktif ? "" : undefined}>
                    <path d={r.d} style={{ stroke: aktif ? ACCENT : PASIF }} strokeOpacity={secili === h.liman ? 0.4 : aktif ? 0.22 : 0.18} strokeWidth={2 + 4 * Math.sqrt(h.konteyner / maxHat)} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
                    <path d={r.d} stroke={aktif ? "#6EE7B7" : "#94A3B8"} strokeOpacity={aktif ? 0.9 : 0.45} strokeWidth="1.2" strokeDasharray={r.temsili ? "2 6" : "4 6"} strokeLinejoin="round" className={aktif ? "analiz-harita-akis" : undefined} vectorEffect="non-scaling-stroke" />
                  </g>
                );
              })}
            </g>
          </svg>
        )}

        {/* Cikis limanlari */}
        {boyut.w > 0 && cikislar.map((c) => {
          const p = pikselde(c.enlem, c.boylam);
          const e = etiketHaritasi.get(`__cikis_${c.ad}`);
          return (
            <React.Fragment key={c.ad}>
              <span className="absolute w-3 h-3 -ml-1.5 -mt-1.5 rounded-full border-2" style={{ left: p.x, top: p.y, backgroundColor: "#0B0F14", borderColor: MARKA_TURUNCU, boxShadow: `0 0 0 4px rgba(244,160,124,0.18)` }} aria-hidden />
              {e && <span className="absolute text-[10px] font-semibold whitespace-nowrap px-1.5 rounded" style={{ left: e.x, top: e.y, lineHeight: "18px", color: MARKA_TURUNCU, backgroundColor: "rgba(11,15,20,0.75)" }} data-cikis={c.ad}>{c.ad}</span>}
            </React.Fragment>
          );
        })}

        {/* Varis limanlari */}
        {boyut.w > 0 && [...noktalar].reverse().map((n) => {
          const e = etiketHaritasi.get(n.ad);
          const aktif = secili === n.ad;
          const sevk = !!n.aktif;
          return (
            <React.Fragment key={n.ad}>
              <button
                type="button"
                className="absolute rounded-full transition-transform focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300"
                style={sevk
                  ? { left: n.x - n.r, top: n.y - n.r, width: n.r * 2, height: n.r * 2, backgroundColor: aktif ? "rgba(16,185,129,0.55)" : "rgba(16,185,129,0.32)", border: `1.5px ${n.yaklasik ? "dashed" : "solid"} ${ACCENT}`, boxShadow: aktif ? "0 0 0 6px rgba(16,185,129,0.18)" : "0 0 12px rgba(16,185,129,0.55)" }
                  : { left: n.x - n.r, top: n.y - n.r, width: n.r * 2, height: n.r * 2, backgroundColor: aktif ? "rgba(100,116,139,0.45)" : "rgba(100,116,139,0.18)", border: `1.5px ${n.yaklasik ? "dashed" : "solid"} ${PASIF}`, boxShadow: aktif ? "0 0 0 6px rgba(100,116,139,0.15)" : "none" }}
                onMouseEnter={() => setSecili(n.ad)}
                onFocus={() => setSecili(n.ad)}
                onBlur={() => setSecili(null)}
                aria-label={`${n.ad}: ${n.konteyner} konteyner${n.dosya > 0 ? `, ${n.dosya} dosya` : ""}${sevk ? ", şu an sevkiyat var" : ""}${n.yaklasik ? " (yaklaşık konum)" : ""}`}
                data-liman-noktasi={n.ad}
                data-sevkiyat={sevk ? "aktif" : "tamamlandi"}
                data-yaklasik={n.yaklasik ? "" : undefined}
              >
                {sevk && <span className="absolute inset-0 rounded-full animate-ping" style={{ backgroundColor: "rgba(16,185,129,0.25)", animationDuration: "2.4s" }} aria-hidden />}
                <span className="absolute left-1/2 top-1/2 w-1.5 h-1.5 -ml-[3px] -mt-[3px] rounded-full" style={{ backgroundColor: sevk ? "#D1FAE5" : "#CBD5E1" }} />
              </button>
              {e && (
                <span className="absolute text-[10px] whitespace-nowrap px-1.5 rounded pointer-events-none" style={{ left: e.x, top: e.y, lineHeight: "18px", color: "#E2E8F0", backgroundColor: "rgba(11,15,20,0.72)", opacity: secili && !aktif ? 0.35 : 1 }} data-etiket={n.ad}>
                  <b className="font-semibold" style={{ color: sevk ? "#A7F3D0" : "#CBD5E1" }}>{n.ad}</b> <span style={{ color: TEXT_MUTED }}>· {n.konteyner}</span>
                </span>
              )}
            </React.Fragment>
          );
        })}

        {/* Yakinlastirma dugmeleri (sag ust) */}
        {cizilenler.length > 0 && (
          <div className="absolute right-2 top-2 z-20 flex flex-col rounded-lg border overflow-hidden shadow-lg" style={{ backgroundColor: "rgba(18,22,31,0.92)", borderColor: "#2A3141" }} data-harita-kontrol="" role="group" aria-label="Harita yakınlaştırma">
            {([
              { ad: "Yakınlaştır", simge: "+", f: () => setGorunum((g) => yakinlastir(g, 1.6)), kapali: gorunum.z >= HARITA_EN_COK_YAKIN - 0.001 },
              { ad: "Uzaklaştır", simge: "−", f: () => setGorunum((g) => yakinlastir(g, 1 / 1.6)), kapali: !yakin },
              { ad: "Tüm harita", simge: "⤢", f: () => setGorunum({ z: 1, fx: 0, fy: 0 }), kapali: !yakin },
            ]).map((d, i) => (
              <button key={d.ad} type="button" onClick={d.f} disabled={d.kapali} title={d.ad} aria-label={d.ad}
                className={`w-8 h-8 flex items-center justify-center text-base leading-none text-slate-200 hover:bg-white/[0.08] disabled:opacity-35 disabled:hover:bg-transparent transition-colors ${i > 0 ? "border-t" : ""}`}
                style={{ borderColor: "#2A3141" }} data-harita-dugme={d.ad}>
                {d.simge}
              </button>
            ))}
          </div>
        )}
        {yakin && (
          <span className="absolute right-12 top-2 z-20 px-2 h-6 inline-flex items-center rounded-md text-[11px] tabular-nums text-slate-200 pointer-events-none" style={{ backgroundColor: "rgba(18,22,31,0.85)" }} data-yakinlik-etiketi="">{(Math.round(gorunum.z * 10) / 10).toLocaleString("tr-TR")}×</span>
        )}
        {gizliEtiket.length > 0 && !tekerlekIpucu && (
          <button type="button" data-harita-kontrol="" data-gizli-etiket={gizliEtiket.length}
            onClick={() => { const n = gizliEtiket[0]; setGorunum((g) => yakinlastir(g, 2.5, n.x / boyut.w, n.y / boyut.h)); }}
            className="absolute left-2 bottom-2 z-20 px-2 h-6 inline-flex items-center rounded-md text-[11px] text-slate-200 hover:text-white"
            style={{ backgroundColor: "rgba(18,22,31,0.85)", border: "1px solid #2A3141" }}
            title={gizliEtiket.map((n) => n.ad).join(", ")}>
            {gizliEtiket.length} liman adı sığmadı · yakınlaştır
          </button>
        )}
        {tekerlekIpucu && !yakin && (
          <div className="absolute inset-x-0 bottom-3 z-20 flex justify-center pointer-events-none" data-tekerlek-ipucu="">
            <span className="px-3 py-1.5 rounded-md text-[11px] text-slate-100 shadow-lg" style={{ backgroundColor: "rgba(11,15,20,0.88)" }}>Yakınlaştırmak için Ctrl + tekerlek ya da çift tıklayın</span>
          </div>
        )}

        {/* Ayrinti karti */}
        {seciliNokta && (
          <div
            className="absolute z-10 rounded-lg border px-3 py-2 text-[11px] shadow-xl pointer-events-none min-w-[170px] max-w-[260px]"
            style={{
              backgroundColor: "#1A1F2B",
              borderColor: "#2A3141",
              // Sol ust koseye sabit: secilen rotanin ve limanin USTUNU kapatmasin
              left: 12,
              top: 12,
            }}
            data-harita-ipucu=""
          >
            <p className="text-xs font-semibold text-white">{seciliNokta.ad}</p>
            {seciliNokta.yaklasik && <p className="text-amber-300" data-ipucu-yaklasik="">Yaklaşık konum: {seciliNokta.ulke} · {seciliNokta.vekil} limanı esas alındı</p>}
            {seciliNokta.aktif ? (
              <div className="mt-0.5" data-ipucu-aktif="">
                {seciliNokta.aktif.yoldaDosya > 0 && <p className="text-emerald-300">● Yolda: <b>{seciliNokta.aktif.yoldaKonteyner}</b> konteyner · {seciliNokta.aktif.yoldaDosya} sevkiyat{seciliNokta.aktif.enYakinEta ? ` · en yakın varış ${tarihKisa(seciliNokta.aktif.enYakinEta)}` : ""}</p>}
                {seciliNokta.aktif.yuklemedeDosya > 0 && <p className="text-emerald-300">● Yüklemede: <b>{seciliNokta.aktif.yuklemedeKonteyner}</b> konteyner · {seciliNokta.aktif.yuklemedeDosya} sevkiyat{seciliNokta.aktif.enYakinEtd ? ` · kalkış ${tarihKisa(seciliNokta.aktif.enYakinEtd)}` : ""}</p>}
              </div>
            ) : (
              <p className="mt-0.5" style={{ color: TEXT_MUTED }}>Şu an sevkiyat yok (tamamlandı)</p>
            )}
            <p className="text-white mt-0.5"><b>{seciliNokta.konteyner.toLocaleString("tr-TR")}</b> konteyner{seciliNokta.dosya > 0 ? ` · ${seciliNokta.dosya} dosya` : ""} <span style={{ color: TEXT_MUTED }}>(dönem toplamı)</span></p>
            <div className="w-full h-1 rounded-full mt-1.5 mb-1" style={{ backgroundColor: CARD_BORDER }}>
              <div className="h-1 rounded-full" style={{ width: `${toplamK > 0 ? (seciliNokta.konteyner / toplamK) * 100 : 0}%`, backgroundColor: ACCENT }} />
            </div>
            {seciliNokta.satirlar.map((s) => <p key={s} style={{ color: TEXT_MUTED }}>{s}</p>)}
            {(() => {
              const r = limanRotasi.get(seciliNokta.ad);
              if (!r) return null;
              return r.temsili ? (
                <p className="mt-1 pt-1 border-t" style={{ color: TEXT_MUTED, borderColor: "#2A3141" }}>Deniz rotası tanımlı değil (temsili hat)</p>
              ) : (
                <div className="mt-1 pt-1 border-t" style={{ borderColor: "#2A3141" }} data-ipucu-rota="">
                  <p className="text-white">{r.hat.cikis.ad} → {seciliNokta.ad}: <b>≈ {(Math.round((r.nm ?? 0) / 10) * 10).toLocaleString("tr-TR")} deniz mili</b></p>
                  {r.gecisler.length > 0 && <p className="whitespace-normal max-w-[240px]" style={{ color: TEXT_MUTED }}>{r.gecisler.join(" → ")}</p>}
                </div>
              );
            })()}
          </div>
        )}

        {cizilenler.length === 0 && (
          <p className="absolute inset-0 flex items-center justify-center text-xs" style={{ color: TEXT_MUTED }}>Haritada gösterilecek liman yok</p>
        )}
      </div>
      <div className="px-4 py-2 border-t text-[11px] flex flex-wrap gap-x-4 gap-y-1" style={{ borderColor: CARD_BORDER, color: TEXT_MUTED }}>
        <span data-yakinlastirma-notu="">Yakınlaştırma: + / − düğmeleri, çift tık ya da Ctrl + tekerlek; yakınken sürükleyerek kaydırın</span>
        <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full border-2" style={{ borderColor: MARKA_TURUNCU }} /> Çıkış limanı</span>
        <span className="inline-flex items-center gap-1.5" data-lejant-aktif=""><span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: "rgba(16,185,129,0.45)", border: `1px solid ${ACCENT}` }} /> Şu an sevkiyatı olan liman (yolda / yüklemede)</span>
        <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: "rgba(100,116,139,0.3)", border: `1px solid ${PASIF}` }} /> Sevkiyatı tamamlanmış liman · büyüklük = konteyner</span>
        <span>Rotalar ana deniz yolları ve boğazlar üzerinden yaklaşık hesaplanır; aktarma limanı ve armatörün güncel rota tercihi farklı olabilir</span>
        {temsiliVar && <span>Kesik ince çizgi: deniz rotası tanımlı olmayan liman (temsili)</span>}
        {yaklasikVar && <span className="inline-flex items-center gap-1.5" data-yaklasik-not=""><span className="w-2.5 h-2.5 rounded-full border border-dashed" style={{ borderColor: ACCENT }} /> Kesik çerçeve: liman listede yok, ülkenin ana limanı esas alındı (yaklaşık konum)</span>}
        {haritadaYok.length > 0 && <span data-haritada-yok="">Haritada konumu olmayan: {haritadaYok.join(", ")}</span>}
        {planK > 0 && <span data-plan-notu="">Başlıktaki konteyner sayısı üstteki “Toplam Konteyner” kartıyla aynıdır; “+{ust(planK)} yükleme planı” sistemde dosyası açılmamış booking&apos;lerdir (sistem öncesi sevkiyatlar dahil), kartlara katılmaz</span>}
        {haritaDisiK > 0 && <span data-harita-disi="">{ust(haritaDisiK)} konteyner varış limanı tanınmadığı için haritada gösterilemedi</span>}
      </div>
    </Panel>
  );
}
