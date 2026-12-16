"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/lib/auth-context";
import { useToast } from "@/lib/toast-context";
import AppShell from "@/components/app-shell";
import { SayfaBasligi } from "@/components/sayfa-basligi";
import { IcPiyasaSekmeler } from "@/components/ic-piyasa-sekmeler";
import { Sheet, Loader2, AlertCircle, Download, RefreshCw, FileText, FileSignature, Upload, ArrowRight } from "lucide-react";
import { CARD_BG, CARD_BORDER, TEXT_MUTED, ACCENT, ROW_HEADER_BG } from "@/lib/theme";
import { tonYazi } from "@/lib/ic-piyasa/is-emri";
import { PARA_SEMBOL, bugunTRIso, gunTR } from "@/lib/ic-piyasa/alis";
import {
  RaporAlisGirdi, RaporAlisSatiri, RaporSatisGirdi, RaporSatisSatiri, alisSatirlari, alisToplami, satisSatirlari, satisToplami,
} from "@/lib/ic-piyasa/siparis-raporu";
import { raporExcelAdi, raporXlsx } from "@/lib/ic-piyasa/siparis-raporu-xlsx";
import { siparisRaporuOku } from "@/lib/ic-piyasa/siparis-raporu-veri";
import SayfaYukleniyor from "@/components/sayfa-yukleniyor";

/**
 * Ic Piyasa - SATIS & ALIS SIPARIS RAPORU (30.10.2026).
 * Lojistigin her gun elle hazirladigi Excel'in (SATIS + ALIS SIPARIS RAPORU)
 * sistemden uretilen hali; ayni duzende .xlsx indirilir. Satis tablosu "ic_piyasa",
 * alis tablosu "ic_alis" yetkisiyle gorunur. Hesap: lib/ic-piyasa/siparis-raporu.ts.
 * 16.12.2026 (kullanici: "Ic piyasa tiklandiginda siparis raporu sayfasi acilmali ... Excel indir butonu da orada ust
 *   kisimda olmali"): Ic Piyasa'nin OZET (acilis) sayfasi. Ustte Siparis Formu Olustur / Yukle + Excel Indir; Tamamlanan
 *   secimi, Yenile ve Ozet PDF tablolarin ustundeki arac satirinda; tablo basliklarinda "Detay" -> Is Emirleri / Alis.
 *   Hesaplar, veri okuma ve Excel / PDF ciktilari DEGISMEDI.
 */

const TAMAMLANAN_SECENEK: { gun: number; etiket: string }[] = [
  { gun: 0, etiket: "Bugün kapananlar" },
  { gun: 7, etiket: "Son 7 gün" },
  { gun: 30, etiket: "Son 30 gün" },
  { gun: -1, etiket: "Tümü" },
];

const sayi = (n: number | null | undefined) => (n === null || n === undefined ? "" : Number(n).toLocaleString("tr-TR", { maximumFractionDigits: 2 }));
const fiyat = (n: number | null | undefined, hane = 2) => (n === null || n === undefined ? "" : Number(n).toLocaleString("tr-TR", { minimumFractionDigits: hane, maximumFractionDigits: 4 }));

export default function SiparisRaporuPage() {
  const { companyId, yetkiler, loading: authLoading } = useAuth();
  const { showToast } = useToast();
  const satisYetki = !!yetkiler.sayfa_yetkileri.ic_piyasa;
  const alisYetki = !!yetkiler.sayfa_yetkileri.ic_alis;

  const [satisGirdi, setSatisGirdi] = useState<RaporSatisGirdi[]>([]);
  const [alisGirdi, setAlisGirdi] = useState<RaporAlisGirdi[]>([]);
  const [alisOkunamadi, setAlisOkunamadi] = useState(false);
  const [yukleniyor, setYukleniyor] = useState(true);
  const [hata, setHata] = useState<string | null>(null);
  const [tamamlananGun, setTamamlananGun] = useState(7);
  const [indiriliyor, setIndiriliyor] = useState(false);
  const bugun = bugunTRIso();

  const getir = useCallback(async () => {
    if (!companyId) return;
    setHata(null);
    const r = await siparisRaporuOku(companyId, alisYetki);
    if (!r.tamam) { setHata(r.hata); setYukleniyor(false); return; }
    setSatisGirdi(r.satis);
    setAlisGirdi(r.alis);
    setAlisOkunamadi(r.alisOkunamadi);
    setYukleniyor(false);
  }, [companyId, alisYetki]);

  useEffect(() => { if (!authLoading && satisYetki) getir(); }, [authLoading, satisYetki, getir]);

  const satis = useMemo(() => satisSatirlari(satisGirdi, bugun, tamamlananGun), [satisGirdi, bugun, tamamlananGun]);
  const alis = useMemo(() => alisSatirlari(alisGirdi, bugun, tamamlananGun), [alisGirdi, bugun, tamamlananGun]);
  const st = satisToplami(satis);
  const at = alisToplami(alis);

  // Ozet PDF (03.12.2026): mail ekindeki PDF'in aynisi; ekrandaki "Tamamlanan" secimiyle. Modul yalniz tiklaninca yuklenir.
  const [ozetHazirlaniyor, setOzetHazirlaniyor] = useState(false);
  const ozetIndir = async () => {
    setOzetHazirlaniyor(true);
    try {
      const [{ jsPDF }, oz] = await Promise.all([import("jspdf"), import("@/lib/ic-piyasa/siparis-raporu-ozet")]);
      oz.ozetPdfOlustur(jsPDF, oz.ozetHesapla(bugun, satis, alis, tamamlananGun)).save(oz.ozetPdfAdi(bugun));
    } catch (e) {
      showToast(`Özet PDF oluşturulamadı: ${(e as Error).message}`, "error");
    }
    setOzetHazirlaniyor(false);
  };

  const indir = async () => {
    setIndiriliyor(true);
    try {
      const blob = await raporXlsx(bugun, satis, alis, alisYetki);
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      // Dosya adi ASCII: Chromium Turkce harfli download adini reddedip "download" yapabiliyor (30.10.2026 olculdu)
      a.download = raporExcelAdi(bugun);
      document.body.appendChild(a); a.click(); a.remove();
      window.setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    } catch (e) {
      showToast(`Excel oluşturulamadı: ${(e as Error).message}`, "error");
    }
    setIndiriliyor(false);
  };

  return (
    <AppShell>
      <div className="p-4 md:p-8 max-w-[1700px] mx-auto">
        <SayfaBasligi
          ikon={<Sheet size={20} />}
          baslik="İç Piyasa"
          aciklama={`Satış & alış sipariş raporu · aktif bekleyen ve tamamlanan · ${gunTR(bugun)}`}
          sag={
            <div className="flex flex-wrap items-center gap-2">
              <button onClick={indir} disabled={indiriliyor || yukleniyor} data-testid="rapor-excel"
                className="inline-flex items-center gap-1.5 h-10 px-4 rounded-lg border text-sm font-semibold text-white hover:bg-white/5 disabled:opacity-50" style={{ borderColor: CARD_BORDER, backgroundColor: CARD_BG }}>
                {indiriliyor ? <Loader2 size={15} className="animate-spin" /> : <Download size={15} style={{ color: ACCENT }} />} Excel İndir
              </button>
              <Link href="/ic-piyasa/siparis-yukle" data-testid="rapor-siparis-yukle"
                className="inline-flex items-center gap-1.5 h-10 px-4 rounded-lg border text-sm font-medium text-white hover:bg-white/5" style={{ borderColor: CARD_BORDER, backgroundColor: CARD_BG }}>
                <Upload size={15} style={{ color: TEXT_MUTED }} /> Sipariş Formu Yükle
              </Link>
              <Link href="/ic-piyasa/siparis-formu" data-testid="rapor-siparis-olustur"
                className="inline-flex items-center gap-1.5 h-10 px-4 rounded-lg text-sm font-bold text-white hover:brightness-110" style={{ backgroundColor: ACCENT }}>
                <FileSignature size={15} /> Sipariş Formu Oluştur
              </Link>
            </div>
          }
        />
        <IcPiyasaSekmeler />

        <div className="mb-4 flex flex-wrap items-center gap-2" data-testid="rapor-arac-satiri">
          <select value={tamamlananGun} onChange={(e) => setTamamlananGun(Number(e.target.value))} aria-label="Tamamlanan siparişler"
            className="h-9 px-3 rounded-lg border text-sm text-white" style={{ backgroundColor: CARD_BG, borderColor: CARD_BORDER }}>
            {TAMAMLANAN_SECENEK.map((s) => <option key={s.gun} value={s.gun}>Tamamlanan: {s.etiket}</option>)}
          </select>
          <button onClick={getir} className="inline-flex items-center gap-1 h-9 px-3 rounded-lg border text-sm hover:bg-white/5" style={{ borderColor: CARD_BORDER, color: TEXT_MUTED }}><RefreshCw size={13} /> Yenile</button>
          <button onClick={ozetIndir} disabled={ozetHazirlaniyor || yukleniyor} data-testid="rapor-ozet-pdf"
            className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border text-sm hover:bg-white/5 disabled:opacity-50" style={{ borderColor: CARD_BORDER, color: TEXT_MUTED }}>
            {ozetHazirlaniyor ? <Loader2 size={14} className="animate-spin" /> : <FileText size={14} />} Özet PDF
          </button>
          <span className="text-xs ml-auto" style={{ color: TEXT_MUTED }}>Tamamlanan satırlar yeşil</span>
        </div>

        {hata && (
          <div className="mb-4 flex items-center gap-2 rounded-lg border px-4 py-2.5 text-sm text-red-300" style={{ borderColor: "#7F1D1D", backgroundColor: "rgba(127,29,29,0.2)" }}>
            <AlertCircle size={15} /> Rapor okunamadı: {hata} <button onClick={getir} className="underline ml-auto">Yeniden dene</button>
          </div>
        )}

        {yukleniyor ? (
          <SayfaYukleniyor boyut={26} />
        ) : (
          <div className="space-y-6">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <Kutu e="Satış · aktif sipariş" d={String(st.satir - st.tamamlanan)} a={`${st.tamamlanan} tamamlanan gösteriliyor`} />
              <Kutu e="Satış · sevk bekleyen" d={tonYazi(st.bekleyenKg)} a={`sevk edilen ${tonYazi(st.gerceklesenKg)}`} renk="text-sky-400" />
              {alisYetki && <Kutu e="Alış · aktif sipariş" d={String(at.satir - at.tamamlanan)} a={`${at.tamamlanan} tamamlanan gösteriliyor`} />}
              {alisYetki && <Kutu e="Alış · teslim bekleyen" d={tonYazi(at.bekleyenKg)} a={`teslim alınan ${tonYazi(at.gerceklesenKg)}`} renk="text-amber-400" />}
            </div>

            <RaporTablosu baslik="SATIŞ SİPARİŞ RAPORU (AKTİF BEKLEYEN & TAMAMLANAN)" bos="Aktif satış siparişi yok."
              detay={{ href: "/ic-piyasa/is-emirleri", etiket: "Satış - Detay", aciklama: "İş Emirleri sayfasını açar" }}
              basliklar={["No", "Fiş Tarihi", "Cari Hesap Ünvanı", "Sipariş No", "Malzeme Açıklaması", "Birim", "Sipariş Miktarı (kg)", "Sevk Edilen (kg)", "Bekleyen (kg)", "Birim Fiyat", "Vade", "Toplam Tutar", "Termin", "Teslim / Satış", "Sistem No"]}
              sagaYasli={[0, 6, 7, 8, 9, 11]}
              satirlar={satis.map((s: RaporSatisSatiri, i) => ({
                tamam: s.tamamlandi, key: s.id,
                hucreler: [String(i + 1), gunTR(s.fisTarihi), s.cari, s.siparisNo, s.malzeme, s.birim,
                  s.siparisKg !== null ? sayi(s.siparisKg) : (s.siparisArac ? `${s.siparisArac} araç` : ""),
                  sayi(s.sevkKg), sayi(s.bekleyenKg), fiyat(s.birimFiyat), s.vade, fiyat(s.tutar), s.termin, s.teslim, s.kayitNo],
              }))}
              toplam={["", "", "", "", "", "TOPLAM", sayi(st.siparisKg), sayi(st.gerceklesenKg), sayi(st.bekleyenKg), "", "", fiyat(st.tutar.TRY ?? null), "", "", ""]}
            />

            {alisYetki ? (
              alisOkunamadi ? (
                <p className="text-sm text-amber-300 flex items-center gap-2"><AlertCircle size={14} /> Alış tablosu okunamadı (veritabanı güncellemesi uygulanmamış olabilir).</p>
              ) : (
                <RaporTablosu baslik="ALIŞ SİPARİŞ RAPORU (AKTİF BEKLEYEN & TAMAMLANAN)" bos="Aktif alış siparişi yok."
                  detay={{ href: "/ic-piyasa/alis", etiket: "Alış - Detay", aciklama: "Alış sayfasını açar" }}
                  basliklar={["No", "Fiş Tarihi", "Cari Hesap Ünvanı", "Sipariş No", "Malzeme Açıklaması", "Birim", "Sipariş Miktarı (kg)", "Teslim Alınan (kg)", "Bekleyen (kg)", "Birim Fiyat", "Vade", "Termin", "Teslim / Alım", "Toplam Tutar", "Sistem No"]}
                  sagaYasli={[0, 6, 7, 8, 9, 13]}
                  satirlar={alis.map((a: RaporAlisSatiri, i) => ({
                    tamam: a.tamamlandi, key: a.id,
                    hucreler: [String(i + 1), gunTR(a.fisTarihi), a.cari, a.siparisNo, a.malzeme, a.birim, sayi(a.siparisKg), sayi(a.alinanKg), sayi(a.bekleyenKg),
                      a.birimFiyat === null ? "" : `${fiyat(a.birimFiyat, a.paraBirimi === "TRY" ? 2 : 4)}${a.paraBirimi === "TRY" ? "" : ` ${PARA_SEMBOL[a.paraBirimi]}`}`,
                      a.vade, a.termin ? gunTR(a.termin) : "", a.teslim,
                      a.tutar === null ? "" : `${fiyat(a.tutar)}${a.paraBirimi === "TRY" ? "" : ` ${PARA_SEMBOL[a.paraBirimi]}`}`, a.kayitNo],
                  }))}
                  toplam={["", "", "", "", "", "TOPLAM", sayi(at.siparisKg), sayi(at.gerceklesenKg), sayi(at.bekleyenKg), "", "", "", "",
                    Object.entries(at.tutar).map(([p, t]) => `${fiyat(t)} ${PARA_SEMBOL[p as keyof typeof PARA_SEMBOL] || p}`).join(" + "), ""]}
                />
              )
            ) : (
              <p className="text-xs" style={{ color: TEXT_MUTED }}>Alış tablosu &quot;İç Piyasa Alış&quot; yetkisi olanlara görünür.</p>
            )}
          </div>
        )}
      </div>
    </AppShell>
  );
}

function Kutu({ e, d, a, renk = "text-white" }: { e: string; d: string; a: string; renk?: string }) {
  return (
    <div className="rounded-xl border p-4" style={{ backgroundColor: CARD_BG, borderColor: CARD_BORDER }}>
      <p className="text-[10px] font-bold uppercase tracking-wider mb-1" style={{ color: TEXT_MUTED }}>{e}</p>
      <p className={`text-xl font-bold ${renk}`}>{d}</p>
      <p className="text-[11px] mt-0.5" style={{ color: TEXT_MUTED }}>{a}</p>
    </div>
  );
}

/**
 * Uzun metin sutunlari satir kirabilir (cari / siparis no / malzeme; 12-13: satista termin / teslim, alista teslim); digerleri
 * tek satir. 16.12.2026 (kullanici: "Toplam Tutar, Termin, Teslim / Satis, Sistem No ekranda gozukmuyor, saga kaydirmak zorunda
 * kaliyoruz"): %125 olcekli 1920 ekranda (1536 px) tablo 1548 px'ti, alan 1177 px. Alt sinirlar dusuruldu, basliklar satir
 * kirar, hucre dolgusu daraldi -> 15 sutun yatay kaydirmasiz sigar. Daha dar ekranda yatay kaydirma yedek olarak kalir.
 */
const GENIS_SUTUN: Record<number, string> = { 2: "min-w-[140px]", 3: "min-w-[90px]", 4: "min-w-[100px]", 12: "min-w-[56px]", 13: "min-w-[60px]" };

function RaporTablosu({ baslik, basliklar, satirlar, toplam, sagaYasli, bos, detay }: {
  baslik: string; basliklar: string[]; satirlar: { key: string; tamam: boolean; hucreler: string[] }[]; toplam: string[]; sagaYasli: number[]; bos: string;
  /** 16.12.2026: baslik sagindaki "Detay" baglantisi (Is Emirleri / Alis) */
  detay?: { href: string; etiket: string; aciklama: string };
}) {
  return (
    <section className="rounded-xl border overflow-hidden" style={{ backgroundColor: CARD_BG, borderColor: CARD_BORDER }} aria-label={baslik}>
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 border-b" style={{ borderColor: CARD_BORDER }}>
        <h2 className="text-sm font-bold text-white">{baslik}</h2>
        {detay && (
          <Link href={detay.href} title={detay.aciklama} className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border text-sm font-semibold hover:bg-white/5"
            style={{ borderColor: "rgba(16,185,129,0.45)", color: "#34D399" }}>
            {detay.etiket} <ArrowRight size={14} />
          </Link>
        )}
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse min-w-[1000px]">
          <thead style={{ backgroundColor: ROW_HEADER_BG }}>
            <tr>{basliklar.map((b, i) => <th key={b} className={`px-[5px] py-1.5 align-bottom leading-tight text-[10px] font-semibold uppercase tracking-wide ${sagaYasli.includes(i) ? "text-right" : ""}`} style={{ color: TEXT_MUTED }}>{b}</th>)}</tr>
          </thead>
          <tbody>
            {satirlar.length === 0 ? (
              <tr><td colSpan={basliklar.length} className="px-4 py-6 text-center text-sm" style={{ color: TEXT_MUTED }}>{bos}</td></tr>
            ) : satirlar.map((s) => (
              <tr key={s.key} className="border-t" style={{ borderColor: CARD_BORDER, backgroundColor: s.tamam ? "rgba(16,185,129,0.16)" : undefined }} data-tamam={s.tamam ? "1" : "0"}>
                {s.hucreler.map((h, i) => (
                  <td key={i} className={`px-[5px] py-2 text-xs ${sagaYasli.includes(i) ? "text-right whitespace-nowrap" : ""} ${GENIS_SUTUN[i] || "whitespace-nowrap"} ${s.tamam ? "text-emerald-100" : "text-white"}`}>{h || <span style={{ color: TEXT_MUTED }}>—</span>}</td>
                ))}
              </tr>
            ))}
          </tbody>
          {satirlar.length > 0 && (
            <tfoot>
              <tr className="border-t" style={{ borderColor: CARD_BORDER, backgroundColor: ROW_HEADER_BG }}>
                {toplam.map((h, i) => <td key={i} className={`px-[5px] py-2 text-xs font-bold text-white ${sagaYasli.includes(i) || h === "TOPLAM" ? "text-right whitespace-nowrap" : ""}`}>{h}</td>)}
              </tr>
            </tfoot>
          )}
        </table>
      </div>
    </section>
  );
}
