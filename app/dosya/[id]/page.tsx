"use client";

import React, { useEffect, useState, useCallback, useRef, useMemo, Suspense } from "react";
import { useGecisliYonlendirme } from "@/components/sayfa-gecisi";
import { useAuth } from "@/lib/auth-context";
import { supabase, Dosya, Rezervasyon, Konteyner, SurecTakibi, yazmaHatasi } from "@/lib/supabase";
import { formatCurrency, formatDateTimeTR, autoSuggestContainers } from "@/lib/cutoff-utils";
import { MTS_PER_KONTEYNER } from "@/lib/supabase";
import { useToast } from "@/lib/toast-context";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { EmptyState } from "@/components/empty-state";
import { DetailSkeleton } from "@/components/skeleton-loaders";
import AppShell from "@/components/app-shell";
import RezervasyonTab from "@/components/rezervasyon-tab";
import { faturaTalimatiDurumu } from "@/lib/fatura-talimati-durum";
import { FaturaOnayDurumu } from "@/components/fatura-onay-durumu";
import { BirlesikFaturaDurumu } from "@/components/birlesik-fatura-durumu";
import KonteynerTab, { KonteynerTabHandle } from "@/components/konteyner-tab";
import EkBilgilerCard from "@/components/ek-bilgiler-card";
import DiibBolunmeKarti from "@/components/diib-bolunme-karti";
import BankaBilgileriCard from "@/components/banka-bilgileri-card";
import ProformaCard from "@/components/proforma-card";
import TaraflarCard from "@/components/taraflar-card";
import LojistikCard from "@/components/lojistik-card";
import OdemeCard from "@/components/odeme-card";
import UrunDetaylariCard from "@/components/urun-detaylari-card";
import { useParams, useSearchParams, useRouter } from "next/navigation";
import { Package, FileCheck, ExternalLink, FolderOpen } from "lucide-react";
import InfoTooltip from "@/components/info-tooltip";
import FaturaUploadSection from "@/components/fatura-upload-section";
import EvrakOlusturButtons from "@/components/evrak-olustur-buttons";
import { indirVgmPdf } from "@/lib/vgm-pdf-builder";
import TaslakOnayButonu from "@/components/taslak-onay-butonu";
import DraftBlSection from "@/components/draft-bl-section";
import BeyannameSection from "@/components/beyanname-section";
import KonsimentoTalimatiSection from "@/components/konsimento-talimati-section";
import SigortaTalimatiSection from "@/components/sigorta-talimati-section";
import { EvrakIkonYuvasi } from "@/components/evrak-ikon-yuvasi";
import { CARD_BG, CARD_BORDER, TEXT_MUTED, ACCENT, ROW_HEADER_BG } from "@/lib/theme";
import SayfaYukleniyor, { useSayfaYukleniyor } from "@/components/sayfa-yukleniyor";
import { bookingParametresi } from "@/lib/siparis-devam";
import { TahsilatPenceresi } from "@/components/siparis/tahsilat-penceresi";

type TabKey = "proforma" | "evraklar" | "rezervasyon" | "konteynerler";

type FaturaKontrolSonucu = {
  uyumlu: boolean;
  uyusmazliklar: { alan: string; sistemde: string; dosyada: string }[];
  ozet: string;
  fatura_no: string;
  fatura_tarihi: string;
};

type EvrakTuru = "ci" | "pl" | "coo" | "phyto" | "health" | "fc" | "qc";

const EVRAK_SIRASI: { anahtar: string; baslik: string; evrakTuru?: EvrakTuru }[] = [
  { anahtar: "Commercial Invoice", baslik: "Commercial Invoice", evrakTuru: "ci" },
  { anahtar: "Packing List", baslik: "Packing List", evrakTuru: "pl" },
  { anahtar: "Bill of Lading", baslik: "Bill of Lading" },
  { anahtar: "Certificate of Origin", baslik: "Certificate of Origin", evrakTuru: "coo" },
  { anahtar: "Phytosanitary", baslik: "Phytosanitary Certificate", evrakTuru: "phyto" },
  { anahtar: "Health Certificate", baslik: "Health Certificate", evrakTuru: "health" },
  { anahtar: "Quality", baslik: "Quality Certificate", evrakTuru: "qc" },
  { anahtar: "Fumigation", baslik: "Fumigation Certificate", evrakTuru: "fc" },
  { anahtar: "Photographic Loading", baslik: "Final Loading Report" },
  { anahtar: "Insurance", baslik: "Insurance Policy" },
];

function evrakEslestir(evraklar: string[], anahtar: string): string | null {
  return evraklar.find((e) => e.toLowerCase().includes(anahtar.toLowerCase())) || null;
}

function DosyaDetailContent() {
  const { id } = useParams();
  const router = useRouter();
  const gecisliGit = useGecisliYonlendirme(); // 06.11.2026: logolu sayfa gecisi
  const searchParams = useSearchParams();
  const { user, yetkiler, companyId } = useAuth(); // companyId global context'ten alındı
  const { showToast } = useToast();
  const [dosya, setDosya] = useState<Dosya | null>(null);
  const [rezervasyonlar, setRezervasyonlar] = useState<Rezervasyon[]>([]);
  // 08.12.2026 tahsilat defteri penceresi
  const [odemeAcik, setOdemeAcik] = useState(false);
  const [konteynerler, setKonteynerler] = useState<Konteyner[]>([]);
  const [loading, setLoading] = useState(true);
  // Ilk yukleme perde arkasinda beklenir; iskelet yalniz yavas yuklemede gorunur (06.11.2026)
  const iskeletGoster = useSayfaYukleniyor(loading);
  const [activeTab, setActiveTab] = useState<TabKey>((searchParams.get("tab") as TabKey) || "proforma");
  // 03.12.2026: Sevkiyat ac booking'le geldiyse (?booking=&fcl=) Rezervasyon sekmesinde form booking hazir acilir
  const onerilenBooking = useMemo(() => bookingParametresi(searchParams.get("booking"), searchParams.get("fcl")), [searchParams]);
  const konteynerTabRef = useRef<KonteynerTabHandle>(null);

  const fetchData = useCallback(async () => {
    if (!id || !user || !companyId) return; // companyId kontrolü eklendi
    const [dosyaRes, rezRes, kontRes] = await Promise.all([
      supabase.from("ihracat_dosyalari").select("*").eq("id", id).eq("company_id", companyId).single(),
      // Sirali (28.10.2026): belgeler gemi/sefer/liman icin rezervasyonlar[0]'i kullanir;
      // siralamasiz sorguda guncellenen satir sona kayabiliyordu.
      supabase.from("rezervasyonlar").select("*").eq("dosya_id", id).eq("company_id", companyId).order("olusturma_tarihi", { ascending: true }).order("id", { ascending: true }),
      supabase.from("konteynerler").select("*").eq("dosya_id", id).eq("company_id", companyId).order("olusturma_tarihi", { ascending: true }).order("id", { ascending: true }),
    ]);
    if (dosyaRes.data) setDosya(dosyaRes.data);
    setRezervasyonlar(rezRes.data || []);
    setKonteynerler(kontRes.data || []);
    setLoading(false);
  }, [id, user, companyId]); // Bağımlılık zincirine companyId eklendi

  useEffect(() => { fetchData(); }, [fetchData]);

  const [showDurumConfirm, setShowDurumConfirm] = useState(false);
  const [durumSaving, setDurumSaving] = useState(false);

  const handleDurumButtonClick = () => {
    if (!dosya) return;
    const isAcik = dosya.durum === "Açık" || dosya.durum === "Acik";
    if (isAcik) {
      const rezervasyonKonteynerAdedi = rezervasyonlar.reduce((s, r) => s + (r.konteyner_adedi || 0), 0);
      const eklenenKonteynerAdedi = konteynerler.length;
      if (rezervasyonKonteynerAdedi > 0 && eklenenKonteynerAdedi < rezervasyonKonteynerAdedi) {
        showToast(`Dosya kapatılamaz: ${eklenenKonteynerAdedi}/${rezervasyonKonteynerAdedi} konteyner eklendi. Lütfen önce tüm konteynerleri ekleyin.`, "error");
        return;
      }
      setShowDurumConfirm(true);
    } else {
      confirmToggleDurum();
    }
  };

  const confirmToggleDurum = async () => {
    if (!dosya || !companyId) return;
    setDurumSaving(true);
    const isAcik = dosya.durum === "Açık" || dosya.durum === "Acik";
    const newDurum = isAcik ? "Kapalı" : "Açık";
    const { data, error } = await supabase
      .from("ihracat_dosyalari").update({ durum: newDurum }).eq("id", dosya.id).eq("company_id", companyId).select("id");
    const hata = yazmaHatasi(error, data);
    if (hata) {
      // Basarisizsa dosya durumu degismemistir: Panel'e YONLENDIRILMEZ.
      showToast(`Dosya durumu değiştirilemedi: ${hata}`, "error");
      setDurumSaving(false);
      setShowDurumConfirm(false);
      return;
    }
    showToast(newDurum === "Kapalı" ? "Dosya kapatıldı." : "Dosya yeniden açıldı.", "success");
    setDurumSaving(false);
    setShowDurumConfirm(false);
    if (isAcik) {
      gecisliGit("/panel");
    } else {
      setDosya({ ...dosya, durum: newDurum });
    }
  };

  const updateToplamKonteyner = async (val: number) => {
    if (!dosya || !companyId) return;
    const { data, error } = await supabase
      .from("ihracat_dosyalari").update({ toplam_konteyner: val }).eq("id", dosya.id).eq("company_id", companyId).select("id");
    const hata = yazmaHatasi(error, data);
    if (hata) {
      showToast(`Toplam konteyner kaydedilemedi: ${hata}`, "error");
      return;
    }
    setDosya({ ...dosya, toplam_konteyner: val });
    showToast("Toplam konteyner güncellendi.", "success");
  };

  const tabs: { key: TabKey; label: string }[] = [
    { key: "proforma",     label: "Proforma Bilgileri" },
    { key: "evraklar",     label: "Sevkiyat Evrakları" },
    { key: "rezervasyon",  label: "Rezervasyon" },
    { key: "konteynerler", label: "Konteynerler" },
  ];

  const canAccessTab = (key: TabKey): boolean => !!yetkiler.sekme_yetkileri[key];

  // SEKME YETKISI (duzeltme: 01.10.2026): eskiden varsayilan sekme her zaman
  // "proforma"ydi ve ?tab= parametresi kontrol edilmiyordu - proforma (veya
  // hic) sekme yetkisi olmayan kullanici bile proforma icerigini goruyordu.
  // Artik EKRANDA GOSTERILEN sekme her zaman yetkili bir sekmedir: istenen
  // sekme (URL ya da tiklama) yetkisizse/gecersizse kullanicinin yetkili
  // oldugu ilk sekme gosterilir; hic sekme yetkisi yoksa icerik yerine
  // aciklayici bir mesaj cikar.
  const SEKME_SIRASI: TabKey[] = ["proforma", "evraklar", "rezervasyon", "konteynerler"];
  const ilkYetkiliSekme: TabKey | null = SEKME_SIRASI.find((k) => canAccessTab(k)) ?? null;
  const gorunenSekme: TabKey | null =
    SEKME_SIRASI.includes(activeTab) && canAccessTab(activeTab) ? activeTab : ilkYetkiliSekme;
  const sekmeyeGit = (key: TabKey) => {
    if (canAccessTab(key)) setActiveTab(key);
  };

  if (loading) return <AppShell>{iskeletGoster ? <DetailSkeleton /> : <div data-testid="sayfa-yukleniyor" aria-busy="true" />}</AppShell>;

  if (!dosya || !companyId) {
    return (
      <AppShell>
        <EmptyState
          icon={<FolderOpen size={40} />}
          title="Dosya bulunamadı"
          description="Dosya silinmiş olabilir ya da bu dosyaya erişim yetkiniz bulunmuyor."
          action={
            <button
              onClick={() => gecisliGit("/panel")}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-medium text-white hover:opacity-90"
              style={{ backgroundColor: ACCENT }}
            >
              Ana Panele Dön
            </button>
          }
        />
      </AppShell>
    );
  }

  // 19.11.2026: Draft BL eklenmisse konsimento talimati gecilmis sayilir
  // 07.12.2026: talimat acente sisteminden verildi isareti de yeterli
  const konsimentoBekliyor = !!dosya.fatura_talimati_gonderildi && !dosya.konsimento_dosya_url && !dosya.draft_bl_dosya_url && !dosya.konsimento_harici_tarihi;

  return (
    <AppShell>
      <ConfirmDialog
        open={showDurumConfirm}
        onOpenChange={(open) => setShowDurumConfirm(open)}
        title="Dosyayı kapatmak istediğinize emin misiniz?"
        description={`${dosya.dosya_no} dosyasını kapatmak üzeresiniz. Kapatılan dosya İhracatlar arşivine taşınacaktır. Bu işlemi daha sonra geri alabilirsiniz.`}
        confirmLabel="Evet, Kapat"
        cancelLabel="Vazgeç"
        onConfirm={confirmToggleDurum}
        destructive
        loading={durumSaving}
        loadingLabel="Kapatılıyor..."
      />

      {odemeAcik && dosya.dosya_no && (
        <TahsilatPenceresi proformaNo={null} dosyaNo={dosya.dosya_no} yazabilir={!!yetkiler.sayfa_yetkileri.proformalar} onKapat={() => setOdemeAcik(false)} />
      )}
      <div className="mb-6">
        <div className="flex items-start justify-between">
          {/* Sayfa basligi standardi (components/sayfa-basligi.tsx) ile ayni gorunum */}
          <div className="flex items-start gap-3 min-w-0">
            <FolderOpen size={20} className="mt-[3px] shrink-0" style={{ color: ACCENT }} />
            <div>
              <h1 className="text-xl font-bold text-white leading-tight">{dosya.dosya_no}</h1>
              <p className="text-sm mt-1" style={{ color: TEXT_MUTED }}>
                {dosya.alici_firma ? `${dosya.alici_firma} · ` : ""}Oluşturulma: {formatDateTimeTR(dosya.olusturma_tarihi)}
              </p>
            </div>
          </div>
          <div className="flex flex-col items-end gap-2">
            {yetkiler.sayfa_yetkileri.yeni_dosya && (
              <button
                onClick={handleDurumButtonClick}
                className={`px-4 py-2 rounded-lg text-sm font-medium transition-all ${
                  (dosya.durum === "Açık" || dosya.durum === "Acik") ? "bg-red-500/10 text-red-400 hover:bg-red-500/20" : "bg-green-500/10 text-green-400 hover:bg-green-500/20"
                }`}
              >
                {(dosya.durum === "Açık" || dosya.durum === "Acik") ? "Dosyayı Kapat" : "Dosyayı Yeniden Aç"}
              </button>
            )}
            {/* 08.12.2026 tahsilat defteri: bu sevkiyatin odemeleri (Siparis listesi / ETD-ETA ile ayni pencere) */}
            {(yetkiler.sayfa_yetkileri.proformalar || yetkiler.sayfa_yetkileri.analiz) && dosya.dosya_no && (
              <button onClick={() => setOdemeAcik(true)} data-testid="dosya-odemeler"
                className="px-3 py-1.5 rounded-lg text-xs font-medium border hover:bg-white/5" style={{ borderColor: CARD_BORDER, color: TEXT_MUTED }}>
                Ödemeler
              </button>
            )}
            {gorunenSekme === "konteynerler" && (() => {
              const vgmHazir = konteynerler.length > 0 && konteynerler.every((k) => !!k.vgm_kg);
              // 03.11.2026: rezervasyon / konteyner tam degilse ON talimat (onayla); urun yoksa kapali
              const faturaDurumu = faturaTalimatiDurumu(dosya.urun_detaylari as unknown[], rezervasyonlar, konteynerler.length);
              const faturaHazir = faturaDurumu.tur !== "yok";
              const faturaIpucu = faturaDurumu.tur === "on" ? `Ön talimat: ${faturaDurumu.eksikler.join(", ")}` : faturaDurumu.tur === "yok" ? faturaDurumu.neden : undefined;
              const btnClass = (aktif: boolean) =>
                `px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
                  aktif ? "text-white hover:opacity-90 cursor-pointer" : "cursor-not-allowed opacity-50"
                }`;
              return (
                <>
                <div className="flex items-center gap-2">
                  {/* "VGM Gönder" (mailto penceresi) kullanıcı isteğiyle kaldırıldı (09.10.2026); VGM PDF indirilip gönderiliyor. */}
                  <button
                    onClick={() => indirVgmPdf(dosya, rezervasyonlar, konteynerler)}
                    disabled={!vgmHazir}
                    title="VGM raporunu PDF olarak indir"
                    className={btnClass(vgmHazir)}
                    style={{ backgroundColor: ACCENT }}
                  >
                    VGM İndir
                  </button>
                  <button
                    onClick={() => konteynerTabRef.current?.indirFaturaTalimati()}
                    disabled={!faturaHazir}
                    title={faturaIpucu || "Fatura talimatını PDF olarak indir"}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-all ${
                      faturaHazir ? "hover:bg-white/5 cursor-pointer" : "cursor-not-allowed opacity-50"
                    }`}
                    style={{ borderColor: CARD_BORDER, color: TEXT_MUTED }}
                  >
                    {faturaDurumu.tur === "on" ? "Ön Talimat İndir" : "Fatura Talimatı İndir"}
                  </button>
                  <button
                    onClick={() => konteynerTabRef.current?.acFatura()}
                    disabled={!faturaHazir}
                    title={faturaIpucu}
                    className={btnClass(faturaHazir)}
                    style={{ backgroundColor: ACCENT }}
                  >
                    {faturaDurumu.tur === "on" ? "Ön Fatura Talimatı" : "Fatura Talimatı"}
                  </button>
                </div>
                {/* 11.11.2026: konteynerler tamamlaninca fatura talimati onaya gider (lib/fatura-onay.ts) */}
                <FaturaOnayDurumu dosyaId={dosya.id} tam={faturaDurumu.tur === "tam"} />
                {/* 19.11.2026: ayni musteri + ayni gemi -> tek fatura (lib/birlesik-fatura) */}
                <BirlesikFaturaDurumu dosyaId={dosya.id} dosyaNo={dosya.dosya_no} gemi={rezervasyonlar[0]?.gemi_adi || null} />
                </>
              );
            })()}
          </div>
        </div>
      </div>

      <div className="flex flex-wrap gap-1 mb-6 border-b" style={{ borderColor: CARD_BORDER }}>
        {tabs.map((tab) => (
          <div key={tab.key} className="relative flex items-center">
            <button
              onClick={() => sekmeyeGit(tab.key)}
              disabled={!canAccessTab(tab.key)}
              className={`px-4 py-2.5 text-sm font-medium border-b-2 transition-all -mb-px inline-flex items-center gap-1.5 ${
                !canAccessTab(tab.key)
                  ? "border-transparent cursor-not-allowed opacity-40"
                  : gorunenSekme === tab.key
                  ? "border-emerald-500 text-emerald-400"
                  : "border-transparent hover:text-white"
              }`}
              style={!canAccessTab(tab.key) || gorunenSekme !== tab.key ? { color: TEXT_MUTED } : undefined}
            >
              {tab.label}
            </button>
            {tab.key === "konteynerler" && konsimentoBekliyor && (
              <div className="-ml-1 mr-2 -mb-px">
                <InfoTooltip variant="danger" position="bottom" width="w-64" size={14} badge="1">
                  <span className="font-semibold text-white">Konşimento talimatı bekleniyor.</span> Fatura talimatı gönderildi, şimdi konşimento talimatını hazırlayıp Konteynerler sekmesinden yükleyebilirsiniz.
                </InfoTooltip>
              </div>
            )}
          </div>
        ))}
      </div>

      <div key={gorunenSekme || "yok"} className="animate-fade-up">
      {gorunenSekme === null && (
        <EmptyState
          icon={<Package size={36} />}
          title="Görüntüleme yetkiniz yok"
          description="Bu dosyanın sekmelerini görüntülemek için yetkiniz bulunmuyor. Erişim için yöneticinizle iletişime geçin."
        />
      )}

      {gorunenSekme === "proforma" && (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 items-start">
            <div className="space-y-4 animate-fade-up" style={{ animationDelay: "0.1s" }}>
            <div className="rounded-xl border shadow-sm p-6 space-y-5" style={{ backgroundColor: CARD_BG, borderColor: CARD_BORDER }}>
              <div>
                <TaraflarCard dosya={dosya} onRefresh={fetchData} companyId={companyId} />
              </div>
              <div>
                <ProformaCard dosya={dosya} onRefresh={fetchData} companyId={companyId} />
              </div>
            </div>
          <UrunDetaylariCard dosya={dosya} onRefresh={fetchData} companyId={companyId} />
            </div>
            <div className="rounded-xl border shadow-sm p-6 space-y-5 animate-fade-up" style={{ backgroundColor: CARD_BG, borderColor: CARD_BORDER, animationDelay: "0.25s" }}>
              <div>
                <LojistikCard dosya={dosya} rezervasyonlar={rezervasyonlar} konteynerler={konteynerler} onRefresh={fetchData} companyId={companyId} />
              </div>
              <div>
                <OdemeCard dosya={dosya} onRefresh={fetchData} companyId={companyId} />
              </div>
              <BankaBilgileriCard dosya={dosya} onRefresh={fetchData} companyId={companyId} />
            </div>
          <div className="animate-fade-up space-y-4" style={{ animationDelay: "0.4s" }}>
            {/* 04.11.2026: DIIB kalani + gerekirse iki faturaya bolunme (DIIB Takibi) */}
            <DiibBolunmeKarti dosya={dosya} />
            <EkBilgilerCard dosya={dosya} rezervasyonlar={rezervasyonlar} onRefresh={fetchData} companyId={companyId} />
          </div>
        </div>
      )}

      {gorunenSekme === "evraklar" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
          <div className="space-y-4">
            <DiibBolunmeKarti dosya={dosya} />
            <FaturaUploadSection dosya={dosya} konteynerler={konteynerler} rezervasyonlar={rezervasyonlar} onRefresh={fetchData} companyId={companyId} />
            <KonsimentoTalimatiSection dosyaId={dosya.id} dosya={dosya} konteynerler={konteynerler} rezervasyonlar={rezervasyonlar} onRefresh={fetchData} companyId={companyId} />
            <DraftBlSection dosya={dosya} konteynerler={konteynerler} rezervasyonlar={rezervasyonlar} onRefresh={fetchData} companyId={companyId} />
            <BeyannameSection dosya={dosya} rezervasyonlar={rezervasyonlar} onRefresh={fetchData} companyId={companyId} />
          </div>
          <div className="rounded-xl border shadow-sm overflow-hidden" style={{ backgroundColor: CARD_BG, borderColor: CARD_BORDER }}>
            <div className="px-6 py-4 border-b flex items-center justify-between gap-2" style={{ borderColor: CARD_BORDER }}>
              <div className="flex items-center gap-2">
                <Package size={16} style={{ color: ACCENT }} />
                <h3 className="text-sm font-bold uppercase tracking-wider" style={{ color: "white" }}>İhracat Evrakları</h3>
              </div>
              <TaslakOnayButonu dosya={dosya} rezervasyonlar={rezervasyonlar} konteynerler={konteynerler} />
            </div>
            <div className="p-4 space-y-3">
              {(dosya.sevkiyat_evraklari || []).length > 0 ? (
                <div className="space-y-2">
                  {EVRAK_SIRASI.map((tanim, i) => {
                    const orijinalMetin = evrakEslestir(dosya.sevkiyat_evraklari as string[], tanim.anahtar);
                    if (!orijinalMetin) return null;
                    return (
                      <div
                        key={tanim.anahtar}
                        className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-x-3 gap-y-2 px-4 py-3 rounded-lg border hover:bg-white/[0.03] transition-colors"
                        style={{ borderColor: CARD_BORDER }}
                        title={orijinalMetin}
                      >
                        <div className="flex items-center gap-3 min-w-0 sm:shrink-0">
                          <span className="text-xs font-semibold w-5 shrink-0" style={{ color: TEXT_MUTED }}>{i + 1}.</span>
                          <FileCheck size={15} className="shrink-0" style={{ color: TEXT_MUTED }} />
                          <span className="text-sm font-medium text-white truncate">{tanim.baslik}</span>
                        </div>
                        {/* Sag taraf duzeni SABIT (02.10.2026): [aksiyon butonlari]
                            [kalem yuvasi]. Yuva bos olsa da ayni genislikte durur;
                            Draft/Orijinal tum satirlarda ayni hizada. Kopyala ikonlari
                            kullanici istegiyle kaldirildi - geri eklenmez; musterinin
                            evrak sarti metni satirin title'inda (uzerine gelince). */}
                        {/* 25.10.2026: telefonda hazirlik uyarisi basligi ezmesin diye alta iner (flex-wrap);
                            genis ekranda baslik tam kalir, uyari metni kendi icinde 2 satira kirilir */}
                        <div className="flex items-center gap-1.5 ml-auto min-w-0 shrink-0 sm:shrink">
                          {tanim.evrakTuru ? (
                            <EvrakOlusturButtons dosya={dosya} rezervasyonlar={rezervasyonlar} konteynerler={konteynerler} show={tanim.evrakTuru} />
                          ) : tanim.anahtar === "Insurance" ? (
                            // 10. evrak: Yuk Sigortasi Talimati (talep: 02.10.2026) - [Indir] [kalem]
                            <SigortaTalimatiSection dosya={dosya} rezervasyonlar={rezervasyonlar} konteynerler={konteynerler} />
                          ) : (
                            <>
                              {tanim.anahtar === "Bill of Lading" && dosya.draft_bl_dosya_url && (
                                <a
                                  href={dosya.draft_bl_dosya_url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  onClick={(e) => e.stopPropagation()}
                                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-sky-500/30 bg-sky-500/10 text-sky-300 hover:bg-sky-500/20 hover:border-sky-500/50 transition-colors"
                                  title="Draft BL'yi yeni sekmede aç"
                                >
                                  <ExternalLink size={12} /> Görüntüle
                                </a>
                              )}
                              <EvrakIkonYuvasi />
                            </>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <EmptyState icon={<Package size={36} />} title="Sevkiyat evrakı bulunmuyor" description="Bu dosyaya henüz sevkiyat evrakı eklenmemiş" />
              )}
            </div>
          </div>
        </div>
      )}

      {gorunenSekme === "rezervasyon" && (
        <RezervasyonTab 
          dosyaId={dosya.id} 
          dosya={dosya}
          rezervasyonlar={rezervasyonlar} 
          onRefresh={fetchData} 
          onNavigateTab={sekmeyeGit}
          companyId={companyId} // Şirket bazlı izolasyon alt sekmeye aktarıldı
          onerilenBooking={onerilenBooking}
        />
      )}

      {gorunenSekme === "konteynerler" && (
        <KonteynerTab 
          ref={konteynerTabRef}
          dosyaId={dosya.id} 
          dosya={dosya} 
          konteynerler={konteynerler} 
          rezervasyonlar={rezervasyonlar} 
          onRefresh={fetchData} 
          onNavigateTab={sekmeyeGit}
          companyId={companyId} // Şirket bazlı izolasyon alt sekmeye aktarıldı
        />
      )}
      </div>

    </AppShell>
  );
}

export default function DosyaDetailPage() {
  return (
    <Suspense fallback={<AppShell><SayfaYukleniyor /></AppShell>}>
      <DosyaDetailContent />
    </Suspense>
  );
}