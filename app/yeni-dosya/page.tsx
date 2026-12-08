"use client";

import React, { useState, useCallback, useEffect, useRef } from "react";
import { useGecisliYonlendirme } from "@/components/sayfa-gecisi";
import { useAuth } from "@/lib/auth-context";
import { ilkErisilebilirSayfa } from "@/lib/yetki-utils";
import { supabase, UrunDetay, SEVKIYAT_EVRAKLARI, AnaSiparis, getGuvenliDosyaUrl, yazmaHatasi } from "@/lib/supabase";
import { useRouter } from "next/navigation";
import { formatCurrency } from "@/lib/cutoff-utils";
import { useToast } from "@/lib/toast-context";
import { SayfaBasligi } from "@/components/sayfa-basligi";
import AppShell from "@/components/app-shell";
import AcenteTeklifSection from "@/components/acente-teklif-section";
import { Check, Loader2, Package, AlertCircle, FileUp } from "lucide-react";
import { ProformaAsistanYukleme, ProformaAsistanIlerleme, ProformaOkumaOzeti, AsistanAsamasi } from "@/components/proforma-asistan";
import { CARD_BG, CARD_BORDER, TEXT_MUTED, ACCENT, ROW_HEADER_BG, alfa } from "@/lib/theme";
import { kalemMiktari } from "@/lib/sayi-oku";
import { siparisIlerlemesiHesapla, type SiparisKalemDurumu } from "@/lib/siparis-takip";
import { SiparisDevamPenceresi, type DevamOnayi } from "@/components/siparis-devam-penceresi";
import { beklenenAvans } from "@/lib/on-odeme";
import { siparisTakipVerisiGetir } from "@/lib/siparis-takip-veri";
import { varisLimaniSorunu, turkiyeLimaniMi, VARIS_LIMANI_SORUN_METNI } from "@/lib/varis-limani-kontrol";
import { guncelDiibNoGetir } from "@/lib/diib/veri";
import { kayitliProformaPdf, sistemProformasiOku } from "@/lib/proforma/okuma-pdf";
import { adresiGuncelle, adresParametresi } from "@/lib/url-durumu";
import { bookingAdresEki, bookingKarari, bookingParametresi, mtsdenFcl, type BookingBilgisi } from "@/lib/siparis-devam";
import { testOrtami } from "@/lib/ortam";
import { provaKalemleri } from "@/lib/prova";
import { ProvaPenceresi, type ProvaOzeti } from "@/components/prova-penceresi";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { ayniProformaAcikTekDosyalar, type AcikTekDosya } from "@/lib/dosya/veri";

// 25.10.2026: sayfa "Proforma Yukle" (AI asistan gorunumu); adres ve yetki anahtari (yeni_dosya) degismedi.
type Step = "upload" | "reading" | "ana_siparis_check" | "success" | "reservation_choice" | "review";

/** PDF mi? Bazi Windows/tarayici birlesimlerinde dosya turu bos gelir -> uzantiya da bakilir. */
function pdfMi(file: File): boolean {
  return file.type === "application/pdf" || /\.pdf$/i.test(file.name);
}

export default function YeniDosyaPage() {
  const { user, companyId, yetkiler, loading: authLoading } = useAuth(); // Global context'ten companyId alındı
  const router = useRouter();
  const gecisliGit = useGecisliYonlendirme(); // 06.11.2026: logolu sayfa gecisi
  const { showToast } = useToast();
  const [step, setStep] = useState<Step>("upload");

  useEffect(() => {
    // Yetkiler veritabanindan gelmeden karar verilmez: yuklenirken tum yetkiler
    // gecici olarak kapali gorunur ve tam yetkili kullanici bile sayfayi
    // yenileyince baska sayfaya atiliyordu (duzeltme: 01.10.2026). Hic sayfa
    // yetkisi yoksa yonlendirme yapilmaz - AppShell "Erisim yetkiniz yok"
    // ekranini gosterir (bkz. lib/yetki-utils.ts).
    if (authLoading) return;
    if (!yetkiler.sayfa_yetkileri.yeni_dosya) {
      const hedef = ilkErisilebilirSayfa(yetkiler.sayfa_yetkileri);
      if (hedef) router.replace(hedef);
    }
  }, [authLoading, yetkiler, router]);
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [dosyaId, setDosyaId] = useState<string | null>(null);
  const [dosyaNo, setDosyaNo] = useState<string | null>(null);
  // Asistan ilerlemesi: GERCEK adimlarda ilerler (suslu/sahte animasyon degil)
  const [asama, setAsama] = useState<AsistanAsamasi>("okuma");
  const [proformData, setProformData] = useState<any | null>(null);
  // Varis limani duzeltme notu (03.10.2026, bkz. varisLimaniniDogrula)
  const [varisLimaniNotu, setVarisLimaniNotuState] = useState<string | null>(null);
  // Ayni tik icinde createDosya cagrildiginda guncel notu okuyabilmek icin ref
  const varisLimaniNotuRef = useRef<string | null>(null);
  const setVarisLimaniNotu = (not: string | null) => { varisLimaniNotuRef.current = not; setVarisLimaniNotuState(not); };

  // Ana siparis state'leri
  const [mevcutAnaSiparis, setMevcutAnaSiparis] = useState<AnaSiparis | null>(null);
  // 08.12.2026 ayni proformadan acik TEK SEFERLIK dosya(lar): ikinci dosya acmadan once uyari + onay
  const [acikTekDosyalar, setAcikTekDosyalar] = useState<AcikTekDosya[]>([]);
  const [ciftOnay, setCiftOnay] = useState<(() => void) | null>(null);
  const [gonderilmisMts, setGonderilmisMts] = useState<number>(0);
  const [yeniSiparisMts, setYeniSiparisMts] = useState<string>("");
  // 18.11.2026 SEVKIYAT SECIMI: siparis takibi baslatilirken / siparise devam edilirken ilk dosya
  // proformanin TAMAMIYLA degil, BU sevkiyatin miktariyla acilir (eskiden 375 MTS'lik proformanin
  // tum tonaj / kap adediyle aciliyor, sonra 2 konteynere gore elle duzeltiliyordu).
  const [mevcutKalemler, setMevcutKalemler] = useState<SiparisKalemDurumu[] | null>(null);
  const [sevkiyatPenceresi, setSevkiyatPenceresi] = useState<{ tur: "yeni" | "devam"; kalemler: SiparisKalemDurumu[] } | null>(null);

  // 17.11.2026 "Onay geldi" -> dosya ac: Siparis Listesi'nden /yeni-dosya?proforma=<id>. Kayitli proformanin PDF'i
  // (Proforma Olustur'un indirdigiyle ayni, imzali) hazirlanir ve yuklenmis gibi secilir; kullanici "Baslat" ile onaylar
  // (otomatik dosya acilmaz). Okuma yapay zekasiz (sistemProformasiOku), dosya acma akisi aynen.
  const [kayitliNot, setKayitliNot] = useState<string | null>(null);
  const kayitliIslendi = useRef(false);
  // 21.11.2026 (kullanici: "on odeme alindi isaretlenince Ana Panel'e sanki proforma yuklenmis gibi acilmali"):
  // ?otomatik=1 -> hazirlanan imzali PDF icin okuma KENDILIGINDEN baslar ("Baslat" beklenmez). Yalniz is karari olan
  // tek sevkiyat / kismi sevkiyat (siparis takibi) secimi kullaniciya kalir; dosya acilinca sonuc ekrani gelir.
  const [otomatikBaslat, setOtomatikBaslat] = useState(false);
  const [otomatikGeldi, setOtomatikGeldi] = useState(false);
  // 22.11.2026 BOOKING'E GORE SIPARIS TAKIBI: Ana Panel rezervasyonlu is emri "Dosya ac" -> ?booking=&fcl= (konteyner
  // sayisi). Proforma okununca tek sevkiyat / siparis takibi karari bundan ONERILIR (lib/siparis-devam.ts bookingKarari),
  // kullanici tek tikla onaylar; Sevkiyat Secimi booking FCL'iyle dolu acilir. Parametre yoksa akis aynen.
  const [booking, setBooking] = useState<BookingBilgisi | null>(null);
  // 22.11.2026 TEST ORTAMI (lib/ortam.ts): dosya / ana siparis YAZILMAZ, olusacak kayit prova penceresinde gosterilir.
  const prova = testOrtami();
  const [provaOzeti, setProvaOzeti] = useState<ProvaOzeti | null>(null);
  useEffect(() => {
    if (authLoading || !companyId || kayitliIslendi.current) return;
    const id = (adresParametresi("proforma") || "").trim();
    if (!id) {
      // 08.12.2026 Siparis Listesi "Rezervasyon gir" (proformasi sistemde olmayan siparis): ?booking=&fcl= ile gelinir;
      // PDF yuklenip dosya acilinca rezervasyon karti bu booking ile doldurulur
      const bk = bookingParametresi(adresParametresi("booking"), adresParametresi("fcl"));
      if (bk) { kayitliIslendi.current = true; setBooking(bk); adresiGuncelle({ booking: null, fcl: null }); }
      return;
    }
    kayitliIslendi.current = true;
    const otomatik = adresParametresi("otomatik") === "1";
    setBooking(bookingParametresi(adresParametresi("booking"), adresParametresi("fcl")));
    adresiGuncelle({ proforma: null, otomatik: null, booking: null, fcl: null }); // bir kez; yenilemede tekrar hazirlanmaz
    kayitliProformaPdf(id, companyId).then((k) => {
      if (!k) { setError("Kayıtlı proforma bulunamadı ya da okunamadı. Proformayı PDF olarak yükleyebilirsiniz."); return; }
      setPdfFile(k.dosya);
      setError(null);
      if (otomatik) {
        setOtomatikGeldi(true);
        setOtomatikBaslat(true);
        setKayitliNot(`${k.proformaNo} kayıtlı proformadan hazırlandı (imzalı PDF); okuma kendiliğinden başlıyor.`);
      } else {
        setKayitliNot(`${k.proformaNo} kayıtlı proformadan hazırlandı (imzalı PDF). Kontrol edip "Başlat" ile dosyayı açın.`);
      }
    }).catch(() => setError("Kayıtlı proforma hazırlanamadı. Proformayı PDF olarak yükleyebilirsiniz."));
  }, [authLoading, companyId]);


  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    const file = e.dataTransfer.files[0];
    if (file && pdfMi(file) && file.size <= 20 * 1024 * 1024) {
      setPdfFile(file);
      setError(null);
    } else {
      setError("Lütfen 20MB'den küçük bir PDF dosyası yükleyin.");
    }
  }, []);

  const handleFileSelect = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file && pdfMi(file) && file.size <= 20 * 1024 * 1024) {
      setPdfFile(file);
      setError(null);
    } else {
      setError("Lütfen 20MB'den küçük bir PDF dosyası yükleyin.");
    }
  }, []);

  const getProformaMts = (extracted: any): number => {
    if (extracted.urun_detaylari && extracted.urun_detaylari.length > 0) {
      return extracted.urun_detaylari.reduce((s: number, u: any) => s + kalemMiktari(u), 0);
    }
    return parseFloat(String(extracted.toplam_miktar || extracted.miktar || 0));
  };

  // 10.11.2026: rezervasyon ekranindan "Yeni Proforma Ekle" -> ayni sayfada yukleme
  // adimina temiz baslangic (onceki dosyanin hicbir durumu tasinmaz).
  const yeniProformaBaslat = () => {
    setPdfFile(null);
    setError(null);
    setLoading(false);
    setDosyaId(null);
    setDosyaNo(null);
    setAsama("okuma");
    setProformData(null);
    setVarisLimaniNotu(null);
    setMevcutAnaSiparis(null);
    setAcikTekDosyalar([]);
    setCiftOnay(null);
    setMevcutKalemler(null);
    setSevkiyatPenceresi(null);
    setGonderilmisMts(0);
    setYeniSiparisMts("");
    setBooking(null); // booking yalniz panelden gelen ilk proformaya aittir
    setProvaOzeti(null);
    const girdi = document.getElementById("pdf-input") as HTMLInputElement | null;
    if (girdi) girdi.value = "";
    setStep("upload");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleUpload = async () => {
    if (!pdfFile || !user) return;
    setLoading(true);
    setError(null);
    setVarisLimaniNotu(null);
    setStep("reading");
    setAsama("okuma");

    let okumaBasarisiz = false;
    try {
      let extracted: any = null;
      // 06.11.2026: Proforma Olustur'dan indirilen proforma, Kayitli Proformalar'daki kaydindan
      // YAPAY ZEKASIZ okunur (PDF metniyle rakam rakam dogrulanir; lib/proforma/okuma.ts). Sistem
      // disi / kaydi olmayan / tutmayan proformada asagidaki yapay zeka okumasi aynen devam eder.
      const sistem = await sistemProformasiOku(pdfFile, companyId);
      if (sistem.tur === "okundu") extracted = sistem.veri;
      else if (sistem.tur === "uyusmuyor") console.info("Sistem proformasi kaydiyla PDF uyusmadi; yapay zeka okumasina geciliyor:", sistem.proformaNo, sistem.eksik);
      if (!extracted) try {
        const formData = new FormData();
        formData.append("file", pdfFile);
        const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
        const { data: { session } } = await supabase.auth.getSession();
        const res = await fetch(`${supabaseUrl}/functions/v1/proforma-oku`, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${session?.access_token}`,
          },
          body: formData,
        });
        if (res.ok) {
          const data = await res.json();
          if (data && data.satici_firma) extracted = data;
        }
      } catch {
        // Backend not available
      }

      if (!extracted) {
        okumaBasarisiz = true;
        throw new Error("PDF okunamadı.");
      }

      setAsama("liman");
      extracted = await varisLimaniniDogrula(extracted);
      setProformData(extracted);

      // Ayni proforma_no'ya sahip ve AYNI ŞİRKETE ait bir ana siparis var mi kontrol et
      setAsama("siparis");
      if (extracted.proforma_no) {
        setAcikTekDosyalar(companyId ? await ayniProformaAcikTekDosyalar(companyId, extracted.proforma_no) : []);
        const { data: existingAnaSiparis } = await supabase
          .from("ana_siparisler")
          .select("*")
          .eq("proforma_no", extracted.proforma_no)
          .eq("company_id", companyId) // Şirket izolasyon filtresi eklendi
          .maybeSingle();

        if (existingAnaSiparis) {
          // Mevcut siparisin sevk edilen miktari - Devam Eden Siparisler ile
          // AYNI hesap (marka/kalem bazli, etiketli kalemler dahil:
          // lib/siparis-takip.ts). Okunamazsa 0 gosterilir.
          const veri = await siparisTakipVerisiGetir(companyId!, [existingAnaSiparis]);
          const ilerleme = veri ? siparisIlerlemesiHesapla(existingAnaSiparis, veri.dosyalar, veri.konteynerler) : null;
          const toplamGonderilmis = ilerleme ? ilerleme.toplamSevkMts : 0;
          setMevcutKalemler(ilerleme ? ilerleme.kalemler : null);

          setMevcutAnaSiparis(existingAnaSiparis);
          setGonderilmisMts(toplamGonderilmis);
          setStep("ana_siparis_check");
          setLoading(false);
          return;
        } else {
          // Yeni ana siparis icin onerilen MTS degerini hazirla
          setYeniSiparisMts(getProformaMts(extracted).toString());
          setStep("ana_siparis_check");
          setLoading(false);
          return;
        }
      }

      // proforma_no yoksa direkt dosya olustur (ana siparis baglanmadan)
      setAsama("dosya");
      await createDosya(extracted, null);
    } catch {
      if (okumaBasarisiz) {
        setError("Proforma okunamadı. Dosyanın proformanın kendisi olduğundan (taranmış resim değil, metin içeren PDF) emin olup tekrar deneyin.");
        showToast("Proforma okunamadı.", "error");
      } else {
        setError("Dosya oluşturulurken hata oluştu. Lütfen tekrar deneyin.");
        showToast("Dosya oluşturulurken hata oluştu.", "error");
      }
      setStep("upload");
      setLoading(false);
    }
  };

  // ?otomatik=1: PDF hazir olunca okuma bir kez kendiliginden baslar
  useEffect(() => {
    if (!otomatikBaslat || !pdfFile || step !== "upload" || loading) return;
    setOtomatikBaslat(false);
    handleUpload();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [otomatikBaslat, pdfFile, step, loading]);

  /**
   * Varis limani dogrulamasi (kural: 03.10.2026 - "Varis limani yukleme limani
   * ile ayni olamaz"). FOB proformada "FOB Ambarli Port" gibi yazan liman
   * YUKLEME limanidir; okuma bunu varis limanina yazabiliyor (IHR-2026-0076).
   * Varis limani bos / yukleme limaniyla ayni / bir Turkiye limaniysa:
   *  - Turkiye limani ve yukleme limani bossa, o deger yukleme limanina tasinir
   *  - ayni musterinin (alici_firma) en son GECERLI varis limani kullanilir
   *  - bulunamazsa bos birakilir; her durumda kullaniciya uyari gosterilir
   */
  const varisLimaniniDogrula = async (extracted: any) => {
    setVarisLimaniNotu(null);
    const yukleme = extracted.yuklenme_limani || extracted.yukleme_limani || "";
    const sorun = varisLimaniSorunu(extracted.varis_limani, [yukleme]);
    if (!sorun) return extracted;
    const duzeltilmis = { ...extracted };
    const okunan = (extracted.varis_limani || "").trim();
    if (okunan && !yukleme && turkiyeLimaniMi(okunan)) duzeltilmis.yuklenme_limani = okunan;
    let onceki: { varis_limani: string | null; yuklenme_limani: string | null; dosya_no: string } | undefined;
    if (extracted.alici_firma && companyId) {
      const { data } = await supabase
        .from("ihracat_dosyalari")
        .select("dosya_no, varis_limani, yuklenme_limani")
        .eq("company_id", companyId)
        .ilike("alici_firma", String(extracted.alici_firma).trim())
        .order("olusturma_tarihi", { ascending: false })
        .limit(20);
      onceki = (data || []).find((d: any) => !varisLimaniSorunu(d.varis_limani, [d.yuklenme_limani, duzeltilmis.yuklenme_limani]));
    }
    const sebep = VARIS_LIMANI_SORUN_METNI[sorun];
    // Denetim izi: proformadan okunan ham deger ham_veri'de saklanir
    duzeltilmis.varis_limani_duzeltme = { okunan: okunan || null, sorun, kaynak_dosya: onceki?.dosya_no || null };
    if (onceki?.varis_limani) {
      duzeltilmis.varis_limani = onceki.varis_limani;
      setVarisLimaniNotu(`${sebep} Proformadan okunan "${okunan || "—"}" yerine müşterinin önceki dosyasındaki (${onceki.dosya_no}) varış limanı "${onceki.varis_limani}" yazıldı. Lütfen Lojistik kartından kontrol edin.`);
    } else {
      duzeltilmis.varis_limani = null;
      setVarisLimaniNotu(`${sebep} Proformadan okunan "${okunan || "—"}" kullanılmadı ve müşterinin önceki dosyası bulunamadı. Varış limanını dosyadaki Lojistik kartından girin.`);
    }
    return duzeltilmis;
  };

  /**
   * Test ortami: dosya / ana siparis yazilmadan olusacak kaydin ozeti. tur: "tek" tek seferlik dosya, "yeni" siparis
   * takibi baslar (ana siparis + ilk sevkiyat), "devam" mevcut siparisin yeni sevkiyati.
   */
  const provaGoster = (extracted: any, tur: "tek" | "yeni" | "devam", sevkiyat: DevamOnayi | null) => {
    const sevk = sevkiyat && sevkiyat.kalemler.length > 0 ? sevkiyat : null;
    const proformaMts = getProformaMts(extracted);
    const toplamTaahhut = tur === "yeni" ? parseFloat(yeniSiparisMts) || proformaMts : tur === "devam" ? mevcutAnaSiparis?.toplam_mts || 0 : null;
    const karar = tur === "tek" ? "Tek seferlik dosya açılır; sipariş takibi başlatılmaz."
      : tur === "yeni" ? `Sipariş takibi başlar (toplam taahhüt ${toplamTaahhut?.toLocaleString("tr-TR")} MTS); bu dosya ilk sevkiyat olarak açılır.`
      : `${mevcutAnaSiparis?.proforma_no || ""} siparişine yeni sevkiyat dosyası eklenir.`;
    setProvaOzeti({
      baslik: `${extracted.proforma_no || "Proforma"} · ${extracted.alici_firma || ""}`,
      karar,
      satirlar: [
        ...(booking ? [{ etiket: "Booking", deger: `${booking.no} · ${booking.fcl} FCL` }] : []),
        { etiket: "Proforma miktarı", deger: `${proformaMts.toLocaleString("tr-TR")} MTS · ${mtsdenFcl(proformaMts).toLocaleString("tr-TR")} FCL` },
        ...(toplamTaahhut !== null ? [{ etiket: "Sipariş toplam taahhüt", deger: `${toplamTaahhut.toLocaleString("tr-TR")} MTS` }] : []),
        { etiket: "Marka", deger: (sevk ? sevk.marka : "") || extracted.marka || "" },
        { etiket: "Detaylı ambalaj", deger: (sevk ? sevk.detayliAmbalaj : "") || extracted.detayli_ambalaj || "" },
      ],
      kalemler: provaKalemleri(sevk ? sevk.kalemler : extracted.urun_detaylari),
      paraBirimi: extracted.para_birimi || "USD",
    });
  };

  const createDosya = async (extracted: any, anaSiparisId: string | null, sevkiyat: DevamOnayi | null = null) => {
    if (!user) return;
    if (prova) { provaGoster(extracted, anaSiparisId ? "devam" : "tek", sevkiyat); return; }
    setLoading(true);
    try {
      // 18.11.2026: siparis takibinde dosya SECILEN SEVKIYATLA acilir (urun kalemleri, tutar, miktar,
      // detayli ambalaj, marka). Avans proformadakinin bu sevkiyata dusen payi (tutar orani); proformaya
      // on odeme girildiyse veritabani (on_odeme_dagitim) havuzdan yine duzeltir. Tek seferlik dosya: aynen.
      const sevk = sevkiyat && sevkiyat.kalemler.length > 0 ? sevkiyat : null;
      const sevkTutar = sevk ? Math.round(sevk.kalemler.reduce((t, u) => t + parseFloat(u.toplam_tutar_usd), 0) * 100) / 100 : null;
      const sevkMts = sevk ? Math.round(sevk.kalemler.reduce((t, u) => t + parseFloat(u.miktar_mts), 0) * 100) / 100 : null;
      const proformaTutar = parseFloat(String(extracted.toplam_tutar ?? "")) || 0;
      const proformaAvans = parseFloat(String(extracted.avans_tutari ?? "")) || 0;
      const sevkAvans = sevk && sevkTutar !== null
        ? (proformaAvans > 0 && proformaTutar > 0 ? Math.round(proformaAvans * Math.min(1, sevkTutar / proformaTutar) * 100) / 100 : beklenenAvans(sevkTutar, extracted.odeme_sekli))
        : null;
      const hamVeri = sevk
        ? { ...extracted, avans_tutari: sevkAvans, ilk_sevkiyat: { proforma_mts: getProformaMts(extracted), proforma_tutar: proformaTutar || null, proforma_avans: proformaAvans || null, sevkiyat_mts: sevkMts } }
        : extracted;
      // 05.11.2026: DIIB No, DIIB Takibi'ndeki GUNCEL DIIB'den (kalanı olan ilk aktif DIIB; faturasi
      // kesilmemis yuklemelerin payi dusulmus). Ayarlar > Ihracat Ayarlari'ndaki sabit deger kaldirildi.
      // Okunamazsa bos; dosya yine acilir, Ek Bilgiler'den girilir.
      const guncelDiibNo = companyId ? await guncelDiibNoGetir(companyId) : null;
      const { data, error: dbError } = await supabase
        .from("ihracat_dosyalari")
        .insert({
          company_id: companyId, // Yeni oluşturulan dosya şirkete zimmetlendi
          satici_firma: extracted.satici_firma,
          alici_firma: extracted.alici_firma,
          urun_tanimi: extracted.urun_detaylari?.map((u: any) => u.description || u.urun_adi).join(", ") || "-",
          proforma_no: extracted.proforma_no,
          proforma_tarihi: extracted.proforma_tarihi,
          gecerlilik_tarihi: extracted.gecerlilik_tarihi,
          lot_no: extracted.lot_no || extracted.proforma_no,
          marka: (sevk ? sevk.marka : "") || extracted.marka || null,
          toplam_tutar: sevk ? sevkTutar : extracted.toplam_tutar,
          para_birimi: extracted.para_birimi || "USD",
          odeme_sekli: extracted.odeme_sekli,
          yuklenme_limani: extracted.yuklenme_limani || extracted.yukleme_limani,
          varis_limani: extracted.varis_limani,
          teslim_sekli: extracted.teslim_sekli,
          miktar: sevk ? String(sevkMts) : String(extracted.toplam_miktar || extracted.miktar || ""),
          miktar_birimi: extracted.miktar_birimi || "MTS",
          ambalaj: extracted.ambalaj,
          alici_adresi: extracted.alici_adresi || null,
          detayli_ambalaj: (sevk ? sevk.detayliAmbalaj : "") || extracted.detayli_ambalaj || null,
          hesap_adi: extracted.hesap_adi || null,
          banka: extracted.banka || null,
          swift: extracted.swift || null,
          hesap_numarasi: extracted.hesap_numarasi || null,
          iban: extracted.iban || null,
          // DIIB Takibi'ndeki guncel DIIB (05.11.2026); Ek Bilgiler'den degistirilebilir.
          diib_no: guncelDiibNo,
          ham_veri: hamVeri as unknown as Record<string, unknown>,
          urun_detaylari: sevk ? sevk.kalemler : extracted.urun_detaylari || [],
          sevkiyat_evraklari: extracted.sevkiyat_evraklari?.length ? extracted.sevkiyat_evraklari : SEVKIYAT_EVRAKLARI,
          durum: "Açık",
          created_by: user.id,
          ana_siparis_id: anaSiparisId,
        })
        .select("id, dosya_no")
        .single();

      if (dbError) throw dbError;
      setDosyaId(data.id);
      setDosyaNo((data as { dosya_no?: string | null }).dosya_no || null);

      // Orijinal proforma PDF'ini storage'a yukle (talep: 26.09.2026 - "Proforma
      // Goruntule/Incele" butonu icin). BEST-EFFORT: basarisiz olsa bile dosya
      // olusturma akisini DURDURMAZ, sadece o dosya icin goruntuleme butonu
      // gorunmez kalir - ana islem (dosya kaydi) her zaman onceliklidir.
      let proformaSaklanamadi = false;
      if (pdfFile) {
        try {
          const guvenliAd = pdfFile.name
            .normalize("NFD").replace(/[̀-ͯ]/g, "")
            .replace(/ş/gi, "s").replace(/ğ/gi, "g").replace(/ı/gi, "i")
            .replace(/ö/gi, "o").replace(/ü/gi, "u").replace(/ç/gi, "c")
            .replace(/[^a-zA-Z0-9._-]/g, "_");
          const path = `${data.id}/proforma/${Date.now()}_${guvenliAd}`;
          const { error: uploadError } = await supabase.storage.from("konsimento-talimatlari").upload(path, pdfFile);
          if (uploadError) {
            proformaSaklanamadi = true;
          } else {
            const proformaUrl = await getGuvenliDosyaUrl("konsimento-talimatlari", path);
            const { data: yazilan, error: yazmaError } = await supabase.from("ihracat_dosyalari")
              .update({ proforma_dosya_url: proformaUrl, proforma_dosya_adi: pdfFile.name })
              .eq("id", data.id).eq("company_id", companyId)
              .select("id");
            if (yazmaHatasi(yazmaError, yazilan)) {
              proformaSaklanamadi = true;
              // Kayda baglanamayan PDF depoda sahipsiz kalmasin
              await supabase.storage.from("konsimento-talimatlari").remove([path]);
            }
          }
        } catch {
          proformaSaklanamadi = true;
        }
      }
      // Ikincil islem: dosya olusturma akisini durdurmaz ama artik sessiz
      // gecilmez - kullanici "Proformayi Goruntule" butonunun neden
      // olmadigini bilir (01.10.2026).
      if (proformaSaklanamadi) {
        showToast("Dosya oluşturuldu ancak proforma PDF'i arşive kaydedilemedi.", "error");
      }

      setSevkiyatPenceresi(null);
      // 08.12.2026 booking'le gelindiyse dosya dogrudan Rezervasyon kartina acilir; kart yukleme planindaki bu booking'le
      // doldurulur (plan_rezervasyonu_karta_yaz). Kullanici: "Rezervasyon gir karti her dosyadaki rezervasyon karti gibi olmali".
      if (booking) {
        showToast("Dosya oluşturuldu! Rezervasyon kartı booking ile dolduruluyor.", "success");
        if (!guncelDiibNo) showToast("Güncel DİİB numarası okunamadı; dosyada Ek Bilgiler'den girin.", "error");
        if (varisLimaniNotuRef.current) showToast(varisLimaniNotuRef.current, "error");
        gecisliGit(`/dosya/${data.id}?tab=rezervasyon&action=new${bookingAdresEki(booking.no, booking.fcl)}`);
        return;
      }
      setStep("success");
      showToast("Dosya oluşturuldu!", "success");
      if (!guncelDiibNo) showToast("Güncel DİİB numarası okunamadı; dosyada Ek Bilgiler'den girin.", "error");
      if (varisLimaniNotuRef.current) showToast(varisLimaniNotuRef.current, "error");
      setTimeout(() => setStep("reservation_choice"), 1500);
    } catch {
      setError("Dosya oluşturulurken hata oluştu. Lütfen tekrar deneyin.");
      showToast("Dosya oluşturulurken hata oluştu.", "error");
      setStep("upload");
    } finally {
      setLoading(false);
    }
  };

  const handleDevamEt = async (sevkiyat: DevamOnayi | null = null) => {
    if (!mevcutAnaSiparis || !proformData) return;
    await createDosya(proformData, mevcutAnaSiparis.id, sevkiyat);
  };

  /** Yeni siparisin (henuz kaydedilmemis) kalemleri: proformanin tamami dosyalanmamis. */
  const yeniSiparisKalemleri = (): SiparisKalemDurumu[] => {
    if (!proformData) return [];
    const toplamMts = parseFloat(yeniSiparisMts) || getProformaMts(proformData);
    return siparisIlerlemesiHesapla(
      { id: "yeni-siparis", proforma_no: proformData.proforma_no, urun_tanimi: null, toplam_mts: toplamMts, urun_detaylari_master: proformData.urun_detaylari || [] },
      [], []
    ).kalemler;
  };

  /** 08.12.2026 Ayni proformanin acik tek seferlik dosyasi varken yeni dosya: once onay (cift dosya olmasin) */
  const ciftKontrol = (calistir: () => void) => {
    if (acikTekDosyalar.length > 0 && !prova) { setCiftOnay(() => calistir); return; }
    calistir();
  };

  /** "Siparis Takibini Baslat" / "Evet, Siparisin Devami": once sevkiyat secimi (kalem yoksa eski akis). */
  const sevkiyatSecimiAc = (tur: "yeni" | "devam") => {
    const kalemler = tur === "yeni" ? yeniSiparisKalemleri() : mevcutKalemler || [];
    if (kalemler.length === 0 || kalemler.every((k) => k.siparisMts <= 0)) {
      if (tur === "yeni") handleYeniAnaSiparisOlustur();
      else handleDevamEt();
      return;
    }
    setSevkiyatPenceresi({ tur, kalemler });
  };

  const handleYeniAnaSiparisOlustur = async (sevkiyat: DevamOnayi | null = null) => {
    if (!proformData || !user) return;
    if (prova) { provaGoster(proformData, "yeni", sevkiyat); return; }
    const toplamMts = parseFloat(yeniSiparisMts) || getProformaMts(proformData);
    setLoading(true);
    try {
      const { data: yeniAnaSiparis, error: anaSiparisError } = await supabase
        .from("ana_siparisler")
        .insert({
          company_id: companyId, // Yeni ana sipariş şirkete zimmetlendi
          proforma_no: proformData.proforma_no,
          alici_firma: proformData.alici_firma,
          urun_tanimi: proformData.urun_detaylari?.map((u: any) => u.description || u.urun_adi).join(", ") || "-",
          toplam_mts: toplamMts,
          para_birimi: proformData.para_birimi || "USD",
          urun_detaylari_master: proformData.urun_detaylari || null,
          created_by: user.id,
        })
        .select("id")
        .single();

      if (anaSiparisError) throw anaSiparisError;
      await createDosya(proformData, yeniAnaSiparis.id, sevkiyat);
    } catch {
      showToast("Ana sipariş oluşturulurken hata oluştu.", "error");
      setLoading(false);
    }
  };

  return (
    <AppShell>
      <SayfaBasligi
        ikon={<FileUp size={20} />}
        baslik="Proforma Yükle"
        aciklama="Proformayı yükleyin; UNEX-AI belgeyi okuyup ihracat dosyanızı oluştursun."
        className="mb-6"
      />

      <div className="max-w-4xl">
        {error && (
          <div className="flex items-start gap-2.5 bg-red-500/10 border border-red-500/30 text-red-300 px-4 py-3 rounded-xl text-sm mb-4" role="alert">
            <AlertCircle size={16} className="shrink-0 mt-0.5 text-red-400" />
            <span>{error}</span>
          </div>
        )}

        {step === "upload" && kayitliNot && pdfFile && (
          <div className="flex items-start gap-2.5 rounded-xl border px-4 py-3 text-sm mb-4" role="status" data-testid="kayitli-proforma-notu"
            style={{ borderColor: "rgba(16,185,129,0.35)", backgroundColor: "rgba(16,185,129,0.08)", color: "#A7F3D0" }}>
            <FileUp size={16} className="shrink-0 mt-0.5" />
            <span>{kayitliNot}</span>
          </div>
        )}

        {step === "upload" && (
          <ProformaAsistanYukleme
            dosya={pdfFile}
            mesgul={loading}
            onDrop={handleDrop}
            onSec={handleFileSelect}
            onTemizle={() => { setPdfFile(null); setError(null); setKayitliNot(null); const i = document.getElementById("pdf-input") as HTMLInputElement | null; if (i) i.value = ""; }}
            onBaslat={handleUpload}
          />
        )}

        {step === "ana_siparis_check" && proformData && sevkiyatPenceresi && (
          <SiparisDevamPenceresi
            proformaNo={proformData.proforma_no || ""}
            aliciFirma={proformData.alici_firma || null}
            paraBirimi={proformData.para_birimi || "USD"}
            kalemler={sevkiyatPenceresi.kalemler}
            ornekDetayliAmbalaj={proformData.detayli_ambalaj || null}
            ornekMarka={proformData.marka || null}
            olusturuluyor={loading}
            onKapat={() => { if (!loading) setSevkiyatPenceresi(null); }}
            onOnayla={(onay) => (sevkiyatPenceresi.tur === "yeni" ? handleYeniAnaSiparisOlustur(onay) : handleDevamEt(onay))}
            booking={booking}
            prova={prova}
          />
        )}
        {provaOzeti && <ProvaPenceresi ozet={provaOzeti} onKapat={() => setProvaOzeti(null)} />}

        {step === "reading" && (
          <ProformaAsistanIlerleme dosyaAdi={pdfFile?.name || "proforma.pdf"} asama={asama} />
        )}

        {step === "ana_siparis_check" && proformData && otomatikGeldi && (
          <div className="flex items-start gap-2.5 rounded-xl border px-4 py-3 text-sm mb-4" role="status" data-testid="otomatik-dosya-notu"
            style={{ borderColor: "rgba(16,185,129,0.35)", backgroundColor: "rgba(16,185,129,0.08)", color: "#A7F3D0" }}>
            <FileUp size={16} className="shrink-0 mt-0.5" />
            {booking ? (
              <span>Proforma okundu. Booking&apos;in konteyner sayısına göre <b>öneri</b> aşağıda; onaylayınca dosya açılır.</span>
            ) : (
              <span>Ön ödemesi alınan proforma okundu. Son adım: bu sipariş <b>tek sevkiyat</b> mı, yoksa <b>kısmi sevkiyatlarla</b> mı gidecek? Seçiminizle dosya Ana Panel&apos;de açılır.</span>
            )}
          </div>
        )}
        {step === "ana_siparis_check" && proformData && (
          <ProformaOkumaOzeti veri={proformData} toplamMts={getProformaMts(proformData)} uyari={varisLimaniNotu} />
        )}
        {step === "ana_siparis_check" && proformData && acikTekDosyalar.length > 0 && (
          <div className="flex items-start gap-2.5 rounded-xl border px-4 py-3 text-sm mb-4" role="alert" data-testid="acik-dosya-uyarisi"
            style={{ borderColor: "rgba(245,158,11,0.40)", backgroundColor: "rgba(245,158,11,0.08)", color: "#FCD34D" }}>
            <Package size={16} className="shrink-0 mt-0.5" />
            <span>
              Bu proforma için açık dosya var:{" "}
              {acikTekDosyalar.map((d, i) => (
                <span key={d.id}>{i ? ", " : ""}<a href={`/dosya/${d.id}`} className="font-semibold underline">{d.dosya_no}</a>{d.mts ? ` (${d.mts.toLocaleString("tr-TR")} MTS)` : ""}</span>
              ))}
              . Tek seferlik sevkiyatsa yeni dosya açmayın; mevcut dosyadan devam edin.
            </span>
          </div>
        )}
        <ConfirmDialog
          open={!!ciftOnay}
          onOpenChange={(a) => { if (!a) setCiftOnay(null); }}
          title="Bu proforma için açık dosya var"
          description={`${acikTekDosyalar.map((d) => d.dosya_no + (d.mts ? ` (${d.mts.toLocaleString("tr-TR")} MTS)` : "")).join(", ")} açık. Yeni dosya açarsanız aynı sipariş iki kez sayılır. Yine de yeni dosya açılsın mı?`}
          confirmLabel="Yine de yeni dosya aç"
          cancelLabel="Vazgeç"
          onConfirm={() => { const f = ciftOnay; setCiftOnay(null); if (f) f(); }}
        />
        {step === "ana_siparis_check" && proformData && booking && (() => {
          // 22.11.2026 booking'e gore oneri: yeni sipariste hedef proformanin tamami, devam eden sipariste acik miktar
          const acik = mevcutKalemler ? mevcutKalemler.reduce((t, k) => t + k.acikMts, 0) : Math.max(0, (mevcutAnaSiparis?.toplam_mts || 0) - gonderilmisMts);
          // Yeni sipariste "Toplam Taahhut" alani (varsayilan proforma miktari) - siparis takibi bununla acilir
          const hedefMts = mevcutAnaSiparis ? acik : parseFloat(yeniSiparisMts) || getProformaMts(proformData);
          const k = bookingKarari(hedefMts, booking.fcl);
          const s2 = (n: number) => n.toLocaleString("tr-TR", { maximumFractionDigits: 2 });
          const hedefAdi = mevcutAnaSiparis ? "Siparişte açık" : "Proforma";
          let metin: React.ReactNode = null;
          let dugme: { etiket: string; calistir: () => void } | null = null;
          if (k.tur === "belirsiz") {
            metin = <>Proforma miktarı okunamadığı için öneri yapılamadı. Aşağıdan seçin.</>;
          } else if (k.tur === "fazla") {
            metin = <>Booking ({k.bookingFcl} FCL) {hedefAdi.toLocaleLowerCase("tr-TR")} miktardan ({s2(k.hedefFcl)} FCL) büyük. Otomatik karar verilmedi; proformayı ve Yükleme Planı&apos;nı kontrol edip aşağıdan seçin.</>;
          } else if (!mevcutAnaSiparis && k.tur === "tek") {
            metin = <><b>Tek sevkiyat:</b> proformanın tamamı ({s2(k.hedefMts)} MTS) bu booking ile gidiyor. Sipariş takibi açılmaz.</>;
            dugme = { etiket: "Onayla · Tek Seferlik Dosya", calistir: () => ciftKontrol(() => createDosya(proformData, null)) };
          } else if (!mevcutAnaSiparis) {
            metin = <><b>Kısmi sevkiyat:</b> sipariş takibi başlar (toplam {s2(k.hedefMts)} MTS). Bu dosya {k.bookingFcl} FCL = {s2(k.sevkiyatMts)} MTS; kalan {s2(k.hedefFcl - k.bookingFcl)} FCL siparişte açık kalır.</>;
            dugme = { etiket: "Onayla · Sipariş Takibini Başlat", calistir: () => ciftKontrol(() => sevkiyatSecimiAc("yeni")) };
          } else if (k.tur === "tek") {
            metin = <><b>Siparişin kalanı:</b> açık {s2(k.hedefMts)} MTS bu booking ile gidiyor.</>;
            dugme = { etiket: "Onayla · Siparişin Devamı", calistir: () => ciftKontrol(() => sevkiyatSecimiAc("devam")) };
          } else {
            metin = <><b>Siparişe devam:</b> bu dosya {k.bookingFcl} FCL = {s2(k.sevkiyatMts)} MTS; kalan {s2(k.hedefFcl - k.bookingFcl)} FCL siparişte açık kalır.</>;
            dugme = { etiket: "Onayla · Siparişin Devamı", calistir: () => ciftKontrol(() => sevkiyatSecimiAc("devam")) };
          }
          const uyarili = k.tur === "fazla" || k.tur === "belirsiz";
          return (
            <div data-testid="booking-onerisi" className="rounded-xl border shadow-sm p-5 sm:p-6 mb-4 animate-fade-up"
              style={{ backgroundColor: CARD_BG, borderColor: uyarili ? "rgba(251,191,36,0.45)" : "rgba(16,185,129,0.45)" }}>
              <div className="flex items-start gap-3">
                <div className={`p-2 rounded-lg shrink-0 ${uyarili ? "bg-amber-500/10 text-amber-400" : "bg-emerald-500/10 text-emerald-400"}`}>
                  {uyarili ? <AlertCircle size={20} /> : <Package size={20} />}
                </div>
                <div className="min-w-0 flex-1">
                  <h3 className="font-semibold text-white">Booking&apos;e göre öneri</h3>
                  <p className="text-xs mt-0.5" style={{ color: TEXT_MUTED }}>
                    Booking <span className="text-slate-300 font-semibold">{booking.no}</span> · {booking.fcl} FCL
                    {k.tur !== "belirsiz" && <> · {hedefAdi} {s2(k.hedefFcl)} FCL ({s2(k.hedefMts)} MTS)</>}
                  </p>
                  <p className={`text-sm mt-3 ${uyarili ? "text-amber-300" : "text-slate-200"}`}>{metin}</p>
                  {dugme && (
                    <button onClick={dugme.calistir} disabled={loading} data-testid="booking-onayla"
                      className="mt-4 inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-white font-semibold text-sm transition-all hover:opacity-90 disabled:opacity-50"
                      style={{ backgroundColor: ACCENT }}>
                      {loading ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}
                      {dugme.etiket}
                    </button>
                  )}
                  <p className="text-[11px] mt-3" style={{ color: TEXT_MUTED }}>
                    {dugme ? "Öneri uymuyorsa aşağıdan elle seçebilirsiniz." : "Aşağıdan elle seçin."}
                  </p>
                </div>
              </div>
            </div>
          );
        })()}

        {step === "ana_siparis_check" && proformData && (
          <div className="rounded-xl border shadow-sm p-5 sm:p-8 animate-fade-up" style={{ backgroundColor: CARD_BG, borderColor: CARD_BORDER }}>
            {mevcutAnaSiparis ? (
              <>
                <div className="flex items-start gap-3 mb-5">
                  <div className="p-2 rounded-lg bg-amber-500/10 text-amber-400 shrink-0">
                    <Package size={20} />
                  </div>
                  <div>
                    <h3 className="font-semibold text-white">Mevcut sipariş bulundu</h3>
                    <p className="text-sm mt-0.5" style={{ color: TEXT_MUTED }}>
                      <span className="font-medium">{mevcutAnaSiparis.proforma_no}</span> numaralı proformaya ait bir sipariş zaten kayıtlı.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-3 mb-5">
                  <div className="p-3 rounded-lg border" style={{ backgroundColor: ROW_HEADER_BG, borderColor: CARD_BORDER }}>
                    <p className="text-xs" style={{ color: TEXT_MUTED }}>Toplam Taahhüt</p>
                    <p className="text-lg font-bold text-white">{mevcutAnaSiparis.toplam_mts?.toLocaleString("tr-TR")} MTS</p>
                  </div>
                  <div className="p-3 rounded-lg border" style={{ backgroundColor: ROW_HEADER_BG, borderColor: CARD_BORDER }}>
                    <p className="text-xs" style={{ color: TEXT_MUTED }}>Gönderilmiş</p>
                    <p className="text-lg font-bold text-green-400">{gonderilmisMts.toLocaleString("tr-TR")} MTS</p>
                  </div>
                  <div className="p-3 rounded-lg border bg-amber-500/10" style={{ borderColor: "rgba(251,191,36,0.35)" }}>
                    <p className="text-xs text-amber-400">Kalan</p>
                    <p className="text-lg font-bold text-amber-300">{Math.max(0, (mevcutAnaSiparis.toplam_mts || 0) - gonderilmisMts).toLocaleString("tr-TR")} MTS</p>
                  </div>
                </div>

                <p className="text-sm mb-5" style={{ color: TEXT_MUTED }}>
                  Bu yeni dosyayı (<strong className="text-white">{getProformaMts(proformData).toLocaleString("tr-TR")} MTS</strong>) bu siparişin devamı olarak eklemek mi istiyorsunuz?
                </p>

                <div className="flex gap-3">
                  <button
                    onClick={() => ciftKontrol(() => sevkiyatSecimiAc("devam"))}
                    disabled={loading}
                    className="flex-1 py-2.5 rounded-lg text-white font-medium text-sm transition-all hover:opacity-90 disabled:opacity-50 inline-flex items-center justify-center gap-2"
                    style={{ backgroundColor: ACCENT }}
                  >
                    {loading && <Loader2 size={14} className="animate-spin" />}
                    Evet, Siparişin Devamı
                  </button>
                  <button
                    onClick={() => ciftKontrol(() => createDosya(proformData, null))}
                    disabled={loading}
                    className="flex-1 py-2.5 rounded-lg font-medium text-sm border hover:bg-white/5 transition-all disabled:opacity-50"
                    style={{ borderColor: CARD_BORDER, color: TEXT_MUTED }}
                  >
                    Hayır, Bağımsız Dosya
                  </button>
                </div>
              </>
            ) : (
              <>
                <div className="flex items-start gap-3 mb-5">
                  <div className="p-2 rounded-lg bg-blue-500/10 text-blue-400 shrink-0">
                    <AlertCircle size={20} />
                  </div>
                  <div>
                    <h3 className="font-semibold text-white">Yeni sipariş takibi başlatılsın mı?</h3>
                    <p className="text-sm mt-0.5" style={{ color: TEXT_MUTED }}>
                      Bu proforma kısmi sevkiyatlarla (10+10+5 gibi) gönderilecekse, toplam taahhüt miktarını kaydedip takip edebiliriz.
                    </p>
                  </div>
                </div>

                <div className="mb-5">
                  <label className="block text-xs font-medium mb-1" style={{ color: TEXT_MUTED }}>Toplam Taahhüt Edilen Miktar (MTS)</label>
                  <div className="relative w-40">
                    <input
                      type="number"
                      value={yeniSiparisMts}
                      onChange={(e) => setYeniSiparisMts(e.target.value)}
                      className="w-full px-3 py-2 pr-12 border rounded-lg text-sm text-white"
                      style={{ borderColor: CARD_BORDER, backgroundColor: CARD_BG }}
                    />
                    <span className="absolute right-3 top-1/2 -translate-y-1/2 text-sm font-medium pointer-events-none" style={{ color: TEXT_MUTED }}>MTS</span>
                  </div>
                </div>

                <div className="flex gap-3">
                  <button
                    onClick={() => ciftKontrol(() => sevkiyatSecimiAc("yeni"))}
                    disabled={loading}
                    className="flex-1 py-2.5 rounded-lg text-white font-medium text-sm transition-all hover:opacity-90 disabled:opacity-50 inline-flex items-center justify-center gap-2"
                    style={{ backgroundColor: ACCENT }}
                  >
                    {loading && <Loader2 size={14} className="animate-spin" />}
                    Sipariş Takibini Başlat
                  </button>
                  <button
                    onClick={() => ciftKontrol(() => createDosya(proformData, null))}
                    disabled={loading}
                    className="flex-1 py-2.5 rounded-lg font-medium text-sm border hover:bg-white/5 transition-all disabled:opacity-50"
                    style={{ borderColor: CARD_BORDER, color: TEXT_MUTED }}
                  >
                    Hayır, Tek Seferlik Dosya
                  </button>
                </div>
              </>
            )}
          </div>
        )}

        {step === "success" && (
          <div className="rounded-xl border shadow-sm p-10 sm:p-12 text-center animate-fade-up" style={{ backgroundColor: CARD_BG, borderColor: CARD_BORDER }}>
            <div className="mx-auto mb-4 w-14 h-14 rounded-full flex items-center justify-center" style={{ backgroundColor: `${alfa(ACCENT, "1F")}`, boxShadow: `0 0 0 6px ${alfa(ACCENT, "0F")}` }}>
              <Check size={28} style={{ color: ACCENT }} />
            </div>
            <p className="text-white font-semibold">İhracat dosyası oluşturuldu{dosyaNo ? ` · ${dosyaNo}` : ""}</p>
            <p className="text-sm mt-1" style={{ color: TEXT_MUTED }}>Sıradaki adımlar hazırlanıyor…</p>
          </div>
        )}

        {step === "reservation_choice" && (
          <div className="space-y-4 animate-fade-up">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3" style={{ backgroundColor: `${alfa(ACCENT, "0F")}`, borderColor: `${alfa(ACCENT, "4D")}` }}>
              <div className="flex items-center gap-2.5 min-w-0">
                <Check size={18} className="shrink-0" style={{ color: ACCENT }} />
                <p className="text-sm text-white">
                  <span className="font-semibold">İhracat dosyası oluşturuldu{dosyaNo ? ` · ${dosyaNo}` : ""}.</span>
                  <span style={{ color: TEXT_MUTED }}> Sırada rezervasyon ya da navlun teklifi var.</span>
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <button
                  onClick={yeniProformaBaslat}
                  data-yeni-proforma=""
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border hover:bg-white/5 transition-colors text-white"
                  style={{ borderColor: `${alfa(ACCENT, "66")}` }}
                >
                  <FileUp size={13} style={{ color: ACCENT }} />
                  Yeni Proforma Ekle
                </button>
                <button
                  onClick={() => gecisliGit(`/dosya/${dosyaId}`)}
                  className="px-3 py-1.5 rounded-lg text-xs font-medium border hover:bg-white/5 transition-colors text-white"
                  style={{ borderColor: CARD_BORDER }}
                >
                  Dosyayı Görüntüle
                </button>
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start">
              <div className="rounded-xl border shadow-sm p-6" style={{ backgroundColor: CARD_BG, borderColor: CARD_BORDER }}>
                <h3 className="font-semibold text-white mb-1">Rezervasyon Ekle</h3>
                <p className="text-sm mb-4" style={{ color: TEXT_MUTED }}>Booking no, cut-off tarihleri ve yükleme bilgilerini girin.</p>
                <button
                  onClick={() => gecisliGit(`/dosya/${dosyaId}?tab=rezervasyon&action=new${booking ? bookingAdresEki(booking.no, booking.fcl) : ""}`)}
                  className="w-full py-2.5 rounded-lg text-white font-medium text-sm transition-all hover:opacity-90"
                  style={{ backgroundColor: ACCENT }}
                >
                  Rezervasyon Ekle
                </button>
              </div>

              <div className="rounded-xl border shadow-sm p-6" style={{ backgroundColor: CARD_BG, borderColor: CARD_BORDER }}>
                <h3 className="font-semibold text-white mb-1">Acentelerden Teklif Al</h3>
                <p className="text-sm mb-4" style={{ color: TEXT_MUTED }}>Kayıtlı acentelerinize freight teklifi isteyin.</p>
                <AcenteTeklifSection dosyaId={dosyaId!} proformData={proformData} userId={user!.id} companyId={companyId!} />
              </div>
            </div>
          </div>
        )}

        {step === "review" && proformData && (
          <div className="space-y-6 animate-fade-up">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start">
              <div className="rounded-xl border shadow-sm p-6 space-y-4" style={{ backgroundColor: CARD_BG, borderColor: CARD_BORDER }}>
                <h3 className="font-semibold text-sm" style={{ color: "white" }}>Satıcı & Alıcı Bilgileri</h3>
                <div className="grid grid-cols-2 gap-3 text-sm">
                  <div><p className="text-xs" style={{ color: TEXT_MUTED }}>Satıcı Firma</p><p className="font-medium text-white">{proformData.satici_firma}</p></div>
                  <div><p className="text-xs" style={{ color: TEXT_MUTED }}>Alıcı Firma</p><p className="font-medium text-white">{proformData.alici_firma}</p></div>
                </div>
                <h3 className="font-semibold text-sm pt-2" style={{ color: "white" }}>Proforma Bilgileri</h3>
                <div className="grid grid-cols-2 gap-3 text-sm">
                  <div><p className="text-xs" style={{ color: TEXT_MUTED }}>Proforma No</p><p className="font-medium text-white">{proformData.proforma_no}</p></div>
                  <div><p className="text-xs" style={{ color: TEXT_MUTED }}>Proforma Tarihi</p><p className="font-medium text-white">{proformData.proforma_tarihi}</p></div>
                  <div><p className="text-xs" style={{ color: TEXT_MUTED }}>Geçerlilik Tarihi</p><p className="font-medium text-white">{proformData.gecerlilik_tarihi}</p></div>
                  <div><p className="text-xs" style={{ color: TEXT_MUTED }}>Lot No</p><p className="font-medium text-white">{proformData.lot_no}</p></div>
                </div>
                <h3 className="font-semibold text-sm pt-2" style={{ color: "white" }}>Finansal</h3>
                <div className="grid grid-cols-2 gap-3 text-sm">
                  <div><p className="text-xs" style={{ color: TEXT_MUTED }}>Toplam Tutar</p><p className="font-medium text-white">{formatCurrency(proformData.toplam_tutar, proformData.para_birimi)}</p></div>
                  <div><p className="text-xs" style={{ color: TEXT_MUTED }}>Toplam Miktar</p><p className="font-medium text-white">{proformData.toplam_miktar || proformData.miktar} {proformData.miktar_birimi}</p></div>
                  <div><p className="text-xs" style={{ color: TEXT_MUTED }}>Ambalaj</p><p className="font-medium text-white">{proformData.ambalaj}</p></div>
                </div>
              </div>

              <div className="rounded-xl border shadow-sm p-6 space-y-4" style={{ backgroundColor: CARD_BG, borderColor: CARD_BORDER }}>
                <h3 className="font-semibold text-sm" style={{ color: "white" }}>Lojistik</h3>
                {varisLimaniNotu && (
                  <p className="text-xs rounded-lg border px-3 py-2" style={{ color: "#FCD34D", borderColor: "rgba(245,158,11,0.3)", backgroundColor: "rgba(245,158,11,0.08)" }}>{varisLimaniNotu}</p>
                )}
                <div className="grid grid-cols-2 gap-3 text-sm">
                  <div><p className="text-xs" style={{ color: TEXT_MUTED }}>Varış Limanı</p><p className="font-medium text-white">{proformData.varis_limani || "—"}</p></div>
                  <div><p className="text-xs" style={{ color: TEXT_MUTED }}>Yükleme Limanı</p><p className="font-medium text-white">{proformData.yuklenme_limani || proformData.yukleme_limani}</p></div>
                  <div><p className="text-xs" style={{ color: TEXT_MUTED }}>Teslim Şekli</p><p className="font-medium text-white">{proformData.teslim_sekli}</p></div>
                  <div><p className="text-xs" style={{ color: TEXT_MUTED }}>Ödeme Şekli</p><p className="font-medium text-white">{proformData.odeme_sekli}</p></div>
                </div>
                <h3 className="font-semibold text-sm pt-2" style={{ color: "white" }}>Banka Bilgileri</h3>
                <div className="grid grid-cols-2 gap-3 text-sm">
                  <div><p className="text-xs" style={{ color: TEXT_MUTED }}>Hesap Adı</p><p className="font-medium text-white">{proformData.banka_bilgileri?.hesap_adi || proformData.hesap_adi}</p></div>
                  <div><p className="text-xs" style={{ color: TEXT_MUTED }}>Banka</p><p className="font-medium text-white">{proformData.banka_bilgileri?.banka_adi || proformData.banka}</p></div>
                  <div><p className="text-xs" style={{ color: TEXT_MUTED }}>SWIFT</p><p className="font-medium text-white">{proformData.banka_bilgileri?.swift || proformData.swift}</p></div>
                  <div><p className="text-xs" style={{ color: TEXT_MUTED }}>Hesap Numarası</p><p className="font-medium text-white">{proformData.banka_bilgileri?.hesap_numarasi || proformData.hesap_numarasi}</p></div>
                  <div><p className="text-xs" style={{ color: TEXT_MUTED }}>IBAN</p><p className="font-medium text-white break-all">{proformData.banka_bilgileri?.iban || proformData.iban}</p></div>
                </div>
              </div>
            </div>

            {proformData.urun_detaylari && proformData.urun_detaylari.length > 0 && (
              <div className="rounded-xl border shadow-sm overflow-hidden" style={{ backgroundColor: CARD_BG, borderColor: CARD_BORDER }}>
                <div className="px-6 py-4 border-b" style={{ borderColor: CARD_BORDER }}>
                  <h3 className="font-semibold text-sm" style={{ color: "white" }}>Ürün Detayları</h3>
                </div>
                <div className="overflow-x-auto">
                  <table className="min-w-full">
                    <thead>
                      <tr className="border-b" style={{ borderColor: CARD_BORDER, backgroundColor: ROW_HEADER_BG }}>
                        <th className="text-left px-4 py-3 text-[10px] font-semibold uppercase tracking-wide whitespace-nowrap" style={{ color: TEXT_MUTED }}>Ürün Adı</th>
                        <th className="text-left px-4 py-3 text-[10px] font-semibold uppercase tracking-wide whitespace-nowrap" style={{ color: TEXT_MUTED }}>Ambalaj</th>
                        <th className="text-right px-4 py-3 text-[10px] font-semibold uppercase tracking-wide whitespace-nowrap" style={{ color: TEXT_MUTED }}>Miktar (MTS)</th>
                        <th className="text-right px-4 py-3 text-[10px] font-semibold uppercase tracking-wide whitespace-nowrap" style={{ color: TEXT_MUTED }}>Birim Fiyat</th>
                        <th className="text-right px-4 py-3 text-[10px] font-semibold uppercase tracking-wide whitespace-nowrap" style={{ color: TEXT_MUTED }}>Toplam</th>
                      </tr>
                    </thead>
                    <tbody>
                      {proformData.urun_detaylari.map((item: any, i: number) => (
                        <tr key={i} className="border-b last:border-0" style={{ borderColor: CARD_BORDER }}>
                          <td className="px-4 py-3 text-sm text-white">{item.description || item.urun_adi}</td>
                          <td className="px-4 py-3 text-sm" style={{ color: TEXT_MUTED }}>{item.packaging_size || item.ambalaj_boyutu}</td>
                          <td className="px-4 py-3 text-sm text-right" style={{ color: TEXT_MUTED }}>{item.quantity || item.miktar_mts}</td>
                          <td className="px-4 py-3 text-sm text-right" style={{ color: TEXT_MUTED }}>{formatCurrency(item.unit_price || item.birim_fiyat_usd, proformData.para_birimi)}</td>
                          <td className="px-4 py-3 text-sm text-right font-medium text-white">{formatCurrency(item.total_amount || item.toplam_tutar_usd, proformData.para_birimi)}</td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr style={{ backgroundColor: ROW_HEADER_BG }}>
                        <td colSpan={4} className="px-4 py-3 text-sm font-semibold text-right" style={{ color: "white" }}>TOPLAM</td>
                        <td className="px-4 py-3 text-sm font-bold text-right" style={{ color: ACCENT }}>
                          {formatCurrency(proformData.urun_detaylari.reduce((s: number, u: any) => s + parseFloat(String(u.total_amount || u.toplam_tutar_usd || 0)), 0), proformData.para_birimi)}
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </div>
            )}

            <div className="flex gap-3">
              <button
                onClick={() => gecisliGit(`/dosya/${dosyaId}`)}
                className="px-6 py-2.5 rounded-lg text-white font-medium text-sm transition-all hover:opacity-90"
                style={{ backgroundColor: ACCENT }}
              >
                Dosyayı Görüntüle
              </button>
              <button
                onClick={() => gecisliGit("/panel")}
                className="px-6 py-2.5 rounded-lg font-medium text-sm border hover:bg-white/5 transition-all"
                style={{ borderColor: CARD_BORDER, color: TEXT_MUTED }}
              >
                Ana Panele Dön
              </button>
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
