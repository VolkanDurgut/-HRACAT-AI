"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/lib/auth-context";
import { bellekAnahtari, useBellekDurumu } from "@/lib/bellek";
import { supabase, yazmaHatasi } from "@/lib/supabase";
import { useToast } from "@/lib/toast-context";
import AppShell from "@/components/app-shell";
import { SayfaBasligi } from "@/components/sayfa-basligi";
import { IcPiyasaSekmeler, bildirimSayaciniYenile } from "@/components/ic-piyasa-sekmeler";
import { IcIsEmriForm } from "@/components/ic-is-emri-form";
import { gemiAdlariOku } from "@/lib/ic-piyasa/gemi-satis-veri";
import { IcSiparisFormuPenceresi } from "@/components/ic-siparis-formu-penceresi";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { IcGecmisSevkPenceresi, GecmisSevkEmri } from "@/components/ic-gecmis-sevk-penceresi";
import { IcSevkPdfEklePenceresi } from "@/components/ic-sevk-pdf-ekle";
import {
  ClipboardList, Plus, AlertCircle, ChevronDown, ChevronRight, Pencil, CheckCircle2, XCircle,
  RotateCcw, Trash2, FileText, FileUp, AlertTriangle, Truck, RefreshCw, Search, Link2, Clock, Copy, FileInput, Bell, History, ArrowRightLeft, Anchor,
} from "lucide-react";
import { CARD_BG, CARD_BORDER, TEXT_MUTED, ACCENT, ROW_HEADER_BG } from "@/lib/theme";
import {
  DURUM_ETIKET, IC_BELGE_BUCKET, IcDevir, IcIsEmri, IcMusteri, IcSevk, IsEmriDurum,
  cikisEtiketi, hataMesaji, hedefTamam, hedefYazi, ilerlemeOrani, ilerlemeYazi, kgYazi, tarihSaatYazi, tlYazi, tutarHesapla, yuklenenKg,
} from "@/lib/ic-piyasa/is-emri";
import { fiyatYazi, kdvYazi, vadeYazi } from "@/lib/ic-piyasa/fiyat-formu";
import { NAKLIYE_ETIKET, SiparisEki, gunAyYil, ozellikleriOku } from "@/lib/ic-piyasa/siparis-formu";
import { teslimFarki } from "@/lib/ic-piyasa/mesaj-sablonlari";
import { KalanRozet } from "@/components/ic-kalan-rozet";
import { KantarBekleyenSatiri, KantarliCubuk } from "@/components/kantar-canli-seridi";
import { kantarCanliOku } from "@/lib/kantar-canli-veri";
import { kantarDahil, type KantarBekleyenIs } from "@/lib/kantar-canli";
import { IcDevirPenceresi } from "@/components/ic-devir-penceresi";
import SayfaYukleniyor from "@/components/sayfa-yukleniyor";

/**
 * Ic Piyasa - Is Emirleri (12.10.2026).
 * Yetkili (Volkan) Burak Bey'in talimatiyla is emri acar; kantarci Kantar
 * Paneli > Yurt Ici'nden her arac icin irsaliye yukler. Burada ilerleme,
 * araclar, irsaliyeler ve tutar (net kg x birim fiyat) gorulur.
 * 21.10.2026: "Sipariş Formundan Aç" - musteriyle imzalanan sipariş formu
 * okunur, is emri bu bilgilerle hazirlanir ve form is emrine eklenir.
 *
 * 05.12.2026 (Faz 2): KLASIK GORUNUM. Sayfanin bugunku hali, satiri satirina aynen (yalniz fonksiyon adi degisti).
 * Acik tema pilotu disindaki herkes bunu gorur; pilot onaylaninca silinir (yeni-gorunum.tsx).
 */

/** "fark": eksik ya da fazla KAPANAN (tamamlandi, hedeften +-%1 disinda) - 30.10.2026 */
type Filtre = "acik" | "tamamlandi" | "fark" | "iptal" | "tumu";
type EmirSatiri = IcIsEmri & { ic_musteriler: { unvan: string; kisa_ad: string | null } | null };

const DURUM_RENK: Record<IsEmriDurum, string> = {
  acik: "bg-sky-500/15 text-sky-400",
  tamamlandi: "bg-emerald-500/15 text-emerald-400",
  iptal: "bg-slate-500/15 text-slate-400",
};

export function IsEmirleriEskiGorunum() {
  const { companyId, yetkiler, loading: authLoading, user } = useAuth();
  const { showToast } = useToast();
  const yetkili = !!yetkiler.sayfa_yetkileri.ic_piyasa;

  // Faz 1 adim 4 (04.12.2026): ekran bellegi - geri donuste son veri aninda, okuma arkada tazeler (lib/bellek.ts)
  const bA = (parca: string) => bellekAnahtari(user?.id, companyId, `ic-is-emirleri:${parca}`);
  const [emirler, setEmirler, emirlerBellekte] = useBellekDurumu<EmirSatiri[]>(bA("emirler"), []);
  const [sevkler, setSevkler] = useBellekDurumu<IcSevk[]>(bA("sevkler"), []);
  // Is emri basina musteri bildirimi durumu (durum adimlari satiri icin; okunamazsa adim gri kalir)
  const [bildirimler, setBildirimler] = useBellekDurumu<{ is_emri_id: string; sablon: string; durum: string; kanal: string; alici: string }[]>(bA("bildirimler"), []);
  const [musteriler, setMusteriler] = useBellekDurumu<IcMusteri[]>(bA("musteriler"), []);
  const [yukleniyor, setYukleniyor] = useState(!emirlerBellekte);
  const [okumaHatasi, setOkumaHatasi] = useState<string | null>(null);
  const [filtre, setFiltre] = useState<Filtre>("acik");
  const [arama, setArama] = useState("");
  const [acikDetay, setAcikDetay] = useState<string | null>(null);

  const [formAcik, setFormAcik] = useState(false);
  const [duzenlenen, setDuzenlenen] = useState<IcIsEmri | null>(null);
  const [siparisPencere, setSiparisPencere] = useState(false);
  const [onDolum, setOnDolum] = useState<{ musteriId: string; ek: SiparisEki } | null>(null);
  const [durumIslem, setDurumIslem] = useState<{ emir: EmirSatiri; hedef: IsEmriDurum | "sil" | "tamamen_sil" } | null>(null);
  // Yetkili ekranindan cikis isleme (lojistik baglantisina alternatif)
  const [cikisDuzen, setCikisDuzen] = useState<{ sevk: IcSevk; mod: "secim" | "saat" } | null>(null);
  const [cikisSaat, setCikisSaat] = useState("");
  const [silinecekSevk, setSilinecekSevk] = useState<IcSevk | null>(null);
  // Sistem oncesi (gecmis) arac ekleme penceresi
  const [gecmisEmir, setGecmisEmir] = useState<GecmisSevkEmri | null>(null);
  const [pdfEmir, setPdfEmir] = useState<{ id: string; is_emri_no: string } | null>(null);
  const [isleniyor, setIsleniyor] = useState(false);
  // Siparisler arasi tonaj devri (04.11.2026)
  const [devirler, setDevirler] = useBellekDurumu<IcDevir[]>(bA("devirler"), []);
  // 24.11.2026 kantarda tartilip irsaliyesi bekleyen araclar (getir'den once tanimli: setter getir icinde kullanilir)
  const [kantarBekleyen, setKantarBekleyen] = useBellekDurumu<Map<string, KantarBekleyenIs> | null>(bA("kantarBekleyen"), null);
  const [devirKaynak, setDevirKaynak] = useState<EmirSatiri | null>(null);
  const [geriAlinacak, setGeriAlinacak] = useState<IcDevir | null>(null);
  /** Gemiden satis rozeti: gemi_id -> gemi adi (ayri sorgu; okunamazsa rozet "Gemi" yazar, liste bozulmaz) */
  const [gemiAdlari, setGemiAdlari] = useBellekDurumu<Record<string, string>>(bA("gemiAdlari"), {});

  const getir = useCallback(async () => {
    if (!companyId) return;
    setOkumaHatasi(null);
    const [eRes, mRes] = await Promise.all([
      supabase.from("ic_is_emirleri").select("*, ic_musteriler(unvan, kisa_ad)").eq("company_id", companyId).order("olusturma", { ascending: false }).limit(300),
      supabase.from("ic_musteriler").select("*").eq("company_id", companyId).order("unvan"),
    ]);
    if (eRes.error || mRes.error) { setOkumaHatasi((eRes.error || mRes.error)!.message); setYukleniyor(false); return; }
    const e = (eRes.data || []) as EmirSatiri[];
    let s: IcSevk[] = [];
    if (e.length) {
      const sRes = await supabase.from("ic_sevkler").select("*").eq("company_id", companyId).in("is_emri_id", e.map((x) => x.id)).order("olusturma");
      if (sRes.error) { setOkumaHatasi(sRes.error.message); setYukleniyor(false); return; }
      s = (sRes.data || []) as IcSevk[];
      const bRes = await supabase.from("ic_bildirimler").select("is_emri_id, sablon, durum, kanal, alici").eq("company_id", companyId).in("is_emri_id", e.map((x) => x.id));
      setBildirimler(bRes.error ? [] : ((bRes.data || []) as { is_emri_id: string; sablon: string; durum: string; kanal: string; alici: string }[]));
      // Devir kayitlari (okunamazsa liste bos; miktar yine is emrindeki devir_kg'den gelir)
      const dRes = await supabase.from("ic_is_emri_devirleri").select("id, kaynak_id, hedef_id, miktar_kg, aciklama, olusturan_email, olusturma, geri_alindi").eq("company_id", companyId).is("geri_alindi", null).order("olusturma");
      setDevirler(dRes.error ? [] : ((dRes.data || []) as IcDevir[]));
    } else {
      setBildirimler([]);
      setDevirler([]);
    }
    const gemiIdleri = Array.from(new Set(e.map((x) => x.gemi_id).filter((x): x is string => !!x)));
    setGemiAdlari(await gemiAdlariOku(companyId, gemiIdleri));
    setEmirler(e);
    setSevkler(s);
    setMusteriler((mRes.data || []) as IcMusteri[]);
    setYukleniyor(false);
    // 24.11.2026: kantarda tartilip irsaliyesi bekleyen araclar (okunamazsa bos; sayfa bozulmaz)
    kantarCanliOku().then((k) => setKantarBekleyen(k?.isEmirleri ?? null)).catch(() => setKantarBekleyen(null));
    bildirimSayaciniYenile();
  }, [companyId, setBildirimler, setDevirler, setGemiAdlari, setEmirler, setSevkler, setMusteriler, setKantarBekleyen]);

  useEffect(() => {
    if (authLoading || !yetkili) return;
    getir();
  }, [authLoading, yetkili, getir]);

  // 26.11.2026: Gemi sayfasindaki "İş emri" -> /ic-piyasa/is-emirleri?gemi=<id>: yeni is emri formu gemi secili acilir
  const [varsayilanGemi, setVarsayilanGemi] = useState<string | null>(null);
  useEffect(() => {
    if (authLoading || !yetkili) return;
    const g = new URLSearchParams(window.location.search).get("gemi");
    if (!g || !/^[0-9a-f-]{36}$/i.test(g)) return;
    window.history.replaceState(null, "", window.location.pathname);
    setVarsayilanGemi(g); setDuzenlenen(null); setOnDolum(null); setFormAcik(true);
  }, [authLoading, yetkili]);

  // 02.12.2026: Siparis Formu "Onay geldi" / Ana Panel -> /ic-piyasa/is-emirleri?is_emri=<id>: is emri acik gelir, gorunur
  const [hedefEmir, setHedefEmir] = useState<string | null>(null);
  useEffect(() => {
    if (authLoading || !yetkili) return;
    const id = new URLSearchParams(window.location.search).get("is_emri");
    if (!id || !/^[0-9a-f-]{36}$/i.test(id)) return;
    window.history.replaceState(null, "", window.location.pathname);
    setHedefEmir(id);
  }, [authLoading, yetkili]);
  useEffect(() => {
    if (!hedefEmir || !emirler.some((x) => x.id === hedefEmir)) return;
    setAcikDetay(hedefEmir);
    setHedefEmir(null);
    window.setTimeout(() => document.querySelector(`[data-is-emri-id="${hedefEmir}"]`)?.scrollIntoView({ behavior: "smooth", block: "center" }), 120);
  }, [hedefEmir, emirler]);

  // Kantarci sevk girdikce ilerleme guncel kalsin (sayfa acikken dakikada bir)
  useEffect(() => {
    if (!yetkili) return;
    const z = window.setInterval(() => { if (document.visibilityState === "visible") getir(); }, 60_000);
    return () => window.clearInterval(z);
  }, [yetkili, getir]);


  const sevkMap = useMemo(() => {
    const m = new Map<string, IcSevk[]>();
    sevkler.forEach((s) => m.set(s.is_emri_id, [...(m.get(s.is_emri_id) || []), s]));
    return m;
  }, [sevkler]);

  const bildirimMap = useMemo(() => {
    const m = new Map<string, { alindi: string | null; bekleyen: number }>();
    for (const b of bildirimler) {
      const x = m.get(b.is_emri_id) || { alindi: null, bekleyen: 0 };
      if (b.sablon === "siparis_alindi") x.alindi = b.durum;
      // Musteriye gidecek (WhatsApp ya da musteri e-postasi) bekleyen mesaj
      if (b.durum === "bekliyor" && (b.kanal === "whatsapp" || b.alici === "musteri")) x.bekleyen += 1;
      m.set(b.is_emri_id, x);
    }
    return m;
  }, [bildirimler]);

  // Kapanis farki (eksik / fazla / tam) - hesap TEK YERDE: _shared/mesaj-sablonlari teslimFarki (e-posta ile ayni)
  const farkVar = useCallback((e: EmirSatiri) => {
    if (e.durum !== "tamamlandi") return false;
    const ss = sevkMap.get(e.id) || [];
    return teslimFarki(e.hedef_tur, e.hedef_tur === "kg" ? e.hedef_kg : e.hedef_arac, yuklenenKg(e, ss), ss.length).sonuc !== "tam";
  }, [sevkMap]);

  const sayilar = useMemo(() => ({
    acik: emirler.filter((e) => e.durum === "acik").length,
    tamamlandi: emirler.filter((e) => e.durum === "tamamlandi").length,
    fark: emirler.filter(farkVar).length,
    iptal: emirler.filter((e) => e.durum === "iptal").length,
    tumu: emirler.length,
  }), [emirler, farkVar]);

  const liste = useMemo(() => {
    const q = arama.trim().toLocaleLowerCase("tr");
    return emirler.filter((e) =>
      (filtre === "tumu" || (filtre === "fark" ? farkVar(e) : e.durum === filtre)) &&
      (!q || [e.is_emri_no, e.urun, e.ic_musteriler?.unvan, e.ic_musteriler?.kisa_ad, ...(sevkMap.get(e.id) || []).flatMap((s) => [s.plaka, s.irsaliye_no])]
        .some((v) => (v || "").toLocaleLowerCase("tr").includes(q)))
    );
  }, [emirler, filtre, arama, sevkMap, farkVar]);

  // Bugun yuklenen (tum is emirleri)
  const bugunTR = new Date().toLocaleDateString("en-CA", { timeZone: "Europe/Istanbul" });
  const bugunSevkler = sevkler.filter((s) => new Date(s.olusturma).toLocaleDateString("en-CA", { timeZone: "Europe/Istanbul" }) === bugunTR);
  // Hedefe ulasmis (>= %98) ama hala acik is emirleri: satirda "Kapatmaya hazir" + hizli "Tamamla" (06.11.2026)
  const kapatmayaHazirSayi = emirler.filter((e) => e.durum === "acik" && hedefTamam(e, yuklenenKg(e, sevkMap.get(e.id) || []), (sevkMap.get(e.id) || []).length)).length;
  const uyariliSayi = sevkler.filter((s) => s.uyarilar?.length && emirler.find((e) => e.id === s.is_emri_id)?.durum === "acik").length;

  const irsaliyeAc = async (yol: string, ad = "İrsaliye") => {
    const pencere = window.open("", "_blank");
    const { data, error } = await supabase.storage.from(IC_BELGE_BUCKET).createSignedUrl(yol, 60 * 10);
    if (error || !data?.signedUrl) { pencere?.close(); showToast(`${ad} açılamadı: ${error?.message || "bilinmeyen hata"}`, "error"); return; }
    if (pencere) pencere.location.href = data.signedUrl; else window.location.href = data.signedUrl;
  };

  const durumUygula = async () => {
    if (!durumIslem || !companyId) return;
    const { emir, hedef } = durumIslem;
    setIsleniyor(true);
    if (hedef === "tamamen_sil") {
      // Dogru sira: once kayitlar (tek islem, sunucuda), SADECE basariliysa PDF'ler
      const { data: yollar, error } = await supabase.rpc("ic_is_emri_tamamen_sil", { p_id: emir.id });
      if (error) { setIsleniyor(false); showToast(hataMesaji(error), "error"); return; }
      const liste = ((yollar as (string | null)[] | null) || []).filter((y): y is string => !!y);
      if (liste.length) {
        const { error: dHata } = await supabase.storage.from(IC_BELGE_BUCKET).remove(liste);
        if (dHata) console.error("İrsaliye / sipariş formu dosyaları silinemedi:", dHata.message);
      }
      setIsleniyor(false);
      showToast(`${emir.is_emri_no} araç kayıtları ve irsaliyeleriyle silindi.`, "success");
      setDurumIslem(null);
      getir();
      return;
    }
    const sonuc = hedef === "sil"
      ? await supabase.from("ic_is_emirleri").delete().eq("id", emir.id).eq("company_id", companyId).select("id")
      : await supabase.from("ic_is_emirleri").update({ durum: hedef }).eq("id", emir.id).eq("company_id", companyId).select("id");
    setIsleniyor(false);
    const hata = yazmaHatasi(sonuc.error, sonuc.data);
    if (hata) { showToast(hataMesaji({ message: hata }), "error"); return; }
    // Kayit silindiyse sipariş formu PDF'i de silinir (once kayit, sonra dosya)
    if (hedef === "sil" && emir.siparis_formu_yolu) {
      const { error: dHata } = await supabase.storage.from(IC_BELGE_BUCKET).remove([emir.siparis_formu_yolu]);
      if (dHata) console.error("Sipariş formu silinemedi:", dHata.message);
    }
    showToast(hedef === "sil" ? `${emir.is_emri_no} silindi.` : `${emir.is_emri_no}: ${DURUM_ETIKET[hedef as IsEmriDurum]}.`, "success");
    setDurumIslem(null);
    getir();
  };

  const cikisIsle = async (sevk: IcSevk, islem: "cikti" | "planla" | "bugun_degil") => {
    let saat: string | null = null;
    if (islem === "planla") {
      const m = cikisSaat.match(/^(\d{1,2}):(\d{2})$/);
      if (!m) { showToast("Saati SS:DD biçiminde girin.", "error"); return; }
      const bugun = new Date().toLocaleDateString("en-CA", { timeZone: "Europe/Istanbul" });
      let t = Date.parse(`${bugun}T${m[1].padStart(2, "0")}:${m[2]}:00+03:00`);
      if (t < Date.now() - 5 * 60 * 1000) t += 24 * 60 * 60 * 1000;
      saat = new Date(t).toISOString();
    }
    setIsleniyor(true);
    const { error } = await supabase.rpc("ic_cikis_isle_yetkili", { p_sevk: sevk.id, p_islem: islem, p_saat: saat });
    setIsleniyor(false);
    if (error) { showToast(hataMesaji(error), "error"); return; }
    showToast(islem === "cikti" ? `${sevk.plaka} yola çıktı; müşteri mesajı Bildirimler'e hazırlandı.` : islem === "planla" ? `${sevk.plaka} çıkışı planlandı.` : `${sevk.plaka}: bugün çıkmayacak.`, "success");
    setCikisDuzen(null);
    getir();
  };

  const takipKopyala = async (token: string) => {
    try { await navigator.clipboard.writeText(`${window.location.origin}/takip/${token}`); showToast("Takip bağlantısı kopyalandı.", "success"); }
    catch { showToast("Kopyalanamadı.", "error"); }
  };

  const sevkSil = async () => {
    if (!silinecekSevk || !companyId) return;
    setIsleniyor(true);
    // Dogru sira: once kayit, SADECE basariliysa dosya (CLAUDE.md kurali)
    const { data, error } = await supabase.from("ic_sevkler").delete().eq("id", silinecekSevk.id).eq("company_id", companyId).select("id");
    const hata = yazmaHatasi(error, data);
    if (hata) { setIsleniyor(false); showToast(`Silinemedi: ${hataMesaji({ message: hata })}`, "error"); return; }
    // 26.11.2026: irsaliyesiz elle girilen aracin dosyasi yoktur
    if (silinecekSevk.irsaliye_dosya_yolu) {
      const { error: dosyaHata } = await supabase.storage.from(IC_BELGE_BUCKET).remove([silinecekSevk.irsaliye_dosya_yolu]);
      if (dosyaHata) console.error("İrsaliye dosyası silinemedi:", dosyaHata.message);
    }
    setIsleniyor(false);
    showToast(`${silinecekSevk.plaka} sevki silindi.`, "success");
    setSilinecekSevk(null);
    getir();
  };

  if (authLoading || (yetkili && yukleniyor && !okumaHatasi)) {
    return (
      <AppShell>
        <SayfaYukleniyor />
      </AppShell>
    );
  }

  return (
    <AppShell>
      <SayfaBasligi
        ikon={<ClipboardList size={20} />}
        baslik="İç Piyasa · İş Emirleri"
        aciklama={`${sayilar.acik} açık iş emri · Sipariş formundan iş emri açın; kantarcı her aracın irsaliyesini Kantar Paneli'nden yükler.`}
        sag={
          <>
            <button onClick={getir} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border text-sm hover:bg-white/5" style={{ borderColor: CARD_BORDER, color: TEXT_MUTED }} title="Yenile">
              <RefreshCw size={14} />
            </button>
            <button onClick={() => { setDuzenlenen(null); setOnDolum(null); setFormAcik(true); }} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border text-sm text-white hover:bg-white/5" style={{ borderColor: CARD_BORDER }}>
              <Plus size={14} /> Yeni İş Emri
            </button>
            <button onClick={() => setSiparisPencere(true)} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-medium text-white hover:brightness-110" style={{ backgroundColor: ACCENT }}>
              <FileInput size={14} /> Sipariş Formundan Aç
            </button>
          </>
        }
      />
      <IcPiyasaSekmeler />

      {okumaHatasi && (
        <div className="mb-4 flex items-center justify-between gap-3 rounded-lg border px-4 py-3 text-sm" style={{ borderColor: "#7F1D1D", backgroundColor: "rgba(127,29,29,0.15)", color: "#FCA5A5" }}>
          <span className="flex items-center gap-2"><AlertCircle size={16} /> Veriler okunamadı: {okumaHatasi}</span>
          <button onClick={getir} className="underline">Yeniden dene</button>
        </div>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-4">
        <Ozet baslik="Açık İş Emri" deger={String(sayilar.acik)} alt={kapatmayaHazirSayi ? `${kapatmayaHazirSayi} kapatmaya hazır` : undefined} renk="text-sky-400" />
        <Ozet baslik="Bugün Yüklenen" deger={`${bugunSevkler.length} araç`} alt={kgYazi(bugunSevkler.reduce((t, s) => t + Number(s.net_kg), 0))} renk="text-white" />
        <Ozet baslik="Açık Emirlerde Yüklenen" deger={kgYazi(emirler.filter((e) => e.durum === "acik").reduce((t, e) => t + yuklenenKg(e, sevkMap.get(e.id) || []), 0))} renk="text-white" />
        <Ozet baslik="Kontrol Bekleyen Uyarı" deger={String(uyariliSayi)} renk={uyariliSayi ? "text-amber-400" : "text-emerald-400"} />
      </div>

      <div className="rounded-xl border shadow-sm" style={{ backgroundColor: CARD_BG, borderColor: CARD_BORDER }}>
        <div className="flex flex-wrap items-center gap-3 px-4 py-3 border-b" style={{ borderColor: CARD_BORDER }}>
          <div className="inline-flex flex-wrap rounded-lg border p-0.5" style={{ borderColor: CARD_BORDER, backgroundColor: "#0F131A" }}>
            {(["acik", "tamamlandi", "fark", "iptal", "tumu"] as Filtre[]).map((f) => (
              <button key={f} onClick={() => setFiltre(f)} className="px-3 py-1.5 rounded-md text-xs font-medium"
                title={f === "fark" ? "Tamamlanan ama hedeften eksik ya da fazla kapanan iş emirleri (±%1 dışı)" : undefined}
                style={filtre === f ? { backgroundColor: ACCENT, color: "white" } : { color: f === "fark" && sayilar.fark ? "#FBBF24" : TEXT_MUTED }}>
                {f === "tumu" ? "Tümü" : f === "fark" ? "Eksik / Fazla Kapanan" : DURUM_ETIKET[f]} ({sayilar[f]})
              </button>
            ))}
          </div>
          <div className="relative flex-1 min-w-[220px]">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" style={{ color: TEXT_MUTED }} />
            <input value={arama} onChange={(e) => setArama(e.target.value)} placeholder="İş emri no, müşteri, ürün, plaka veya irsaliye no..." className="w-full pl-9 pr-3 py-2 rounded-lg border text-sm text-white placeholder:text-slate-600 focus:outline-none focus:ring-2 focus:ring-emerald-500/40" style={{ backgroundColor: "#0F131A", borderColor: CARD_BORDER }} />
          </div>
        </div>

        {liste.length === 0 ? (
          <div className="px-4 py-12 text-center">
            <ClipboardList size={30} className="mx-auto mb-2" style={{ color: "#3A4152" }} />
            <p className="text-sm" style={{ color: TEXT_MUTED }}>{emirler.length === 0 ? "Henüz iş emri yok." : "Bu filtrede iş emri yok."}</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full">
              <thead>
                <tr className="border-b" style={{ borderColor: CARD_BORDER, backgroundColor: ROW_HEADER_BG }}>
                  {["İş Emri No", "Müşteri", "Ürün", "Sipariş", "Yükleme", "Araçlar", "İşlemler"].map((b, i) => (
                    <th key={b} className={`${i === 6 ? "text-right" : "text-left"} px-3 py-2.5 text-[10px] font-semibold uppercase tracking-wide whitespace-nowrap`} style={{ color: TEXT_MUTED }}>{b}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {liste.map((e) => {
                  const ss = sevkMap.get(e.id) || [];
                  const kg = yuklenenKg(e, ss); // arac toplami + devir (04.11.2026)
                  const devirKg = Number(e.devir_kg || 0);
                  const fazlaKg = e.hedef_tur === "kg" && e.hedef_kg !== null ? Math.round((kg - Number(e.hedef_kg)) * 100) / 100 : 0;
                  const buDevirler = devirler.filter((d) => d.kaynak_id === e.id || d.hedef_id === e.id);
                  // 24.11.2026: ilerleme / kalan = irsaliyeli + kantarda tartilip irsaliyesi bekleyen (tutar ve devir irsaliyeden)
                  const kd = kantarDahil(kg, ss.length, e.durum === "acik" ? kantarBekleyen?.get(e.id) : null);
                  const oranIrs = ilerlemeOrani(e, kg, ss.length);
                  const oran = ilerlemeOrani(e, kd.kg, kd.arac);
                  const tamam = hedefTamam(e, kd.kg, kd.arac);
                  // Kapatma onerisi yalniz irsaliyeyle: kapanan is emrine kantarci irsaliye ekleyemez
                  const tamamIrs = hedefTamam(e, kg, ss.length);
                  const acik = acikDetay === e.id;
                  const tutar = tutarHesapla(kg, e.birim_fiyat === null ? null : Number(e.birim_fiyat));
                  const uyari = ss.some((s) => s.uyarilar?.length);
                  const cikan = ss.filter((s) => s.cikis_durumu === "cikti").length;
                  const bekleyenCikis = ss.length - cikan;
                  const b = bildirimMap.get(e.id);
                  const adimlar = [
                    { etiket: "Sipariş Formu", tamam: !!e.siparis_formu_yolu },
                    { etiket: b?.alindi === "gonderildi" ? "Müşteriye Bildirildi" : b?.alindi === "bekliyor" ? "Bildirim Bekliyor" : "Müşteriye Bildirim", tamam: b?.alindi === "gonderildi", uyari: b?.alindi === "bekliyor" },
                    { etiket: ss.length ? `Yükleme ${e.hedef_tur === "kg" ? `%${Math.min(100, Math.round(oran * 100))}` : `${ss.length}/${e.hedef_arac ?? "-"}`}` : "Yükleme", tamam },
                    { etiket: ss.length ? `Yola Çıktı ${cikan}/${ss.length}` : "Yola Çıktı", tamam: ss.length > 0 && cikan === ss.length },
                    { etiket: "Tamamlandı", tamam: e.durum === "tamamlandi" },
                  ];
                  return (
                    <React.Fragment key={e.id}>
                      <tr className="border-b hover:bg-white/[0.03] transition-colors cursor-pointer" style={{ borderColor: CARD_BORDER }} onClick={() => setAcikDetay(acik ? null : e.id)} data-is-emri-id={e.id}>
                        <td className="px-3 py-3 align-top">
                          <p className="text-xs font-semibold whitespace-nowrap" style={{ color: ACCENT }}>{e.is_emri_no}</p>
                          {e.siparis_formu_id && <Link href={`/ic-piyasa/siparis-formu?form=${encodeURIComponent(e.siparis_formu_id)}`} onClick={(ev) => ev.stopPropagation()} className="inline-flex items-center mt-1 mr-1 text-[10px] px-1.5 py-0.5 rounded-full font-semibold bg-violet-500/15 text-violet-300 whitespace-nowrap hover:underline" title="Bu iş emrinin açıldığı sipariş formu" data-testid="is-emri-sf-rozet">Sipariş formu</Link>}
                          {e.gemi_id && <span className="inline-flex items-center gap-1 mt-1 mr-1 text-[10px] px-1.5 py-0.5 rounded-full font-semibold bg-sky-500/15 text-sky-300 whitespace-nowrap" title="Gemiden satış" data-testid="is-emri-gemi-rozet"><Anchor size={10} /> {gemiAdlari[e.gemi_id] || "Gemi"}</span>}
                          <span className={`inline-block mt-1 text-[10px] px-1.5 py-0.5 rounded-full font-medium ${DURUM_RENK[e.durum]}`}>{DURUM_ETIKET[e.durum]}</span>
                          {e.durum === "acik" && tamamIrs && <span className="ml-1 inline-block mt-1 text-[10px] px-1.5 py-0.5 rounded-full font-semibold bg-emerald-500/15 text-emerald-400 whitespace-nowrap" data-testid="kapatmaya-hazir">Kapatmaya hazır</span>}
                        </td>
                        <td className="px-3 py-3 align-top max-w-[240px]">
                          <p className="text-xs font-medium text-white truncate" title={e.ic_musteriler?.unvan}>{e.ic_musteriler?.kisa_ad || e.ic_musteriler?.unvan || "-"}</p>
                          <p className="text-[10px] truncate" style={{ color: TEXT_MUTED }}>{e.birim_fiyat !== null ? `${fiyatYazi(Number(e.birim_fiyat))} TL/kg · ${kdvYazi(e.kdv_dahil)}` : "Fiyat yok"}{e.vade_gun !== null ? ` · ${vadeYazi(e.vade_gun)}` : ""}</p>
                        </td>
                        <td className="px-3 py-3 align-top">
                          <p className="text-xs text-white whitespace-nowrap">{e.urun}</p>
                          <p className="text-[10px] whitespace-nowrap" style={{ color: TEXT_MUTED }}>{[e.ambalaj, e.teslim].filter(Boolean).join(" · ") || "-"}</p>
                        </td>
                        <td className="px-3 py-3 align-top whitespace-nowrap">
                          <p className="text-xs" style={{ color: TEXT_MUTED }}>{e.siparis_tarihi ? gunAyYil(e.siparis_tarihi) : tarihSaatYazi(e.olusturma).slice(0, 10)}</p>
                          {e.teslim_suresi_gun !== null && <p className="text-[10px]" style={{ color: TEXT_MUTED }}>Teslim {e.teslim_suresi_gun} gün</p>}
                        </td>
                        <td className="px-3 py-3 align-top min-w-[210px]">
                          <div className="flex items-center justify-between gap-3 text-[11px] mb-1">
                            <span className="text-white whitespace-nowrap">{ilerlemeYazi(e, kd.kg, kd.arac)}</span>
                            <span className={`whitespace-nowrap ${tamam ? "text-emerald-400" : ""}`} style={tamam ? undefined : { color: TEXT_MUTED }}>{hedefYazi(e)}</span>
                          </div>
                          <KantarliCubuk oranIrsaliye={oranIrs} oranToplam={oran} renk={tamam ? "#10B981" : "#38BDF8"} />
                          <KalanRozet emir={e} kg={kd.kg} arac={kd.arac} />
                          {kd.kantarKg > 0 && <KantarBekleyenSatiri kg={kd.kantarKg} arac={kd.kantarArac} plakalar={kantarBekleyen?.get(e.id)?.plakalar ?? []} />}
                          {devirKg !== 0 && (
                            <p className="mt-0.5 text-[10px] whitespace-nowrap" style={{ color: TEXT_MUTED }} data-testid="devir-not">
                              <ArrowRightLeft size={10} className="inline -mt-0.5" /> Devir {devirKg > 0 ? "+" : "−"}{kgYazi(Math.abs(devirKg))}
                              {" · "}araçlar {kgYazi(Math.round((kg - devirKg) * 100) / 100)}
                            </p>
                          )}
                        </td>
                        <td className="px-3 py-3 align-top whitespace-nowrap">
                          {ss.length === 0 ? <span className="text-xs" style={{ color: "#4A5262" }}>—</span> : (
                            <>
                              <p className="text-xs text-white">{ss.length} araç</p>
                              <p className="text-[10px]" style={{ color: bekleyenCikis ? "#FBBF24" : "#4ADE80" }}>{bekleyenCikis ? `${bekleyenCikis} çıkış bekliyor` : "Hepsi yola çıktı"}</p>
                            </>
                          )}
                        </td>
                        <td className="px-3 py-3 align-top">
                          <div className="flex items-center justify-end gap-1.5">
                            {e.durum === "acik" && tamamIrs && (
                              <button onClick={(ev) => { ev.stopPropagation(); setDurumIslem({ emir: e, hedef: "tamamlandi" }); }} title="Siparişi tamamlandı olarak kapat" data-testid="hizli-tamamla"
                                className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border text-[11px] font-semibold text-emerald-400 hover:bg-emerald-500/10 whitespace-nowrap" style={{ borderColor: "#065F46" }}>
                                <CheckCircle2 size={12} /> Tamamla
                              </button>
                            )}
                            {e.siparis_formu_yolu && (
                              <button onClick={(ev) => { ev.stopPropagation(); irsaliyeAc(e.siparis_formu_yolu as string, "Sipariş formu"); }} title="Sipariş formunu görüntüle"
                                className="inline-flex items-center justify-center w-7 h-7 rounded-lg transition-colors hover:opacity-90" style={{ backgroundColor: CARD_BORDER, color: TEXT_MUTED }}>
                                <FileText size={13} />
                              </button>
                            )}
                            <button onClick={(ev) => { ev.stopPropagation(); setAcikDetay(acik ? null : e.id); }} aria-expanded={acik}
                              className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-[11px] font-medium text-white transition-colors hover:opacity-90 whitespace-nowrap" style={{ backgroundColor: ACCENT }}>
                              {acik ? <ChevronDown size={12} /> : <ChevronRight size={12} />} Detay
                            </button>
                          </div>
                        </td>
                      </tr>
                      <tr className="border-b" style={{ borderColor: CARD_BORDER, backgroundColor: ROW_HEADER_BG }}>
                        <td colSpan={7} className="px-4 py-2">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            {adimlar.map((a) => (
                              <span key={a.etiket} className={`inline-flex items-center gap-1 px-2 py-1 rounded-full text-[10px] font-medium ${a.tamam ? "bg-green-500/10 text-green-400" : a.uyari ? "bg-amber-500/10 text-amber-400" : ""}`}
                                style={!a.tamam && !a.uyari ? { backgroundColor: CARD_BORDER, color: TEXT_MUTED } : undefined}>
                                <span className={`w-1.5 h-1.5 rounded-full ${a.tamam ? "bg-green-500" : a.uyari ? "bg-amber-400" : ""}`} style={!a.tamam && !a.uyari ? { backgroundColor: "#4A5262" } : undefined} />
                                {a.etiket}
                              </span>
                            ))}
                            {uyari && <span className="inline-flex items-center gap-1 px-2 py-1 rounded-full text-[10px] font-medium bg-amber-500/10 text-amber-400"><AlertTriangle size={10} /> İrsaliye uyarısı</span>}
                            {!!b?.bekleyen && (
                              <Link href="/ic-piyasa/bildirimler" onClick={(ev) => ev.stopPropagation()} className="inline-flex items-center gap-1 px-2 py-1 rounded-full text-[10px] font-medium bg-amber-500/10 text-amber-400 hover:bg-amber-500/20">
                                <Bell size={10} /> {b.bekleyen} mesaj gönderilmeyi bekliyor
                              </Link>
                            )}
                            {tutar !== null && ss.length > 0 && <span className="text-[10px] ml-auto whitespace-nowrap" style={{ color: TEXT_MUTED }}>Yüklenen tutar: <span className="text-white">{tlYazi(tutar)}</span> {e.kdv_dahil ? "(KDV dahil)" : "+ KDV"}</span>}
                          </div>
                        </td>
                      </tr>
                      {acik && (
                        <tr className="border-b" style={{ borderColor: CARD_BORDER }}>
                          <td colSpan={7} className="p-0">
      <div className="px-4 pt-3 pb-4">
                            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs rounded-lg border p-3 mb-3" style={{ borderColor: CARD_BORDER, backgroundColor: "#0F131A" }}>
                              <Bilgi etiket="Müşteri" deger={e.ic_musteriler?.unvan || "-"} genis />
                              <Bilgi etiket="Fiyat formu" deger={e.fiyat_formu_no || "Elle girildi"} />
                              <Bilgi etiket="Vade / Ödeme" deger={`${e.vade_gun !== null ? vadeYazi(e.vade_gun) : "-"} · ${e.odeme || "-"}`} />
                              <Bilgi etiket="Talimat" deger={e.talimat_veren || "-"} />
                              <Bilgi etiket="Müşteri sipariş no" deger={e.musteri_siparis_no || "-"} />
                              {(e.siparis_tarihi || e.siparis_formu_yolu) && <Bilgi etiket="Sipariş formu tarihi" deger={gunAyYil(e.siparis_tarihi)} />}
                              {(e.nakliye || e.teslim_suresi_gun !== null) && <Bilgi etiket="Nakliye / Teslim süresi" deger={`${e.nakliye ? NAKLIYE_ETIKET[e.nakliye] : "-"} · ${e.teslim_suresi_gun !== null ? `${e.teslim_suresi_gun} gün` : "-"}`} />}
                              {ozellikleriOku(e.urun_ozellikleri).length > 0 && <Bilgi etiket="Ürün özellikleri" deger={ozellikleriOku(e.urun_ozellikleri).map((x) => `${x.ad}: ${x.deger}`).join(" · ")} genis />}
                              <Bilgi etiket="Açılış" deger={`${tarihSaatYazi(e.olusturma)}${e.olusturan_email ? ` · ${e.olusturan_email}` : ""}`} genis />
                              {e.teslim_adresi && <Bilgi etiket="Teslim adresi" deger={e.teslim_adresi} genis />}
                              {e.notlar && <Bilgi etiket="Not" deger={e.notlar} genis />}
                              <Bilgi etiket="Yüklenen tutar" deger={tutar !== null ? `${tlYazi(tutar)} ${e.kdv_dahil ? "(KDV dahil)" : "+ KDV"}` : "-"} vurgu />
                              <div className="col-span-2 flex flex-wrap items-end gap-2">
                                {e.siparis_formu_yolu && (
                                  <button onClick={() => irsaliyeAc(e.siparis_formu_yolu as string, "Sipariş formu")} className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border text-xs text-emerald-400 hover:bg-emerald-500/10" style={{ borderColor: CARD_BORDER }} title={e.siparis_formu_adi || "Sipariş formu"}><FileText size={12} /> Sipariş formu</button>
                                )}
                                <a href={`/takip/${e.takip_token}`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border text-xs text-white hover:bg-white/5" style={{ borderColor: CARD_BORDER }}><Link2 size={12} /> Müşteri takip sayfası</a>
                                <button onClick={() => takipKopyala(e.takip_token)} className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border text-xs hover:bg-white/5" style={{ borderColor: CARD_BORDER, color: TEXT_MUTED }}><Copy size={12} /> Bağlantıyı kopyala</button>
                              </div>
                            </div>

                            {ss.length === 0 ? (
                              <p className="text-xs py-3 flex items-center gap-2" style={{ color: TEXT_MUTED }}><Truck size={14} /> Henüz araç yüklenmedi. Kantarcı irsaliyeyi yükleyince burada görünür. Sistem öncesi yüklenen araçları aşağıdan ekleyin.</p>
                            ) : (
                              <div className="overflow-x-auto rounded-lg border" style={{ borderColor: CARD_BORDER }}>
                                <table className="w-full text-xs min-w-[980px]">
                                  <thead>
                                    <tr style={{ backgroundColor: ROW_HEADER_BG }}>
                                      {["#", "Yükleme", "Plaka / Dorse", "Şoför", "Net", "İrsaliye", "Çıkış", "Tutar", ""].map((b, i) => (
                                        <th key={i} className={`px-3 py-2 text-[10px] font-semibold uppercase tracking-wide whitespace-nowrap ${b === "Net" || b === "Tutar" ? "text-right" : "text-left"}`} style={{ color: TEXT_MUTED }}>{b}</th>
                                      ))}
                                    </tr>
                                  </thead>
                                  <tbody>
                                    {ss.map((s, i) => (
                                      <React.Fragment key={s.id}>
                                        <tr className="border-t" style={{ borderColor: CARD_BORDER }}>
                                          <td className="px-3 py-2" style={{ color: TEXT_MUTED }}>{i + 1}</td>
                                          <td className="px-3 py-2 whitespace-nowrap text-white">
                                            {s.gecmis ? new Date(s.olusturma).toLocaleDateString("tr-TR", { timeZone: "Europe/Istanbul" }) : tarihSaatYazi(s.olusturma)}
                                            {s.gecmis && <span className="ml-1.5 inline-flex items-center gap-1 text-[10px] px-1.5 py-0.5 rounded-full font-medium bg-sky-500/15 text-sky-300" title="Sistem kurulmadan önce yüklendi; bildirim gönderilmedi"><History size={10} /> Sistem öncesi</span>}
                                            <span className="block text-[10px]" style={{ color: TEXT_MUTED }}>{s.girilen_email || ""}</span>
                                          </td>
                                          <td className="px-3 py-2 whitespace-nowrap"><span className="font-bold text-white">{s.plaka}</span>{s.dorse_plaka && <span className="block text-[10px]" style={{ color: TEXT_MUTED }}>Dorse: {s.dorse_plaka}</span>}</td>
                                          <td className="px-3 py-2 text-white">{s.sofor_ad || "-"}</td>
                                          <td className="px-3 py-2 text-right font-semibold text-white whitespace-nowrap">{kgYazi(Number(s.net_kg))}</td>
                                          <td className="px-3 py-2 whitespace-nowrap">
                                            {s.irsaliye_dosya_yolu ? (
                                              <button onClick={() => irsaliyeAc(s.irsaliye_dosya_yolu!)} className="inline-flex items-center gap-1 px-2 py-1 rounded text-[10px] font-bold text-emerald-400 bg-emerald-500/10 hover:bg-emerald-500/20">
                                                <FileText size={11} /> {s.irsaliye_no || "Gör"}
                                              </button>
                                            ) : <span className="inline-flex items-center gap-1 px-2 py-1 rounded text-[10px] font-bold text-amber-300 bg-amber-500/10" title="İrsaliye PDF'i yok; plaka ve tonaj elle girildi">Elle giriş</span>}
                                            {s.irsaliye_tarihi && <span className="block text-[10px] mt-0.5" style={{ color: TEXT_MUTED }}>{s.gecmis ? new Date(s.irsaliye_tarihi).toLocaleDateString("tr-TR", { timeZone: "Europe/Istanbul" }) : tarihSaatYazi(s.irsaliye_tarihi)}</span>}
                                          </td>
                                          <td className="px-3 py-2 whitespace-nowrap">
                                            <span className={`inline-block text-[10px] px-1.5 py-0.5 rounded-full font-medium ${cikisEtiketi(s).sinif}`}>{cikisEtiketi(s).metin}</span>
                                            {s.cikis_isleyen && <span className="block text-[10px] mt-0.5" style={{ color: TEXT_MUTED }}>{s.cikis_isleyen}</span>}
                                            {s.cikis_durumu !== "cikti" && e.durum !== "iptal" && (
                                              cikisDuzen?.sevk.id === s.id ? (
                                                cikisDuzen.mod === "saat" ? (
                                                  <span className="mt-1 flex items-center gap-1">
                                                    <input type="time" value={cikisSaat} onChange={(ev) => setCikisSaat(ev.target.value)} className="px-1.5 py-1 rounded border text-xs text-white" style={{ backgroundColor: "#0F131A", borderColor: CARD_BORDER }} aria-label="Çıkış saati" />
                                                    <button disabled={isleniyor} onClick={() => cikisIsle(s, "planla")} className="px-2 py-1 rounded text-[10px] font-bold text-white" style={{ backgroundColor: ACCENT }}>Kaydet</button>
                                                    <button onClick={() => setCikisDuzen(null)} className="px-1.5 py-1 rounded text-[10px]" style={{ color: TEXT_MUTED }}>Vazgeç</button>
                                                  </span>
                                                ) : (
                                                  <span className="mt-1 flex flex-wrap items-center gap-1">
                                                    <button disabled={isleniyor} onClick={() => cikisIsle(s, "cikti")} className="px-2 py-1 rounded text-[10px] font-bold text-white bg-emerald-600 hover:bg-emerald-500">Çıktı</button>
                                                    <button onClick={() => { setCikisSaat(new Date(Date.now() + 3600e3).toLocaleTimeString("tr-TR", { timeZone: "Europe/Istanbul", hour: "2-digit", minute: "2-digit" })); setCikisDuzen({ sevk: s, mod: "saat" }); }} className="px-2 py-1 rounded border text-[10px] text-white" style={{ borderColor: CARD_BORDER }}><Clock size={10} className="inline mr-0.5" />Saat</button>
                                                    <button disabled={isleniyor} onClick={() => cikisIsle(s, "bugun_degil")} className="px-2 py-1 rounded border text-[10px]" style={{ borderColor: CARD_BORDER, color: TEXT_MUTED }}>Bugün değil</button>
                                                    <button onClick={() => setCikisDuzen(null)} className="px-1 py-1 text-[10px]" style={{ color: TEXT_MUTED }}>×</button>
                                                  </span>
                                                )
                                              ) : (
                                                <button onClick={() => setCikisDuzen({ sevk: s, mod: "secim" })} className="block mt-1 text-[10px] underline" style={{ color: TEXT_MUTED }}>Çıkışı işle</button>
                                              )
                                            )}
                                          </td>
                                          <td className="px-3 py-2 text-right whitespace-nowrap" style={{ color: TEXT_MUTED }}>{tlYazi(tutarHesapla(Number(s.net_kg), e.birim_fiyat === null ? null : Number(e.birim_fiyat)))}</td>
                                          <td className="px-3 py-2 text-right">
                                            <button onClick={() => setSilinecekSevk(s)} title="Sevki sil (hatalı giriş)" className="p-1 rounded hover:bg-red-500/10 text-red-400"><Trash2 size={13} /></button>
                                          </td>
                                        </tr>
                                        {s.uyarilar?.length > 0 && (
                                          <tr>
                                            <td />
                                            <td colSpan={8} className="px-3 pb-2">
                                              {s.uyarilar.map((u) => <p key={u} className="flex items-center gap-1.5 text-[11px] text-amber-400"><AlertTriangle size={11} /> {u}</p>)}
                                            </td>
                                          </tr>
                                        )}
                                      </React.Fragment>
                                    ))}
                                  </tbody>
                                </table>
                              </div>
                            )}

                            {buDevirler.length > 0 && (
                              <div className="mt-3 rounded-lg border p-3 text-xs" style={{ borderColor: CARD_BORDER, backgroundColor: "#0F131A" }} data-testid="devir-listesi">
                                <p className="text-[10px] uppercase tracking-wide mb-1.5 flex items-center gap-1" style={{ color: TEXT_MUTED }}><ArrowRightLeft size={11} /> Tonaj devri</p>
                                {buDevirler.map((d) => {
                                  const giden = d.kaynak_id === e.id;
                                  const karsi = emirler.find((x) => x.id === (giden ? d.hedef_id : d.kaynak_id));
                                  return (
                                    <div key={d.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-1">
                                      <span className={`font-semibold ${giden ? "text-amber-300" : "text-emerald-400"}`}>{giden ? "−" : "+"}{kgYazi(Number(d.miktar_kg))}</span>
                                      <span className="text-white">{giden ? "→" : "←"} {karsi?.is_emri_no || "başka sipariş"}</span>
                                      <span style={{ color: TEXT_MUTED }}>{tarihSaatYazi(d.olusturma)}{d.olusturan_email ? ` · ${d.olusturan_email}` : ""}{d.aciklama ? ` · ${d.aciklama}` : ""}</span>
                                      <button onClick={() => setGeriAlinacak(d)} className="ml-auto text-[11px] hover:text-red-400" style={{ color: TEXT_MUTED }}>Geri al</button>
                                    </div>
                                  );
                                })}
                              </div>
                            )}

                            <div className="flex flex-wrap gap-2 mt-3">
                              {e.durum !== "iptal" && ss.some((x) => !x.irsaliye_dosya_yolu) && (
                                <Eylem onClick={() => setPdfEmir({ id: e.id, is_emri_no: e.is_emri_no })} ikon={<FileUp size={13} />}>İrsaliye PDF&apos;lerini ekle ({ss.filter((x) => !x.irsaliye_dosya_yolu).length} eksik)</Eylem>
                              )}
                              {fazlaKg > 0.005 && e.durum !== "iptal" && (
                                <Eylem onClick={() => setDevirKaynak(e)} ikon={<ArrowRightLeft size={13} />}>Fazlayı aktar ({kgYazi(fazlaKg)})</Eylem>
                              )}
                              {e.durum === "acik" && (
                                <>
                                  <Eylem onClick={() => { setOnDolum(null); setDuzenlenen(e); setFormAcik(true); }} ikon={<Pencil size={13} />}>Düzenle</Eylem>
                                  <Eylem onClick={() => setGecmisEmir({ id: e.id, is_emri_no: e.is_emri_no, urun: e.urun, musteri: e.ic_musteriler?.unvan || "-" })} ikon={<History size={13} />}>Sistem öncesi araç ekle</Eylem>
                                  <Eylem onClick={() => setDurumIslem({ emir: e, hedef: "tamamlandi" })} ikon={<CheckCircle2 size={13} />} vurgu={tamamIrs}>Tamamlandı olarak kapat</Eylem>
                                  <Eylem onClick={() => setDurumIslem({ emir: e, hedef: "iptal" })} ikon={<XCircle size={13} />}>İptal et</Eylem>
                                </>
                              )}
                              {e.durum !== "acik" && <Eylem onClick={() => setDurumIslem({ emir: e, hedef: "acik" })} ikon={<RotateCcw size={13} />}>Yeniden aç</Eylem>}
                              {ss.length === 0 && <Eylem onClick={() => setDurumIslem({ emir: e, hedef: "sil" })} ikon={<Trash2 size={13} />} tehlike>Sil</Eylem>}
                              {ss.length > 0 && e.durum === "iptal" && <Eylem onClick={() => setDurumIslem({ emir: e, hedef: "tamamen_sil" })} ikon={<Trash2 size={13} />} tehlike>Araç kayıtlarıyla tamamen sil</Eylem>}
                            </div>
                          </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <IcIsEmriForm
        acik={formAcik}
        kapat={() => { setFormAcik(false); setOnDolum(null); setVarsayilanGemi(null); }}
        kaydedildi={() => { setFormAcik(false); setOnDolum(null); setVarsayilanGemi(null); getir(); }}
        musteriler={musteriler}
        duzenlenen={duzenlenen}
        sevkVar={!!duzenlenen && (sevkMap.get(duzenlenen.id)?.length ?? 0) > 0}
        onDolum={duzenlenen ? null : onDolum}
        varsayilanGemiId={duzenlenen ? null : varsayilanGemi}
      />

      <IcSiparisFormuPenceresi
        acik={siparisPencere}
        kapat={() => setSiparisPencere(false)}
        musteriler={musteriler}
        musterilerDegisti={getir}
        devam={(musteriId, ek) => { setSiparisPencere(false); setDuzenlenen(null); setOnDolum({ musteriId, ek }); setFormAcik(true); }}
        acildi={() => { setSiparisPencere(false); getir(); }}
      />

      {pdfEmir && (
        <IcSevkPdfEklePenceresi emir={pdfEmir} sevkler={sevkMap.get(pdfEmir.id) || []} kapat={() => setPdfEmir(null)} eklendi={getir} />
      )}
      {gecmisEmir && companyId && (
        <IcGecmisSevkPenceresi emir={gecmisEmir} companyId={companyId}
          onKapat={() => setGecmisEmir(null)}
          onKaydedildi={() => { setGecmisEmir(null); getir(); }} />
      )}

      <ConfirmDialog
        open={!!durumIslem}
        onOpenChange={(o) => !o && setDurumIslem(null)}
        title={
          durumIslem?.hedef === "tamamen_sil" ? `${durumIslem.emir.is_emri_no} tamamen silinsin mi?`
          : durumIslem?.hedef === "sil" ? `${durumIslem.emir.is_emri_no} silinsin mi?`
          : durumIslem?.hedef === "tamamlandi" ? `${durumIslem.emir.is_emri_no} kapatılsın mı?`
          : durumIslem?.hedef === "iptal" ? `${durumIslem.emir.is_emri_no} iptal edilsin mi?`
          : `${durumIslem?.emir.is_emri_no || ""} yeniden açılsın mı?`
        }
        description={
          durumIslem?.hedef === "tamamen_sil" ? `İptal edilmiş iş emri, ${(sevkMap.get(durumIslem.emir.id) || []).length} araç kaydı, irsaliye PDF'leri ve bildirimleriyle kalıcı olarak silinir. Geri alınamaz.`
          : durumIslem?.hedef === "sil" ? "Sevk girilmemiş iş emri kalıcı olarak silinir."
          : durumIslem?.hedef === "tamamlandi" ? kapatmaAciklamasi(durumIslem.emir, sevkMap.get(durumIslem.emir.id) || [])
          : durumIslem?.hedef === "iptal" ? "İş emri iptal edilir ve Kantar Panelinden kalkar. Girilmiş sevkler kayıtlı kalır."
          : "İş emri tekrar açık olur ve Kantar Panelinde görünür."
        }
        confirmLabel={durumIslem?.hedef === "sil" || durumIslem?.hedef === "tamamen_sil" ? "Sil" : "Onayla"}
        cancelLabel="Vazgeç"
        destructive={durumIslem?.hedef === "sil" || durumIslem?.hedef === "tamamen_sil" || durumIslem?.hedef === "iptal"}
        loading={isleniyor}
        onConfirm={durumUygula}
      />
      {devirKaynak && (() => {
        const ss = sevkMap.get(devirKaynak.id) || [];
        const fazla = Math.round((yuklenenKg(devirKaynak, ss) - Number(devirKaynak.hedef_kg || 0)) * 100) / 100;
        const urun = devirKaynak.urun.trim().toLocaleLowerCase("tr");
        const adaylar = emirler
          .filter((x) => x.id !== devirKaynak.id && x.durum === "acik" && x.hedef_tur === "kg" && x.musteri_id === devirKaynak.musteri_id && x.urun.trim().toLocaleLowerCase("tr") === urun)
          .map((x) => ({ id: x.id, is_emri_no: x.is_emri_no, hedefKg: Number(x.hedef_kg || 0), yuklenenKg: yuklenenKg(x, sevkMap.get(x.id) || []) }));
        return (
          <IcDevirPenceresi
            kaynak={{ id: devirKaynak.id, is_emri_no: devirKaynak.is_emri_no, musteri: devirKaynak.ic_musteriler?.kisa_ad || devirKaynak.ic_musteriler?.unvan || "-", urun: devirKaynak.urun, fazlaKg: fazla }}
            adaylar={adaylar}
            onKapat={() => setDevirKaynak(null)}
            onKaydedildi={() => { setDevirKaynak(null); getir(); }} />
        );
      })()}
      <ConfirmDialog
        open={!!geriAlinacak}
        onOpenChange={(o) => !o && setGeriAlinacak(null)}
        title="Devir geri alınsın mı?"
        description={geriAlinacak ? `${kgYazi(Number(geriAlinacak.miktar_kg))} ${emirler.find((x) => x.id === geriAlinacak.kaynak_id)?.is_emri_no || ""} → ${emirler.find((x) => x.id === geriAlinacak.hedef_id)?.is_emri_no || ""} devri geri alınır; miktar kaynak siparişe döner.` : ""}
        confirmLabel="Geri al"
        cancelLabel="Vazgeç"
        destructive
        loading={isleniyor}
        onConfirm={async () => {
          if (!geriAlinacak) return;
          setIsleniyor(true);
          const { error } = await supabase.rpc("ic_is_emri_devir_geri_al", { p_id: geriAlinacak.id });
          setIsleniyor(false);
          if (error) { showToast(hataMesaji(error), "error"); return; }
          showToast("Devir geri alındı.", "success");
          setGeriAlinacak(null);
          getir();
        }}
      />
      <ConfirmDialog
        open={!!silinecekSevk}
        onOpenChange={(o) => !o && setSilinecekSevk(null)}
        title="Sevk silinsin mi?"
        description={`${silinecekSevk?.plaka || ""} · ${kgYazi(silinecekSevk ? Number(silinecekSevk.net_kg) : null)} · ${silinecekSevk?.irsaliye_no || ""} kaydı ve irsaliye PDF'i silinir. Sadece hatalı girişleri silin.`}
        confirmLabel="Sil"
        cancelLabel="Vazgeç"
        destructive
        loading={isleniyor}
        onConfirm={sevkSil}
      />
    </AppShell>
  );
}

/** Kapatma onayi metni: yuklenen / hedef + musteri mesaji bilgisi (06.11.2026). */
function kapatmaAciklamasi(e: EmirSatiri, ss: IcSevk[]): string {
  const kg = yuklenenKg(e, ss);
  const hedef = e.hedef_tur === "kg" ? (e.hedef_kg !== null ? kgYazi(Number(e.hedef_kg)) : "-") : `${e.hedef_arac ?? "-"} araç`;
  const durum = e.hedef_tur === "kg" ? `Yüklenen ${kgYazi(kg)} / hedef ${hedef}.` : `Yüklenen ${ss.length} araç / hedef ${hedef}.`;
  const mesaj = ss.length ? " Müşteriye “Siparişiniz tamamlandı” mesajı Bildirimler'e hazırlanır." : " Araç yüklenmediği için müşteriye mesaj hazırlanmaz.";
  return `${durum}${mesaj} İş emri Kantar Panelinden kalkar; gerekirse yeniden açabilirsiniz.`;
}

function Ozet({ baslik, deger, alt, renk }: { baslik: string; deger: string; alt?: string; renk: string }) {
  return (
    <div className="rounded-xl border p-4" style={{ backgroundColor: CARD_BG, borderColor: CARD_BORDER }}>
      <p className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: TEXT_MUTED }}>{baslik}</p>
      <p className={`text-xl font-bold mt-1 ${renk}`}>{deger}</p>
      {alt && <p className="text-xs" style={{ color: TEXT_MUTED }}>{alt}</p>}
    </div>
  );
}

function Bilgi({ etiket, deger, genis, vurgu }: { etiket: string; deger: string; genis?: boolean; vurgu?: boolean }) {
  return (
    <div className={genis ? "col-span-2" : ""}>
      <p className="text-[10px] uppercase tracking-wide" style={{ color: TEXT_MUTED }}>{etiket}</p>
      <p className={`mt-0.5 ${vurgu ? "text-sm font-bold text-emerald-400" : "text-white"}`}>{deger}</p>
    </div>
  );
}

function Eylem({ onClick, ikon, children, vurgu, tehlike }: { onClick: () => void; ikon: React.ReactNode; children: React.ReactNode; vurgu?: boolean; tehlike?: boolean }) {
  return (
    <button onClick={onClick}
      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium hover:bg-white/5 ${tehlike ? "text-red-400" : "text-white"}`}
      style={vurgu ? { backgroundColor: ACCENT, borderColor: ACCENT } : { borderColor: CARD_BORDER }}>
      {ikon} {children}
    </button>
  );
}
