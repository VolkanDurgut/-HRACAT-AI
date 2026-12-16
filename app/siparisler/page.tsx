"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { AlertTriangle, CalendarDays, CheckCircle2, ClipboardList, Clock, Download, FilePlus2, FileSpreadsheet, Hourglass, Link2, Package, Pencil, RefreshCw, Search, Ship, Trash2, Upload } from "lucide-react";
import { ConfirmDialog } from "@/components/confirm-dialog";
import AppShell from "@/components/app-shell";
import { SayfaBasligi } from "@/components/sayfa-basligi";
import { EmptyState } from "@/components/empty-state";
import SayfaYukleniyor from "@/components/sayfa-yukleniyor";
import { bellekAnahtari, useBellekDurumu } from "@/lib/bellek";
import { okumayiIzle } from "@/lib/okumayi-izle";
import { useAuth } from "@/lib/auth-context";
import {
  BOLUM_BASLIGI, BOLUM_ETIKETI, DURUM_ADI, ON_ODEME_DEGISIR, blNoGosterimi, bolumTuru, bugunIst, yuklemeDevamMi, turetilmisSatir, planBloklari, planGorunumu, planKalemleri, saat, siparisBolumleri,
  siparisBolumu, siparisOzeti, trTarih, type PlanBlogu, type PlanSatiri, type SiparisBolumu, type SiparisDurum, type SiparisSatiri,
} from "@/lib/siparis/liste";
import {
  aramaNorm, kismiBooking, panelBaglantisi, pazarBaglantisi, planAramaMetni, satirSekmesi, sekmeSayilari, sekmeyeAit, siparisAra, siparisSekmesi, tekrarSekmesi, VARSAYILAN_SIPARIS_SEKMESI, type ListeSekmesi, type SiparisSekme,
} from "@/lib/siparis/gorunum";
import { tutarsizliklariOku, type Tutarsizlik } from "@/lib/veri-tutarsizliklari";
import { SekmeCubugu, type SekmeOgesi } from "@/components/erp/sekme-cubugu";
import { useUrlSekmesi } from "@/components/erp/use-url-sekmesi";
import { SecilebilirOzetKarti } from "@/components/erp/ozet-karti";
import { DAGITIM_DURUM_METNI, KILIT_METNI, type OnOdemeDagitimi } from "@/lib/on-odeme";
import { kalanOdemeleri, kalanToplami, type BakiyeBilgisi, type KalanOdeme } from "@/lib/siparis/odeme";
import { bakiyeDurumuOku, planBekleyenDurumlariOku, eslesmeyenleriOku, onayImzaliKaydet, onOdemeDagilimiOku, onOdemeKaydet, siparisEslesmeKaldir, siparisListesiOku, siparisSatiriSil, siparisSilinebilir, yuklemePlaniOku, yuklemedekiDosyalarOku, fiyatKalemleriOku, navlunTeklifDuzelt, type EslesmeyenSatir } from "@/lib/siparis/veri";
import { EslesmeyenSerit } from "@/components/siparis/eslesmeyen-serit";
import { RezervasyonBekleyenPaneli } from "@/components/siparis/rezervasyon-bekleyen";
import { PlanRezervasyonPenceresi } from "@/components/siparis/plan-rezervasyon-penceresi";
import { limanNavlunlari, planBookingAksiyonu, rezSonrasiAdim, type BekleyenAksiyon, type BekleyenDurum, type NavlunTeklifi } from "@/lib/siparis/plan-bekleyen";
import { SevkiyatAcPenceresi, type SevkiyatIstegi } from "@/components/siparis/sevkiyat-ac-penceresi";
import { TahsilatPenceresi } from "@/components/siparis/tahsilat-penceresi";
import { siparisTamamla } from "@/lib/siparis/sevkiyat-ac";
import { bookingParametresi } from "@/lib/siparis-devam";
import { adresiGuncelle, adresParametresi } from "@/lib/url-durumu";
import { sonNavlunTeklifleriOku } from "@/lib/navlun/veri";
import { SiparisEslestirFormu } from "@/components/siparis-eslestir";
import { PlanExcelAktar } from "@/components/plan-excel-aktar";
import { NavlunBekleyenPaneli } from "@/components/siparis/navlun-bekleyen";
import { navlunBekleyenleriOku, planNavlunKaydet } from "@/lib/siparis/navlun-veri";
import type { NavlunBekleyen } from "@/lib/siparis/plan-rezervasyon-senkron";
import { SiparisExcelAktar } from "@/components/siparis-excel-aktar";
import { SiparisFormlari } from "@/components/siparis-formlari";
import { ACCENT, CARD_BG, CARD_BORDER, ROW_HEADER_BG, TEXT_MUTED } from "@/lib/theme";
import { tutarOku } from "@/lib/sayi-oku";

/**
 * SIPARIS LISTESI + YUKLEME PLANI (11.11.2026). Kullanici: "Siparis formu ile yukleme planinin otomatik ve hatasiz
 * bir sekilde hazirlanabilmeli; sonra raporlayabilmeliyiz." "Siparis listesinde on odeme girilebilsin."
 *  - Liste ve plan kimse tarafindan doldurulmaz: proforma / dosya / rezervasyondan canli hesaplanir (lib/siparis/liste.ts).
 *  - Elle girilen: on odeme (TUTAR + tarih; rezervasyon oncesi siparislerde; "proformalar" yetkisi).
 *  - Siparis listesi export'un Excel'indeki gibi BOLUMLU (lib/siparis/liste.ts BOLUM_BASLIGI); en guncel en altta.
 *  - Excel indir: export'un ve operasyonun Excel'iyle ayni basliklar (lib/siparis/xlsx.ts).
 *  - 16.11.2026 (Kontrol Merkezi / Pazar / Ana Panel duzeni): sabit ust (6 kart; tiklayinca ilgili sekme) + kaynak eski
 *    uyari seridi (Kontrol Merkezi'nin ayni kurali, veri_tutarsizliklari) + tek sekme cubugu (?sekme=; lib/siparis/gorunum.ts):
 *    (21.11.2026 itibariyle) Yukleme Plani | Rezervasyon bekleyen | Onay bekleyen | Siparis Formlari. Arama sekme sayilarini daraltir.
 *    Musteri adi -> Pazar karti (/pazar?musteri=), rezervasyonlu dosya no -> Ana Panel satiri (/panel?dosya=).
 *  - 21.11.2026 (kullanici): "Rezervasyonlu" ve "Sevk edilen" sekmeleri kaldirildi; sayfa Yukleme Plani ile acilir.
 *    Rezervasyonlu siparisler planda booking satiri olarak, sevk edilenler Ihracatlar sayfasinda izlenir (lib/siparis/gorunum.ts).
 */

const DURUM_RENK: Record<SiparisDurum, [string, string]> = {
  onay_bekliyor: ["rgba(148,163,184,0.14)", "#CBD5E1"],
  on_odeme_alindi: ["rgba(96,165,250,0.15)", "#93C5FD"],
  rezervasyonlu: ["rgba(244,160,124,0.16)", "#F4A07C"],
  sevk_edildi: ["rgba(16,185,129,0.14)", "#6EE7B7"],
  bl_eksik: ["rgba(239,68,68,0.15)", "#FCA5A5"],
  iptal: ["rgba(148,163,184,0.08)", "#64748B"],
};

const norm = aramaNorm;
const sayiGoster = (n: number | null, k = 0) => (n === null ? "—" : n.toLocaleString("tr-TR", { maximumFractionDigits: k }));

function DurumRozeti({ d }: { d: SiparisDurum }) {
  const [bg, fg] = DURUM_RENK[d];
  return <span className="inline-flex items-center h-5 px-2 rounded-full text-[11px] font-medium whitespace-nowrap" style={{ backgroundColor: bg, color: fg }} data-durum={d}>{DURUM_ADI[d]}</span>;
}

const paraIsareti = (p: string | null) => (p === "EUR" ? "€" : p === "TRY" ? "₺" : "$");

/** On odeme hucresi: bekleyen satirda "On odeme alindi" butonu; alinmis satirda tutar + tarih (+ geri al). */
/** 21.11.2026 kalan odeme satiri (lib/siparis/odeme.ts): bakiye alindi / kalan tutar / bilinmiyor */
function KalanSatiri({ k, onOdeme }: { k: KalanOdeme | undefined; onOdeme?: () => void }) {
  if (!k || k.durum === "tamami") return null;
  // 08.12.2026 tahsilat defteri: "Ödemeler" penceresi (gelen ödemeyi gir / gör)
  const baglanti = onOdeme ? (
    <button type="button" onClick={onOdeme} className="block text-[11px] underline mt-0.5" style={{ color: ACCENT }} data-odemeler-ac>Ödemeler</button>
  ) : null;
  if (k.durum === "odendi") return <><span className="block text-[11px] text-emerald-300" title={k.not || ""} data-kalan="odendi">Bakiye alındı ✓</span>{baglanti}</>;
  if (k.kalan === null) return <><span className="block text-[11px] text-amber-300" title={k.not || ""} data-kalan="bilinmiyor">Kalan: ? <span style={{ color: TEXT_MUTED }}>({k.not})</span></span>{baglanti}</>;
  const ipucu = [k.onOdemePayi !== null ? `Ön ödeme payı ${sayiGoster(k.onOdemePayi, 2)} ${paraIsareti(k.para)}` : null,
    k.tahsilat > 0 ? `Gelen ödeme ${sayiGoster(k.tahsilat, 2)} ${paraIsareti(k.para)}` : null, k.not].filter(Boolean).join(" · ");
  return (
    <>
      <span className="block text-[11px] tabular-nums" title={ipucu} data-kalan="bekliyor">
        <span style={{ color: TEXT_MUTED }}>Kalan </span><span className="text-amber-200 font-medium">{sayiGoster(k.kalan, 2)} {paraIsareti(k.para)}</span>
      </span>
      {baglanti}
    </>
  );
}

function OnOdemeHucresi({ s, yetkili, onAc, onGeriAl, mesgul, kalan, onOdeme }: {
  s: SiparisSatiri; yetkili: boolean; onAc: (s: SiparisSatiri) => void; onGeriAl: (s: SiparisSatiri) => void; mesgul: boolean; kalan?: KalanOdeme;
  onOdeme?: (s: SiparisSatiri) => void;
}) {
  const odemeAc = onOdeme && s.proforma_no ? () => onOdeme(s) : undefined;
  const [onay, setOnay] = useState(false);
  // 08.12.2026: kismi rezervasyonun turetilmis satirinda on odeme islemi yok (ana satirdan)
  const degisir = yetkili && ON_ODEME_DEGISIR.includes(s.durum) && !!s.proforma_no && !turetilmisSatir(s.anahtar);
  if (s.durum === "onay_bekliyor") {
    return degisir ? (
      <button type="button" onClick={() => onAc(s)} disabled={mesgul} data-onodeme-ac
        className="min-h-7 px-2 py-1 rounded-md text-[11px] leading-tight font-semibold text-white hover:opacity-90 disabled:opacity-50" style={{ backgroundColor: ACCENT }}>
        Onay geldi
      </button>
    ) : <span className="text-xs" style={{ color: TEXT_MUTED }}>—</span>;
  }
  if (!s.on_odeme) return kalan && kalan.durum !== "tamami" ? <div className="text-xs"><KalanSatiri k={kalan} onOdeme={odemeAc} /></div> : <span className="text-xs" style={{ color: TEXT_MUTED }}>—</span>;
  return (
    <div className="text-xs" data-onodeme>
      <span className="text-sky-300 font-medium tabular-nums">
        {s.on_odeme_tutar !== null ? `${sayiGoster(s.on_odeme_tutar, 2)} ${paraIsareti(s.on_odeme_para)}` : "Alındı"}
      </span>
      {s.on_odeme_tarihi ? <span className="block text-[11px]" style={{ color: TEXT_MUTED }}>{trTarih(s.on_odeme_tarihi)}</span> : null}
      <KalanSatiri k={kalan} onOdeme={odemeAc} />
      {degisir && s.durum === "on_odeme_alindi" && (
        onay ? (
          <span className="block mt-0.5 text-[11px]">
            <button type="button" onClick={() => { setOnay(false); onGeriAl(s); }} disabled={mesgul} className="text-red-300 underline mr-2" data-onodeme-geri-evet>Evet, geri al</button>
            <button type="button" onClick={() => setOnay(false)} style={{ color: TEXT_MUTED }}>Vazgeç</button>
          </span>
        ) : (
          <span className="block mt-0.5 text-[11px]">
            {s.on_odeme_tutar === null && <button type="button" onClick={() => onAc(s)} disabled={mesgul} className="underline mr-2" style={{ color: ACCENT }} data-onodeme-tutar>Tutar gir</button>}
            <button type="button" onClick={() => setOnay(true)} disabled={mesgul} className="underline" style={{ color: TEXT_MUTED }} data-onodeme-geri>Geri al</button>
          </span>
        )
      )}
    </div>
  );
}

/**
 * Sipariş tablosu - EKRANA SIĞAR (11.11.2026): export Excel'inin 11 başlığı korunur; ilişkili başlıklar aynı sütunda
 * üst / alt satır (ÜRÜN / MARKA · PAKETLEME, LİMAN / BL NO). Excel indir 11 ayrı sütun (birebir).
 */
const SIPARIS_SUTUNLARI: Array<{ basliklar: string[]; genislik: string; sag?: boolean }> = [
  { basliklar: ["Proforma"], genislik: "12%" },
  { basliklar: ["Firma Adı"], genislik: "13%" },
  { basliklar: ["Ürün", "Marka · Paketleme"], genislik: "16%" },
  { basliklar: ["Fiyat"], genislik: "6%", sag: true },
  { basliklar: ["Miktar"], genislik: "6%", sag: true },
  { basliklar: ["Tutar"], genislik: "9%", sag: true },
  { basliklar: ["Konteyner"], genislik: "7%", sag: true },
  { basliklar: ["Liman", "BL NO"], genislik: "10%" },
  { basliklar: ["Durum"], genislik: "8%" },
  { basliklar: ["Dosya / Booking"], genislik: "8%" },
  { basliklar: ["Ön ödeme", "Kalan ödeme"], genislik: "9%" },
];

function SiparisSatirlari({ satirlar, yetkili, onAc, onGeriAl, onSil, onEslestir, onAyir, mesgul, pazarYetkisi, kalanlar, tamamlanabilir, onTamamla, anahtarlar, yuklemede, onOdeme }: {
  satirlar: SiparisSatiri[]; yetkili: boolean; onAc: (s: SiparisSatiri) => void; onGeriAl: (s: SiparisSatiri) => void; onSil: (s: SiparisSatiri) => void;
  onEslestir: (s: SiparisSatiri) => void; onAyir: (s: SiparisSatiri) => void; mesgul: string | null; pazarYetkisi: boolean; kalanlar: Map<string, KalanOdeme>;
  /** 03.12.2026: kismi sevkiyatli siparisin kalani (anahtar) -> "Siparişi tamamla" */
  tamamlanabilir: Set<string>; onTamamla: (s: SiparisSatiri) => void;
  /** 08.12.2026 listenin TUM anahtarlari (kismi rezervasyonun ana / turetilmis satiri farkli bolumde olabilir) */
  anahtarlar: ReadonlySet<string>;
  /** 08.12.2026 Ana Panel'de "Yukleme basladi" olan dosyalar (dosya no): rezervasyonlu satir sari */
  yuklemede: ReadonlySet<string>;
  /** 08.12.2026 tahsilat defteri penceresi */
  onOdeme?: (s: SiparisSatiri) => void;
}) {
  const alt = { color: TEXT_MUTED };
  const h = "px-2 py-2 align-top break-words";
  return (
    <>
      {satirlar.map((s) => {
        const sevk = s.durum === "sevk_edildi";
        const bolum = bolumTuru(s.anahtar, anahtarlar);
        const yukleniyor = yuklemeDevamMi(s, yuklemede);
        return (
          <tr key={s.anahtar} className="border-t" style={{ borderColor: CARD_BORDER, backgroundColor: sevk ? "rgba(16,185,129,0.07)" : yukleniyor ? "rgba(245,158,11,0.10)" : undefined }}
            data-yukleme-devam={yukleniyor ? "1" : undefined}
            data-testid="siparis-satiri" data-proforma={s.proforma_no || ""} data-bolum={siparisBolumu(s.durum)}>
            <td className={h}>
              <span className="flex items-start gap-1">
                <span className="text-white font-medium break-all flex-1">{s.proforma_no || "—"}</span>
                {yetkili && siparisSilinebilir(s.anahtar) && (
                  <button type="button" onClick={() => onSil(s)} disabled={mesgul === s.anahtar} title="Siparişi listeden sil" aria-label={`${s.proforma_no || "Sipariş"} sil`}
                    className="shrink-0 p-0.5 rounded hover:bg-red-500/10 hover:text-red-300 disabled:opacity-40" style={{ color: TEXT_MUTED }} data-siparis-sil>
                    <Trash2 size={13} />
                  </button>
                )}
              </span>
              <span className="block text-[11px]" style={alt}>{trTarih(s.proforma_tarihi)}{s.kaynak === "sistem" ? " · sistemden" : ""}</span>
              {bolum ? (
                <span className="mt-0.5 inline-block px-1.5 py-0.5 rounded text-[10.5px] font-medium" data-kismi-bolum={bolum}
                  style={bolum === "kalan" ? { backgroundColor: "rgba(245,158,11,0.12)", color: "#FCD34D" } : { backgroundColor: "rgba(59,130,246,0.12)", color: "#93C5FD" }}>
                  {BOLUM_ETIKETI[bolum]}
                </span>
              ) : null}
              {yukleniyor && (
                <span className="mt-0.5 ml-1 inline-block px-1.5 py-0.5 rounded text-[10.5px] font-medium" data-yukleme-rozet
                  style={{ backgroundColor: "rgba(245,158,11,0.16)", color: "#FCD34D" }}>Yükleme devam ediyor</span>
              )}
              {/* 16.11.2026 "ayni siparis" eslestirmesi: sistem proformasi <-> Excel satiri */}
              {s.eslesik_proforma && (
                <span className="mt-0.5 flex flex-wrap items-center gap-1 text-[11px]" style={{ color: "#93C5FD" }} data-eslesik>
                  <Link2 size={11} className="shrink-0" /> Sistem: {s.eslesik_proforma}
                  {yetkili && (
                    <button type="button" onClick={() => onAyir(s)} disabled={mesgul === s.anahtar} className="underline disabled:opacity-40" style={{ color: TEXT_MUTED }}>ayır</button>
                  )}
                </span>
              )}
              {yetkili && s.kaynak === "sistem" && s.anahtar.startsWith("proforma:") && (
                <button type="button" onClick={() => onEslestir(s)} className="mt-0.5 flex items-center gap-1 text-[11px] hover:underline" style={{ color: "#93C5FD" }} data-siparis-eslestir>
                  <Link2 size={11} /> Excel&apos;de aynı sipariş var mı?
                </button>
              )}
            </td>
            <td className={`${h} text-white`}>
              {pazarYetkisi && pazarBaglantisi(s.firma) ? (
                <Link href={pazarBaglantisi(s.firma)!} title="Pazar'da müşteri kartını aç" className="hover:underline decoration-white/40" data-musteri-link>{s.firma}</Link>
              ) : (s.firma || "—")}
            </td>
            <td className={h} style={{ color: "#C9D1DC" }}>
              {s.urun || "—"}
              <span className="block text-[11px]" style={alt}>{[s.marka, s.paketleme].filter(Boolean).join(" · ") || "—"}</span>
            </td>
            <td className={`${h} text-right tabular-nums`} style={{ color: "#C9D1DC" }}>{sayiGoster(s.birim_fiyat, 2)}</td>
            <td className={`${h} text-right tabular-nums text-white`}>{sayiGoster(s.miktar_mt, 2)}</td>
            <td className={`${h} text-right tabular-nums text-white`}>{s.tutar === null ? "—" : `${sayiGoster(s.tutar, 2)} ${paraIsareti(s.para_birimi)}`}</td>
            <td className={`${h} text-right tabular-nums`} style={{ color: "#C9D1DC" }}>{sayiGoster(s.konteyner)}</td>
            <td className={h} style={{ color: "#C9D1DC" }}>
              {s.liman || "—"}
              <span className="block font-mono text-[11px] break-all" style={alt}>{blNoGosterimi(s) || "—"}</span>
            </td>
            <td className={h}>
              {s.durum === "onay_bekliyor" ? <span className="text-xs" style={alt} data-durum={s.durum}>—</span> : <DurumRozeti d={s.durum} />}
              {yetkili && tamamlanabilir.has(s.anahtar) && (
                <button type="button" onClick={() => onTamamla(s)} disabled={mesgul === s.anahtar} title="Kalan sevk edilmeyecek; sipariş tamamlanır (kayıt silinmez)"
                  className="mt-1 block text-[11px] underline hover:text-white disabled:opacity-40" style={alt} data-siparis-tamamla>Siparişi tamamla</button>
              )}
              {s.benzer && s.kaynak === "sistem" && (
                <span className="mt-1 flex items-start gap-1 text-[11px]" style={{ color: "#FCD34D" }} data-benzer>
                  <AlertTriangle size={12} className="shrink-0 mt-0.5" /> Olası tekrar: {s.benzer}
                </span>
              )}
            </td>
            <td className={`${h} text-xs`} style={alt}>
              {panelBaglantisi(s) ? (
                <Link href={panelBaglantisi(s)!} title="Ana Panel'de dosyayı göster" className="text-white hover:underline decoration-white/40" data-dosya-link>{s.dosya_no}</Link>
              ) : s.dosya_no || (s.durum === "on_odeme_alindi"
                ? (kismiBooking(s)
                  // 03.12.2026 kismi booking: booking'li adet + rezervasyon bekleyen adet ayri yazilir
                  ? <span data-kismi-booking><span className="text-white">{(s.konteyner ?? 0) - (s.bekleyen_konteyner ?? 0)} kont. booking&apos;li</span><span className="block text-amber-300">{s.bekleyen_konteyner} kont. rezervasyon bekliyor</span></span>
                  : <span className="text-amber-300">Rezervasyon alınmadı</span>)
                : "—")}
              {s.booking_no ? <span className="block break-all">{s.booking_no}</span> : null}
              {s.etd ? <span className="block">ETD {trTarih(s.etd)}</span> : null}
            </td>
            <td className={h}><OnOdemeHucresi s={s} yetkili={yetkili} onAc={onAc} onGeriAl={onGeriAl} mesgul={mesgul === s.anahtar} kalan={kalanlar.get(s.anahtar)} onOdeme={onOdeme} /></td>
          </tr>
        );
      })}
    </>
  );
}

/** Excel'deki gibi bölümlü sipariş listesi; her bölümde en güncel en altta. */
function SiparisBolumleri({ liste, yetkili, onAc, onGeriAl, onSil, onEslestir, onAyir, mesgul, goster, pazarYetkisi, kalanlar, tamamlanabilir, onTamamla, anahtarlar, yuklemede, onOdeme }: {
  liste: SiparisSatiri[]; yetkili: boolean; onAc: (s: SiparisSatiri) => void; onGeriAl: (s: SiparisSatiri) => void; onSil: (s: SiparisSatiri) => void;
  onEslestir: (s: SiparisSatiri) => void; onAyir: (s: SiparisSatiri) => void; mesgul: string | null;
  /** 16.11.2026 sekmeler: yalniz bu bolumler (sekmenin satirlari zaten suzulmus gelir) */
  goster: SiparisBolumu[]; pazarYetkisi: boolean; kalanlar: Map<string, KalanOdeme>;
  tamamlanabilir: Set<string>; onTamamla: (s: SiparisSatiri) => void;
  anahtarlar: ReadonlySet<string>; yuklemede: ReadonlySet<string>; onOdeme?: (s: SiparisSatiri) => void;
}) {
  const bolumler = useMemo(() => siparisBolumleri(liste).filter((b) => goster.includes(b.bolum)), [liste, goster]);
  return (
    <div className="space-y-4">
      {bolumler.map((b) => {
        if (b.bolum === "iptal" && !b.adet) return null;
        const gorunen = b.satirlar;
        const tutarlar = Object.entries(b.tutar).map(([p, t]) => `${sayiGoster(t, 0)} ${paraIsareti(p)}`).join(" + ") || "—";
        // 21.11.2026: on odemesi alinan bolumde toplam kalan odeme
        const kalan = b.bolum === "on_odeme" ? kalanToplami(gorunen, kalanlar) : null;
        const kalanMetni = kalan ? (Object.entries(kalan.toplam).map(([p, t]) => `${sayiGoster(t, 0)} ${paraIsareti(p)}`).join(" + ") || "—") + (kalan.bilinmeyen ? ` (+${kalan.bilinmeyen} satırda ön ödeme tutarı yok)` : "") : null;
        const vurgu = b.bolum === "on_odeme" ? "#93C5FD" : b.bolum === "bekleyen" ? "#CBD5E1" : b.bolum === "rezervasyon" ? "#6EE7B7" : "#64748B";
        return (
          <section key={b.bolum} id={`bolum-${b.bolum}`} className="rounded-xl border overflow-hidden scroll-mt-4" style={{ backgroundColor: CARD_BG, borderColor: CARD_BORDER }} data-testid={`bolum-${b.bolum}`}>
            <div className="px-4 py-2.5 flex flex-wrap items-center gap-x-4 gap-y-1" style={{ backgroundColor: ROW_HEADER_BG, borderLeft: `3px solid ${vurgu}` }}>
              <h3 className="text-[13px] font-semibold text-white leading-snug" data-bolum-baslik>{BOLUM_BASLIGI[b.bolum]}</h3>
              <span className="text-xs ml-auto tabular-nums whitespace-nowrap" style={{ color: TEXT_MUTED }} data-bolum-ozet>
                {b.adet} sipariş · {sayiGoster(b.mt, 2)} MT · {b.konteyner} kont. · {tutarlar}
                {kalanMetni ? <span className="text-amber-200" data-bolum-kalan> · kalan ödeme {kalanMetni}</span> : null}
              </span>
            </div>
            {b.adet === 0 ? (
              <p className="px-4 py-4 text-sm" style={{ color: TEXT_MUTED }}>Bu bölümde sipariş yok.</p>
            ) : (
              <div className="overflow-x-auto md:overflow-visible">
                <table className="w-full min-w-[820px] md:min-w-0 table-fixed text-[12px]">
                  <colgroup>{SIPARIS_SUTUNLARI.map((c) => <col key={c.basliklar[0]} style={{ width: c.genislik }} />)}</colgroup>
                  <thead>
                    <tr className="text-left text-[10px] uppercase tracking-wide align-bottom" style={{ color: TEXT_MUTED }} data-testid="siparis-baslik">
                      {SIPARIS_SUTUNLARI.map((c) => (
                        <th key={c.basliklar[0]} className={`px-2 py-2 font-semibold leading-tight ${c.sag ? "text-right" : ""}`}>
                          {c.basliklar.map((x, i) => <span key={x} className={`block ${i ? "font-normal" : ""}`}>{x}</span>)}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    <SiparisSatirlari satirlar={gorunen} yetkili={yetkili} onAc={onAc} onGeriAl={onGeriAl} onSil={onSil} onEslestir={onEslestir} onAyir={onAyir} mesgul={mesgul} pazarYetkisi={pazarYetkisi} kalanlar={kalanlar} tamamlanabilir={tamamlanabilir} onTamamla={onTamamla} anahtarlar={anahtarlar} yuklemede={yuklemede} onOdeme={onOdeme} />
                  </tbody>
                </table>
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}

/** "Ön ödeme alındı" penceresi: tutar (zorunlu), para birimi, ödeme tarihi. */
/**
 * On odeme / onay penceresi. 17.11.2026 "Onay geldi" (onay bekleyen siparis): onay iki yoldan gelir -
 *  "Ön ödeme geldi" (asagidaki mevcut form, tutar zorunlu) | "İmzalı proforma geldi" (tutarsiz, siparis_onay_imzali).
 * Sistem proformasinda (dosyasi acilmamis) "Kaydedince dosyayi ac" -> Proforma Yukle ?proforma=<id>&otomatik=1
 * (21.11.2026: okuma kendiliginden baslar; yalniz tek / kismi sevkiyat secimi kullaniciya kalir).
 * Onaylanmis satirda ("Tutar gir") pencere eskisi gibi yalniz on odeme formudur.
 */
function OnOdemeFormu({ s, onKapat, onKaydet, onImzali, dosyaAcilabilir, onDosyaAc }: {
  s: SiparisSatiri; onKapat: () => void;
  onKaydet: (tutar: number, para: string, tarih: string, ek: { oran: number | null; karsilik: number | null }) => Promise<string | null>;
  onImzali: (tarih: string) => Promise<string | null>;
  dosyaAcilabilir: boolean;
  onDosyaAc: () => void;
}) {
  const bugun = bugunIst();
  const yeniOnay = s.durum === "onay_bekliyor";
  const [tur, setTur] = useState<"on_odeme" | "imzali">("on_odeme");
  const [dosyaAc, setDosyaAc] = useState(true);
  // On odeme dagitimi (16.11.2026): siparis takibi yapilan proformada tutar sevkiyatlara yuzdeyle bolunur.
  const [dagilim, setDagilim] = useState<OnOdemeDagitimi | null>(null);
  const [oran, setOran] = useState("");
  const [karsilik, setKarsilik] = useState("");
  useEffect(() => {
    let iptal = false;
    if (!s.proforma_no) return;
    onOdemeDagilimiOku(s.proforma_no).then((d) => {
      if (iptal || !d) return;
      setDagilim(d);
      if (d.oran !== null) setOran(String(d.oran).replace(".", ","));
      if (d.karsilik !== null) setKarsilik(String(d.karsilik).replace(".", ","));
    }).catch(() => undefined);
    return () => { iptal = true; };
  }, [s.proforma_no]);
  const [tutar, setTutar] = useState(s.on_odeme_tutar !== null ? String(s.on_odeme_tutar).replace(".", ",") : "");
  const [para, setPara] = useState(s.on_odeme_para || (s.para_birimi === "EUR" ? "EUR" : "USD"));
  const [tarih, setTarih] = useState(s.on_odeme_tarihi || bugun);
  const [hata, setHata] = useState<string | null>(null);
  const [kaydediliyor, setKaydediliyor] = useState(false);
  // 02.12.2026: "22370.50" eskiden 2.237.050 okunuyordu (nokta her zaman binlik sayiliyordu). Ortak kural: tutarOku
  // ("22.370" / "22.370,50" / "22370,5" / "22370.50" hepsi dogru); bos ya da gecersiz -> NaN (asagida "girin" uyarisi).
  const oku = (x: string) => tutarOku(x) ?? NaN;
  const sayi = oku(tutar);
  const takipli = dagilim !== null;   // bolum her zaman gorunur; dagitim yalniz siparis takibinde yapilir (veritabani karar verir)
  const siparisPara = dagilim?.para || s.para_birimi || "USD";
  const farkliDoviz = takipli && para !== siparisPara;
  const gonder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (yeniOnay && tur === "imzali") {
      if (!tarih || tarih > bugun) { setHata("Onay tarihi bugünden ileri olamaz."); return; }
      setKaydediliyor(true); setHata(null);
      const h = await onImzali(tarih);
      setKaydediliyor(false);
      if (h) setHata(h); else if (dosyaAcilabilir && dosyaAc) onDosyaAc();
      return;
    }
    if (!Number.isFinite(sayi) || sayi <= 0) { setHata("Ön ödeme tutarını girin."); return; }
    if (!tarih || tarih > bugun) { setHata("Ödeme tarihi bugünden ileri olamaz."); return; }
    const oranSayi = oran.trim() === "" ? null : Number(oran.replace(",", "."));
    if (oranSayi !== null && (!Number.isFinite(oranSayi) || oranSayi <= 0 || oranSayi > 100)) { setHata("Ön ödeme yüzdesi 0 ile 100 arasında olmalı."); return; }
    const karsilikSayi = farkliDoviz && karsilik.trim() !== "" ? oku(karsilik) : null;
    if (karsilikSayi !== null && (!Number.isFinite(karsilikSayi) || karsilikSayi <= 0)) { setHata(`${siparisPara} karşılığını doğru girin.`); return; }
    setKaydediliyor(true); setHata(null);
    const h = await onKaydet(Math.round(sayi * 100) / 100, para, tarih, {
      oran: takipli ? oranSayi : null, karsilik: karsilikSayi === null ? null : Math.round(karsilikSayi * 100) / 100,
    });
    setKaydediliyor(false);
    if (h) setHata(h); else if (yeniOnay && dosyaAcilabilir && dosyaAc) onDosyaAc();
  };
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60" role="dialog" aria-modal="true" aria-labelledby="onodeme-baslik"
      onMouseDown={(e) => { if (e.target === e.currentTarget && !kaydediliyor) onKapat(); }} data-testid="onodeme-formu">
      <form onSubmit={gonder} className="w-full max-w-md rounded-xl border shadow-xl" style={{ backgroundColor: CARD_BG, borderColor: CARD_BORDER }}>
        <div className="px-5 py-4 border-b" style={{ borderColor: CARD_BORDER }}>
          <p id="onodeme-baslik" className="text-sm font-semibold text-white">{yeniOnay ? "Onay geldi" : "Ön ödeme alındı"}</p>
          <p className="text-xs mt-0.5" style={{ color: TEXT_MUTED }}>
            {s.proforma_no} · {s.firma}{s.tutar !== null ? ` · proforma ${sayiGoster(s.tutar, 2)} ${paraIsareti(s.para_birimi)}` : ""}
          </p>
        </div>
        <div className="px-5 py-4 space-y-3">
          {yeniOnay && (
            <div className="grid grid-cols-2 gap-1 rounded-lg border p-0.5" style={{ borderColor: CARD_BORDER }} role="radiogroup" aria-label="Onayın türü" data-testid="onay-turu">
              {([["on_odeme", "Ön ödeme geldi"], ["imzali", "İmzalı proforma geldi"]] as const).map(([k, etiket]) => (
                <button key={k} type="button" role="radio" aria-checked={tur === k} onClick={() => { setTur(k); setHata(null); }} data-onay-turu={k}
                  className="h-8 rounded-md text-xs font-semibold transition-colors"
                  style={tur === k ? { backgroundColor: "rgba(16,185,129,0.16)", color: "#FFFFFF" } : { color: TEXT_MUTED }}>{etiket}</button>
              ))}
            </div>
          )}
          {yeniOnay && tur === "imzali" ? (
            <label className="block text-xs" style={{ color: TEXT_MUTED }}>Onay tarihi (imzalı proformanın geldiği gün)
              <input type="date" value={tarih} max={bugun} onChange={(e) => setTarih(e.target.value)} aria-label="Onay tarihi"
                className="mt-1 h-9 w-full rounded-lg border bg-transparent px-3 text-sm text-white" style={{ borderColor: CARD_BORDER, colorScheme: "dark" }} />
            </label>
          ) : (<>
          <div className="grid grid-cols-[1fr_96px] gap-2">
            <label className="text-xs" style={{ color: TEXT_MUTED }}>Alınan tutar
              <input autoFocus inputMode="decimal" value={tutar} onChange={(e) => setTutar(e.target.value)} placeholder="ör. 14.580" aria-label="Ön ödeme tutarı"
                className="mt-1 h-9 w-full rounded-lg border bg-transparent px-3 text-sm text-white tabular-nums" style={{ borderColor: CARD_BORDER }} />
            </label>
            <label className="text-xs" style={{ color: TEXT_MUTED }}>Para birimi
              <select value={para} onChange={(e) => setPara(e.target.value)} aria-label="Para birimi"
                className="mt-1 h-9 w-full rounded-lg border px-2 text-sm text-white" style={{ borderColor: CARD_BORDER, backgroundColor: CARD_BG }}>
                <option value="USD">USD</option><option value="EUR">EUR</option><option value="TRY">TRY</option>
              </select>
            </label>
          </div>
          <label className="block text-xs" style={{ color: TEXT_MUTED }}>Ödeme tarihi
            <input type="date" value={tarih} max={bugun} onChange={(e) => setTarih(e.target.value)} aria-label="Ödeme tarihi"
              className="mt-1 h-9 w-full rounded-lg border bg-transparent px-3 text-sm text-white" style={{ borderColor: CARD_BORDER, colorScheme: "dark" }} />
          </label>
          {takipli && (
            <div className="rounded-lg border p-3 space-y-2" style={{ borderColor: CARD_BORDER }} data-testid="onodeme-dagitim">
              <p className="text-xs font-semibold text-white">Sevkiyatlara dağıtım (yalnız sipariş takibi)</p>
              <div className={farkliDoviz ? "grid grid-cols-2 gap-2" : ""}>
                <label className="block text-xs" style={{ color: TEXT_MUTED }}>Ön ödeme yüzdesi (%)
                  <input inputMode="decimal" value={oran} onChange={(e) => setOran(e.target.value)} placeholder="ör. 30" aria-label="Ön ödeme yüzdesi"
                    className="mt-1 h-9 w-full rounded-lg border bg-transparent px-3 text-sm text-white tabular-nums" style={{ borderColor: CARD_BORDER }} />
                </label>
                {farkliDoviz && (
                  <label className="block text-xs" style={{ color: TEXT_MUTED }}>{siparisPara} karşılığı
                    <input inputMode="decimal" value={karsilik} onChange={(e) => setKarsilik(e.target.value)} placeholder="bankanın çevirdiği tutar" aria-label="Sipariş dövizinde karşılık"
                      className="mt-1 h-9 w-full rounded-lg border bg-transparent px-3 text-sm text-white tabular-nums" style={{ borderColor: CARD_BORDER }} />
                  </label>
                )}
              </div>
              <p className="text-[11px]" style={{ color: TEXT_MUTED }}>
                Her sevkiyata düşen ön ödeme = yüklenen malın fatura tutarı × yüzde; kalan, &quot;Siparişe devam et&quot; ile açılan sonraki sevkiyata otomatik devreder.
                {dagilim?.oran_kaynak === "odeme_sekli" ? " Yüzde, dosyadaki ödeme şartından okundu." : dagilim?.oran_kaynak === "proforma" ? " Yüzde, proformadaki ödeme şartından (PAYMENT TERMS) okundu." : ""}
              </p>
              {dagilim && dagilim.dosyalar.length > 0 && (
                <table className="w-full text-[11px] tabular-nums" style={{ color: TEXT_MUTED }}>
                  <thead><tr><th className="text-left font-medium">Dosya</th><th className="text-right font-medium">Fatura</th><th className="text-right font-medium">Ön ödeme (şu an)</th></tr></thead>
                  <tbody>
                    {dagilim.dosyalar.map((d) => (
                      <tr key={d.id}>
                        <td className="text-white">{d.dosya_no || "—"}{d.kilit ? <span className="ml-1">({KILIT_METNI[d.kilit]})</span> : null}</td>
                        <td className="text-right">{d.tutar !== null ? sayiGoster(d.tutar, 2) : "—"}</td>
                        <td className="text-right text-white">{(d.pay ?? d.mevcut) !== null ? sayiGoster((d.pay ?? d.mevcut) as number, 2) : "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
              {dagilim && dagilim.durum === "tamam" && dagilim.kalan !== null && (
                <p className="text-[11px] text-white">Sonraki sevkiyatlara devreden: {sayiGoster(dagilim.kalan, 2)} {paraIsareti(dagilim.para)}</p>
              )}
              {dagilim && dagilim.dosyalar.length === 0 && (
                <p className="text-[11px]" style={{ color: TEXT_MUTED }}>Henüz sevkiyat dosyası yok. Tek sevkiyatta dosya açılınca alınan ön ödemenin tamamı avans olur; sipariş takibinde dosyalar açıldıkça pay otomatik düşülür.</p>
              )}
              {dagilim && dagilim.durum === "tek_dosya" && (
                <p className="text-[11px] text-emerald-300" data-testid="onodeme-tek">{DAGITIM_DURUM_METNI.tek_dosya}</p>
              )}
              {dagilim && dagilim.dosyalar.length > 0 && dagilim.durum !== "tamam" && dagilim.durum !== "tek_dosya" && dagilim.durum !== "havuz_yok" && (
                <p className="text-[11px] text-amber-300">{DAGITIM_DURUM_METNI[dagilim.durum]}</p>
              )}
            </div>
          )}
          </>)}
          {yeniOnay && dosyaAcilabilir && (
            <label className="flex items-start gap-2 text-xs text-white cursor-pointer" data-testid="onay-dosya-ac">
              <input type="checkbox" checked={dosyaAc} onChange={(e) => setDosyaAc(e.target.checked)} className="mt-0.5" />
              <span>Kaydedince dosyayı aç <span style={{ color: TEXT_MUTED }}>— kayıtlı proforma kendiliğinden okunur; tek / kısmi sevkiyat seçimiyle dosya Ana Panel&apos;de açılır.</span></span>
            </label>
          )}
          <p className="text-[11px]" style={{ color: TEXT_MUTED }}>
            Kaydedince sipariş &quot;Rezervasyon bekleyen&quot; sekmesine geçer ve yükleme planında &quot;Rezervasyon alınmadı&quot; olarak görünür.
          </p>
          {hata && <p className="text-xs text-red-400 flex items-center gap-1.5" role="alert"><AlertTriangle size={13} />{hata}</p>}
        </div>
        <div className="px-5 py-3 border-t flex justify-end gap-2" style={{ borderColor: CARD_BORDER }}>
          <button type="button" onClick={onKapat} disabled={kaydediliyor} className="px-3 py-2 rounded-lg border text-xs font-medium disabled:opacity-50" style={{ borderColor: CARD_BORDER, color: TEXT_MUTED }}>Vazgeç</button>
          <button type="submit" disabled={kaydediliyor} data-testid="onodeme-kaydet" className="px-4 py-2 rounded-lg text-xs font-semibold text-white disabled:opacity-50" style={{ backgroundColor: ACCENT }}>
            {kaydediliyor ? "Kaydediliyor…" : yeniOnay && dosyaAcilabilir && dosyaAc ? "Kaydet ve dosyayı aç" : "Kaydet"}
          </button>
        </div>
      </form>
    </div>
  );
}

/**
 * Yukleme plani tablosu - EKRANA SIGAR (yatay kaydirma yok, 11.11.2026): operasyonun 16 basligi korunur, birbiriyle
 * ilgili basliklar ayni sutunda ust / alt satir olarak durur (ör. ACENTE / LİMAN). Excel indir 16 ayri sutun (birebir).
 */
const PLAN_SUTUNLARI: Array<{ basliklar: string[]; genislik: string; sag?: boolean }> = [
  { basliklar: ["MÜŞTERİ"], genislik: "12%" },
  { basliklar: ["CİNSİ", "ÇUVAL MARKASI · AMBALAJ"], genislik: "15%" },
  { basliklar: ["KON.AD."], genislik: "5%", sag: true },
  // 02.12.2026: navlun (konteyner basi) + free time / transit (Rezervasyon gir / Duzenle ile girilir)
  { basliklar: ["VARIŞ LİMANI", "NAVLUN · FT · TT"], genislik: "11%" },
  { basliklar: ["ACENTE", "LİMAN"], genislik: "10%" },
  { basliklar: ["EKİPMAN", "BOOKING NO"], genislik: "11%" },
  { basliklar: ["BOŞ EKİPMAN ALIM TARİHİ", "ARDİYESİZ GİRİŞ"], genislik: "9%" },
  { basliklar: ["TALİMAT CUT OFF", "BEYAN CUT OFF"], genislik: "9%" },
  { basliklar: ["ETD"], genislik: "8%" },
  { basliklar: ["GEMİ ADI", "SEFERİ"], genislik: "9%" },
  { basliklar: [" "], genislik: "3%" },
];
/** "2026-11-13T10:00:00+00:00" -> "13.11 10:00" (cut-off; yil hafta basligindan belli) */
const kisaCutoff = (iso: string | null) => { const t = trTarih(iso); return t ? `${t.slice(0, 5)}${saat(iso) ? ` ${saat(iso)}` : ""}` : "—"; };

/** "$1.780 · FT 14 · TT 28" (navlun konteyner basi) */
const navlunOzeti = (p: PlanSatiri) => [
  p.navlun !== null && p.navlun !== undefined ? `${p.navlun.toLocaleString("tr-TR", { maximumFractionDigits: 2 })} ${paraIsareti(p.navlun_para || "USD")}` : null,
  p.free_time_gun !== null && p.free_time_gun !== undefined ? `FT ${p.free_time_gun}` : null,
  p.transit_gun !== null && p.transit_gun !== undefined ? `TT ${p.transit_gun}` : null,
].filter(Boolean).join(" · ");

const PLAN_AKSIYON_IKONU: Record<BekleyenAksiyon["tur"], React.ReactNode> = {
  rezervasyon: <CalendarDays size={11} />, sevkiyat: <Package size={11} />, dosya_ac: <FilePlus2 size={11} />, proforma_yukle: <Upload size={11} />,
};

function PlanTablosu({ bloklar, bugun, onDuzenle, aksiyonu, onSevkiyatAc }: {
  bloklar: PlanBlogu[]; bugun: string; onDuzenle?: (p: PlanSatiri) => void;
  /** 03.12.2026: dosyasi acilmamis Excel booking'inin dosyasi buradan acilir (Sevkiyat aç / Dosya aç / Rezervasyon ekle) */
  aksiyonu?: (p: PlanSatiri) => BekleyenAksiyon | null; onSevkiyatAc?: (siparisProforma: string, p: PlanSatiri) => void;
}) {
  const alt = { color: TEXT_MUTED };
  const hucre = "px-2 py-1.5 align-top break-words";
  return (
    <div className="space-y-3">
      {bloklar.map((b) => (
        <div key={b.anahtar} className="rounded-xl border overflow-x-auto md:overflow-hidden" style={{ backgroundColor: CARD_BG, borderColor: CARD_BORDER }} data-testid="plan-haftasi">
          <div className="px-4 py-2 text-sm font-semibold flex flex-wrap items-center gap-x-3 gap-y-0.5" style={{ backgroundColor: ROW_HEADER_BG, color: "#FFFFFF", borderLeft: `3px solid ${b.anahtar === "bekleyen" ? "#FBBF24" : b.anahtar === "son" ? "#6EE7B7" : ACCENT}` }}>
            <Ship size={14} style={{ color: ACCENT }} /> <span data-hafta>{b.etiket}</span>
            <span className="text-xs font-normal" style={alt}>{b.satirlar.length} booking · {b.konteyner} konteyner</span>
          </div>
          <table className="w-full min-w-[820px] md:min-w-0 table-fixed text-[12px]">
            <colgroup>{PLAN_SUTUNLARI.map((c) => <col key={c.basliklar[0]} style={{ width: c.genislik }} />)}</colgroup>
            <thead>
              <tr className="text-left text-[10px] uppercase tracking-wide align-bottom" style={alt} data-testid="plan-baslik">
                {PLAN_SUTUNLARI.map((c) => (
                  <th key={c.basliklar[0]} className={`px-2 pt-2 pb-1.5 font-semibold leading-tight ${c.sag ? "text-right" : ""}`}>
                    {c.basliklar.map((x, i) => <span key={x} className={`block ${i ? "font-normal" : ""}`}>{x}</span>)}
                  </th>
                ))}
              </tr>
            </thead>
            {b.satirlar.map((p) => {
              const gecti = !!(p.etd && p.etd.slice(0, 10) < bugun);
              const k = planKalemleri(p);
              return (
                <tbody key={p.anahtar} className="border-t" style={{ borderColor: CARD_BORDER, opacity: gecti && b.anahtar !== "son" ? 0.72 : 1 }} data-testid="plan-satiri" data-booking={p.booking_no || ""}>
                  <tr>
                    <td className={`${hucre} text-white font-medium`}>
                      {p.musteri || "—"}
                      {p.kaynak === "sistem" ? <span className="ml-1 align-middle px-1 py-0.5 rounded text-[9.5px] font-medium bg-sky-500/15 text-sky-300" title="Excel'de yok; rezervasyondan">sistemden</span> : null}
                      {p.kaynak === "siparis" && p.proforma_no ? <span className="block text-[11px] font-normal" style={alt}>{p.proforma_no}</span> : null}
                    </td>
                    <td className={hucre} style={{ color: "#C9D1DC" }}>
                      {k.map((x, i) => (
                        <span key={i} className={`block ${i ? "mt-1" : ""}`}>
                          {k.length > 1 && x.konteyner !== null ? <span className="text-white tabular-nums">{x.konteyner}× </span> : null}{x.cinsi || "—"}
                          <span className="block text-[11px]" style={alt}>{[x.cuval_markasi, x.ambalaj].filter(Boolean).join(" · ") || "—"}</span>
                        </span>
                      ))}
                    </td>
                    <td className={`${hucre} text-right tabular-nums text-white font-medium`}>{sayiGoster(p.konteyner)}</td>
                    <td className={hucre} style={{ color: "#C9D1DC" }}>{p.varis_limani || "—"}<span className="block text-[11px] tabular-nums" style={alt} data-navlun-ozeti>{navlunOzeti(p) || "—"}</span></td>
                    <td className={hucre} style={{ color: "#C9D1DC" }}>{p.acente || "—"}<span className="block text-[11px]" style={alt}>{p.liman || "—"}</span></td>
                    <td className={hucre} style={{ color: "#C9D1DC" }}>
                      <span className="block">{p.ekipman || p.ekipman_alim_yeri || "—"}</span>
                      {p.kaynak === "siparis"
                        ? <span className="inline-block mt-0.5 px-1.5 py-0.5 rounded text-[10px] font-medium bg-amber-500/15 text-amber-300" data-rez-yok>Rezervasyon alınmadı</span>
                        : <span className="block font-mono text-[11px] text-white break-all">{p.booking_no || "—"}</span>}
                      {(() => {
                        const a = aksiyonu ? aksiyonu(p) : null;
                        if (!a) return null;
                        const sinif = "mt-0.5 inline-flex items-center gap-1 text-[11px] font-medium underline hover:text-white";
                        return a.tur === "sevkiyat" && onSevkiyatAc && a.siparisProforma ? (
                          <button type="button" onClick={() => onSevkiyatAc(a.siparisProforma as string, p)} className={sinif} style={{ color: ACCENT }} title={a.aciklama} data-plan-aksiyon={a.tur}>
                            {PLAN_AKSIYON_IKONU[a.tur]} {a.etiket}
                          </button>
                        ) : (
                          <Link href={a.href} className={sinif} style={{ color: ACCENT }} title={a.aciklama} data-plan-aksiyon={a.tur}>{PLAN_AKSIYON_IKONU[a.tur]} {a.etiket}</Link>
                        );
                      })()}
                    </td>
                    <td className={`${hucre} tabular-nums`} style={{ color: "#C9D1DC" }}>{trTarih(p.bos_ekipman_tarihi) || "—"}<span className="block" style={alt}>{trTarih(p.ardiyesiz_giris) || "—"}</span></td>
                    <td className={`${hucre} tabular-nums`} style={{ color: "#C9D1DC" }}>{kisaCutoff(p.talimat_cutoff)}<span className="block" style={alt}>{kisaCutoff(p.beyan_cutoff)}</span></td>
                    <td className={`${hucre} tabular-nums font-semibold whitespace-nowrap`} style={{ color: gecti ? "#6EE7B7" : "#FFFFFF" }} data-etd>{trTarih(p.etd) || "—"}</td>
                    <td className={hucre} style={{ color: "#C9D1DC" }}>{p.gemi || "—"}<span className="block text-[11px]" style={alt}>{p.sefer || ""}</span></td>
                    <td className="px-1 py-1.5 align-top text-right">
                      {onDuzenle && p.kaynak !== "siparis" ? (
                        <button type="button" onClick={() => onDuzenle(p)} title="Rezervasyonu düzenle (navlun, free time, transit, tarihler)" data-plan-duzenle
                          className="p-1 rounded hover:bg-white/[0.06] hover:text-white" style={alt}><Pencil size={13} /></button>
                      ) : null}
                    </td>
                  </tr>
                </tbody>
              );
            })}
          </table>
        </div>
      ))}
    </div>
  );
}

function SiparisIcerik() {
  const { yetkiler, user, companyId } = useAuth();
  // Faz 1 adim 3 (04.12.2026): ekran bellegi - geri donuste son veri aninda, okuma arkada tazeler (lib/bellek.ts)
  const bA = (parca: string) => bellekAnahtari(user?.id, companyId, `siparisler:${parca}`);
  const yetkili = !!(yetkiler.sayfa_yetkileri.proformalar || yetkiler.sayfa_yetkileri.analiz);
  const isaretleyebilir = !!yetkiler.sayfa_yetkileri.proformalar;
  const pazarYetkisi = !!yetkiler.sayfa_yetkileri.pazar;
  // ?sekme= (varsayilan Yukleme Plani adreste yazilmaz); degisince adres guncellenir, gecmis kirletilmez - ERP ortak kit
  const [sekme, setSekme] = useUrlSekmesi<SiparisSekme>(siparisSekmesi, VARSAYILAN_SIPARIS_SEKMESI);
  // Kaynak eski uyarisi (Kontrol Merkezi ile ayni kural: plan / siparis listesi 3 gunden eski). Okunamazsa serit gorunmez.
  const [kaynakUyari, setKaynakUyari] = useBellekDurumu<Tutarsizlik[]>(bA("kaynakUyari"), []);
  // 21.11.2026 (Faz 4): sistemde karsiligi olmayan aktif Excel satirlari (okunamazsa serit gorunmez)
  const [eslesmeyen, setEslesmeyen] = useBellekDurumu<EslesmeyenSatir[]>(bA("eslesmeyen"), []);
  // 21.11.2026 kalan odeme girdisi (okunamazsa yalniz sistem on odemesiyle hesaplanir)
  const [bakiye, setBakiye] = useBellekDurumu<BakiyeBilgisi | undefined>(bA("bakiye"), undefined);
  // 08.12.2026 tahsilat defteri penceresi (Kalan hucresindeki "Ödemeler")
  const [odemePencere, setOdemePencere] = useState<{ proformaNo: string | null; dosyaNo: string | null } | null>(null);
  // 21.11.2026 Yukleme Plani ustu "Rezervasyon bekleyen" paneli: navlun teklifleri + proforma basina aksiyon
  const [teklifSurumu, setTeklifSurumu] = useState(0);
  const teklifAnahtari = yetkili && companyId && user?.id ? [companyId, user.id, teklifSurumu].join(":") : null;
  const [teklifSonucu, setTeklifSonucu] = useState<{ anahtar: string; liste: NavlunTeklifi[] | null } | null>(null);
  const teklifOkuma = useRef<{ anahtar: string; istek: Promise<NavlunTeklifi[]> } | null>(null);
  const guncelTeklif = teklifSonucu?.anahtar === teklifAnahtari ? teklifSonucu : null;
  const navlunTeklifleri = guncelTeklif?.liste ?? null;
  const teklifleriYenile = () => setTeklifSurumu((n) => n + 1);
  const [bekleyenDurumlari, setBekleyenDurumlari] = useBellekDurumu<Map<string, BekleyenDurum> | null>(bA("bekleyenDurumlari"), null);
  const [siparisler, setSiparisler] = useBellekDurumu<SiparisSatiri[] | null>(bA("liste"), null);
  const [plan, setPlan] = useBellekDurumu<PlanSatiri[] | null>(bA("plan"), null);
  // 08.12.2026 Ana Panel'de yuklemesi suren dosyalar (rezervasyonlu satir sari; Excel'de de)
  const [yuklemede, setYuklemede] = useState<Set<string>>(() => new Set());
  const [yukleniyor, setYukleniyor] = useState(false);
  const [hata, setHata] = useState<string | null>(null);
  const [onOdemeSatir, setOnOdemeSatir] = useState<SiparisSatiri | null>(null);
  const [planTum, setPlanTum] = useState(false);
  const [arama, setArama] = useState("");
  const [bekleyen, setBekleyen] = useState<string | null>(null);
  const [indiriliyor, setIndiriliyor] = useState(false);
  const [aktarAcik, setAktarAcik] = useState(false);
  const [siparisAktarAcik, setSiparisAktarAcik] = useState(false);
  const [bilgi, setBilgi] = useState<string | null>(null);
  const [eslestirilecek, setEslestirilecek] = useState<SiparisSatiri | null>(null);
  // 02.12.2026 Rezervasyon gir / Duzenle penceresi (bekleyen satir ya da plan satiri)
  const [rezPencere, setRezPencere] = useState<PlanSatiri | null>(null);
  // 03.12.2026 "Sevkiyat aç" (siparis takibinin siradaki sevkiyati) bu sayfada; Ana Panel ?sevkiyat=&booking=&fcl= ile gelir
  const [sevkiyatIstek, setSevkiyatIstek] = useState<SevkiyatIstegi | null>(null);
  // 03.12.2026 "Siparişi tamamla" onayi (kismi sevkiyatli siparisin kalani)
  const [tamamlanacak, setTamamlanacak] = useState<SiparisSatiri | null>(null);
  // "BL eksik" karti seridi acar (bu satirlar Excel'de yesil ama BL'siz; planda eski haftalarda kalir)
  const [eslesmeyenAcik, setEslesmeyenAcik] = useState<boolean | null>(null);
  // 08.12.2026 Yukleme Plani ustu "Navlun girisi bekleyen" (yalniz proformalar yetkisi okur; okunamazsa panel gorunmez)
  const [navlunBekleyen, setNavlunBekleyen] = useState<NavlunBekleyen[] | null>(null);
  const bugun = bugunIst();

  const yukle = useCallback(async () => {
    setYukleniyor(true); setHata(null);
    try {
      const [s, p, y] = await Promise.all([siparisListesiOku(), yuklemePlaniOku(), yuklemedekiDosyalarOku()]);
      setSiparisler(s); setPlan(p); setYuklemede(y);
      tutarsizliklariOku()
        .then((t) => setKaynakUyari(t.kalemler.filter((k) => k.tur === "kaynak_eski" && k.baglanti === "/siparisler")))
        .catch(() => setKaynakUyari([]));
      eslesmeyenleriOku().then(setEslesmeyen).catch(() => setEslesmeyen([]));
      bakiyeDurumuOku().then(setBakiye).catch(() => setBakiye(undefined));
      if (isaretleyebilir) navlunBekleyenleriOku().then(setNavlunBekleyen).catch(() => setNavlunBekleyen(null));
    } catch (e) { setHata(e instanceof Error ? e.message : "Veri okunamadı."); }
    finally { setYukleniyor(false); }
  }, [setSiparisler, setPlan, setKaynakUyari, setEslesmeyen, setBakiye, isaretleyebilir]);
  useEffect(() => { if (yetkili) yukle(); }, [yetkili, yukle]);
  const sevkiyatParametresiIslendi = useRef(false);
  useEffect(() => {
    if (!yetkili || sevkiyatParametresiIslendi.current) return;
    sevkiyatParametresiIslendi.current = true;
    const no = (adresParametresi("sevkiyat") || "").trim();
    if (!no) return;
    const bk = bookingParametresi(adresParametresi("booking"), adresParametresi("fcl"));
    adresiGuncelle({ sevkiyat: null, booking: null, fcl: null });
    // Dosya acma yetkisi (proformalar ya da yeni dosya) yoksa pencere acilmaz
    if (isaretleyebilir || yetkiler.sayfa_yetkileri.yeni_dosya) setSevkiyatIstek({ proformaNo: no, booking: bk });
  }, [yetkili, isaretleyebilir, yetkiler]);

  // 16.11.2026: "ayni siparis" eslestirmesini geri al (sistem proformasi listede yeniden ayri satir olur)
  const eslesmeAyir = async (s: SiparisSatiri) => {
    if (!s.eslesik_proforma) return;
    setBekleyen(s.anahtar);
    try { await siparisEslesmeKaldir(s.eslesik_proforma); setBilgi(`${s.eslesik_proforma} eşleştirmesi kaldırıldı; listede yine ayrı satır.`); await yukle(); }
    catch (e) { setHata(e instanceof Error ? e.message : "Eşleştirme kaldırılamadı."); }
    finally { setBekleyen(null); }
  };

  const ozet = useMemo(() => siparisOzeti(siparisler || []), [siparisler]);
  const tumAnahtarlar = useMemo(() => new Set((siparisler || []).map((x) => x.anahtar)), [siparisler]);
  const kalanlar = useMemo(() => kalanOdemeleri(siparisler || [], bakiye), [siparisler, bakiye]);
  const q = norm(arama.trim());
  const aranan = useMemo(() => siparisAra(siparisler || [], arama), [siparisler, arama]);
  const sayilar = useMemo(() => sekmeSayilari(aranan), [aranan]);
  const gorunenSiparis = useMemo(() => (sekme === "plan" || sekme === "formlar" ? [] : aranan.filter((s) => sekmeyeAit(s, sekme))), [aranan, sekme]);
  // 21.11.2026: rezervasyon bekleyenler (plan kaynak "siparis") tabloda degil, ustteki panelde
  const planAranan = useMemo(() => {
    const l = plan || [];
    return q ? l.filter((p) => [p.musteri, p.booking_no, p.varis_limani, p.gemi, p.acente, p.cinsi, p.dosya_no, p.proforma_no].some((v) => v && norm(v).includes(q))) : l;
  }, [plan, q]);
  const bekleyenPlan = useMemo(() => planAranan.filter((p) => p.kaynak === "siparis"), [planAranan]);
  const planBloklariGorunen = useMemo((): PlanBlogu[] => {
    const l = planAranan.filter((p) => p.kaynak !== "siparis");
    // 21.11.2026: aramada tum yil (eski bir booking / BL eksik satir "Guncel" gorunumde gizli kalmasin)
    if (planTum || q) return planBloklari(l);
    const g = planGorunumu(l, bugun);
    const ozel = (anahtar: string, etiket: string, satirlar: PlanSatiri[]): PlanBlogu[] =>
      satirlar.length ? [{ anahtar, etiket, yil: null, hafta: null, satirlar, konteyner: satirlar.reduce((t, p) => t + (p.konteyner || 0), 0) }] : [];
    return [
      ...ozel("son", `TAMAMLANAN SON ${g.son.length} SEVKİYAT`, g.son),
      ...planBloklari(g.guncel),
    ];
  }, [planAranan, planTum, q, bugun]);
  // Panel verisi: plan yuklenince bir kez (okunamazsa panel navlunsuz / aksiyonsuz gorunur)
  // 03.12.2026: + dosyasi acilmamis guncel Excel booking'leri (ETD son 7 gun ve sonrasi; Ana Panel is emirleriyle ayni pencere)
  const planBookingGuncel = useCallback((p: PlanSatiri) => p.kaynak === "excel" && !!(p.booking_no || "").trim() && !p.dosya_no && !!p.proforma_no
    && !!p.etd && Date.parse(`${p.etd.slice(0, 10)}T00:00:00Z`) >= Date.parse(`${bugun}T00:00:00Z`) - 7 * 86400000, [bugun]);
  const bekleyenProformalar = useMemo(() => Array.from(new Set((plan || []).filter((p) => (p.kaynak === "siparis" || planBookingGuncel(p)) && p.proforma_no)
    .map((p) => p.proforma_no as string))).sort().slice(0, 500).join("|"), [plan, planBookingGuncel]);
  const planAksiyonu = useCallback((p: PlanSatiri) => (isaretleyebilir && bekleyenDurumlari && planBookingGuncel(p) && p.proforma_no
    ? planBookingAksiyonu(p, bekleyenDurumlari.get(p.proforma_no)) : null), [isaretleyebilir, bekleyenDurumlari, planBookingGuncel]);
  // 03.12.2026 "Siparişi tamamla": kismi sevkiyatli siparisin (ayni proformanin sevk edilmis satiri var) acik kalan Excel satiri
  const tamamlanabilir = useMemo(() => {
    const l = siparisler || [];
    const pk = (x: string | null) => (x || "").replace(/\s/g, "").toUpperCase();
    const sevkli = new Set(l.filter((s) => s.durum === "sevk_edildi" && s.proforma_no).map((s) => pk(s.proforma_no)));
    // Kalanina booking alinmis / dosyasi acilmis satir haric (siparis_tamamla da reddeder)
    return new Set(l.filter((s) => s.anahtar.startsWith("excel:") && !turetilmisSatir(s.anahtar) && (s.durum === "on_odeme_alindi" || s.durum === "rezervasyonlu")
      && !s.booking_no && !s.dosya_no && sevkli.has(pk(s.proforma_no))).map((s) => s.anahtar));
  }, [siparisler]);
  const siparisiTamamla = async () => {
    const s = tamamlanacak;
    if (!s) return;
    setBekleyen(s.anahtar); setHata(null); setBilgi(null);
    try {
      const r = await siparisTamamla(s.anahtar);
      setBilgi(`${r.proforma_no || s.proforma_no} (${s.firma || "-"}) tamamlandı; kalan ${r.konteyner ?? s.konteyner ?? "?"} kont. sevk edilmeyecek ve İptal bölümünde görünür.${r.takip_kapandi ? " Sipariş takibi kapatıldı." : ""}`);
      await yukle();
    } catch (e) { setHata(e instanceof Error ? e.message : "Sipariş tamamlanamadı."); }
    finally { setBekleyen(null); setTamamlanacak(null); }
  };
  useEffect(() => {
    if (!bekleyenProformalar) { setBekleyenDurumlari(new Map()); return; }
    let iptal = false;
    planBekleyenDurumlariOku(bekleyenProformalar.split("|")).then((m) => { if (!iptal) setBekleyenDurumlari(m); }).catch(() => { if (!iptal) setBekleyenDurumlari(null); });
    return () => { iptal = true; };
  }, [bekleyenProformalar, setBekleyenDurumlari]);
  // Diğer sekmelerde Yenile yalnızca eski teklifleri geçersiz kılar.
  useEffect(() => {
    if (sekme !== "plan" || !teklifAnahtari || guncelTeklif) return;
    if (teklifOkuma.current?.anahtar !== teklifAnahtari) {
      teklifOkuma.current = { anahtar: teklifAnahtari, istek: sonNavlunTeklifleriOku() };
    }
    return okumayiIzle(teklifOkuma.current.istek, (liste) => {
      setTeklifSonucu({ anahtar: teklifAnahtari, liste });
    });
  }, [sekme, teklifAnahtari, guncelTeklif]);

  // 02.12.2026: "Son navlun teklifleri" duzeltmesi; teklif listesi yeniden okunur (panel + pencere ayni listeyi kullanir)
  const teklifDuzeltFn = async (id: string, tutar: number, freeTime: number | null, transit: string | null) => {
    const r = await navlunTeklifDuzelt(id, tutar, freeTime, transit);
    teklifleriYenile();
    setBilgi(r.degisti ? "Navlun teklifi güncellendi; navlun değerlendirmesi yeniden hesaplanıyor." : "Teklifte değişiklik yok.");
  };
  // 08.12.2026 navlun girisi (plan + varsa dosyanin navlun / lokal masrafi)
  const navlunKaydetFn = async (n: NavlunBekleyen, navlun: number, lokal: number, para: string) => {
    const r = await planNavlunKaydet(n.plan_id, navlun, lokal, para);
    setHata(null);
    setBilgi(`${r.booking_no || n.booking_no}${r.dosya_no ? ` (${r.dosya_no})` : ""}: navlun ${navlun.toLocaleString("tr-TR", { maximumFractionDigits: 2 })} ${r.para} / kont., lokal ${lokal.toLocaleString("tr-TR", { maximumFractionDigits: 2 })} kaydedildi.`);
    setNavlunBekleyen((l) => (l ? l.filter((x) => x.plan_id !== n.plan_id) : l));
    yukle();
  };
  // Bildirim mailindeki baglanti (/siparisler?sekme=plan#navlun-bekleyen): panel gelince bir kez kaydirilir
  const navlunKaydirildi = useRef(false);
  useEffect(() => {
    if (navlunKaydirildi.current || sekme !== "plan" || !navlunBekleyen?.length || typeof window === "undefined") return;
    if (window.location.hash !== "#navlun-bekleyen") return;
    navlunKaydirildi.current = true;
    window.setTimeout(() => document.getElementById("navlun-bekleyen")?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
  }, [sekme, navlunBekleyen]);
  const rezKaydedildi = (mesaj: string, tur: "success" | "error", sonraki?: { booking: string; konteyner: number | null }) => {
    const satir = rezPencere;
    setRezPencere(null);
    if (tur === "success") { setHata(null); setBilgi(mesaj); } else { setBilgi(null); setHata(mesaj); }
    // 08.12.2026 "Kaydet + dosyayi ac": dosyasi acilmamis siparisin booking'i plana yazildi -> dosya bu booking ile acilir,
    // rezervasyon karti dosya sayfasinda yukleme planindan doldurulur (kopukluk kalmaz)
    // durumlar okunmadiysa (yetki / ag) yonlendirilmez: yanlis adima gitmesin
    const adim = tur === "success" && sonraki && satir && bekleyenDurumlari
      ? rezSonrasiAdim(satir.proforma_no ? bekleyenDurumlari.get(satir.proforma_no) : undefined, satir.proforma_no, sonraki.booking, sonraki.konteyner)
      : null;
    if (adim?.tur === "sevkiyat") {
      setBilgi(`${mesaj} Sevkiyat dosyası açılıyor; rezervasyon kartı bu booking ile doldurulacak.`);
      setSevkiyatIstek({ proformaNo: adim.proformaNo, booking: bookingParametresi(adim.booking, adim.konteyner === null ? null : String(adim.konteyner)) });
    } else if (adim?.tur === "git") {
      setBilgi(`${mesaj} ${adim.aciklama}`);
      window.location.assign(adim.href);
      return;
    }
    yukle();
  };

  const onOdemeKaydetFn = async (s: SiparisSatiri, tutar: number, para: string, tarih: string, ek: { oran: number | null; karsilik: number | null }): Promise<string | null> => {
    if (!s.proforma_no) return "Proforma no yok.";
    try {
      const d = await onOdemeKaydet(s.proforma_no, true, tutar, para, tarih, ek);
      setOnOdemeSatir(null);
      const dagitim = !d || d.durum === "takip_degil" ? "" : d.durum === "tamam"
        ? ` ${d.dosyalar.length} sevkiyat dosyasına %${String(d.oran).replace(".", ",")} ile dağıtıldı; devreden ${sayiGoster(d.kalan ?? 0, 2)} ${paraIsareti(d.para)}.`
        : ` ${DAGITIM_DURUM_METNI[d.durum]}`;
      setBilgi(`${s.proforma_no}: ön ödeme kaydedildi (${tutar.toLocaleString("tr-TR", { maximumFractionDigits: 2 })} ${para}). Sipariş "Rezervasyon bekleyen" sekmesine ve yükleme planına eklendi.${dagitim}`);
      await yukle();
      return null;
    } catch (e) { return e instanceof Error ? e.message : "Ön ödeme kaydedilemedi."; }
  };
  // 17.11.2026 "Onay geldi" - imzali proforma (tutarsiz)
  const onayImzaliFn = async (s: SiparisSatiri, tarih: string): Promise<string | null> => {
    if (!s.proforma_no) return "Proforma no yok.";
    try {
      await onayImzaliKaydet(s.proforma_no, tarih);
      setOnOdemeSatir(null);
      setBilgi(`${s.proforma_no}: imzalı proforma ile onaylandı. Sipariş "Rezervasyon bekleyen" sekmesine geçti; ön ödeme tutarı geldiğinde "Tutar gir" ile eklenir.`);
      await yukle();
      return null;
    } catch (e) { return e instanceof Error ? e.message : "Onay kaydedilemedi."; }
  };
  // Dosyasi acilmamis sistem proformasi ("proforma:<id>") -> Proforma Yukle ?proforma=<id>
  const kayitliProformaId = (s: SiparisSatiri) => (s.anahtar.startsWith("proforma:") ? s.anahtar.slice("proforma:".length) : null);
  const dosyaAcYetkisi = !!yetkiler.sayfa_yetkileri.yeni_dosya;
  const onOdemeGeriAl = async (s: SiparisSatiri) => {
    if (!s.proforma_no) return;
    setBekleyen(s.anahtar); setHata(null);
    try { await onOdemeKaydet(s.proforma_no, false); setBilgi(`${s.proforma_no}: ön ödeme işareti geri alındı.`); await yukle(); }
    catch (e) { setHata(e instanceof Error ? e.message : "Ön ödeme geri alınamadı."); }
    finally { setBekleyen(null); }
  };
  // 12.11.2026: satir silme (Excel'den gelen kayit ya da dosyasi acilmamis proforma)
  const [silinecek, setSilinecek] = useState<SiparisSatiri | null>(null);
  const siparisSil = async (s: SiparisSatiri) => {
    setBekleyen(s.anahtar); setHata(null); setBilgi(null);
    try {
      const no = await siparisSatiriSil(s.anahtar);
      setBilgi(`${no || s.proforma_no || "Sipariş"} (${s.firma || "-"}) sipariş listesinden silindi.${s.anahtar.startsWith("proforma:") ? " Proforma Oluştur › Silinen Proformalar'dan geri yüklenebilir." : ""}`);
      await yukle();
    } catch (e) { setHata(e instanceof Error ? e.message : "Sipariş silinemedi."); }
    finally { setBekleyen(null); }
  };


  const excelIndir = async () => {
    if (!siparisler || !plan) return;
    setIndiriliyor(true);
    try {
      // 08.12.2026 (kullanici: "Excel'de en dogru bilgi olmali"): Excel her indirmede GUNCEL veriden (ekrandaki liste bellekten
      // gelmis olabilir); ekran da yenilenir. Kalan odeme sutunlari ekranla ayni hesaptan.
      const [{ xlsxOlustur }, { siparisExcelSayfalari, siparisExcelDosyaAdi }, s, p, y, fk] = await Promise.all([import("@/lib/xlsx-yaz"), import("@/lib/siparis/xlsx"),
        siparisListesiOku(), yuklemePlaniOku(), yuklemedekiDosyalarOku(), fiyatKalemleriOku()]);
      setSiparisler(s); setPlan(p); setYuklemede(y);
      // 08.12.2026 birden cok fiyatli proforma Excel'de fiyata gore satirlara bolunur (ekran listesi degismez).
      // 12.12.2026 sayfalar siparis-rapor maili ile ortak hesaptan (_shared/siparis-xlsx.ts siparisExcelSayfalari)
      const blob = await xlsxOlustur(siparisExcelSayfalari(s, p, bugun, { fiyatKalemleri: fk, yuklemede: y, bakiye }));
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = siparisExcelDosyaAdi(bugun);
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    } catch (e) { setHata(e instanceof Error ? e.message : "Excel oluşturulamadı."); }
    finally { setIndiriliyor(false); }
  };

  if (!yetkili) return null;
  // Sekme cubugu (Pazar / Ana Panel ile ayni stil). Rezervasyon bekleyen: aksiyon gerektirir, turuncu sayi rozeti.
  const SEKMELER: SekmeOgesi<SiparisSekme>[] = [
    // 21.11.2026: Yukleme Plani ilk sekme ve varsayilan (rezervasyonlu siparisler planda); Sevk edilen -> Ihracatlar
    { deger: "plan", etiket: "Yükleme Planı", ikon: <Ship size={14} />, sayi: null },
    { deger: "rez_bekleyen", etiket: "Rezervasyon bekleyen", ikon: <Hourglass size={14} />, sayi: sayilar.rez_bekleyen, vurgu: true },
    { deger: "onay", etiket: "Onay bekleyen", ikon: <Clock size={14} />, sayi: sayilar.onay },
    // 18.11.2026: her booking icin uretime giden Siparis Bildirim Formu (cuval gorseli + uretim / SKT)
    { deger: "formlar", etiket: "Sipariş Formları", ikon: <FileSpreadsheet size={14} />, sayi: null },
  ];
  const SEKME_BOLUMLERI: Record<ListeSekmesi, SiparisBolumu[]> = {
    rez_bekleyen: ["on_odeme"], onay: ["bekleyen"],
  };
  const digerSonuc = q && sekme !== "plan" && sekme !== "formlar" ? sayilar.rez_bekleyen + sayilar.onay - gorunenSiparis.length : 0;
  return (
    <div className="max-w-[1400px]">
      <SevkiyatAcPenceresi istek={sevkiyatIstek} onKapat={() => setSevkiyatIstek(null)} />
      <SayfaBasligi
        ikon={<ClipboardList size={20} />}
        baslik="Sipariş Listesi"
        aciklama="Proforma, dosya ve rezervasyonlardan otomatik · elle girilen: ön ödeme · yükleme planı Excel'den aktarılır"
        sag={
          <div className="flex items-center gap-2">
            <button type="button" onClick={excelIndir} disabled={!siparisler || indiriliyor} className="h-9 px-3 inline-flex items-center gap-2 rounded-lg text-sm font-medium text-white disabled:opacity-60" style={{ backgroundColor: ACCENT }}>
              <Download size={15} /> {indiriliyor ? "Hazırlanıyor…" : "Excel indir"}
            </button>
            <button type="button" onClick={() => { teklifleriYenile(); void yukle(); }} disabled={yukleniyor} aria-label="Yenile" className="h-9 w-9 inline-flex items-center justify-center rounded-lg border hover:bg-white/[0.04] disabled:opacity-60" style={{ borderColor: CARD_BORDER, color: TEXT_MUTED }}>
              <RefreshCw size={15} className={yukleniyor ? "animate-spin" : ""} />
            </button>
          </div>
        }
      />
      {hata && (
        <div className="flex items-start gap-2 rounded-lg border px-3 py-2 mb-4 text-sm" style={{ borderColor: "rgba(239,68,68,0.35)", backgroundColor: "rgba(239,68,68,0.08)", color: "#FCA5A5" }} role="alert">
          <AlertTriangle size={16} className="shrink-0 mt-0.5" /> <span>{hata}</span>
        </div>
      )}
      {!siparisler && yukleniyor ? <SayfaYukleniyor /> : siparisler && plan ? (
        <>
          <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3 mb-4">
            <SecilebilirOzetKarti testId="ozet-acik" etiket="Açık sipariş" deger={ozet.acikSiparis} alt={`${ozet.acikMt.toLocaleString("tr-TR")} MT · ${ozet.acikKont} kont.`} onClick={() => setSekme("plan")} />
            <SecilebilirOzetKarti testId="ozet-onay" etiket="Ön ödeme / onay bekliyor" deger={ozet.onay} onClick={() => setSekme("onay")} secili={sekme === "onay"} />
            <SecilebilirOzetKarti testId="ozet-onodeme" etiket="Ön ödeme alındı · rez. yok" deger={ozet.onOdeme} renk="#93C5FD" onClick={() => setSekme("rez_bekleyen")} secili={sekme === "rez_bekleyen"} />
            <SecilebilirOzetKarti testId="ozet-rez" etiket="Rezervasyonlu" deger={ozet.rezervasyonlu} renk="#F4A07C" alt="yükleme planında" onClick={() => setSekme("plan")} secili={sekme === "plan"} />
            <SecilebilirOzetKarti testId="ozet-bl" etiket="BL eksik" deger={ozet.blEksik} renk={ozet.blEksik ? "#FCA5A5" : undefined} onClick={() => { setSekme("plan"); if (ozet.blEksik) setEslesmeyenAcik(true); }} />
            <SecilebilirOzetKarti testId="ozet-tekrar" etiket="Olası tekrar" deger={ozet.olasiTekrar} renk={ozet.olasiTekrar ? "#FCD34D" : undefined} alt="yeniden kesilmiş proforma?" onClick={ozet.olasiTekrar ? () => setSekme(tekrarSekmesi(siparisler)) : undefined} />
          </div>

          {kaynakUyari.length > 0 && (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border px-3 py-2 mb-4 text-xs" role="status" data-testid="kaynak-uyari"
              style={{ borderColor: "rgba(245,158,11,0.35)", backgroundColor: "rgba(245,158,11,0.08)", color: "#FCD34D" }}>
              <AlertTriangle size={14} className="shrink-0" />
              {kaynakUyari.map((k) => (
                <span key={k.baslik}><b>{k.baslik}</b>{k.ayrinti ? <span style={{ color: "#E2C76B" }}> · {k.ayrinti}</span> : null}</span>
              ))}
              {isaretleyebilir && (
                <span className="ml-auto flex gap-2">
                  {kaynakUyari.some((k) => k.baslik.startsWith("Yükleme")) && (
                    <button type="button" onClick={() => { setSekme("plan"); setAktarAcik(true); }} className="h-7 px-2.5 rounded-md border font-medium text-white hover:bg-white/[0.04]" style={{ borderColor: "rgba(245,158,11,0.45)" }} data-plan-yukle>Plan yükle</button>
                  )}
                  {kaynakUyari.some((k) => k.baslik.startsWith("Sipariş")) && (
                    <button type="button" onClick={() => setSiparisAktarAcik(true)} className="h-7 px-2.5 rounded-md border font-medium text-white hover:bg-white/[0.04]" style={{ borderColor: "rgba(245,158,11,0.45)" }} data-liste-yukle>Liste yükle</button>
                  )}
                </span>
              )}
            </div>
          )}

          <EslesmeyenSerit satirlar={eslesmeyen} acik={eslesmeyenAcik} onAcik={setEslesmeyenAcik} onGoster={(e) => {
            // 21.11.2026: rezervasyonlu / BL eksik satir Yukleme Plani'nda booking (yoksa firma) ile aranir
            const t = satirSekmesi({ durum: e.durum }) || "plan";
            setArama(t === "plan" ? planAramaMetni(e) : e.proforma_no || "");
            setSekme(t);
          }} />

          <div className="flex flex-wrap items-center gap-2 mb-3">
            <SekmeCubugu testId="siparis-sekmeler" sayiBicimi="rozet" className="lg:w-auto lg:inline-flex" dugmeBosluk="px-3"
              secili={sekme} onSec={setSekme} ogeler={SEKMELER} />
            <div className="relative ml-auto w-full sm:w-72">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2" style={{ color: TEXT_MUTED }} />
              <input value={arama} onChange={(e) => setArama(e.target.value)} placeholder="Proforma, firma, booking, liman ara" aria-label="Ara"
                className="h-9 w-full rounded-lg border bg-transparent pl-8 pr-3 text-sm text-white" style={{ borderColor: CARD_BORDER }} />
            </div>
          </div>

          {/* 21.11.2026: liste aktarimi her sekmeden acilabilir (sayfa artik Yukleme Plani ile aciliyor) */}
          {siparisAktarAcik && (
            <SiparisExcelAktar onKapat={() => setSiparisAktarAcik(false)} onAktarildi={(m) => { setSiparisAktarAcik(false); setBilgi(m); yukle(); }} />
          )}
          {sekme === "formlar" ? (
            <SiparisFormlari />
          ) : sekme !== "plan" ? (
            <>
              <div className="flex flex-wrap items-center gap-2 mb-3">
                <p className="text-xs" style={{ color: TEXT_MUTED }}>
                  Yeni proforma &quot;Onay bekleyen&quot; sekmesine düşer → ön ödeme girilince &quot;Rezervasyon bekleyen&quot;e ve yükleme planına geçer → rezervasyon alınınca yükleme planında booking satırı olur; sevk edilenler İhracatlar sayfasında izlenir. Her sekmede en güncel en altta.
                </p>
                {isaretleyebilir && (
                  <button type="button" onClick={() => setSiparisAktarAcik(true)} data-testid="siparis-aktar-ac"
                    className="h-8 px-3 ml-auto inline-flex items-center gap-1.5 rounded-lg border text-xs font-medium text-white hover:bg-white/[0.04]" style={{ borderColor: CARD_BORDER }}>
                    <Upload size={13} style={{ color: ACCENT }} /> Excel&apos;den içeri aktar
                  </button>
                )}
              </div>
              {bilgi && (
                <div className="flex items-center gap-2 rounded-lg border px-3 py-2 mb-3 text-sm" style={{ borderColor: "rgba(16,185,129,0.35)", backgroundColor: "rgba(16,185,129,0.08)", color: "#6EE7B7" }} role="status" data-testid="siparis-bilgi">
                  <CheckCircle2 size={15} className="shrink-0" /> <span>{bilgi}</span>
                </div>
              )}
              <ConfirmDialog open={!!silinecek} onOpenChange={(a) => { if (!a) setSilinecek(null); }}
                title={`${silinecek?.proforma_no || "Sipariş"} silinsin mi?`}
                description={silinecek?.anahtar.startsWith("proforma:")
                  ? `${silinecek?.firma || "-"} · ${silinecek?.proforma_no || "-"}: proforma sistemden silinir (ihracat dosyası açılmamış). Müşteri sonradan dönerse Proforma Oluştur › Silinen Proformalar'dan geri yüklenebilir.`
                  : `${silinecek?.firma || "-"} · ${silinecek?.proforma_no || "-"}: satır sipariş listesinden silinir. Proforma ve ihracat dosyaları etkilenmez. Bu işlem geri alınamaz.`}
                confirmLabel="Sil" cancelLabel="Vazgeç"
                onConfirm={() => { const s = silinecek; setSilinecek(null); if (s) siparisSil(s); }} />
              <ConfirmDialog open={!!tamamlanacak} onOpenChange={(a) => { if (!a && !bekleyen) setTamamlanacak(null); }}
                title={`${tamamlanacak?.proforma_no || "Sipariş"} tamamlansın mı?`}
                description={`${tamamlanacak?.firma || "-"}: kalan ${tamamlanacak?.konteyner ?? "?"} kont. (${sayiGoster(tamamlanacak?.miktar_mt ?? null, 2)} MT) sevk edilmeyecek. Satır İptal bölümüne geçer, sipariş takibi kapanır. Kayıt silinmez.`}
                confirmLabel="Evet, tamamla" cancelLabel="Vazgeç" loading={!!tamamlanacak && bekleyen === tamamlanacak.anahtar} loadingLabel="Kaydediliyor..."
                onConfirm={siparisiTamamla} />
              {eslestirilecek && (
                <SiparisEslestirFormu s={eslestirilecek} onKapat={() => setEslestirilecek(null)} onEslesti={(m) => { setEslestirilecek(null); setBilgi(m); yukle(); }} />
              )}
              {odemePencere && (
                <TahsilatPenceresi proformaNo={odemePencere.proformaNo} dosyaNo={odemePencere.dosyaNo} yazabilir={isaretleyebilir}
                  onKapat={() => setOdemePencere(null)} onDegisti={() => { bakiyeDurumuOku().then(setBakiye).catch(() => undefined); }} />
              )}
              {onOdemeSatir && (
                <OnOdemeFormu s={onOdemeSatir} onKapat={() => setOnOdemeSatir(null)} onKaydet={(t, p, d, ek) => onOdemeKaydetFn(onOdemeSatir, t, p, d, ek)}
                  onImzali={(d) => onayImzaliFn(onOdemeSatir, d)}
                  dosyaAcilabilir={dosyaAcYetkisi && !!kayitliProformaId(onOdemeSatir)}
                  onDosyaAc={() => { const id = kayitliProformaId(onOdemeSatir); if (id) window.location.assign(`/yeni-dosya?proforma=${encodeURIComponent(id)}&otomatik=1`); }} />
              )}
              {gorunenSiparis.length ? (
                <SiparisBolumleri liste={gorunenSiparis} yetkili={isaretleyebilir} onAc={setOnOdemeSatir} onGeriAl={onOdemeGeriAl} onSil={setSilinecek}
                  onEslestir={setEslestirilecek} onAyir={eslesmeAyir} mesgul={bekleyen}
                  goster={SEKME_BOLUMLERI[sekme]} pazarYetkisi={pazarYetkisi} kalanlar={kalanlar}
                  tamamlanabilir={tamamlanabilir} onTamamla={setTamamlanacak} anahtarlar={tumAnahtarlar} yuklemede={yuklemede}
                  onOdeme={(s) => setOdemePencere({ proformaNo: s.proforma_no, dosyaNo: s.dosya_no })} />
              ) : (
                <EmptyState icon={<ClipboardList size={40} />} title={q ? "Bu sekmede aramayla eşleşen sipariş yok" : "Bu sekmede sipariş yok"}
                  description={digerSonuc ? `Diğer sekmelerde ${digerSonuc} sonuç var; sekme sayılarına bakın.` : undefined} />
              )}
            </>
          ) : (
            <>
              <div className="flex flex-wrap gap-2 mb-3">
                <button type="button" onClick={() => setPlanTum(false)} className="h-8 px-3 rounded-full text-xs" data-plan-filtre="guncel"
                  style={!planTum ? { backgroundColor: "rgba(244,160,124,0.18)", color: ACCENT, border: `1px solid ${ACCENT}` } : { color: TEXT_MUTED, border: `1px solid ${CARD_BORDER}` }}>Güncel: son 5 sevkiyat + bu hafta ve sonrası</button>
                <button type="button" onClick={() => setPlanTum(true)} className="h-8 px-3 rounded-full text-xs" data-plan-filtre="tum"
                  style={planTum ? { backgroundColor: "rgba(244,160,124,0.18)", color: ACCENT, border: `1px solid ${ACCENT}` } : { color: TEXT_MUTED, border: `1px solid ${CARD_BORDER}` }}>Tüm yıl</button>
                {isaretleyebilir && (
                  <button type="button" onClick={() => setAktarAcik(true)} data-testid="plan-aktar-ac"
                    className="h-8 px-3 ml-auto inline-flex items-center gap-1.5 rounded-lg border text-xs font-medium text-white hover:bg-white/[0.04]" style={{ borderColor: CARD_BORDER }}>
                    <Upload size={13} style={{ color: ACCENT }} /> Excel&apos;den içeri aktar
                  </button>
                )}
              </div>
              {bilgi && (
                <div className="flex items-center gap-2 rounded-lg border px-3 py-2 mb-3 text-sm" style={{ borderColor: "rgba(16,185,129,0.35)", backgroundColor: "rgba(16,185,129,0.08)", color: "#6EE7B7" }} role="status" data-testid="plan-bilgi">
                  <CheckCircle2 size={15} className="shrink-0" /> <span>{bilgi}</span>
                </div>
              )}
              {aktarAcik && (
                <PlanExcelAktar onKapat={() => setAktarAcik(false)} onAktarildi={(m) => { setAktarAcik(false); setBilgi(m); setPlanTum(true); yukle(); }} />
              )}
              {guncelTeklif?.liste === null && (
                <p role="alert" className="text-sm text-amber-300">
                  Navlun teklifleri okunamadı. <button type="button" className="underline" onClick={teklifleriYenile}>Tekrar dene</button>
                </p>
              )}
              <NavlunBekleyenPaneli satirlar={navlunBekleyen} teklifler={navlunTeklifleri} yetkili={isaretleyebilir} onKaydet={navlunKaydetFn} />
              <RezervasyonBekleyenPaneli satirlar={bekleyenPlan} siparisler={siparisler} kalanlar={kalanlar} teklifler={navlunTeklifleri}
                durumlar={bekleyenDurumlari} bugun={bugun} yetkili={isaretleyebilir}
                onRezervasyonGir={isaretleyebilir ? setRezPencere : undefined} onTeklifDuzelt={isaretleyebilir ? teklifDuzeltFn : undefined}
                onSevkiyatAc={isaretleyebilir ? (no) => setSevkiyatIstek({ proformaNo: no, booking: null }) : undefined} />
              {planBloklariGorunen.length ? <PlanTablosu bloklar={planBloklariGorunen} bugun={bugun} onDuzenle={isaretleyebilir ? setRezPencere : undefined}
                aksiyonu={planAksiyonu} onSevkiyatAc={(no, p) => setSevkiyatIstek({ proformaNo: no, booking: bookingParametresi(p.booking_no, p.konteyner === null ? null : String(p.konteyner)) })} /> : !bekleyenPlan.length ? <EmptyState icon={<Ship size={40} />} title="Planlı yükleme yok" /> : null}
              {rezPencere && (
                <PlanRezervasyonPenceresi satir={rezPencere} onKapat={() => setRezPencere(null)} onKaydedildi={rezKaydedildi}
                  durum={rezPencere.proforma_no && bekleyenDurumlari ? bekleyenDurumlari.get(rezPencere.proforma_no) || null : null}
                  navlunlar={navlunTeklifleri ? limanNavlunlari(navlunTeklifleri, rezPencere.varis_limani) : null}
                  teklifHatasi={guncelTeklif?.liste === null} />
              )}
            </>
          )}
        </>
      ) : null}
    </div>
  );
}

export default function SiparislerSayfasi() {
  return (
    <AppShell>
      <SiparisIcerik />
    </AppShell>
  );
}
