"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useAuth } from "@/lib/auth-context";
import { useToast } from "@/lib/toast-context";
import AppShell from "@/components/app-shell";
import { SayfaBasligi } from "@/components/sayfa-basligi";
import { IcPiyasaSekmeler } from "@/components/ic-piyasa-sekmeler";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { MetinListesiEditor } from "@/components/metin-listesi-editor";
import SayfaYukleniyor from "@/components/sayfa-yukleniyor";
import { IcGelenFormPaneli } from "@/components/ic-gelen-form-paneli";
import { IcOnayliFormEklePenceresi, IcSiparisFormuOnayPenceresi } from "@/components/ic-siparis-formu-onay";
import {
  FileSignature, Plus, Save, Download, Eye, Send, ClipboardCheck, Trash2, Ban, RotateCcw, Search, Loader2, ChevronDown, ChevronUp,
  ArrowUp, ArrowDown, ScanText, ExternalLink, AlertCircle, ListPlus, Share2, FileText, CheckCircle2,
} from "lucide-react";
import { CARD_BG, CARD_BORDER, TEXT_MUTED, ACCENT, ROW_HEADER_BG } from "@/lib/theme";
import { telefonYazi, type IcMusteri } from "@/lib/ic-piyasa/is-emri";
import { icMusterileriOku, saticiKaseOku, siparisFormuDurumYaz, siparisFormuKaydet, siparisFormuSayfasiOku, siparisFormuSil, type SaticiKase } from "@/lib/ic-piyasa/siparis-formu-veri";
import { musteriEsle } from "@/lib/ic-piyasa/siparis-formu";
import type { SiparisFormuOkuma } from "@/lib/ic-piyasa/siparis-formu-oku";
import type { GelenOkuma } from "@/lib/ic-piyasa/siparis-formu-gelen";
import {
  AMBALAJ_ONERILERI, DURUM_YAZI, OZELLIK_EN_COK, TESLIM_YERI_ONERILERI, URUN_SECENEKLERI, VADE_ONERILERI, VARSAYILAN_KOSULLAR,
  bosTaslak, ozellikKaynagi, ozellikKaynakYazisi, ozelliklerAyni, urunKdvDahil, formDosyaAdi, formOzeti, kayittanTaslak, okumayiTaslagaUygula, tarihYazi, taslakKontrol,
  type KayitVerisi, type OzellikliKayit, type SiparisFormuDurum, type SiparisFormuKaydi, type SiparisFormuTaslak,
} from "@/lib/ic-piyasa/siparis-formu-olustur";

/**
 * IC PIYASA - SIPARIS FORMU OLUSTUR (02.12.2026). Ihracattaki Proforma Olustur'un ic piyasa karsiligi.
 * Kullanici: "Ihracat kisminda nasil proforma yukleme varsa burada siparis listesi olusturulabilmeli ... Siparis formu
 * olusturulduktan sonra otomatik olarak tek seferlik dosya acilarak devam etmeli ve bizim ana panele dahil etmeliyiz."
 *
 * Akis: form hazirlanir (SF-YYYY-NNNN) -> PDF musteriye gider ("Gönderildi") -> "Onay geldi": tek islemde is emri
 * (IE-..., tek seferlik dosya; ana panel ve Is Emirleri'nde) acilir. Gelen form (metinli / taranmis PDF, fotograf,
 * mail / WhatsApp metni) okunup forma uygulanabilir. Veri: ic_siparis_formlari (migration 20261202230000).
 */

const inp = "w-full px-3 py-2 rounded-lg border text-sm text-white placeholder:text-slate-600 focus:outline-none focus:ring-2 focus:ring-emerald-500/40 disabled:opacity-60";
const inpStil = { backgroundColor: "#0F131A", borderColor: CARD_BORDER } as const;

const DURUM_RENK: Record<SiparisFormuDurum, { zemin: string; yazi: string }> = {
  taslak: { zemin: "rgba(139,149,165,0.16)", yazi: "#CBD5E1" },
  gonderildi: { zemin: "rgba(245,158,11,0.16)", yazi: "#FBBF24" },
  onaylandi: { zemin: "rgba(16,185,129,0.16)", yazi: "#34D399" },
  iptal: { zemin: "rgba(239,68,68,0.14)", yazi: "#F87171" },
};
const FILTRELER: { k: "hepsi" | SiparisFormuDurum; e: string }[] = [
  { k: "hepsi", e: "Tümü" }, { k: "taslak", e: "Taslak" }, { k: "gonderildi", e: "Gönderildi" }, { k: "onaylandi", e: "Onaylandı" }, { k: "iptal", e: "İptal" },
];

function DurumRozeti({ durum }: { durum: SiparisFormuDurum }) {
  const r = DURUM_RENK[durum];
  return <span className="inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-[11px] font-semibold" style={{ backgroundColor: r.zemin, color: r.yazi }}>{DURUM_YAZI[durum]}</span>;
}

function Kutu({ no, baslik, sag, children }: { no: number; baslik: string; sag?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="rounded-xl border" style={{ backgroundColor: CARD_BG, borderColor: CARD_BORDER }}>
      <div className="flex flex-wrap items-center gap-3 border-b px-4 py-3" style={{ borderColor: CARD_BORDER }}>
        <span className="inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold text-white" style={{ backgroundColor: ACCENT }}>{no}</span>
        <h2 className="text-sm font-semibold text-white">{baslik}</h2>
        {sag && <span className="ml-auto text-xs" style={{ color: TEXT_MUTED }}>{sag}</span>}
      </div>
      <div className="p-4">{children}</div>
    </section>
  );
}

function Alan({ etiket, not, tam, children }: { etiket: string; not?: string; tam?: boolean; children: React.ReactNode }) {
  return (
    <label className={`block ${tam ? "sm:col-span-2" : ""}`}>
      <span className="mb-1 block text-xs" style={{ color: TEXT_MUTED }}>{etiket}</span>
      {children}
      {not && <span className="mt-1 block text-[10px]" style={{ color: TEXT_MUTED }}>{not}</span>}
    </label>
  );
}

function Secim<T extends string>({ deger, secenekler, degis, devreDisi, ad }: { deger: T | null; secenekler: { k: T; e: string }[]; degis: (k: T) => void; devreDisi?: boolean; ad: string }) {
  return (
    <div className="inline-flex rounded-lg border p-0.5" style={{ borderColor: CARD_BORDER, backgroundColor: "#0F131A" }} role="radiogroup" aria-label={ad}>
      {secenekler.map((s) => (
        <button key={s.k} type="button" role="radio" aria-checked={deger === s.k} disabled={devreDisi} onClick={() => degis(s.k)}
          className="rounded-md px-3 py-1.5 text-sm font-medium transition-colors disabled:opacity-60"
          style={deger === s.k ? { backgroundColor: ACCENT, color: "#fff" } : { color: TEXT_MUTED }}>{s.e}</button>
      ))}
    </div>
  );
}

export default function SiparisFormuPage() {
  const router = useRouter();
  const { companyId, yetkiler, loading: authLoading } = useAuth();
  const { showToast } = useToast();
  const yetkili = !!yetkiler.sayfa_yetkileri.ic_piyasa;

  const [yukleniyor, setYukleniyor] = useState(true);
  const [formlar, setFormlar] = useState<SiparisFormuKaydi[]>([]);
  const [isEmirNo, setIsEmirNo] = useState<Record<string, string>>({});
  const [ieOzellikleri, setIeOzellikleri] = useState<OzellikliKayit[]>([]);
  const [musteriler, setMusteriler] = useState<IcMusteri[]>([]);
  const [filtre, setFiltre] = useState<"hepsi" | SiparisFormuDurum>("hepsi");
  const [arama, setArama] = useState("");

  const [secili, setSecili] = useState<SiparisFormuKaydi | null>(null);
  const [taslak, setTaslak] = useState<SiparisFormuTaslak>(bosTaslak());
  const [kayitli, setKayitli] = useState<string>(JSON.stringify(bosTaslak()));
  const [hatalar, setHatalar] = useState<string[]>([]);
  const [kaydediyor, setKaydediyor] = useState(false);
  const [gelenAcik, setGelenAcik] = useState(false);
  const [doldurulan, setDoldurulan] = useState<string[]>([]);
  const [onayAcik, setOnayAcik] = useState(false);
  const [onayliEkleAcik, setOnayliEkleAcik] = useState(false);
  const [onaylanacak, setOnaylanacak] = useState<null | { tur: "iptal" | "sil" | "yeni"; metin: string }>(null);

  const bekleyenIs = React.useRef<(() => void) | null>(null);
  const kirli = JSON.stringify(taslak) !== kayitli;
  const salt = secili?.durum === "onaylandi" || secili?.durum === "iptal";

  const yukle = useCallback(async () => {
    if (!companyId) return;
    const r = await siparisFormuSayfasiOku(companyId);
    if (r.hata) showToast(`Sipariş formları okunamadı: ${r.hata}`, "error");
    setFormlar(r.formlar);
    setMusteriler(r.musteriler);
    setIsEmirNo(r.isEmriNo);
    setIeOzellikleri(r.isEmriOzellikleri);
    setYukleniyor(false);
    return r.formlar;
  }, [companyId, showToast]);

  useEffect(() => {
    if (authLoading) return;
    if (!yetkili) { setYukleniyor(false); return; }
    yukle().then((liste) => {
      // ?form=<id> (Ana Panel'den) -> o formu ac
      const id = typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("form") : null;
      const f = id && liste ? liste.find((x) => x.id === id) : null;
      if (f) formuAc(f);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authLoading, yetkili, companyId]);

  const formuAc = (f: SiparisFormuKaydi) => {
    const t = kayittanTaslak(f);
    setSecili(f); setTaslak(t); setKayitli(JSON.stringify(t)); setHatalar([]); setDoldurulan([]);
  };
  const yeniForm = () => {
    const t = bosTaslak();
    setSecili(null); setTaslak(t); setKayitli(JSON.stringify(t)); setHatalar([]); setDoldurulan([]);
  };
  const degisiklikVarsaSor = (sonra: () => void) => {
    if (kirli && !salt) {
      bekleyenIs.current = sonra;
      setOnaylanacak({ tur: "yeni", metin: "Kaydedilmemiş değişiklikler kaybolacak. Devam edilsin mi?" });
    } else sonra();
  };

  const gorunen = useMemo(() => {
    const a = arama.trim().toLocaleLowerCase("tr-TR");
    return formlar.filter((f) => (filtre === "hepsi" || f.durum === filtre)
      && (!a || [f.form_no, f.alici_unvan, f.urun].some((x) => (x || "").toLocaleLowerCase("tr-TR").includes(a))));
  }, [formlar, filtre, arama]);
  const sayilar = useMemo(() => {
    const s: Record<string, number> = { hepsi: formlar.length };
    for (const f of formlar) s[f.durum] = (s[f.durum] || 0) + 1;
    return s;
  }, [formlar]);

  const t = (k: keyof SiparisFormuTaslak, v: SiparisFormuTaslak[typeof k]) => setTaslak((x) => ({ ...x, [k]: v }));

  const musteriSec = (id: string) => {
    const m = musteriler.find((x) => x.id === id);
    if (!m) { t("musteri_id", null); return; }
    setTaslak((x) => ({
      ...x, musteri_id: m.id, alici_unvan: m.unvan, alici_adres: m.adres || "", alici_vergi_dairesi: m.vergi_dairesi || "",
      alici_vergi_no: m.vergi_no || "", alici_yetkili: m.yetkili_ad || "", alici_telefon: m.telefon ? telefonYazi(m.telefon) : "", alici_eposta: m.eposta || "",
    }));
  };

  // Ozellik kaynagi (03.12.2026): ayni urunun son sipariş formu -> son is emri -> standart. Elle degistirilmis tablo
  // urun degisince KORUNUR; yalniz bos ya da onceki urunun otomatik degerleri yenilenir.
  const formOzellikleri = useMemo<OzellikliKayit[]>(() => formlar
    .filter((f) => f.durum !== "iptal")
    .map((f) => ({ no: f.form_no, urun: f.urun, urun_ozellikleri: f.urun_ozellikleri, tarih: f.form_tarihi || f.olusturma.slice(0, 10) })), [formlar]);
  const kaynakBul = useCallback((urun: string) => ozellikKaynagi(urun, formOzellikleri.filter((f) => f.no !== secili?.form_no), ieOzellikleri),
    [formOzellikleri, ieOzellikleri, secili?.form_no]);
  const urunSec = (urun: string) => {
    if (taslak.urun === urun) return;
    const yeni = kaynakBul(urun);
    const eski = taslak.urun ? kaynakBul(taslak.urun) : null;
    const elle = taslak.ozellikler.some((o) => o.ad.trim() || o.deger.trim()) && !(eski && ozelliklerAyni(taslak.ozellikler, eski.ozellikler));
    const kdv_dahil = urunKdvDahil(urun); // Kirik Bugday -> KDV dahil, digerleri + KDV (03.12.2026)
    if (elle) {
      setTaslak((x) => ({ ...x, urun, kdv_dahil }));
      return;
    }
    setTaslak((x) => ({ ...x, urun, kdv_dahil, ozellikler: yeni.ozellikler.map((o) => ({ ...o })) }));
    if (yeni.kaynak) showToast(`Ürün özellikleri ${ozellikKaynakYazisi(yeni)} getirildi; kontrol edin.`, "success");
  };
  const urunKaynagi = taslak.urun ? kaynakBul(taslak.urun) : null;

  // ---- Kayit
  const kaydet = async (durum?: "gonderildi"): Promise<SiparisFormuKaydi | null> => {
    if (!companyId) return null;
    const k = taslakKontrol(taslak);
    setHatalar(k.hatalar);
    if (!k.veri) { showToast(k.hatalar[0] || "Formda eksik var.", "error"); return null; }
    setKaydediyor(true);
    try {
      const r = await siparisFormuKaydet(companyId, secili?.id || null, k.veri, durum);
      if (!r.tamam) { showToast(`Kaydedilemedi: ${r.hata}`, "error"); return null; }
      const kayit = r.veri;
      setFormlar((l) => [kayit, ...l.filter((x) => x.id !== kayit.id)]);
      formuAc(kayit);
      return kayit;
    } finally {
      setKaydediyor(false);
    }
  };

  const durumYaz = async (durum: "taslak" | "gonderildi" | "iptal", mesaj: string) => {
    if (!secili || !companyId) return;
    const r = await siparisFormuDurumYaz(companyId, secili.id, durum);
    if (!r.tamam) { showToast(r.hata, "error"); return; }
    setFormlar((l) => l.map((x) => (x.id === r.veri.id ? r.veri : x)));
    formuAc(r.veri);
    showToast(mesaj, "success");
  };

  const sil = async () => {
    if (!secili || !companyId) return;
    const hata = await siparisFormuSil(companyId, secili.id);
    if (hata) { showToast(hata, "error"); return; }
    setFormlar((l) => l.filter((x) => x.id !== secili.id));
    showToast(`${secili.form_no} silindi.`, "success");
    yeniForm();
  };

  // ---- PDF
  const pdfVerisi = (): (KayitVerisi & { form_no: string | null }) | null => {
    const k = taslakKontrol(taslak);
    setHatalar(k.hatalar);
    if (!k.veri) { showToast(k.hatalar[0] || "Formda eksik var.", "error"); return null; }
    return { ...k.veri, form_no: secili?.form_no || null };
  };
  // PDF modulu (sablon yazi tipleri + gorseller ~250 KB) yalniz bu sayfada, arka planda bir kez yuklenir;
  // paylasim / onizleme kullanici tiklamasindan hemen sonra calissin diye sayfa acilinca baslatilir.
  const pdfModulu = useRef<Promise<typeof import("@/lib/ic-piyasa/siparis-formu-pdf")> | null>(null);
  const pdfYukle = () => (pdfModulu.current ??= import("@/lib/ic-piyasa/siparis-formu-pdf"));
  useEffect(() => {
    pdfModulu.current ??= import("@/lib/ic-piyasa/siparis-formu-pdf");
    pdfModulu.current.catch(() => { pdfModulu.current = null; });
  }, []);
  // Satici kase + imza (03.12.2026; veritabanindan, oturumda bir kez). Okunamazsa form kasesiz uretilir ve uyarilir.
  useEffect(() => { if (companyId) saticiKaseOku(companyId).catch(() => undefined); }, [companyId]);
  const pdfUret = async (v: KayitVerisi & { form_no: string | null }) => {
    try {
      let kase: SaticiKase | null = null;
      try {
        kase = companyId ? await saticiKaseOku(companyId) : null;
      } catch (e) {
        showToast(`Kaşe-imza okunamadı, form imzasız hazırlandı: ${e instanceof Error ? e.message : String(e)}`, "error");
      }
      return (await pdfYukle()).siparisFormuPdfOlustur(v, { kase });
    } catch (e) {
      pdfModulu.current = null;
      showToast(`PDF hazırlanamadı: ${e instanceof Error ? e.message : String(e)}`, "error");
      return null;
    }
  };
  const pdfIndir = async () => {
    const v = pdfVerisi();
    if (!v) return;
    (await pdfUret(v))?.save(formDosyaAdi(v.form_no, v.alici_unvan, v.urun, v.form_tarihi));
  };
  const pdfOnizle = async () => {
    const v = pdfVerisi();
    if (!v) return;
    const pencere = window.open("", "_blank"); // tiklama aninda (acilir pencere engeline takilmasin)
    const doc = await pdfUret(v);
    if (!doc) { pencere?.close(); return; }
    const url = URL.createObjectURL(doc.output("blob"));
    if (pencere) pencere.location.href = url; else window.open(url, "_blank", "noopener");
    window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
  };
  const paylasilabilir = typeof navigator !== "undefined" && typeof navigator.canShare === "function";
  const paylas = async () => {
    const v = pdfVerisi();
    if (!v || !secili) return;
    const doc = await pdfUret(v);
    if (!doc) return;
    const dosya = new File([doc.output("blob")], formDosyaAdi(v.form_no, v.alici_unvan, v.urun, v.form_tarihi), { type: "application/pdf" });
    try {
      if (!navigator.canShare({ files: [dosya] })) { doc.save(dosya.name); return; }
      await navigator.share({ files: [dosya], text: `${v.form_no} sipariş formu` });
    } catch { /* kullanici vazgecti */ }
  };

  const gonderildi = async () => {
    const k = await kaydet("gonderildi");
    if (k) showToast(`${k.form_no} gönderildi olarak işaretlendi.`, "success");
  };

  // ---- Gelen formu uygula
  const gelenUygula = (o: SiparisFormuOkuma, ek?: { ambalaj?: string | null }) => {
    setTaslak((x) => {
      const { taslak: y, dolanlar } = okumayiTaslagaUygula(x, o);
      if (ek?.ambalaj) y.ambalaj = ek.ambalaj;
      const m = !y.musteri_id ? musteriEsle(musteriler, o.alici) : null;
      if (m && m.aktif) y.musteri_id = m.id;
      setDoldurulan(dolanlar);
      return y;
    });
  };
  const gelenOkundu = (s: GelenOkuma) => {
    const es = s.formNo ? formlar.find((f) => f.form_no === s.formNo) : null;
    if (es && es.id !== secili?.id) {
      if (es.durum === "onaylandi" || es.durum === "iptal") {
        showToast(`Belgedeki form ${es.form_no} ${DURUM_YAZI[es.durum].toLocaleLowerCase("tr-TR")}${es.is_emri_id && isEmirNo[es.is_emri_id] ? ` (${isEmirNo[es.is_emri_id]})` : ""}; form açıldı, değişiklik yapılmadı.`, "success");
        formuAc(es);
        return;
      }
      formuAc(es);
      showToast(`Belgedeki form numarası ${es.form_no}; o form açıldı ve okunan bilgiler uygulandı.`, "success");
    }
    if (salt && (!es || es.id === secili?.id)) { showToast("Bu form değiştirilemez; okunan bilgiler uygulanmadı.", "error"); return; }
    window.setTimeout(() => gelenUygula(s.okuma, { ambalaj: s.ambalaj }), 0);
    const uy = s.okuma.uyarilar.filter(Boolean);
    showToast(`${s.kaynak === "metin" ? "Formdan okundu" : "Yapay zekâ ile okundu"}; yeşil alanları kontrol edip kaydedin.${uy.length ? ` Uyarı: ${uy[0]}` : ""}`, "success");
    setGelenAcik(false);
  };

  const yesil = (ad: string) => (doldurulan.includes(ad) ? { ...inpStil, borderColor: ACCENT, boxShadow: "0 0 0 1px rgba(16,185,129,0.35)" } : inpStil);

  if (authLoading || yukleniyor) return <AppShell><SayfaYukleniyor /></AppShell>;
  if (!yetkili) {
    return (
      <AppShell>
        <SayfaBasligi ikon={<FileSignature size={20} />} baslik="Sipariş Formu Oluştur" aciklama="Bu bölüm için İç Piyasa yetkisi gerekir." />
        <IcPiyasaSekmeler />
      </AppShell>
    );
  }

  const ieNo = secili?.is_emri_id ? isEmirNo[secili.is_emri_id] : null;

  return (
    <AppShell>
      <SayfaBasligi
        ikon={<FileSignature size={20} />}
        baslik="Sipariş Formu Oluştur"
        aciklama="Sipariş formunu hazırlayın, PDF'ini müşteriye gönderin; onay gelince iş emri tek adımda açılır."
        sag={
          <button onClick={() => degisiklikVarsaSor(yeniForm)} data-testid="sf-yeni" className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-semibold text-white" style={{ backgroundColor: ACCENT }}>
            <Plus size={15} /> Yeni Form
          </button>
        }
      />
      <IcPiyasaSekmeler />

      <ConfirmDialog
        open={onaylanacak !== null}
        onOpenChange={(o) => { if (!o) { setOnaylanacak(null); bekleyenIs.current = null; } }}
        title={onaylanacak?.tur === "sil" ? "Form silinsin mi?" : onaylanacak?.tur === "iptal" ? "Form iptal edilsin mi?" : "Değişiklikler kaybolacak"}
        description={onaylanacak?.metin || ""}
        confirmLabel={onaylanacak?.tur === "sil" ? "Evet, Sil" : onaylanacak?.tur === "iptal" ? "Evet, İptal Et" : "Devam"}
        cancelLabel="Vazgeç"
        destructive={onaylanacak?.tur !== "yeni"}
        onConfirm={() => {
          const tur = onaylanacak?.tur;
          setOnaylanacak(null);
          if (tur === "sil") sil();
          else if (tur === "iptal") durumYaz("iptal", `${secili?.form_no} iptal edildi.`);
          else { const is = bekleyenIs.current; bekleyenIs.current = null; is?.(); }
        }}
      />

      <IcOnayliFormEklePenceresi
        acik={onayliEkleAcik}
        kapat={() => setOnayliEkleAcik(false)}
        form={secili}
        eklendi={async () => {
          setOnayliEkleAcik(false);
          const l = await yukle();
          const g = l?.find((x) => x.id === secili?.id);
          if (g) formuAc(g);
        }}
      />

      <IcSiparisFormuOnayPenceresi
        acik={onayAcik}
        kapat={() => setOnayAcik(false)}
        form={secili}
        musteriler={musteriler}
        musterilerDegisti={async () => { if (companyId) setMusteriler(await icMusterileriOku(companyId)); }}
        gelenUygula={(o) => { setOnayAcik(false); gelenUygula(o); showToast("Onaylı formdaki değerler forma uygulandı; kontrol edip kaydedin, sonra tekrar Onay geldi deyin.", "success"); }}
        acildi={async (no, id) => {
          setOnayAcik(false);
          showToast(`${no} iş emri açıldı. İş Emirleri'ne yönlendiriliyorsunuz.`, "success");
          await yukle();
          router.push(`/ic-piyasa/is-emirleri?is_emri=${encodeURIComponent(id)}`);
        }}
      />

      <div className="grid gap-5 xl:grid-cols-[340px_minmax(0,1fr)]">
        {/* ---- Kayitli formlar */}
        <aside className="rounded-xl border xl:sticky xl:top-4 xl:self-start" style={{ backgroundColor: CARD_BG, borderColor: CARD_BORDER }} data-testid="sf-liste">
          <div className="space-y-3 border-b p-3" style={{ borderColor: CARD_BORDER }}>
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-white">Sipariş formları</h2>
              <span className="text-xs" style={{ color: TEXT_MUTED }}>{formlar.length} form</span>
            </div>
            <label className="relative block">
              <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2" style={{ color: TEXT_MUTED }} />
              <input value={arama} onChange={(e) => setArama(e.target.value)} placeholder="Form no, müşteri, ürün" aria-label="Formlarda ara" className={`${inp} pl-9`} style={inpStil} />
            </label>
            <div className="flex flex-wrap gap-1">
              {FILTRELER.map((x) => (
                <button key={x.k} onClick={() => setFiltre(x.k)} className="rounded-md px-2 py-1 text-[11px] font-medium"
                  style={filtre === x.k ? { backgroundColor: ACCENT, color: "#fff" } : { color: TEXT_MUTED, backgroundColor: "#0F131A" }}>
                  {x.e} {sayilar[x.k] ? `(${sayilar[x.k]})` : ""}
                </button>
              ))}
            </div>
          </div>
          <div className="max-h-[70vh] overflow-y-auto">
            {gorunen.length === 0 ? (
              <p className="p-4 text-sm" style={{ color: TEXT_MUTED }}>{formlar.length ? "Bu görünümde form yok." : "Henüz sipariş formu yok. Sağdan ilk formu hazırlayın."}</p>
            ) : gorunen.map((f) => {
              const aktif = secili?.id === f.id;
              return (
                <button key={f.id} onClick={() => degisiklikVarsaSor(() => formuAc(f))} data-testid="sf-liste-satir"
                  className="block w-full border-b px-3 py-2.5 text-left transition-colors hover:bg-white/[0.03]"
                  style={{ borderColor: CARD_BORDER, backgroundColor: aktif ? "rgba(16,185,129,0.08)" : undefined }}>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold text-white">{f.form_no}</span>
                    <DurumRozeti durum={f.durum} />
                    <span className="ml-auto text-[11px]" style={{ color: TEXT_MUTED }}>{tarihYazi(f.form_tarihi)}</span>
                  </div>
                  <div className="mt-0.5 truncate text-xs text-white/90">{f.alici_unvan}</div>
                  <div className="truncate text-[11px]" style={{ color: TEXT_MUTED }}>
                    {formOzeti(f as unknown as KayitVerisi)}
                    {f.is_emri_id && isEmirNo[f.is_emri_id] ? ` · ${isEmirNo[f.is_emri_id]}` : ""}
                  </div>
                </button>
              );
            })}
          </div>
        </aside>

        {/* ---- Form */}
        <div className="min-w-0 space-y-4" data-testid="sf-editor">
          {/* Ust serit: form no, durum, islemler */}
          <div className="flex flex-wrap items-center gap-2 rounded-xl border px-4 py-3" style={{ backgroundColor: CARD_BG, borderColor: CARD_BORDER }}>
            <div className="mr-auto min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-base font-semibold text-white">{secili ? secili.form_no : "Yeni sipariş formu"}</span>
                {secili && <DurumRozeti durum={secili.durum} />}
                {kirli && !salt && <span className="text-[11px] text-amber-400">Kaydedilmedi</span>}
              </div>
              <p className="text-[11px]" style={{ color: TEXT_MUTED }}>
                {!secili ? "Bilgileri doldurun ya da gelen formu okutun; kaydedince numara verilir."
                  : secili.durum === "onaylandi" ? `Onaylandı ${secili.onay_zamani ? new Date(secili.onay_zamani).toLocaleString("tr-TR") : ""}${ieNo ? ` · ${ieNo}` : ""}. Değişiklikler iş emrinden yapılır.`
                  : secili.durum === "gonderildi" ? `Müşteriye gönderildi${secili.gonderim_zamani ? ` (${new Date(secili.gonderim_zamani).toLocaleString("tr-TR")})` : ""}; onay bekleniyor.`
                  : secili.durum === "iptal" ? "İptal edildi." : "Taslak; PDF'i indirip gönderebilirsiniz."}
              </p>
            </div>
            {!salt && (
              <button onClick={() => kaydet()} disabled={kaydediyor || (!!secili && !kirli)} data-testid="sf-kaydet"
                className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-sm text-white hover:bg-white/5 disabled:opacity-40" style={{ borderColor: CARD_BORDER }}>
                {kaydediyor ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />} Kaydet
              </button>
            )}
            <button onClick={pdfOnizle} className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-sm text-white hover:bg-white/5" style={{ borderColor: CARD_BORDER }} title="PDF önizle"><Eye size={14} /> Önizle</button>
            <button onClick={pdfIndir} data-testid="sf-pdf" className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-sm text-white hover:bg-white/5" style={{ borderColor: CARD_BORDER }}><Download size={14} /> PDF</button>
            {secili && paylasilabilir && !kirli && (
              <button onClick={paylas} className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-sm text-white hover:bg-white/5" style={{ borderColor: CARD_BORDER }}><Share2 size={14} /> Paylaş</button>
            )}
            {(!secili || secili.durum === "taslak") && (
              <button onClick={gonderildi} disabled={kaydediyor} data-testid="sf-gonderildi"
                className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-sm font-medium hover:bg-amber-500/10 disabled:opacity-40" style={{ borderColor: "rgba(245,158,11,0.5)", color: "#FBBF24" }}>
                <Send size={14} /> Gönderildi
              </button>
            )}
            {secili && (secili.durum === "taslak" || secili.durum === "gonderildi") && (
              <button onClick={() => { if (kirli) { showToast("Önce değişiklikleri kaydedin.", "error"); return; } setOnayAcik(true); }} data-testid="sf-onay-geldi"
                className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-semibold text-white" style={{ backgroundColor: ACCENT }}>
                <ClipboardCheck size={14} /> Onay geldi · İş emri aç
              </button>
            )}
            {secili?.durum === "onaylandi" && secili.is_emri_id && (
              <Link href={`/ic-piyasa/is-emirleri?is_emri=${encodeURIComponent(secili.is_emri_id)}`} className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-semibold text-white" style={{ backgroundColor: ACCENT }}>
                <ExternalLink size={14} /> {ieNo || "İş emri"}
              </Link>
            )}
            {secili?.durum === "onaylandi" && secili.is_emri_id && !secili.imzali_form_yolu && (
              <button onClick={() => setOnayliEkleAcik(true)} data-testid="sf-onayli-ekle-ac"
                className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-sm text-white hover:bg-white/5" style={{ borderColor: CARD_BORDER }}>
                <FileText size={14} /> Onaylı formu ekle
              </button>
            )}
            {secili?.durum === "onaylandi" && secili.imzali_form_yolu && (
              <span className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-sm" style={{ borderColor: CARD_BORDER, color: "#34D399" }} title={secili.imzali_form_adi || undefined}>
                <CheckCircle2 size={14} /> Onaylı form eklendi
              </span>
            )}
            {secili?.durum === "onaylandi" && !secili.is_emri_id && (
              <button onClick={() => setOnayAcik(true)} className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-semibold text-white" style={{ backgroundColor: ACCENT }} title="İş emri silinmiş; yeniden açılabilir">
                <ClipboardCheck size={14} /> İş emrini yeniden aç
              </button>
            )}
            {secili && (secili.durum === "taslak" || secili.durum === "gonderildi") && (
              <button onClick={() => setOnaylanacak({ tur: "iptal", metin: `${secili.form_no} iptal edilecek; iş emri açılamaz. Sonradan "Yeniden aç" ile geri alınabilir.` })}
                className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-sm hover:bg-red-500/10" style={{ borderColor: CARD_BORDER, color: "#F87171" }}><Ban size={14} /> İptal</button>
            )}
            {secili?.durum === "iptal" && (
              <button onClick={() => durumYaz("taslak", `${secili.form_no} yeniden açıldı (taslak).`)} className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-sm text-white hover:bg-white/5" style={{ borderColor: CARD_BORDER }}><RotateCcw size={14} /> Yeniden aç</button>
            )}
            {secili && (secili.durum === "taslak" || secili.durum === "iptal") && (
              <button onClick={() => setOnaylanacak({ tur: "sil", metin: `${secili.form_no} kalıcı olarak silinecek.` })} aria-label="Formu sil"
                className="inline-flex items-center rounded-lg border px-2.5 py-2 text-sm hover:bg-red-500/10" style={{ borderColor: CARD_BORDER, color: "#F87171" }}><Trash2 size={14} /></button>
            )}
          </div>

          {hatalar.length > 0 && (
            <div className="flex items-start gap-2 rounded-xl border px-4 py-3 text-sm text-red-300" style={{ borderColor: "rgba(239,68,68,0.4)", backgroundColor: "rgba(239,68,68,0.06)" }} role="alert">
              <AlertCircle size={16} className="mt-0.5 shrink-0" />
              <ul className="list-disc pl-4">{hatalar.map((h) => <li key={h}>{h}</li>)}</ul>
            </div>
          )}

          {/* Gelen formdan doldur */}
          {!salt && (
            <section className="rounded-xl border" style={{ backgroundColor: CARD_BG, borderColor: CARD_BORDER }}>
              <button onClick={() => setGelenAcik((a) => !a)} className="flex w-full items-center gap-3 px-4 py-3 text-left" aria-expanded={gelenAcik} data-testid="sf-gelen-ac">
                <ScanText size={16} style={{ color: ACCENT }} />
                <span className="text-sm font-semibold text-white">Gelen formdan doldur</span>
                <span className="hidden text-xs sm:inline" style={{ color: TEXT_MUTED }}>PDF, fotoğraf, ekran görüntüsü ya da mail / WhatsApp metni</span>
                <span className="ml-auto" style={{ color: TEXT_MUTED }}>{gelenAcik ? <ChevronUp size={16} /> : <ChevronDown size={16} />}</span>
              </button>
              {gelenAcik && (
                <div className="border-t px-4 py-3" style={{ borderColor: CARD_BORDER }}>
                  <IcGelenFormPaneli okundu={(s) => gelenOkundu(s)}
                    aciklama="Müşterinin gönderdiği (ya da Excel'de hazırlanmış) formu okutun; bilgiler aşağıdaki alanlara yazılır. Belgede ya da dosya adında sistem form numarası (SF-…) varsa o form açılır." />
                </div>
              )}
            </section>
          )}

          <fieldset disabled={salt} className="space-y-4">
            {/* 1) Alici */}
            <Kutu no={1} baslik="Alıcı" sag={<span>Form tarihi</span>}>
              <div className="grid gap-3 sm:grid-cols-2">
                <Alan etiket="Müşteri kartı" not="Seçince kart bilgileri forma yazılır; yeni müşteri için boş bırakın (onayda kart oluşturulur).">
                  <select className={inp} style={inpStil} value={taslak.musteri_id || ""} onChange={(e) => musteriSec(e.target.value)} data-testid="sf-musteri">
                    <option value="">Yeni müşteri / kart seçilmedi</option>
                    {musteriler.filter((m) => m.aktif || m.id === taslak.musteri_id).map((m) => <option key={m.id} value={m.id}>{m.unvan}</option>)}
                  </select>
                </Alan>
                <Alan etiket="Form tarihi">
                  <input type="date" className={inp} style={yesil("Tarih")} value={taslak.form_tarihi} onChange={(e) => t("form_tarihi", e.target.value)} data-testid="sf-tarih" />
                </Alan>
                <Alan etiket="Alıcı firma adı *" tam>
                  <input className={inp} style={yesil("Alıcı")} value={taslak.alici_unvan} onChange={(e) => t("alici_unvan", e.target.value)} placeholder="Ünvan" data-testid="sf-unvan" />
                </Alan>
                <Alan etiket="Adres" tam>
                  <input className={inp} style={yesil("Adres")} value={taslak.alici_adres} onChange={(e) => t("alici_adres", e.target.value)} />
                </Alan>
                <Alan etiket="Vergi dairesi">
                  <input className={inp} style={yesil("Vergi dairesi")} value={taslak.alici_vergi_dairesi} onChange={(e) => t("alici_vergi_dairesi", e.target.value)} />
                </Alan>
                <Alan etiket="Vergi / T.C. no">
                  <input className={inp} style={yesil("Vergi no")} inputMode="numeric" value={taslak.alici_vergi_no} onChange={(e) => t("alici_vergi_no", e.target.value)} />
                </Alan>
                <Alan etiket="Yetkili kişi">
                  <input className={inp} style={yesil("Yetkili")} value={taslak.alici_yetkili} onChange={(e) => t("alici_yetkili", e.target.value)} />
                </Alan>
                <Alan etiket="Telefon">
                  <input className={inp} style={yesil("Telefon")} value={taslak.alici_telefon} onChange={(e) => t("alici_telefon", e.target.value)} />
                </Alan>
                <Alan etiket="E-posta" tam>
                  <input className={inp} style={yesil("E-posta")} type="email" value={taslak.alici_eposta} onChange={(e) => t("alici_eposta", e.target.value)} />
                </Alan>
              </div>
            </Kutu>

            {/* 2) Urun */}
            <Kutu no={2} baslik="Ürün cinsi ve özellikleri" sag={`${taslak.ozellikler.length} / ${OZELLIK_EN_COK} özellik`}>
              <div className="space-y-4">
                <div className="flex flex-wrap items-center gap-2" role="radiogroup" aria-label="Ürün cinsi">
                  {[...URUN_SECENEKLERI.map((u) => u.urun), "Kavuz"].map((u) => (
                    <button key={u} type="button" role="radio" aria-checked={taslak.urun === u} onClick={() => urunSec(u)} data-testid={`sf-urun-${u}`}
                      className="rounded-lg border px-3 py-1.5 text-sm font-medium disabled:opacity-60"
                      style={taslak.urun === u ? { backgroundColor: ACCENT, borderColor: ACCENT, color: "#fff" } : { borderColor: doldurulan.includes("Ürün") ? ACCENT : CARD_BORDER, color: TEXT_MUTED }}>{u}</button>
                  ))}
                  <input className={`${inp} w-40`} style={inpStil} placeholder="Diğer ürün" aria-label="Diğer ürün"
                    value={[...URUN_SECENEKLERI.map((u) => u.urun), "Kavuz"].includes(taslak.urun) ? "" : taslak.urun} onChange={(e) => t("urun", e.target.value)} />
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Alan etiket="Ambalaj" not="Sistemde ve iş emrinde tutulur; şablonda alanı olmadığı için PDF'e yazılmaz.">
                    <input className={inp} style={inpStil} list="sf-ambalaj" value={taslak.ambalaj} onChange={(e) => t("ambalaj", e.target.value)} />
                    <datalist id="sf-ambalaj">{AMBALAJ_ONERILERI.map((a) => <option key={a} value={a} />)}</datalist>
                  </Alan>
                </div>
                <div>
                  <div className="mb-2 flex flex-wrap items-center gap-2">
                    <span className="text-xs" style={{ color: TEXT_MUTED }}>Ürün özellikleri (formdaki tablo)</span>
                    <button type="button" onClick={() => t("ozellikler", [...taslak.ozellikler, { ad: "", deger: "" }])} disabled={taslak.ozellikler.length >= OZELLIK_EN_COK}
                      className="ml-auto inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-xs text-white hover:bg-white/5 disabled:opacity-40" style={{ borderColor: CARD_BORDER }}><ListPlus size={12} /> Satır ekle</button>
                    {urunKaynagi?.kaynak && (
                      <button type="button" onClick={() => t("ozellikler", urunKaynagi.ozellikler.map((o) => ({ ...o })))} title={`Özellikleri ${ozellikKaynakYazisi(urunKaynagi)} getirir`}
                        className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-xs hover:bg-white/5" style={{ borderColor: CARD_BORDER, color: TEXT_MUTED }}><RotateCcw size={12} /> Son değerleri getir</button>
                    )}
                  </div>
                  {taslak.ozellikler.length === 0 ? (
                    <p className="rounded-lg border border-dashed px-3 py-3 text-xs" style={{ borderColor: CARD_BORDER, color: TEXT_MUTED }}>{taslak.urun && !urunKaynagi?.kaynak ? `${taslak.urun} için önceki form ya da iş emri yok; özellikleri satır ekleyerek girin.` : "Özellik yok. Formda tablo boş görünür."}</p>
                  ) : (
                    <div className="overflow-hidden rounded-lg border" style={{ borderColor: doldurulan.includes("Ürün özellikleri") ? ACCENT : CARD_BORDER }}>
                      <table className="w-full text-sm">
                        <thead><tr style={{ backgroundColor: ROW_HEADER_BG, color: TEXT_MUTED }}><th className="px-2 py-1.5 text-left text-[11px] font-medium">Özellik</th><th className="px-2 py-1.5 text-left text-[11px] font-medium">Değer</th><th className="w-24" /></tr></thead>
                        <tbody>
                          {taslak.ozellikler.map((o, i) => (
                            <tr key={i} className="border-t" style={{ borderColor: CARD_BORDER }}>
                              <td className="px-2 py-1"><input className={inp} style={inpStil} value={o.ad} maxLength={40} aria-label={`Özellik ${i + 1} adı`} onChange={(e) => t("ozellikler", taslak.ozellikler.map((x, j) => (j === i ? { ...x, ad: e.target.value } : x)))} /></td>
                              <td className="px-2 py-1"><input className={inp} style={inpStil} value={o.deger} maxLength={60} aria-label={`Özellik ${i + 1} değeri`} onChange={(e) => t("ozellikler", taslak.ozellikler.map((x, j) => (j === i ? { ...x, deger: e.target.value } : x)))} /></td>
                              <td className="px-1 py-1 text-right whitespace-nowrap">
                                <button type="button" aria-label="Yukarı" disabled={i === 0} onClick={() => { const l = [...taslak.ozellikler]; [l[i - 1], l[i]] = [l[i], l[i - 1]]; t("ozellikler", l); }} className="rounded p-1 hover:bg-white/10 disabled:opacity-30"><ArrowUp size={13} /></button>
                                <button type="button" aria-label="Aşağı" disabled={i === taslak.ozellikler.length - 1} onClick={() => { const l = [...taslak.ozellikler]; [l[i + 1], l[i]] = [l[i], l[i + 1]]; t("ozellikler", l); }} className="rounded p-1 hover:bg-white/10 disabled:opacity-30"><ArrowDown size={13} /></button>
                                <button type="button" aria-label="Sil" onClick={() => t("ozellikler", taslak.ozellikler.filter((_, j) => j !== i))} className="rounded p-1 text-red-400 hover:bg-red-500/10"><Trash2 size={13} /></button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            </Kutu>

            {/* 3) Sevkiyat ve odeme */}
            <Kutu no={3} baslik="Sevkiyat ve ödeme">
              <div className="grid gap-3 sm:grid-cols-2">
                <Alan etiket="Ürün miktarı (ton) *">
                  <input className={inp} style={yesil("Miktar")} inputMode="decimal" value={taslak.miktar_ton} onChange={(e) => t("miktar_ton", e.target.value)} placeholder="25" data-testid="sf-ton" />
                </Alan>
                <Alan etiket="Ürün fiyatı (TL/kg)" not="Boş bırakılabilir; iş emrinde fiyat sonradan girilir.">
                  <div className="flex gap-2">
                    <input className={inp} style={yesil("Fiyat")} inputMode="decimal" value={taslak.fiyat} onChange={(e) => t("fiyat", e.target.value)} placeholder="13,50" data-testid="sf-fiyat" />
                    <Secim ad="KDV" deger={taslak.kdv_dahil ? "dahil" : "haric"} secenekler={[{ k: "haric", e: "+ KDV" }, { k: "dahil", e: "KDV dahil" }]} degis={(k) => t("kdv_dahil", k === "dahil")} devreDisi={salt} />
                  </div>
                </Alan>
                <Alan etiket="Ürün nakliyesi *">
                  <Secim ad="Ürün nakliyesi" deger={taslak.nakliye} secenekler={[{ k: "alici", e: "Alıcıya" }, { k: "satici", e: "Satıcıya" }]} degis={(k) => t("nakliye", k)} devreDisi={salt} />
                </Alan>
                <Alan etiket="Teslim yeri">
                  <input className={inp} style={yesil("Teslim yeri")} list="sf-teslim" value={taslak.teslim_yeri} onChange={(e) => t("teslim_yeri", e.target.value)} />
                  <datalist id="sf-teslim">{TESLIM_YERI_ONERILERI.map((a) => <option key={a} value={a} />)}</datalist>
                </Alan>
                <Alan etiket="Sevk adresi" tam not="Formda en çok 3 satır görünür.">
                  <input className={inp} style={yesil("Sevk adresi")} value={taslak.sevk_adresi} onChange={(e) => t("sevk_adresi", e.target.value)} />
                </Alan>
                <Alan etiket="Teslim süresi (gün)">
                  <input className={inp} style={yesil("Teslim süresi")} inputMode="numeric" value={taslak.teslim_suresi_gun} onChange={(e) => t("teslim_suresi_gun", e.target.value)} placeholder="7" />
                </Alan>
                <Alan etiket="Ödeme *">
                  <div className="flex flex-wrap items-center gap-2">
                    <Secim ad="Ödeme" deger={taslak.odeme} secenekler={[{ k: "pesin", e: "Peşin" }, { k: "vadeli", e: "Vadeli" }]} degis={(k) => t("odeme", k)} devreDisi={salt} />
                    {taslak.odeme === "vadeli" && (
                      <>
                        <input className={`${inp} w-20`} style={yesil("Vade")} inputMode="numeric" value={taslak.vade_gun} onChange={(e) => t("vade_gun", e.target.value)} aria-label="Vade (gün)" data-testid="sf-vade" />
                        <span className="text-xs" style={{ color: TEXT_MUTED }}>gün</span>
                        {VADE_ONERILERI.map((g) => (
                          <button key={g} type="button" onClick={() => t("vade_gun", String(g))} className="rounded-md border px-1.5 py-0.5 text-[11px] hover:bg-white/5" style={{ borderColor: CARD_BORDER, color: TEXT_MUTED }}>{g}</button>
                        ))}
                      </>
                    )}
                  </div>
                </Alan>
              </div>
            </Kutu>

            {/* 4) Kosullar */}
            <Kutu no={4} baslik="Sipariş formu diğer koşullar" sag={
              !salt ? <button type="button" onClick={() => t("kosullar", [...VARSAYILAN_KOSULLAR])} className="inline-flex items-center gap-1 hover:text-white"><RotateCcw size={12} /> Standart maddeler</button> : undefined
            }>
              <MetinListesiEditor deger={taslak.kosullar} degis={(l) => t("kosullar", l)} encok={20} satirYuksekligi={2} ekleEtiketi="Madde ekle" />
            </Kutu>

            {/* 5) Ic not */}
            <Kutu no={5} baslik="İç not" sag="Formda görünmez">
              <textarea className={inp} style={inpStil} rows={2} maxLength={500} value={taslak.notlar} onChange={(e) => t("notlar", e.target.value)} placeholder="Ekip için not (isteğe bağlı)" />
            </Kutu>
          </fieldset>
        </div>
      </div>
    </AppShell>
  );
}
