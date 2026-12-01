"use client";

/**
 * ARAC ATAMA PANELI (02.12.2026, Faz 1 - ihracat). Yetki: "kantar" (Suleyman Bey / lojistik, kantar, operasyon);
 * onay "ihracatlar". Kurallar tek yerde: migration 20261202100000 (+ 20261202110000 urun), saf metinler lib/arac-atama/kurallar.ts.
 * Kullanici: "Arac atama, aktif is emirleri ve konteynerlerin yer aldigi bir yonetim paneli. Tasinabilir kamyon butonu;
 * tutup surukleyerek ilgili is emrine goturebilmeli, 'tamamla'ya basacak. WhatsApp'ta gruba linksiz yonlendirme metni,
 * linkler soforlere tek tek. Tek dorseye iki ekipman '2x'. Depo (yukleme planindan) panelde elle degistirilebilmeli."
 * Konteyner numarasi YALNIZ ofis onayiyla (fotograf yaninda, kontrol hanesi) konteyner listesine yazilir.
 */
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { AlertTriangle, Camera, Check, CheckCircle2, ClipboardCopy, Loader2, MessageCircle, Pencil, Plus, RefreshCw, Truck, X } from "lucide-react";
import AppShell from "@/components/app-shell";
import { SayfaBasligi } from "@/components/sayfa-basligi";
import { useAuth } from "@/lib/auth-context";
import { ACCENT, CARD_BG, CARD_BORDER, ROW_HEADER_BG, TEXT_MUTED } from "@/lib/theme";
import { kontrolHanesi, konteynerGecerli } from "@/lib/konteyner-no";
import { aracAta, aracAtamaVeri, aracKaldir, aracKapasite, atamaTamamla, bildirimAktar, bildirimOnayla, bildirimReddet, depoKaydet, fotoBaglantilari, yenidenOku as okumaYenile, type RpcSonucu } from "@/lib/arac-atama/veri";
import {
  atanabilir, depoAdi, ekipmanLinki, ekipmanMetni, grupMesaji, soforMesaji, trTarih, urunFarkli, whatsappAdresi,
  type Atama, type IsEmri,
} from "@/lib/arac-atama/kurallar";

type Bildirim = {
  id: string; booking_no: string; anahtar: string; arac_no: number; tarih: string; sefer: number; sira: number; fotolar: string[];
  durum: "onay_bekliyor" | "onaylandi" | "reddedildi"; okuma_durumu: "bekliyor" | "okundu" | "okunamadi";
  okunan_konteyner: string | null; okunan_muhur: string | null; okuma: { uyarilar?: string[]; kesin?: boolean; tip?: string | null; daraKg?: number | null; hata?: string | null } | null;
  konteyner_no: string | null; muhur_no: string | null; kontrol_hanesi_elle: boolean; onaylayan: string | null; aktarildi: boolean; red_nedeni: string | null;
};
type Veri = { tarih: string; onay_yetkisi: boolean; is_emirleri: IsEmri[]; atamalar: Atama[]; bildirimler: Bildirim[] };
type HavuzAraci = { anahtar: string; kapasite: 1 | 2 };

const bugunTr = () => new Date().toLocaleDateString("en-CA", { timeZone: "Europe/Istanbul" });
const gunEkle = (iso: string, n: number) => { const d = new Date(`${iso}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };

function Rozet({ metin, renk }: { metin: string; renk: "yesil" | "sari" | "gri" | "kirmizi" | "mavi" }) {
  const r = { yesil: ["rgba(16,185,129,0.14)", "#6EE7B7"], sari: ["rgba(251,191,36,0.14)", "#FCD34D"], gri: ["rgba(148,163,184,0.12)", "#94A3B8"], kirmizi: ["rgba(239,68,68,0.14)", "#FCA5A5"], mavi: ["rgba(96,165,250,0.14)", "#93C5FD"] }[renk];
  return <span className="inline-flex items-center h-5 px-2 rounded-full text-[11px] font-medium whitespace-nowrap" style={{ backgroundColor: r[0], color: r[1] }}>{metin}</span>;
}

function KamyonKarti({ kapasite, secili, onIkili, onSil, onSec, surukle }: { kapasite: 1 | 2; secili: boolean; onIkili: () => void; onSil: () => void; onSec: () => void; surukle: (e: React.DragEvent) => void }) {
  return (
    <div draggable onDragStart={surukle} onClick={onSec} role="button" tabIndex={0} onKeyDown={(e) => { if (e.key === "Enter") onSec(); }}
      className="flex items-center gap-2 rounded-lg border px-3 py-2 cursor-grab select-none active:cursor-grabbing"
      style={{ backgroundColor: secili ? "rgba(16,185,129,0.12)" : ROW_HEADER_BG, borderColor: secili ? ACCENT : CARD_BORDER }}>
      <Truck size={18} style={{ color: ACCENT }} />
      <span className="text-sm text-white font-medium">{ekipmanMetni(kapasite)}</span>
      <button type="button" onClick={(e) => { e.stopPropagation(); onIkili(); }} className="ml-1 text-[11px] px-1.5 py-0.5 rounded border"
        style={{ borderColor: kapasite === 2 ? "#FCD34D" : CARD_BORDER, color: kapasite === 2 ? "#FCD34D" : TEXT_MUTED }} aria-label="2x">2x</button>
      <button type="button" onClick={(e) => { e.stopPropagation(); onSil(); }} aria-label="Kamyonu kaldır" style={{ color: TEXT_MUTED }}><X size={14} /></button>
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
        <span style={{ color: TEXT_MUTED }}>Araç {b.arac_no} · {trTarih(b.tarih)}{b.sefer > 1 ? ` · ${b.sefer}. sefer` : ""}{b.sira > 1 ? ` · ${b.sira}. konteyner` : ""}</span>
        {b.durum === "onay_bekliyor" && <Rozet metin="Onay bekliyor" renk="sari" />}
        {b.durum === "onaylandi" && <Rozet metin={b.aktarildi ? "Onaylandı · dosyada" : "Onaylandı · dosya bekleniyor"} renk={b.aktarildi ? "yesil" : "mavi"} />}
        {b.durum === "reddedildi" && <Rozet metin="Reddedildi" renk="kirmizi" />}
        {b.okuma_durumu === "bekliyor" && b.durum === "onay_bekliyor" && <Rozet metin="Okunuyor…" renk="gri" />}
        {b.okuma?.kesin && b.durum === "onay_bekliyor" && <Rozet metin="Okuma tutarlı" renk="yesil" />}
      </div>
      <div className="grid grid-cols-3 gap-2 mb-3">
        {urller.map((u) => (
          // eslint-disable-next-line @next/next/no-img-element
          <img key={u} src={u} alt="Ekipman fotoğrafı" className="w-full h-28 object-cover rounded-lg cursor-zoom-in" onClick={() => setBuyuk(u)} />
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

function AracAtamaIcerik() {
  const { yetkiler } = useAuth();
  const yetkili = !!(yetkiler.sayfa_yetkileri.kantar || yetkiler.sayfa_yetkileri.ihracatlar);
  const [tarih, setTarih] = useState(bugunTr());
  const [veri, setVeri] = useState<Veri | null>(null);
  const [yukleniyor, setYukleniyor] = useState(false);
  const [hata, setHata] = useState<string | null>(null);
  const [bilgi, setBilgi] = useState<string | null>(null);
  const [havuz, setHavuz] = useState<HavuzAraci[]>([{ anahtar: "k1", kapasite: 1 }, { anahtar: "k2", kapasite: 1 }, { anahtar: "k3", kapasite: 2 }]);
  const [secili, setSecili] = useState<string | null>(null);
  const [uzerinde, setUzerinde] = useState<string | null>(null);
  const [depoDuzen, setDepoDuzen] = useState<{ anahtar: string; deger: string } | null>(null);
  const [mesgul, setMesgul] = useState(false);
  const koken = typeof window !== "undefined" ? window.location.origin : "";

  const yukle = useCallback(async () => {
    setYukleniyor(true); setHata(null);
    const c = await aracAtamaVeri<Veri>(tarih);
    setYukleniyor(false);
    if (!c.ok) { setHata(c.hata); return; }
    setVeri(c.veri);
  }, [tarih]);
  useEffect(() => { if (yetkili) yukle(); }, [yetkili, yukle]);

  const taslaklar = useMemo(() => veri?.atamalar.filter((a) => a.durum === "taslak") ?? [], [veri]);
  const gonderilenler = useMemo(() => veri?.atamalar.filter((a) => a.durum === "gonderildi") ?? [], [veri]);
  const bekleyen = useMemo(() => veri?.bildirimler.filter((b) => b.durum === "onay_bekliyor" || (b.durum === "onaylandi" && !b.aktarildi)) ?? [], [veri]);
  const sonOnaylar = useMemo(() => veri?.bildirimler.filter((b) => !(b.durum === "onay_bekliyor" || (b.durum === "onaylandi" && !b.aktarildi))) ?? [], [veri]);
  const gecmisGun = tarih < bugunTr();

  const ata = async (e: IsEmri, kamyonAnahtar: string) => {
    const k = havuz.find((x) => x.anahtar === kamyonAnahtar);
    if (!k || gecmisGun) return;
    setMesgul(true); setHata(null); setBilgi(null);
    const c = await aracAta(tarih, e.booking_no, k.kapasite);
    setMesgul(false);
    if (!c.ok) { setHata(c.hata); return; }
    setHavuz((h) => h.filter((x) => x.anahtar !== kamyonAnahtar));
    setSecili(null);
    yukle();
  };
  const calistir = async (is: Promise<RpcSonucu>, basari?: string) => {
    setMesgul(true); setHata(null); setBilgi(null);
    const c = await is;
    setMesgul(false);
    if (!c.ok) { setHata(c.hata); return false; }
    if (basari) setBilgi(basari);
    yukle();
    return true;
  };
  const tamamla = async () => {
    if (!taslaklar.length) return;
    await calistir(atamaTamamla(tarih), `${taslaklar.length} araç için bağlantılar oluştu. Grup mesajını ve her şoförün bağlantısını aşağıdan WhatsApp'a gönderin.`);
  };
  const kopyala = async (metin: string, ne: string) => {
    try { await navigator.clipboard.writeText(metin); setBilgi(`${ne} kopyalandı.`); } catch { setHata("Kopyalanamadı; metni elle seçin."); }
  };
  const grupMetni = veri ? grupMesaji(tarih, gonderilenler, veri.is_emirleri) : "";

  if (!yetkili) return <p className="p-6" style={{ color: TEXT_MUTED }}>Bu sayfa için yetkiniz yok.</p>;

  return (
    <div className="space-y-5">
      <SayfaBasligi ikon={<Truck size={20} />} baslik="Araç Atama"
        aciklama="Kamyonu sürükleyip iş emrine bırakın, Tamamla'ya basın; grup mesajı ve her şoförün bağlantısı hazırlanır." />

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
      </div>

      {hata && <p className="rounded-lg border px-3 py-2 text-sm flex gap-2" style={{ borderColor: "#7F1D1D", color: "#FCA5A5" }}><AlertTriangle size={16} className="shrink-0 mt-0.5" />{hata}</p>}
      {bilgi && <p className="rounded-lg border px-3 py-2 text-sm flex gap-2" style={{ borderColor: "#065F46", color: "#6EE7B7" }}><CheckCircle2 size={16} className="shrink-0 mt-0.5" />{bilgi}</p>}

      {/* Arac havuzu */}
      <section className="rounded-xl border p-3" style={{ backgroundColor: CARD_BG, borderColor: CARD_BORDER }}>
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-semibold text-white mr-1">Araçlar</span>
          {havuz.map((k) => (
            <KamyonKarti key={k.anahtar} kapasite={k.kapasite} secili={secili === k.anahtar}
              onIkili={() => setHavuz((h) => h.map((x) => (x.anahtar === k.anahtar ? { ...x, kapasite: x.kapasite === 2 ? 1 : 2 } : x)))}
              onSil={() => setHavuz((h) => h.filter((x) => x.anahtar !== k.anahtar))}
              onSec={() => setSecili((s) => (s === k.anahtar ? null : k.anahtar))}
              surukle={(e) => { e.dataTransfer.setData("text/plain", k.anahtar); e.dataTransfer.effectAllowed = "move"; }} />
          ))}
          <button type="button" onClick={() => setHavuz((h) => [...h, { anahtar: `k${Date.now()}`, kapasite: 1 }])}
            className="inline-flex items-center gap-1 rounded-lg border border-dashed px-3 py-2 text-sm" style={{ borderColor: CARD_BORDER, color: TEXT_MUTED }}>
            <Plus size={15} /> Kamyon
          </button>
        </div>
        <p className="mt-2 text-[11px]" style={{ color: TEXT_MUTED }}>Kamyonu tutup iş emrine bırakın (telefonda: kamyona dokunun, sonra iş emrindeki &quot;Buraya ata&quot;). 2x = tek dorseye iki ekipman.</p>
      </section>

      {/* Is emirleri */}
      <section className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {veri && !veri.is_emirleri.length && <p className="text-sm" style={{ color: TEXT_MUTED }}>Bu tarih için yükleme planında ekipman alınacak booking yok.</p>}
        {veri?.is_emirleri.map((e) => {
          const atananlar = veri.atamalar.filter((a) => a.anahtar === e.anahtar);
          const bos = atanabilir(e, veri.atamalar.filter((a) => a.durum === "taslak" || a.durum === "gonderildi"));
          const fark = urunFarkli(e);
          return (
            <div key={e.anahtar}
              onDragOver={(ev) => { ev.preventDefault(); setUzerinde(e.anahtar); }} onDragLeave={() => setUzerinde(null)}
              onDrop={(ev) => { ev.preventDefault(); setUzerinde(null); const k = ev.dataTransfer.getData("text/plain"); if (k) ata(e, k); }}
              className="rounded-xl border p-3 transition-colors"
              style={{ backgroundColor: uzerinde === e.anahtar ? "rgba(16,185,129,0.08)" : CARD_BG, borderColor: uzerinde === e.anahtar ? ACCENT : CARD_BORDER }}>
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-white font-semibold tracking-wide">{e.booking_no}</p>
                  <p className="text-[12px] truncate" style={{ color: TEXT_MUTED }}>{[e.musteri, e.varis].filter(Boolean).join(" · ")}</p>
                </div>
                <div className="text-right shrink-0">
                  <p className="text-white font-semibold">{e.adet} × 20&apos;</p>
                  <p className="text-[11px]" style={{ color: bos ? "#FCD34D" : "#6EE7B7" }}>{bos ? `${bos} atanacak` : "Hepsi atandı"}</p>
                </div>
              </div>
              <p className="mt-2 text-[12px] text-white">
                {e.urun || "—"} {e.urun_kaynak === "proforma" ? <Rozet metin={`Proforma${e.proforma_no ? ` · ${e.proforma_no}` : ""}`} renk="yesil" /> : e.urun_kaynak === "dosya" ? <Rozet metin="Dosya" renk="mavi" /> : <Rozet metin="Yükleme planı" renk="gri" />}
              </p>
              {fark && <p className="text-[11px] flex gap-1 mt-0.5" style={{ color: "#FCD34D" }}><AlertTriangle size={12} className="shrink-0 mt-0.5" />Yükleme planında: {e.plan_cinsi}</p>}
              <div className="mt-2 text-[12px] flex flex-wrap gap-x-3 gap-y-0.5" style={{ color: TEXT_MUTED }}>
                <span>Boş ekipman {trTarih(e.bos_ekipman)}</span><span>Ardiyesiz {trTarih(e.ardiyesiz)}</span><span>ETD {trTarih(e.etd)}</span>
                {e.gemi && <span>{e.gemi}</span>}{e.mevcut > 0 && <span>Dosyada {e.mevcut} konteyner</span>}
              </div>
              <div className="mt-2 text-[12px]">
                {depoDuzen?.anahtar === e.anahtar ? (
                  <div className="flex gap-1">
                    <input autoFocus value={depoDuzen.deger} onChange={(ev) => setDepoDuzen({ anahtar: e.anahtar, deger: ev.target.value })}
                      className="flex-1 rounded border px-2 py-1 text-white bg-transparent" style={{ borderColor: CARD_BORDER }} placeholder="Depo (boş = plandaki)" />
                    <button type="button" className="px-2 rounded" style={{ color: ACCENT }} onClick={async () => { if (await calistir(depoKaydet(e.booking_no, depoDuzen.deger), "Depo kaydedildi.")) setDepoDuzen(null); }}><Check size={15} /></button>
                    <button type="button" className="px-2 rounded" style={{ color: TEXT_MUTED }} onClick={() => setDepoDuzen(null)}><X size={15} /></button>
                  </div>
                ) : (
                  <button type="button" onClick={() => setDepoDuzen({ anahtar: e.anahtar, deger: e.depo_elle || e.depo_plan || "" })} className="inline-flex items-center gap-1 text-white">
                    Depo: <b>{depoAdi(e)}</b>{e.depo_elle && <Rozet metin="elle" renk="sari" />}<Pencil size={12} style={{ color: TEXT_MUTED }} />
                  </button>
                )}
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {atananlar.map((a) => (
                  <span key={a.id} className="inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[12px]" style={{ borderColor: a.durum === "gonderildi" ? "#065F46" : CARD_BORDER, color: "#fff" }}>
                    <Truck size={13} style={{ color: a.durum === "gonderildi" ? ACCENT : TEXT_MUTED }} /> Araç {a.arac_no}
                    {a.durum === "taslak" ? (
                      <button type="button" className="text-[11px] px-1 rounded border" style={{ borderColor: a.kapasite === 2 ? "#FCD34D" : CARD_BORDER, color: a.kapasite === 2 ? "#FCD34D" : TEXT_MUTED }}
                        onClick={() => calistir(aracKapasite(a.id, a.kapasite === 2 ? 1 : 2))}>2x</button>
                    ) : a.kapasite === 2 ? <span className="text-[11px]" style={{ color: "#FCD34D" }}>2x</span> : null}
                    {a.durum === "gonderildi" && <span className="text-[11px]" style={{ color: TEXT_MUTED }}><Camera size={11} className="inline" /> {a.tamam}/{a.kapasite}</span>}
                    {a.bildirim === 0 && <button type="button" aria-label="Kaldır" style={{ color: TEXT_MUTED }} onClick={() => calistir(aracKaldir(a.id))}><X size={13} /></button>}
                  </span>
                ))}
                {secili && bos > 0 && !gecmisGun && (
                  <button type="button" onClick={() => ata(e, secili)} disabled={mesgul} className="rounded-md border border-dashed px-2 py-1 text-[12px]" style={{ borderColor: ACCENT, color: ACCENT }}>Buraya ata</button>
                )}
              </div>
            </div>
          );
        })}
      </section>

      {taslaklar.length > 0 && (
        <div className="sticky bottom-3 z-10 flex justify-end">
          <button type="button" onClick={tamamla} disabled={mesgul} className="inline-flex items-center gap-2 rounded-xl px-5 py-3 text-sm font-semibold text-white shadow-lg" style={{ backgroundColor: ACCENT }}>
            {mesgul ? <Loader2 size={16} className="animate-spin" /> : <CheckCircle2 size={16} />} Tamamla · {taslaklar.length} araç
          </button>
        </div>
      )}

      {/* Gonderim */}
      {gonderilenler.length > 0 && (
        <section className="rounded-xl border p-4 space-y-3" style={{ backgroundColor: CARD_BG, borderColor: CARD_BORDER }}>
          <p className="text-white font-semibold">WhatsApp · {trTarih(tarih)}</p>
          <div>
            <p className="text-[12px] mb-1" style={{ color: TEXT_MUTED }}>Gruba gidecek metin (bağlantısız)</p>
            <pre className="whitespace-pre-wrap text-[13px] rounded-lg border p-3 text-white" style={{ borderColor: CARD_BORDER, backgroundColor: ROW_HEADER_BG }}>{grupMetni}</pre>
            <div className="mt-2 flex gap-2">
              <a href={whatsappAdresi(grupMetni)} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-semibold text-white" style={{ backgroundColor: "#16A34A" }}>
                <MessageCircle size={15} /> WhatsApp&apos;ta aç (grubu seçin)
              </a>
              <button type="button" onClick={() => kopyala(grupMetni, "Grup metni")} className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm border" style={{ borderColor: CARD_BORDER, color: TEXT_MUTED }}>
                <ClipboardCopy size={15} /> Kopyala
              </button>
            </div>
          </div>
          <div className="divide-y" style={{ borderColor: CARD_BORDER }}>
            {gonderilenler.map((a) => {
              const link = a.token ? ekipmanLinki(koken, a.token) : "";
              const metin = soforMesaji(a, link);
              return (
                <div key={a.id} className="py-2 flex flex-wrap items-center gap-2 text-sm">
                  <span className="text-white font-medium w-20">Araç {a.arac_no}</span>
                  <span style={{ color: TEXT_MUTED }}>{a.booking_no} · {ekipmanMetni(a.kapasite)} · {a.depo || "—"}</span>
                  <Rozet metin={`${a.tamam}/${a.kapasite} fotoğraf seti`} renk={a.tamam >= a.kapasite ? "yesil" : "gri"} />
                  <span className="flex-1" />
                  <a href={whatsappAdresi(metin)} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[13px] font-semibold text-white" style={{ backgroundColor: "#16A34A" }}>
                    <MessageCircle size={14} /> Şoföre gönder
                  </a>
                  <button type="button" onClick={() => kopyala(link, `Araç ${a.arac_no} bağlantısı`)} className="rounded-lg px-2 py-1 text-[13px] border" style={{ borderColor: CARD_BORDER, color: TEXT_MUTED }}>Bağlantıyı kopyala</button>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Onay */}
      <section className="space-y-3">
        <p className="text-white font-semibold">Konteyner onayı {bekleyen.length > 0 && <Rozet metin={`${bekleyen.length} bekliyor`} renk="sari" />}</p>
        {!veri?.onay_yetkisi && <p className="text-[12px]" style={{ color: TEXT_MUTED }}>Onay ihracat yetkisiyle yapılır; siz yalnız durumu görürsünüz.</p>}
        {veri && !bekleyen.length && !sonOnaylar.length && <p className="text-sm" style={{ color: TEXT_MUTED }}>Henüz şoförden gelen fotoğraf yok.</p>}
        <div className="grid gap-3 lg:grid-cols-2">
          {bekleyen.map((b) => <OnayKarti key={b.id} b={b} yetkili={!!veri?.onay_yetkisi} onBitti={(m) => { setBilgi(m); yukle(); }} />)}
        </div>
        {sonOnaylar.length > 0 && (
          <details>
            <summary className="text-sm cursor-pointer" style={{ color: TEXT_MUTED }}>Son 3 gün ({sonOnaylar.length})</summary>
            <div className="mt-2 grid gap-3 lg:grid-cols-2">
              {sonOnaylar.map((b) => <OnayKarti key={b.id} b={b} yetkili={!!veri?.onay_yetkisi} onBitti={(m) => { setBilgi(m); yukle(); }} />)}
            </div>
          </details>
        )}
      </section>
    </div>
  );
}

export default function AracAtamaSayfasi() {
  return (
    <AppShell>
      <AracAtamaIcerik />
    </AppShell>
  );
}
