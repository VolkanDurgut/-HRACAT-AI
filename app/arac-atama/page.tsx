"use client";

/**
 * ARAC ATAMA PANELI (02.12.2026). Yetki: "kantar" (Suleyman Bey / lojistik, kantar, operasyon); konteyner onayi "ihracatlar".
 * Kurallar veritabaninda: migration 20261202100000 / 110000 / 120000 (filo + ic piyasa) / 130000; saf metinler lib/arac-atama/kurallar.ts.
 *
 * v2 kullanici: "Araç 1 gibi gözükmesin. Bizim kendi kaydettiğimiz plakalar gözüksün. Plaka ve isim soyisim bilgisi ile
 * sisteme plaka kaydedilebilir; kayıttan sonra araç atanmaya müsait hale gelecek. 8 aracımız orada olsun, altta açık
 * konteyner ve iç piyasa işleri olsun, oraya sürükleyelim. İç piyasa alış ve satış iş emirlerine ve varsa aktif gemi
 * sevkiyatına da araç atanabilmeli."
 * Ust: filo (surukle / dokun-sec). Alt: konteyner isleri | ic piyasa (alis, satis, gemi) = birakma alanlari.
 * Konteyner numarasi YALNIZ ofis onayiyla (fotograf yaninda, kontrol hanesi) konteyner listesine yazilir.
 */
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { AlertTriangle, Anchor, Camera, Check, CheckCircle2, ClipboardCopy, Container, Loader2, MessageCircle, Pencil, Plus, RefreshCw, ShoppingCart, Truck, Wheat, X } from "lucide-react";
import AppShell from "@/components/app-shell";
import { SayfaBasligi } from "@/components/sayfa-basligi";
import { okumayiIzle } from "@/lib/okumayi-izle";
import { useAuth } from "@/lib/auth-context";
import { ACCENT, CARD_BG, CARD_BORDER, ROW_HEADER_BG, TEXT_MUTED } from "@/lib/theme";
import { kontrolHanesi, konteynerGecerli } from "@/lib/konteyner-no";
import { plakaBicimle, plakaYazarken } from "@/lib/ic-piyasa/irsaliye-oku";
import { aracAta, aracAtamaVeri, aracKaldir, aracKapasite, atamaTamamla, bildirimAktar, bildirimOnayla, bildirimReddet, depoKaydet, filoKaydet, fotoBaglantilari, yenidenOku as okumaYenile, type RpcSonucu } from "@/lib/arac-atama/veri";
import {
  IC_KAYNAK_ADI, aracDurumu, aracEtiketi, atanabilir, depoAdi, ekipmanLinki, ekipmanMetni, grupMesaji, icSoforMesaji, ilerleme, soforMesaji,
  tonMetni, trTarih, urunFarkli, whatsappAdresi,
  type Atama, type FiloAraci, type IcIs, type IcKaynak, type IsEmri,
} from "@/lib/arac-atama/kurallar";

type Bildirim = {
  id: string; booking_no: string; anahtar: string; arac_no: number; plaka: string | null; tarih: string; sefer: number; sira: number; fotolar: string[];
  durum: "onay_bekliyor" | "onaylandi" | "reddedildi"; okuma_durumu: "bekliyor" | "okundu" | "okunamadi";
  okunan_konteyner: string | null; okunan_muhur: string | null; okuma: { uyarilar?: string[]; kesin?: boolean; tip?: string | null; daraKg?: number | null; hata?: string | null } | null;
  konteyner_no: string | null; muhur_no: string | null; kontrol_hanesi_elle: boolean; onaylayan: string | null; aktarildi: boolean; red_nedeni: string | null;
};
type Veri = { tarih: string; onay_yetkisi: boolean; filo: FiloAraci[]; is_emirleri: IsEmri[]; ic_isler: IcIs[]; atamalar: Atama[]; bildirimler: Bildirim[] };
type FormDurumu = { id: string | null; plaka: string; dorse: string; soforAd: string; soforTel: string; ikiEkipman: boolean; aktif: boolean };

const bugunTr = () => new Date().toLocaleDateString("en-CA", { timeZone: "Europe/Istanbul" });
const gunEkle = (iso: string, n: number) => { const d = new Date(`${iso}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const SURUKLE_TIPI = "text/x-arac";
const SARI = "#FCD34D";
const MAVI = "#93C5FD";

function Rozet({ metin, renk }: { metin: string; renk: "yesil" | "sari" | "gri" | "kirmizi" | "mavi" }) {
  const r = { yesil: ["rgba(16,185,129,0.14)", "#6EE7B7"], sari: ["rgba(251,191,36,0.14)", SARI], gri: ["rgba(148,163,184,0.12)", "#94A3B8"], kirmizi: ["rgba(239,68,68,0.14)", "#FCA5A5"], mavi: ["rgba(96,165,250,0.14)", MAVI] }[renk];
  return <span className="inline-flex items-center h-5 px-2 rounded-full text-[11px] font-medium whitespace-nowrap" style={{ backgroundColor: r[0], color: r[1] }}>{metin}</span>;
}

/** Turk plakasi gorunumu: beyaz zemin, solda mavi TR seridi. */
function Plaka({ plaka, kucuk }: { plaka: string; kucuk?: boolean }) {
  return (
    <span className={`inline-flex shrink-0 items-stretch rounded-[5px] overflow-hidden border border-slate-400 bg-white ${kucuk ? "h-5" : "h-7"}`}>
      <span className={`flex items-end justify-center bg-[#1D4ED8] text-white font-bold ${kucuk ? "w-2.5 text-[5px] pb-px" : "w-3.5 text-[6px] pb-0.5"}`}>TR</span>
      <span className={`flex items-center whitespace-nowrap font-mono font-bold text-slate-900 ${kucuk ? "px-1.5 text-[11px] tracking-wider" : "px-1.5 sm:px-2 text-[13px] sm:text-[15px] tracking-normal sm:tracking-wider"}`}>{plakaBicimle(plaka)}</span>
    </span>
  );
}

function Bolum({ ikon, baslik, sag, children, govdeStil, govdeSinif = "" }: { ikon: React.ReactNode; baslik: React.ReactNode; sag?: React.ReactNode; children: React.ReactNode; govdeStil?: React.CSSProperties; govdeSinif?: string }) {
  return (
    <section className="rounded-2xl border p-3 flex flex-col min-h-0" style={{ backgroundColor: CARD_BG, borderColor: CARD_BORDER }}>
      <div className="flex flex-wrap items-center gap-2 mb-2.5 shrink-0">
        <span className="flex items-center justify-center w-6 h-6 rounded-lg" style={{ backgroundColor: "rgba(16,185,129,0.12)", color: ACCENT }}>{ikon}</span>
        <h2 className="text-[14px] font-semibold text-white">{baslik}</h2>
        <span className="flex-1" />
        {sag}
      </div>
      <div className={`min-h-0 ${govdeSinif}`} style={govdeStil}>{children}</div>
    </section>
  );
}

/** Filodaki arac karti (kompakt): suruklenir / dokununca secilir. */
function AracKarti({ f, atamalar, secili, onSec, onDuzenle }: { f: FiloAraci; atamalar: Atama[]; secili: boolean; onSec: () => void; onDuzenle: () => void }) {
  const d = aracDurumu(f);
  const dolu = atamalar.length > 0;
  const renk = !d.atanabilir ? "#64748B" : dolu ? ACCENT : MAVI;
  const alt = [f.dorse_plaka ? `Dorse ${plakaBicimle(f.dorse_plaka)}` : null, f.kantar_adet > 0 ? `Kantar ${f.kantar_adet} · ${tonMetni(f.kantar_kg)}` : null].filter(Boolean).join(" · ");
  return (
    <div draggable={d.atanabilir}
      onDragStart={(e) => { e.dataTransfer.setData(SURUKLE_TIPI, f.id); e.dataTransfer.setData("text/plain", f.id); e.dataTransfer.effectAllowed = "copy"; }}
      onClick={() => d.atanabilir && onSec()} role="button" tabIndex={0} onKeyDown={(e) => { if (e.key === "Enter" && d.atanabilir) onSec(); }}
      aria-pressed={secili} data-plaka={f.plaka} title={alt || undefined}
      className={`relative rounded-xl border px-2.5 pt-2.5 pb-2 select-none transition-all ${d.atanabilir ? "cursor-grab active:cursor-grabbing hover:-translate-y-0.5" : "opacity-75"}`}
      style={{ backgroundColor: secili ? "rgba(16,185,129,0.10)" : ROW_HEADER_BG, borderColor: secili ? ACCENT : CARD_BORDER, boxShadow: secili ? `0 0 0 1px ${ACCENT}` : undefined }}>
      <span className="absolute inset-x-0 top-0 h-[3px] rounded-t-xl" style={{ backgroundColor: renk }} />
      <div className="flex items-center justify-between gap-1">
        <Plaka plaka={f.plaka} />
        <button type="button" onClick={(e) => { e.stopPropagation(); onDuzenle(); }} aria-label={`${plakaBicimle(f.plaka)} kaydını düzenle`} className="p-1 rounded hover:bg-white/5" style={{ color: TEXT_MUTED }}><Pencil size={12} /></button>
      </div>
      {f.sofor_ad ? (
        <p className="mt-1.5 text-[12px] text-white font-medium truncate">{f.sofor_ad}</p>
      ) : (
        <button type="button" onClick={(e) => { e.stopPropagation(); onDuzenle(); }} className="mt-1.5 text-[12px] font-semibold inline-flex items-center gap-1" style={{ color: SARI }}>
          <AlertTriangle size={12} /> Kaydı tamamla
        </button>
      )}
      <p className="text-[10.5px] truncate" style={{ color: TEXT_MUTED }}>{alt || "\u00a0"}</p>
      <div className="mt-1 flex flex-wrap gap-1 min-h-[20px]">
        {!d.atanabilir && d.neden && <Rozet metin={d.neden} renk={f.aktif ? "sari" : "gri"} />}
        {d.atanabilir && !dolu && <Rozet metin="Boşta" renk="mavi" />}
        {atamalar.map((a) => (
          <Rozet key={a.id} metin={`${a.booking_no}${a.kapasite === 2 ? " · 2x" : ""}`} renk={a.durum === "gonderildi" ? "yesil" : "gri"} />
        ))}
      </div>
    </div>
  );
}

/** Birakma alani sarmalayicisi: kart uzerine arac birakilir; secili arac varsa "Buraya ata". */
function BirakmaAlani({ kimlik, aktif, onBirak, children }: { kimlik: string; aktif: boolean; onBirak: (filoId: string) => void; children: React.ReactNode }) {
  const [uzerinde, setUzerinde] = useState(false);
  return (
    <div data-hedef={kimlik}
      onDragOver={(ev) => { if (!aktif) return; ev.preventDefault(); ev.dataTransfer.dropEffect = "copy"; if (!uzerinde) setUzerinde(true); }}
      onDragLeave={() => setUzerinde(false)}
      onDrop={(ev) => { ev.preventDefault(); setUzerinde(false); const id = ev.dataTransfer.getData(SURUKLE_TIPI) || ev.dataTransfer.getData("text/plain"); if (id && aktif) onBirak(id); }}
      className="rounded-xl border px-3 py-2.5 transition-colors"
      style={{ backgroundColor: uzerinde ? "rgba(16,185,129,0.08)" : ROW_HEADER_BG, borderColor: uzerinde ? ACCENT : CARD_BORDER, borderStyle: uzerinde ? "dashed" : "solid" }}>
      {children}
    </div>
  );
}

function AtamaCipi({ a, f, onKaldir, onIkili }: { a: Atama; f?: FiloAraci; onKaldir: () => void; onIkili?: () => void }) {
  const gonderildi = a.durum === "gonderildi";
  return (
    <span className="inline-flex items-center gap-1.5 rounded-lg border pl-1 pr-1.5 py-1 text-[12px]" style={{ borderColor: gonderildi ? "#065F46" : CARD_BORDER, backgroundColor: CARD_BG }}>
      {a.plaka ? <Plaka plaka={a.plaka} kucuk /> : <span className="text-white px-1">{aracEtiketi(a)}</span>}
      {a.tur === "ihracat" && (a.durum === "taslak" && onIkili && f?.iki_ekipman ? (
        <button type="button" className="text-[11px] px-1 rounded border" title="Tek dorseye iki ekipman"
          style={{ borderColor: a.kapasite === 2 ? SARI : CARD_BORDER, color: a.kapasite === 2 ? SARI : TEXT_MUTED }} onClick={onIkili}>2x</button>
      ) : a.kapasite === 2 ? <span className="text-[11px]" style={{ color: SARI }}>2x</span> : null)}
      {gonderildi && a.tur === "ihracat" && <span className="text-[11px]" style={{ color: TEXT_MUTED }}><Camera size={11} className="inline" /> {a.tamam}/{a.kapasite}</span>}
      {gonderildi && <Check size={12} style={{ color: ACCENT }} aria-label="Gönderildi" />}
      {a.bildirim === 0 && <button type="button" aria-label={`${aracEtiketi(a)} atamasını kaldır`} style={{ color: TEXT_MUTED }} onClick={onKaldir}><X size={13} /></button>}
    </span>
  );
}

function AracFormu({ ilk, onKapat, onKaydedildi }: { ilk: FormDurumu; onKapat: () => void; onKaydedildi: (m: string) => void }) {
  const [f, setF] = useState<FormDurumu>(ilk);
  const [mesgul, setMesgul] = useState(false);
  const [hata, setHata] = useState<string | null>(null);
  const plakaSade = f.plaka.replace(/\s/g, "");
  const plakaTamam = /^\d{2}[A-Z]{1,3}\d{2,5}$/.test(plakaSade);
  const dorseSade = f.dorse.replace(/\s/g, "");
  const dorseTamam = !dorseSade || /^\d{2}[A-Z]{1,3}\d{2,5}$/.test(dorseSade);
  const adTamam = f.soforAd.trim().split(/\s+/).length >= 2;
  const kaydet = async () => {
    setMesgul(true); setHata(null);
    const c = await filoKaydet({ ...f, plaka: plakaSade, dorse: dorseSade });
    setMesgul(false);
    if (!c.ok) { setHata(c.hata); return; }
    onKaydedildi(`${plakaBicimle(plakaSade)} kaydedildi${f.aktif ? "; atamaya hazır." : " (pasif)."}`);
  };
  const alan = "mt-1 w-full rounded-lg border px-3 py-2 text-white bg-transparent focus:outline-none focus:ring-2 focus:ring-emerald-500/40";
  return (
    <div className="fixed inset-0 z-50 bg-black/70 flex items-end sm:items-center justify-center p-3" role="dialog" aria-modal="true" aria-label="Araç kaydı">
      <div className="w-full max-w-md rounded-2xl border p-5 space-y-3" style={{ backgroundColor: CARD_BG, borderColor: CARD_BORDER }}>
        <div className="flex items-center gap-2">
          <Truck size={18} style={{ color: ACCENT }} />
          <p className="text-white font-semibold">{f.id ? "Araç kaydını düzenle" : "Yeni araç kaydı"}</p>
          <span className="flex-1" />
          <button type="button" onClick={onKapat} aria-label="Kapat" style={{ color: TEXT_MUTED }}><X size={18} /></button>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <label className="text-[12px]" style={{ color: TEXT_MUTED }}>Çekici plaka *
            <input value={f.plaka} onChange={(e) => setF({ ...f, plaka: plakaYazarken(e.target.value) })} onBlur={() => setF((x) => ({ ...x, plaka: plakaBicimle(x.plaka) }))}
              placeholder="34 ABC 123" className={`${alan} font-mono font-bold tracking-wider`} style={{ borderColor: f.plaka && !plakaTamam ? "#F87171" : CARD_BORDER }} />
          </label>
          <label className="text-[12px]" style={{ color: TEXT_MUTED }}>Dorse plaka
            <input value={f.dorse} onChange={(e) => setF({ ...f, dorse: plakaYazarken(e.target.value) })} onBlur={() => setF((x) => ({ ...x, dorse: plakaBicimle(x.dorse) }))}
              placeholder="34 XYZ 45" className={`${alan} font-mono tracking-wider`} style={{ borderColor: !dorseTamam ? "#F87171" : CARD_BORDER }} />
          </label>
        </div>
        <label className="block text-[12px]" style={{ color: TEXT_MUTED }}>Şoför adı soyadı *
          <input value={f.soforAd} onChange={(e) => setF({ ...f, soforAd: e.target.value.toLocaleUpperCase("tr-TR") })} placeholder="AD SOYAD" className={alan} style={{ borderColor: CARD_BORDER }} />
        </label>
        <label className="block text-[12px]" style={{ color: TEXT_MUTED }}>Şoför telefonu (WhatsApp için, isteğe bağlı)
          <input value={f.soforTel} onChange={(e) => setF({ ...f, soforTel: e.target.value.replace(/[^\d +]/g, "") })} inputMode="tel" placeholder="05xx xxx xx xx" className={alan} style={{ borderColor: CARD_BORDER }} />
        </label>
        <div className="flex flex-wrap gap-4 text-[13px] text-white">
          <label className="inline-flex items-center gap-2"><input type="checkbox" checked={f.ikiEkipman} onChange={(e) => setF({ ...f, ikiEkipman: e.target.checked })} /> İki konteyner alabilir (2x)</label>
          {f.id && <label className="inline-flex items-center gap-2"><input type="checkbox" checked={f.aktif} onChange={(e) => setF({ ...f, aktif: e.target.checked })} /> Aktif</label>}
        </div>
        {hata && <p className="text-[12px]" style={{ color: "#FCA5A5" }}>{hata}</p>}
        <div className="flex justify-end gap-2 pt-1">
          <button type="button" onClick={onKapat} className="rounded-lg px-3 py-2 text-sm border" style={{ borderColor: CARD_BORDER, color: TEXT_MUTED }}>Vazgeç</button>
          <button type="button" onClick={kaydet} disabled={mesgul || !plakaTamam || !dorseTamam || !adTamam}
            className="inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-sm font-semibold text-white disabled:opacity-40" style={{ backgroundColor: ACCENT }}>
            {mesgul ? <Loader2 size={15} className="animate-spin" /> : <Check size={15} />} Kaydet
          </button>
        </div>
      </div>
    </div>
  );
}

function OnayKarti({ b, yetkili, onBitti }: { b: Bildirim; yetkili: boolean; onBitti: (mesaj: string) => void }) {
  const [urller, setUrller] = useState<string[]>([]);
  const [kont, setKont] = useState(b.konteyner_no || b.okunan_konteyner || "");
  const [muhur, setMuhur] = useState(b.muhur_no || b.okunan_muhur || "");
  const [elle, setElle] = useState(false);
  const [neden, setNeden] = useState("");
  const [mesgul, setMesgul] = useState(false);
  const [hata, setHata] = useState<string | null>(null);
  const [buyuk, setBuyuk] = useState<string | null>(null);
  useEffect(() => { setKont(b.konteyner_no || b.okunan_konteyner || ""); setMuhur(b.muhur_no || b.okunan_muhur || ""); }, [b.konteyner_no, b.okunan_konteyner, b.muhur_no, b.okunan_muhur]);
  useEffect(() => {
    let iptal = false;
    if (!b.fotolar.length) return;
    fotoBaglantilari(b.fotolar).then((u) => { if (!iptal) setUrller(u); });
    return () => { iptal = true; };
  }, [b.fotolar]);
  const sade = kont.replace(/[\s-]/g, "").toUpperCase();
  const bicim = /^[A-Z]{4}\d{7}$/.test(sade);
  const gecerli = bicim && konteynerGecerli(sade);
  const beklenen = bicim ? kontrolHanesi(sade) : null;
  const okunanFarkli = !!b.okunan_konteyner && sade !== b.okunan_konteyner;

  const onayla = async () => {
    setMesgul(true); setHata(null);
    const c = await bildirimOnayla(b.id, sade, muhur, elle);
    setMesgul(false);
    if (!c.ok) { setHata(c.hata); return; }
    const a = c.veri?.aktarim;
    onBitti(a === "aktarildi" ? `${sade} onaylandı ve dosyanın konteyner listesine eklendi.` : a === "dosya_yok" ? `${sade} onaylandı. Booking'in dosyası henüz yok; dosya açılınca "Dosyaya aktar" ile eklenecek.` : `${sade} onaylandı (${a}).`);
  };
  const reddet = async () => {
    setMesgul(true); setHata(null);
    const c = await bildirimReddet(b.id, neden);
    setMesgul(false);
    if (!c.ok) { setHata(c.hata); return; }
    onBitti("Bildirim reddedildi; şoför kalan ekipmanı yeniden gönderebilir.");
  };
  const yenidenOku = async () => {
    setMesgul(true); setHata(null);
    const c = await okumaYenile(b.id);
    setMesgul(false);
    if (!c.ok) setHata(c.hata); else onBitti("Fotoğraflar yeniden okundu.");
  };
  const aktar = async () => {
    setMesgul(true); setHata(null);
    const c = await bildirimAktar(b.id);
    setMesgul(false);
    if (!c.ok) { setHata(c.hata); return; }
    const a = c.veri?.aktarim;
    onBitti(a === "aktarildi" ? "Dosyanın konteyner listesine eklendi." : a === "dosya_yok" ? "Bu booking'in dosyası hâlâ yok." : a === "birden_fazla_dosya" ? "Booking birden fazla dosyada; konteyneri ilgili dosyaya elle ekleyin." : `Sonuç: ${a}`);
  };

  return (
    <div className="rounded-xl border p-3" style={{ backgroundColor: CARD_BG, borderColor: CARD_BORDER }}>
      <div className="flex flex-wrap items-center gap-2 mb-2 text-sm">
        <span className="text-white font-semibold">{b.booking_no}</span>
        <span style={{ color: TEXT_MUTED }}>{aracEtiketi(b)} · {trTarih(b.tarih)}{b.sefer > 1 ? ` · ${b.sefer}. sefer` : ""}{b.sira > 1 ? ` · ${b.sira}. konteyner` : ""}</span>
        {b.durum === "onay_bekliyor" && <Rozet metin="Onay bekliyor" renk="sari" />}
        {b.durum === "onaylandi" && <Rozet metin={b.aktarildi ? "Onaylandı · dosyada" : "Onaylandı · dosya bekleniyor"} renk={b.aktarildi ? "yesil" : "mavi"} />}
        {b.durum === "reddedildi" && <Rozet metin="Reddedildi" renk="kirmizi" />}
        {b.okuma_durumu === "bekliyor" && b.durum === "onay_bekliyor" && <Rozet metin="Okunuyor…" renk="gri" />}
        {b.okuma?.kesin && b.durum === "onay_bekliyor" && <Rozet metin="Okuma tutarlı" renk="yesil" />}
      </div>
      <div className={`grid gap-2 mb-3 ${b.fotolar.length > 2 ? "grid-cols-3" : "grid-cols-2"}`}>
        {urller.map((u) => (
          // eslint-disable-next-line @next/next/no-img-element
          <img key={u} src={u} alt="Ekipman fotoğrafı" className="w-full h-32 object-cover rounded-lg cursor-zoom-in" onClick={() => setBuyuk(u)} />
        ))}
      </div>
      {buyuk && (
        <div className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center p-4" onClick={() => setBuyuk(null)} role="button" tabIndex={0} onKeyDown={() => setBuyuk(null)}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={buyuk} alt="Büyük fotoğraf" className="max-h-full max-w-full object-contain" />
        </div>
      )}
      {!!b.okuma?.uyarilar?.length && b.durum === "onay_bekliyor" && (
        <ul className="mb-2 text-[12px] space-y-0.5" style={{ color: "#FCD34D" }}>
          {b.okuma.uyarilar.map((u) => <li key={u} className="flex gap-1"><AlertTriangle size={13} className="shrink-0 mt-0.5" />{u}</li>)}
        </ul>
      )}
      {b.durum === "onay_bekliyor" && yetkili ? (
        <div className="space-y-2">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <label className="text-[12px]" style={{ color: TEXT_MUTED }}>Konteyner no (fotoğraftan kontrol edin)
              <input value={kont} onChange={(e) => { setKont(e.target.value.toUpperCase()); setElle(false); }}
                className="mt-1 w-full rounded-md border px-2 py-1.5 font-mono text-base text-white bg-transparent" style={{ borderColor: gecerli ? ACCENT : CARD_BORDER }} />
            </label>
            <label className="text-[12px]" style={{ color: TEXT_MUTED }}>Mühür no
              <input value={muhur} onChange={(e) => setMuhur(e.target.value.toUpperCase())}
                className="mt-1 w-full rounded-md border px-2 py-1.5 font-mono text-base text-white bg-transparent" style={{ borderColor: CARD_BORDER }} />
            </label>
          </div>
          <p className="text-[12px]" style={{ color: gecerli ? "#6EE7B7" : "#FCA5A5" }}>
            {!sade ? "Konteyner numarasını girin." : !bicim ? "4 harf + 7 rakam olmalı." : gecerli ? "Kontrol hanesi tutuyor." : `Kontrol hanesi tutmuyor (olması gereken son hane ${beklenen}).`}
            {okunanFarkli && <span style={{ color: "#FCD34D" }}> · Okunan: {b.okunan_konteyner}</span>}
          </p>
          {bicim && !gecerli && (
            <label className="flex items-center gap-2 text-[12px]" style={{ color: "#FCD34D" }}>
              <input type="checkbox" checked={elle} onChange={(e) => setElle(e.target.checked)} /> Fotoğrafa baktım, kapıda gerçekten böyle yazıyor
            </label>
          )}
          <div className="flex flex-wrap gap-2 items-center">
            <button type="button" onClick={onayla} disabled={mesgul || !bicim || (!gecerli && !elle) || muhur.trim().length < 3}
              className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-semibold text-white disabled:opacity-40" style={{ backgroundColor: ACCENT }}>
              <Check size={15} /> Onayla
            </button>
            <button type="button" onClick={yenidenOku} disabled={mesgul} className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm border" style={{ borderColor: CARD_BORDER, color: TEXT_MUTED }}>
              <RefreshCw size={14} /> Yeniden oku
            </button>
            <input value={neden} onChange={(e) => setNeden(e.target.value)} placeholder="Red nedeni (örn. fotoğraf okunmuyor)"
              className="flex-1 min-w-[180px] rounded-md border px-2 py-1.5 text-sm text-white bg-transparent" style={{ borderColor: CARD_BORDER }} />
            <button type="button" onClick={reddet} disabled={mesgul || !neden.trim()} className="rounded-lg px-3 py-1.5 text-sm border disabled:opacity-40" style={{ borderColor: "#7F1D1D", color: "#FCA5A5" }}>Reddet</button>
            {mesgul && <Loader2 size={16} className="animate-spin" style={{ color: TEXT_MUTED }} />}
          </div>
        </div>
      ) : (
        <p className="text-sm font-mono text-white">
          {b.konteyner_no || b.okunan_konteyner || "—"} · mühür {b.muhur_no || b.okunan_muhur || "—"}
          {b.red_nedeni && <span className="font-sans" style={{ color: "#FCA5A5" }}> · {b.red_nedeni}</span>}
          {b.onaylayan && <span className="font-sans text-[12px]" style={{ color: TEXT_MUTED }}> · {b.onaylayan}</span>}
        </p>
      )}
      {b.durum === "onaylandi" && !b.aktarildi && yetkili && (
        <button type="button" onClick={aktar} disabled={mesgul} className="mt-2 rounded-lg px-3 py-1.5 text-sm border" style={{ borderColor: CARD_BORDER, color: "#93C5FD" }}>Dosyaya aktar</button>
      )}
      {hata && <p className="mt-2 text-[12px]" style={{ color: "#FCA5A5" }}>{hata}</p>}
    </div>
  );
}

const IC_IKON: Record<IcKaynak, React.ReactNode> = { alis: <Wheat size={14} />, satis: <ShoppingCart size={14} />, gemi: <Anchor size={14} /> };

/** Kisa tarih: "07.12" (ayni yil) */
const kisaTarih = (iso: string | null | undefined) => (iso ? `${iso.slice(8, 10)}.${iso.slice(5, 7)}` : "—");

/** Elemanin ust kenarindan pencerenin altina kalan yukseklik (tek ekran duzeni; genis ekranda sutunlar icten kayar). */
function useKalanYukseklik(ref: React.RefObject<HTMLElement>, bosluk = 28): number | null {
  const [h, setH] = useState<number | null>(null);
  useEffect(() => {
    const hesapla = () => {
      if (!ref.current || window.innerWidth < 1280) { setH(null); return; }
      const ust = ref.current.getBoundingClientRect().top + window.scrollY;
      setH(Math.max(420, window.innerHeight - ust - bosluk));
    };
    hesapla();
    window.addEventListener("resize", hesapla);
    const t = window.setTimeout(hesapla, 400);
    return () => { window.removeEventListener("resize", hesapla); window.clearTimeout(t); };
  }, [ref, bosluk]);
  return h;
}

function AracAtamaIcerik() {
  const { yetkiler, companyId, user, loading, rol } = useAuth();
  const yetkili = !!(yetkiler.sayfa_yetkileri.kantar || yetkiler.sayfa_yetkileri.ihracatlar);
  const [tarih, setGun] = useState(bugunTr());
  const [yenileme, setYenileme] = useState(0);
  const [veri, setVeri] = useState<Veri | null>(null);
  const [yukleniyor, setYukleniyor] = useState(false);
  const [hata, setHata] = useState<string | null>(null);
  const [bilgi, setBilgi] = useState<string | null>(null);
  const [secili, setSecili] = useState<string | null>(null);
  const [form, setForm] = useState<FormDurumu | null>(null);
  const [depoDuzen, setDepoDuzen] = useState<{ anahtar: string; deger: string } | null>(null);
  const [mesgul, setMesgul] = useState(false);
  const [sekme, setSekme] = useState<"gonderim" | "onay">("gonderim");
  const anaRef = React.useRef<HTMLDivElement>(null);
  const yukseklik = useKalanYukseklik(anaRef);
  const koken = typeof window !== "undefined" ? window.location.origin : "";

  // Geç biten işlemlerin yenilemesi de ekrandaki gün için yapılır.
  const yukle = useCallback(() => setYenileme((n) => n + 1), []);
  const setTarih = (gun: string) => {
    if (gun === tarih) return;
    setGun(gun);
    setSecili(null);
    setVeri(null);
    setHata(null);
  };
  useEffect(() => {
    if (loading || !yetkili || !user?.id) return;
    if (!companyId) {
      setYukleniyor(false);
      if (rol === null) setHata("Hesabınızın şirket bilgisi doğrulanamadı. Lütfen yeniden deneyin.");
      else setHata("Hesabınıza bağlı şirket bulunamadı. Araç atama için yöneticinize başvurun.");
      return;
    }
    setYukleniyor(true);
    setHata(null);
    return okumayiIzle(aracAtamaVeri<Veri>(tarih), (c) => {
      setYukleniyor(false);
      if (!c || (c.ok && !c.veri)) { setHata("Araç atama verileri okunamadı."); return; }
      if (!c.ok) { setHata(c.hata); return; }
      setVeri({ ...c.veri, filo: c.veri.filo ?? [], ic_isler: c.veri.ic_isler ?? [] });
    });
  }, [loading, rol, yetkili, companyId, user?.id, tarih, yenileme]);

  const filo = useMemo(() => veri?.filo ?? [], [veri]);
  const atamalar = useMemo(() => veri?.atamalar ?? [], [veri]);
  const taslaklar = useMemo(() => atamalar.filter((a) => a.durum === "taslak"), [atamalar]);
  const gonderilenler = useMemo(() => atamalar.filter((a) => a.durum === "gonderildi"), [atamalar]);
  const acikAtamalar = useMemo(() => atamalar.filter((a) => a.durum === "taslak" || a.durum === "gonderildi"), [atamalar]);
  const bekleyen = useMemo(() => veri?.bildirimler.filter((b) => b.durum === "onay_bekliyor" || (b.durum === "onaylandi" && !b.aktarildi)) ?? [], [veri]);
  const sonOnaylar = useMemo(() => veri?.bildirimler.filter((b) => !(b.durum === "onay_bekliyor" || (b.durum === "onaylandi" && !b.aktarildi))) ?? [], [veri]);
  useEffect(() => { if (bekleyen.length) setSekme("onay"); }, [bekleyen.length]);
  const gecmisGun = tarih < bugunTr();
  const aracinAtamalari = (id: string) => atamalar.filter((a) => a.filo_id === id);
  const filoBul = (id: string | null) => filo.find((f) => f.id === id);
  const seciliArac = filoBul(secili);
  const atanabilirSayi = filo.filter((f) => aracDurumu(f).atanabilir).length;
  const gorevli = new Set(atamalar.map((a) => a.filo_id).filter(Boolean)).size;
  const icGrup = (k: IcKaynak) => (veri?.ic_isler ?? []).filter((i) => i.kaynak === k);
  const sutun: React.CSSProperties | undefined = yukseklik ? { height: yukseklik - 52, overflowY: "auto" } : undefined;

  const calistir = async (is: Promise<RpcSonucu>, basari?: string) => {
    setMesgul(true); setHata(null); setBilgi(null);
    const c = await is;
    setMesgul(false);
    if (!c.ok) { setHata(c.hata); return false; }
    if (basari) setBilgi(basari);
    yukle();
    return true;
  };
  const konteynereAta = async (e: IsEmri, filoId: string) => {
    if (gecmisGun) return;
    const f = filoBul(filoId);
    if (!f) return;
    if (await calistir(aracAta(tarih, filoId, { tur: "ihracat", booking: e.booking_no, kapasite: 1 }), `${plakaBicimle(f.plaka)} → ${e.booking_no}`)) setSecili(null);
  };
  const iceAta = async (i: IcIs, filoId: string) => {
    if (gecmisGun) return;
    const f = filoBul(filoId);
    if (!f) return;
    if (await calistir(aracAta(tarih, filoId, { tur: "ic_piyasa", kaynak: i.kaynak, id: i.id }), `${plakaBicimle(f.plaka)} → ${i.no}`)) setSecili(null);
  };
  const tamamla = async () => {
    if (!taslaklar.length) return;
    if (await calistir(atamaTamamla(tarih), `${taslaklar.length} atama gönderime hazır. Mesajlar “Gönderim” sekmesinde.`)) setSekme("gonderim");
  };
  const kopyala = async (metin: string, ne: string) => {
    try { await navigator.clipboard.writeText(metin); setBilgi(`${ne} kopyalandı.`); } catch { setHata("Kopyalanamadı; metni elle seçin."); }
  };
  const grupMetni = veri ? grupMesaji(tarih, gonderilenler, veri.is_emirleri, veri.ic_isler) : "";
  const formAc = (f?: FiloAraci) => setForm(f
    ? { id: f.id, plaka: plakaBicimle(f.plaka), dorse: f.dorse_plaka ? plakaBicimle(f.dorse_plaka) : "", soforAd: f.sofor_ad || "", soforTel: f.sofor_tel || "", ikiEkipman: f.iki_ekipman, aktif: f.aktif }
    : { id: null, plaka: "", dorse: "", soforAd: "", soforTel: "", ikiEkipman: true, aktif: true });

  const buradaAta = (onAta: () => void, uygun: boolean) => (seciliArac && uygun && !gecmisGun ? (
    <button type="button" onClick={onAta} disabled={mesgul} className="inline-flex items-center gap-1 rounded-lg border border-dashed px-2 py-0.5 text-[12px] font-medium" style={{ borderColor: ACCENT, color: ACCENT }}>
      <Plus size={13} /> {plakaBicimle(seciliArac.plaka)} ata
    </button>
  ) : null);

  if (!yetkili) return <p className="p-6" style={{ color: TEXT_MUTED }}>Bu sayfa için yetkiniz yok.</p>;

  const sekmeDugmesi = (k: "gonderim" | "onay", etiket: string, sayi: number, vurgu: boolean) => (
    <button type="button" onClick={() => setSekme(k)} className="rounded-lg px-2.5 py-1 text-[12px] font-medium border"
      style={{ borderColor: sekme === k ? ACCENT : CARD_BORDER, color: sekme === k ? "#fff" : TEXT_MUTED, backgroundColor: sekme === k ? "rgba(16,185,129,0.12)" : "transparent" }}>
      {etiket}{sayi > 0 && <span className="ml-1.5 rounded-full px-1.5 text-[10.5px]" style={{ backgroundColor: vurgu ? "rgba(251,191,36,0.18)" : "rgba(148,163,184,0.15)", color: vurgu ? SARI : "#cbd5e1" }}>{sayi}</span>}
    </button>
  );

  return (
    <div className="space-y-3">
      <SayfaBasligi className="mb-1" ikon={<Truck size={20} />} baslik="Araç Atama"
        aciklama="Aracı tutup işe bırakın (telefonda: araca dokunun, sonra işteki “ata”). Tamamla ile grup ve şoför mesajları hazırlanır." />

      <div className="flex flex-wrap items-center gap-2">
        {[0, 1, 2].map((n) => {
          const g = gunEkle(bugunTr(), n);
          return (
            <button key={g} type="button" onClick={() => setTarih(g)} className="rounded-lg px-3 py-1.5 text-sm border"
              style={{ borderColor: tarih === g ? ACCENT : CARD_BORDER, color: tarih === g ? "#fff" : TEXT_MUTED, backgroundColor: tarih === g ? "rgba(16,185,129,0.12)" : "transparent" }}>
              {n === 0 ? "Bugün" : n === 1 ? "Yarın" : trTarih(g)}
            </button>
          );
        })}
        <input type="date" value={tarih} onChange={(e) => e.target.value && setTarih(e.target.value)} className="rounded-lg border px-2 py-1.5 text-sm bg-transparent text-white" style={{ borderColor: CARD_BORDER }} />
        <button type="button" onClick={yukle} className="rounded-lg p-2 border" style={{ borderColor: CARD_BORDER, color: TEXT_MUTED }} aria-label="Yenile">
          {yukleniyor ? <Loader2 size={16} className="animate-spin" /> : <RefreshCw size={16} />}
        </button>
        {veri && (
          <div className="flex flex-wrap gap-2 text-[12px]">
            <span className="rounded-lg border px-2.5 py-1.5" style={{ borderColor: CARD_BORDER, color: TEXT_MUTED }}>Görevde <b className="text-white">{gorevli}</b> / {atanabilirSayi} araç</span>
            <span className="rounded-lg border px-2.5 py-1.5" style={{ borderColor: CARD_BORDER, color: TEXT_MUTED }}>Taslak <b className="text-white">{taslaklar.length}</b> · Gönderildi <b className="text-white">{gonderilenler.length}</b></span>
          </div>
        )}
        <span className="flex-1" />
        <button type="button" onClick={tamamla} disabled={mesgul || !taslaklar.length}
          className="inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold text-white disabled:opacity-40 shadow-lg shadow-emerald-900/30" style={{ backgroundColor: ACCENT }}>
          {mesgul ? <Loader2 size={16} className="animate-spin" /> : <CheckCircle2 size={16} />} Tamamla{taslaklar.length ? ` · ${taslaklar.length} atama` : ""}
        </button>
      </div>

      {gecmisGun && <p className="rounded-lg border px-3 py-1.5 text-sm" style={{ borderColor: CARD_BORDER, color: TEXT_MUTED }}>Geçmiş gün: yalnız görüntüleme. Atama bugün ve sonrası için yapılır.</p>}
      {hata && <p className="rounded-lg border px-3 py-1.5 text-sm flex gap-2" style={{ borderColor: "#7F1D1D", color: "#FCA5A5" }}><AlertTriangle size={16} className="shrink-0 mt-0.5" />{hata}<button type="button" className="ml-auto" aria-label="Kapat" onClick={() => setHata(null)}><X size={14} /></button></p>}
      {bilgi && <p className="rounded-lg border px-3 py-1.5 text-sm flex gap-2" style={{ borderColor: "#065F46", color: "#6EE7B7" }}><CheckCircle2 size={16} className="shrink-0 mt-0.5" />{bilgi}<button type="button" className="ml-auto" aria-label="Kapat" onClick={() => setBilgi(null)}><X size={14} /></button></p>}

      {/* Filo */}
      <Bolum ikon={<Truck size={14} />} baslik="Araçlarımız"
        sag={<>
          {seciliArac && <span className="text-[12px]" style={{ color: ACCENT }}>{plakaBicimle(seciliArac.plaka)} seçildi · işteki “ata”ya dokunun</span>}
          <button type="button" onClick={() => formAc()} className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[12px]" style={{ borderColor: CARD_BORDER, color: "#fff" }}><Plus size={13} /> Araç kaydet</button>
        </>}>
        {veri && !filo.length && <p className="text-sm" style={{ color: TEXT_MUTED }}>Kayıtlı araç yok. “Araç kaydet” ile plaka ve şoför adı soyadını girin.</p>}
        <div className="grid gap-2 grid-cols-2 md:grid-cols-4 xl:grid-cols-8">
          {filo.map((f) => (
            <AracKarti key={f.id} f={f} atamalar={aracinAtamalari(f.id)} secili={secili === f.id}
              onSec={() => setSecili((s) => (s === f.id ? null : f.id))} onDuzenle={() => formAc(f)} />
          ))}
        </div>
      </Bolum>

      <div ref={anaRef} className="grid gap-3 xl:grid-cols-[1fr_1fr_minmax(360px,0.95fr)]">
        {/* Konteyner isleri */}
        <Bolum ikon={<Container size={14} />} baslik="Konteyner işleri" govdeStil={sutun} govdeSinif="pr-1"
          sag={<span className="text-[11px]" style={{ color: TEXT_MUTED }}>Yükleme planı · {veri?.is_emirleri.length ?? 0} booking</span>}>
          {veri && !veri.is_emirleri.length && <p className="text-sm" style={{ color: TEXT_MUTED }}>Bu tarih için ekipman alınacak booking yok.</p>}
          <div className="space-y-2">
            {veri?.is_emirleri.map((e) => {
              const atananlar = atamalar.filter((a) => a.tur === "ihracat" && a.anahtar === e.anahtar);
              const bos = atanabilir(e, acikAtamalar.filter((a) => a.tur === "ihracat"));
              const fark = urunFarkli(e);
              return (
                <BirakmaAlani key={e.anahtar} kimlik={e.anahtar} aktif={!gecmisGun && bos > 0} onBirak={(id) => konteynereAta(e, id)}>
                  <div className="flex items-baseline justify-between gap-2">
                    <p className="min-w-0 truncate"><span className="text-white font-semibold tracking-wide">{e.booking_no}</span>
                      <span className="text-[12px]" style={{ color: TEXT_MUTED }}> · {[e.musteri, e.varis].filter(Boolean).join(" · ")}</span></p>
                    <p className="shrink-0 text-[13px] text-white font-semibold">{e.adet}×20&apos; <span className="text-[11px] font-medium" style={{ color: bos ? SARI : "#6EE7B7" }}>{bos ? `${bos} boş` : "tamam"}</span></p>
                  </div>
                  <p className="mt-1 text-[12px] text-white flex flex-wrap items-center gap-1.5">
                    <span className="truncate max-w-[60%]">{e.urun || "—"}</span>
                    {e.urun_kaynak === "proforma" ? <Rozet metin={e.proforma_no || "Proforma"} renk="yesil" /> : e.urun_kaynak === "dosya" ? <Rozet metin="Dosya" renk="mavi" /> : <Rozet metin="Plan" renk="gri" />}
                    {fark && <span title={`Yükleme planında: ${e.plan_cinsi}`} className="inline-flex items-center gap-0.5 text-[11px]" style={{ color: SARI }}><AlertTriangle size={11} />plan: {e.plan_cinsi}</span>}
                  </p>
                  <div className="mt-1 text-[11.5px] flex flex-wrap items-center gap-x-2.5 gap-y-0.5" style={{ color: TEXT_MUTED }}>
                    <span>Boş ekp. <b className="text-slate-200 font-medium">{kisaTarih(e.bos_ekipman)}</b></span>
                    <span>Ardiyesiz <b className="text-slate-200 font-medium">{kisaTarih(e.ardiyesiz)}</b></span>
                    <span>ETD <b className="text-slate-200 font-medium">{kisaTarih(e.etd)}</b></span>
                    {depoDuzen?.anahtar === e.anahtar ? (
                      <span className="flex gap-1 w-full mt-0.5">
                        <input autoFocus value={depoDuzen.deger} onChange={(ev) => setDepoDuzen({ anahtar: e.anahtar, deger: ev.target.value })}
                          className="flex-1 rounded border px-2 py-0.5 text-white bg-transparent" style={{ borderColor: CARD_BORDER }} placeholder="Depo (boş = plandaki)" />
                        <button type="button" className="px-1.5 rounded" aria-label="Depoyu kaydet" style={{ color: ACCENT }} onClick={async () => { if (await calistir(depoKaydet(e.booking_no, depoDuzen.deger), "Depo kaydedildi.")) setDepoDuzen(null); }}><Check size={14} /></button>
                        <button type="button" className="px-1.5 rounded" aria-label="Vazgeç" style={{ color: TEXT_MUTED }} onClick={() => setDepoDuzen(null)}><X size={14} /></button>
                      </span>
                    ) : (
                      <button type="button" onClick={() => setDepoDuzen({ anahtar: e.anahtar, deger: e.depo_elle || e.depo_plan || "" })} className="inline-flex items-center gap-1 text-white" title="Depoyu düzenle">
                        <b className="font-semibold">{depoAdi(e)}</b>{e.depo_elle && <Rozet metin="elle" renk="sari" />}<Pencil size={11} style={{ color: TEXT_MUTED }} />
                      </button>
                    )}
                  </div>
                  {(atananlar.length > 0 || (seciliArac && bos > 0 && !gecmisGun)) && (
                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                      {atananlar.map((a) => (
                        <AtamaCipi key={a.id} a={a} f={filoBul(a.filo_id)} onKaldir={() => calistir(aracKaldir(a.id))}
                          onIkili={() => calistir(aracKapasite(a.id, a.kapasite === 2 ? 1 : 2))} />
                      ))}
                      {buradaAta(() => secili && konteynereAta(e, secili), bos > 0)}
                    </div>
                  )}
                </BirakmaAlani>
              );
            })}
          </div>
        </Bolum>

        {/* Ic piyasa + gemi */}
        <Bolum ikon={<Wheat size={14} />} baslik="İç piyasa işleri" govdeStil={sutun} govdeSinif="pr-1"
          sag={<span className="text-[11px]" style={{ color: TEXT_MUTED }}>Alış · satış · gemi</span>}>
          {veri && !veri.ic_isler.length && <p className="text-sm" style={{ color: TEXT_MUTED }}>Açık iç piyasa işi yok.</p>}
          <div className="space-y-3">
            {(["alis", "satis", "gemi"] as IcKaynak[]).map((k) => {
              const isler = icGrup(k);
              if (!isler.length) return null;
              return (
                <div key={k}>
                  <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide" style={{ color: TEXT_MUTED }}>{IC_KAYNAK_ADI[k]} <span className="font-normal">({isler.length})</span></p>
                  <div className="space-y-2">
                    {isler.map((i) => {
                      const atananlar = atamalar.filter((a) => a.tur === "ic_piyasa" && a.ic_kaynak === i.kaynak && a.ic_kaynak_id === i.id);
                      const yuzde = ilerleme(i);
                      return (
                        <BirakmaAlani key={`${i.kaynak}:${i.id}`} kimlik={`${i.kaynak}:${i.id}`} aktif={!gecmisGun} onBirak={(id) => iceAta(i, id)}>
                          <div className="flex items-baseline justify-between gap-2">
                            <p className="min-w-0 truncate">
                              <span className="text-white font-semibold inline-flex items-center gap-1"><span style={{ color: ACCENT }}>{IC_IKON[i.kaynak]}</span>{i.no}</span>
                              <span className="text-[12px]" style={{ color: TEXT_MUTED }}> · {[i.karsi, i.urun].filter(Boolean).join(" · ")}</span>
                            </p>
                            <p className="shrink-0 text-[12px] text-white font-semibold">{tonMetni(i.gerceklesen_kg)}{i.hedef_kg ? <span className="font-normal" style={{ color: TEXT_MUTED }}> / {tonMetni(i.hedef_kg)}</span> : null}</p>
                          </div>
                          <div className="mt-1 flex items-center gap-2">
                            {yuzde !== null && (
                              <div className="flex-1 h-1.5 rounded-full overflow-hidden" style={{ backgroundColor: CARD_BORDER }} aria-label={`İlerleme %${yuzde}`}>
                                <div className="h-full rounded-full" style={{ width: `${yuzde}%`, backgroundColor: ACCENT }} />
                              </div>
                            )}
                            <span className="shrink-0 text-[11px]" style={{ color: TEXT_MUTED }}>{i.adet} araç{yuzde !== null ? ` · %${yuzde}` : ""}</span>
                            {!i.bizim_arac && <span title="Nakliye alıcıda; kendi aracımızı atıyorsanız teslim şeklini kontrol edin." className="shrink-0"><Rozet metin="Nakliye alıcıda" renk="sari" /></span>}
                          </div>
                          {i.yer && <p className="mt-0.5 text-[11px] truncate" style={{ color: TEXT_MUTED }}>{i.yer}</p>}
                          {(atananlar.length > 0 || (seciliArac && !gecmisGun)) && (
                            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                              {atananlar.map((a) => <AtamaCipi key={a.id} a={a} onKaldir={() => calistir(aracKaldir(a.id))} />)}
                              {buradaAta(() => secili && iceAta(i, secili), true)}
                            </div>
                          )}
                        </BirakmaAlani>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </Bolum>

        {/* Gonderim + Onay */}
        <Bolum ikon={<MessageCircle size={14} />} baslik={<span className="inline-flex gap-1.5">{sekmeDugmesi("gonderim", "Gönderim", gonderilenler.length, false)}{sekmeDugmesi("onay", "Konteyner onayı", bekleyen.length, true)}</span>}
          govdeStil={sutun} govdeSinif="pr-1">
          {sekme === "gonderim" ? (
            gonderilenler.length === 0 ? (
              <p className="text-sm" style={{ color: TEXT_MUTED }}>Atamaları yapıp <b className="text-white">Tamamla</b>’ya basın; grup mesajı ve şoför mesajları burada hazırlanır.</p>
            ) : (
              <div className="space-y-3">
                <div>
                  <p className="text-[11px] mb-1" style={{ color: TEXT_MUTED }}>Gruba gidecek metin (bağlantısız)</p>
                  <pre className="whitespace-pre-wrap text-[12px] rounded-lg border p-2.5 text-white max-h-56 overflow-y-auto" style={{ borderColor: CARD_BORDER, backgroundColor: ROW_HEADER_BG }}>{grupMetni}</pre>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <a href={whatsappAdresi(grupMetni)} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[13px] font-semibold text-white" style={{ backgroundColor: "#16A34A" }}>
                      <MessageCircle size={14} /> WhatsApp&apos;ta aç
                    </a>
                    <button type="button" onClick={() => kopyala(grupMetni, "Grup metni")} className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[13px] border" style={{ borderColor: CARD_BORDER, color: TEXT_MUTED }}>
                      <ClipboardCopy size={14} /> Kopyala
                    </button>
                  </div>
                </div>
                <div className="divide-y" style={{ borderColor: CARD_BORDER }}>
                  {gonderilenler.map((a) => {
                    const f = filoBul(a.filo_id);
                    const icIs = a.tur === "ic_piyasa" ? veri?.ic_isler.find((i) => i.id === a.ic_kaynak_id && i.kaynak === a.ic_kaynak) : null;
                    const link = a.tur === "ihracat" && a.token ? ekipmanLinki(koken, a.token) : "";
                    const metin = a.tur === "ihracat" ? soforMesaji(a, link) : icSoforMesaji(a, icIs);
                    return (
                      <div key={a.id} className="py-2 text-[12.5px]">
                        <div className="flex items-center gap-2">
                          {a.plaka ? <Plaka plaka={a.plaka} kucuk /> : <span className="text-white font-medium">{aracEtiketi(a)}</span>}
                          <span className="text-white truncate">{f?.sofor_ad || ""}</span>
                          <span className="flex-1" />
                          {a.tur === "ihracat" && <Rozet metin={`${a.tamam}/${a.kapasite} foto seti`} renk={a.tamam >= a.kapasite ? "yesil" : "gri"} />}
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5">
                          <span className="truncate" style={{ color: TEXT_MUTED }}>{a.booking_no}{a.tur === "ihracat" ? ` · ${ekipmanMetni(a.kapasite)} · ${a.depo || "—"}` : a.ic_kaynak ? ` · ${IC_KAYNAK_ADI[a.ic_kaynak]}` : ""}</span>
                          <span className="flex-1" />
                          <a href={whatsappAdresi(metin, f?.sofor_tel)} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-[12px] font-semibold text-white" style={{ backgroundColor: "#16A34A" }}>
                            <MessageCircle size={13} /> Şoföre gönder
                          </a>
                          {link && <button type="button" onClick={() => kopyala(link, `${aracEtiketi(a)} bağlantısı`)} className="rounded-lg px-2 py-0.5 text-[12px] border" style={{ borderColor: CARD_BORDER, color: TEXT_MUTED }}>Bağlantı</button>}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )
          ) : (
            <div className="space-y-3">
              {!veri?.onay_yetkisi && <p className="text-[12px]" style={{ color: TEXT_MUTED }}>Onay ihracat yetkisiyle yapılır; siz yalnız durumu görürsünüz.</p>}
              {veri && !bekleyen.length && !sonOnaylar.length && <p className="text-sm" style={{ color: TEXT_MUTED }}>Henüz şoförden gelen fotoğraf yok.</p>}
              {bekleyen.map((b) => <OnayKarti key={b.id} b={b} yetkili={!!veri?.onay_yetkisi} onBitti={(m) => { setBilgi(m); yukle(); }} />)}
              {sonOnaylar.length > 0 && (
                <details>
                  <summary className="text-sm cursor-pointer" style={{ color: TEXT_MUTED }}>Son 3 gün ({sonOnaylar.length})</summary>
                  <div className="mt-2 space-y-3">
                    {sonOnaylar.map((b) => <OnayKarti key={b.id} b={b} yetkili={!!veri?.onay_yetkisi} onBitti={(m) => { setBilgi(m); yukle(); }} />)}
                  </div>
                </details>
              )}
            </div>
          )}
        </Bolum>
      </div>

      {form && <AracFormu ilk={form} onKapat={() => setForm(null)} onKaydedildi={(m) => { setForm(null); setBilgi(m); yukle(); }} />}
    </div>
  );
}

export default function AracAtamaSayfasi() {
  const { companyId, user } = useAuth();
  return (
    <AppShell>
      <AracAtamaIcerik key={`${user?.id}:${companyId}`} />
    </AppShell>
  );
}
