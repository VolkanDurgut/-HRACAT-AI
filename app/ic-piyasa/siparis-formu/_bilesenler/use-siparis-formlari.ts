"use client";

/**
 * Ic Piyasa - Siparis Formu YENI GORUNUM durumu ve eylemleri (Faz 2 adim 2, 08.12.2026).
 * Kurallar ve sorgular klasik gorunumle (eski-gorunum.tsx) AYNI; yalniz ekran duzeni degisti:
 * liste + detay cekmecesi (?form=<id> ile acik gelir) + form cekmecesi (yeni / duzenle).
 * Sorgular lib/ic-piyasa/siparis-formu-veri.ts, saf hesaplar lib/ic-piyasa/siparis-formu-olustur.ts ve -gorunum.ts.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useAuth } from "@/lib/auth-context";
import { useToast } from "@/lib/toast-context";
import { telefonYazi, type IcMusteri } from "@/lib/ic-piyasa/is-emri";
import { icMusterileriOku, saticiKaseOku, siparisFormuDurumYaz, siparisFormuKaydet, siparisFormuSayfasiOku, siparisFormuSil, type SaticiKase } from "@/lib/ic-piyasa/siparis-formu-veri";
import { musteriEsle } from "@/lib/ic-piyasa/siparis-formu";
import type { SiparisFormuOkuma } from "@/lib/ic-piyasa/siparis-formu-oku";
import type { GelenOkuma } from "@/lib/ic-piyasa/siparis-formu-gelen";
import {
  DURUM_YAZI, bosTaslak, formDosyaAdi, kayittanTaslak, okumayiTaslagaUygula, ozellikKaynagi, ozellikKaynakYazisi, ozelliklerAyni, taslakKontrol, urunKdvDahil,
  type KayitVerisi, type OzellikliKayit, type SiparisFormuKaydi, type SiparisFormuTaslak,
} from "@/lib/ic-piyasa/siparis-formu-olustur";
import { aramayaUyar, sekmeSayilari, sekmeyeUyar, type SiparisFormuSekmesi } from "@/lib/ic-piyasa/siparis-formu-gorunum";

export type PdfVerisi = KayitVerisi & { form_no: string | null };
export type Onaylanacak = { tur: "iptal" | "sil"; form: SiparisFormuKaydi } | null;

export function useSiparisFormlari() {
  const { companyId, yetkiler, loading: authLoading } = useAuth();
  const { showToast } = useToast();
  const yetkili = !!yetkiler.sayfa_yetkileri.ic_piyasa;

  const [yukleniyor, setYukleniyor] = useState(true);
  const [formlar, setFormlar] = useState<SiparisFormuKaydi[]>([]);
  const [isEmirNo, setIsEmirNo] = useState<Record<string, string>>({});
  const [ieOzellikleri, setIeOzellikleri] = useState<OzellikliKayit[]>([]);
  const [musteriler, setMusteriler] = useState<IcMusteri[]>([]);
  const [sekme, setSekme] = useState<SiparisFormuSekmesi>("acik");
  const [arama, setArama] = useState("");
  const [seciliId, setSeciliId] = useState<string | null>(null);

  // Form cekmecesi: duzenlenen = null -> yeni form
  const [formAcik, setFormAcik] = useState(false);
  const [duzenlenen, setDuzenlenen] = useState<SiparisFormuKaydi | null>(null);
  const [taslak, setTaslak] = useState<SiparisFormuTaslak>(bosTaslak());
  const [kayitli, setKayitli] = useState<string>(JSON.stringify(bosTaslak()));
  const [hatalar, setHatalar] = useState<string[]>([]);
  const [doldurulan, setDoldurulan] = useState<string[]>([]);
  const [kaydediyor, setKaydediyor] = useState(false);

  // Pencereler (klasikteki ayni bilesenler) ve onaylar
  const [onayFormu, setOnayFormu] = useState<SiparisFormuKaydi | null>(null);
  const [onayliEkleFormu, setOnayliEkleFormu] = useState<SiparisFormuKaydi | null>(null);
  const [onaylanacak, setOnaylanacak] = useState<Onaylanacak>(null);

  const kirli = formAcik && JSON.stringify(taslak) !== kayitli;

  const yukle = useCallback(async () => {
    if (!companyId) return null;
    const r = await siparisFormuSayfasiOku(companyId);
    if (r.hata) showToast(`Sipariş formları okunamadı: ${r.hata}`, "error");
    setFormlar(r.formlar);
    setMusteriler(r.musteriler);
    setIsEmirNo(r.isEmriNo);
    setIeOzellikleri(r.isEmriOzellikleri);
    setYukleniyor(false);
    return r.formlar;
  }, [companyId, showToast]);

  // ?form=<id> (Ana Panel, Is Emirleri'nden): o formun detayi acik gelir; bulundugu sekme secilir
  useEffect(() => {
    if (authLoading) return;
    if (!yetkili) { setYukleniyor(false); return; }
    yukle().then((liste) => {
      const id = typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("form") : null;
      const f = id && liste ? liste.find((x) => x.id === id) : null;
      if (!f) return;
      setSekme(sekmeyeUyar("acik", f) ? "acik" : f.durum === "iptal" ? "iptal" : "onaylandi");
      setSeciliId(f.id);
    });
  }, [authLoading, yetkili, yukle]);

  const sayilar = useMemo(() => sekmeSayilari(formlar), [formlar]);
  const liste = useMemo(
    () => formlar.filter((f) => sekmeyeUyar(sekme, f) && aramayaUyar(f, f.is_emri_id ? isEmirNo[f.is_emri_id] : null, arama)),
    [formlar, sekme, arama, isEmirNo],
  );
  const secili = useMemo(() => formlar.find((f) => f.id === seciliId) || null, [formlar, seciliId]);

  // ---- Form cekmecesi
  const formuAcIcin = (f: SiparisFormuKaydi | null) => {
    const t = f ? kayittanTaslak(f) : bosTaslak();
    setDuzenlenen(f); setTaslak(t); setKayitli(JSON.stringify(t)); setHatalar([]); setDoldurulan([]); setFormAcik(true);
  };
  const yeniForm = () => formuAcIcin(null);
  const duzenle = (f: SiparisFormuKaydi) => {
    if (f.durum === "onaylandi" || f.durum === "iptal") return; // klasikte de salt okunur
    formuAcIcin(f);
  };
  const formuKapat = () => { setFormAcik(false); setHatalar([]); setDoldurulan([]); };

  const t = <K extends keyof SiparisFormuTaslak>(k: K, v: SiparisFormuTaslak[K]) => setTaslak((x) => ({ ...x, [k]: v }));

  const musteriSec = (id: string) => {
    const m = musteriler.find((x) => x.id === id);
    if (!m) { t("musteri_id", null); return; }
    setTaslak((x) => ({
      ...x, musteri_id: m.id, alici_unvan: m.unvan, alici_adres: m.adres || "", alici_vergi_dairesi: m.vergi_dairesi || "",
      alici_vergi_no: m.vergi_no || "", alici_yetkili: m.yetkili_ad || "", alici_telefon: m.telefon ? telefonYazi(m.telefon) : "", alici_eposta: m.eposta || "",
    }));
  };

  // Ozellik kaynagi (03.12.2026, klasikle ayni): ayni urunun son siparis formu -> son is emri -> standart.
  // Elle degistirilmis tablo urun degisince KORUNUR; yalniz bos ya da onceki urunun otomatik degerleri yenilenir.
  const formOzellikleri = useMemo<OzellikliKayit[]>(() => formlar
    .filter((f) => f.durum !== "iptal")
    .map((f) => ({ no: f.form_no, urun: f.urun, urun_ozellikleri: f.urun_ozellikleri, tarih: f.form_tarihi || f.olusturma.slice(0, 10) })), [formlar]);
  const kaynakBul = useCallback((urun: string) => ozellikKaynagi(urun, formOzellikleri.filter((f) => f.no !== duzenlenen?.form_no), ieOzellikleri),
    [formOzellikleri, ieOzellikleri, duzenlenen?.form_no]);
  const urunSec = (urun: string) => {
    if (taslak.urun === urun) return;
    const yeni = kaynakBul(urun);
    const eski = taslak.urun ? kaynakBul(taslak.urun) : null;
    const elle = taslak.ozellikler.some((o) => o.ad.trim() || o.deger.trim()) && !(eski && ozelliklerAyni(taslak.ozellikler, eski.ozellikler));
    const kdv_dahil = urunKdvDahil(urun); // Kirik Bugday -> KDV dahil, digerleri + KDV (03.12.2026)
    if (elle) { setTaslak((x) => ({ ...x, urun, kdv_dahil })); return; }
    setTaslak((x) => ({ ...x, urun, kdv_dahil, ozellikler: yeni.ozellikler.map((o) => ({ ...o })) }));
    if (yeni.kaynak) showToast(`Ürün özellikleri ${ozellikKaynakYazisi(yeni)} getirildi; kontrol edin.`, "success");
  };
  const urunKaynagi = taslak.urun ? kaynakBul(taslak.urun) : null;

  /** Kaydet: form cekmecesi kapanir, kaydedilen formun detayi acilir (sonraki adim oradan). */
  const kaydet = async (durum?: "gonderildi"): Promise<SiparisFormuKaydi | null> => {
    if (!companyId) return null;
    const k = taslakKontrol(taslak);
    setHatalar(k.hatalar);
    if (!k.veri) { showToast(k.hatalar[0] || "Formda eksik var.", "error"); return null; }
    setKaydediyor(true);
    try {
      const r = await siparisFormuKaydet(companyId, duzenlenen?.id || null, k.veri, durum);
      if (!r.tamam) { showToast(`Kaydedilemedi: ${r.hata}`, "error"); return null; }
      const kayit = r.veri;
      setFormlar((l) => [kayit, ...l.filter((x) => x.id !== kayit.id)]);
      setKayitli(JSON.stringify(taslak));
      setFormAcik(false);
      if (!sekmeyeUyar(sekme, kayit)) setSekme("acik");
      setSeciliId(kayit.id);
      showToast(durum === "gonderildi" ? `${kayit.form_no} gönderildi olarak işaretlendi.` : `${kayit.form_no} kaydedildi.`, "success");
      return kayit;
    } finally {
      setKaydediyor(false);
    }
  };

  const durumYaz = async (f: SiparisFormuKaydi, durum: "taslak" | "gonderildi" | "iptal", mesaj: string) => {
    if (!companyId) return;
    const r = await siparisFormuDurumYaz(companyId, f.id, durum);
    if (!r.tamam) { showToast(r.hata, "error"); return; }
    setFormlar((l) => l.map((x) => (x.id === r.veri.id ? r.veri : x)));
    if (!sekmeyeUyar(sekme, r.veri)) setSekme(sekmeyeUyar("acik", r.veri) ? "acik" : "tumu");
    showToast(mesaj, "success");
  };

  const sil = async (f: SiparisFormuKaydi) => {
    if (!companyId) return;
    const hata = await siparisFormuSil(companyId, f.id);
    if (hata) { showToast(hata, "error"); return; }
    setFormlar((l) => l.filter((x) => x.id !== f.id));
    setSeciliId(null);
    showToast(`${f.form_no} silindi.`, "success");
  };

  // ---- PDF (klasikle ayni modul ve kase okuma)
  const pdfModulu = useRef<Promise<typeof import("@/lib/ic-piyasa/siparis-formu-pdf")> | null>(null);
  const pdfYukle = () => (pdfModulu.current ??= import("@/lib/ic-piyasa/siparis-formu-pdf"));
  useEffect(() => {
    pdfModulu.current ??= import("@/lib/ic-piyasa/siparis-formu-pdf");
    pdfModulu.current.catch(() => { pdfModulu.current = null; });
  }, []);
  useEffect(() => { if (companyId) saticiKaseOku(companyId).catch(() => undefined); }, [companyId]);

  /** Formdan (cekmecedeki taslak) ya da kayittan PDF verisi; eksikse hatalari gosterir. */
  const pdfVerisi = (kayit?: SiparisFormuKaydi): PdfVerisi | null => {
    const k = taslakKontrol(kayit ? kayittanTaslak(kayit) : taslak);
    if (!kayit) setHatalar(k.hatalar);
    if (!k.veri) { showToast(k.hatalar[0] || "Formda eksik var.", "error"); return null; }
    return { ...k.veri, form_no: kayit ? kayit.form_no : duzenlenen?.form_no || null };
  };
  const pdfUret = async (v: PdfVerisi) => {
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
  const pdfIndir = async (kayit?: SiparisFormuKaydi) => {
    const v = pdfVerisi(kayit);
    if (!v) return;
    (await pdfUret(v))?.save(formDosyaAdi(v.form_no, v.alici_unvan, v.urun, v.form_tarihi));
  };
  const pdfOnizle = async (kayit?: SiparisFormuKaydi) => {
    const v = pdfVerisi(kayit);
    if (!v) return;
    const pencere = window.open("", "_blank"); // tiklama aninda (acilir pencere engeline takilmasin)
    const doc = await pdfUret(v);
    if (!doc) { pencere?.close(); return; }
    const url = URL.createObjectURL(doc.output("blob"));
    if (pencere) pencere.location.href = url; else window.open(url, "_blank", "noopener");
    window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
  };
  const paylasilabilir = typeof navigator !== "undefined" && typeof navigator.canShare === "function";
  const paylas = async (kayit: SiparisFormuKaydi) => {
    const v = pdfVerisi(kayit);
    if (!v) return;
    const doc = await pdfUret(v);
    if (!doc) return;
    const dosya = new File([doc.output("blob")], formDosyaAdi(v.form_no, v.alici_unvan, v.urun, v.form_tarihi), { type: "application/pdf" });
    try {
      if (!navigator.canShare({ files: [dosya] })) { doc.save(dosya.name); return; }
      await navigator.share({ files: [dosya], text: `${v.form_no} sipariş formu` });
    } catch { /* kullanici vazgecti */ }
  };

  // ---- Gelen formu uygula (klasikle ayni kurallar)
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
    if (es && es.id !== duzenlenen?.id) {
      if (es.durum === "onaylandi" || es.durum === "iptal") {
        showToast(`Belgedeki form ${es.form_no} ${DURUM_YAZI[es.durum].toLocaleLowerCase("tr-TR")}${es.is_emri_id && isEmirNo[es.is_emri_id] ? ` (${isEmirNo[es.is_emri_id]})` : ""}; form açıldı, değişiklik yapılmadı.`, "success");
        setFormAcik(false);
        if (!sekmeyeUyar(sekme, es)) setSekme("tumu");
        setSeciliId(es.id);
        return;
      }
      formuAcIcin(es);
      showToast(`Belgedeki form numarası ${es.form_no}; o form açıldı ve okunan bilgiler uygulandı.`, "success");
    }
    window.setTimeout(() => gelenUygula(s.okuma, { ambalaj: s.ambalaj }), 0);
    const uy = s.okuma.uyarilar.filter(Boolean);
    showToast(`${s.kaynak === "metin" ? "Formdan okundu" : "Yapay zekâ ile okundu"}; yeşil alanları kontrol edip kaydedin.${uy.length ? ` Uyarı: ${uy[0]}` : ""}`, "success");
  };

  /** Onay penceresinden gelen degerler: form cekmecesinde acilir (kontrol edip kaydet, sonra tekrar Onay geldi). */
  const onayDegerleriniUygula = (f: SiparisFormuKaydi, o: SiparisFormuOkuma) => {
    formuAcIcin(f);
    window.setTimeout(() => gelenUygula(o), 0);
    showToast("Onaylı formdaki değerler forma uygulandı; kontrol edip kaydedin, sonra tekrar Onay geldi deyin.", "success");
  };

  const musterileriYenile = async () => { if (companyId) setMusteriler(await icMusterileriOku(companyId)); };

  return {
    companyId, yetkili, authLoading, yukleniyor, yukle, formlar, musteriler, isEmirNo,
    sekme, setSekme, arama, setArama, sayilar, liste, secili, seciliId, setSeciliId,
    formAcik, duzenlenen, taslak, t, setTaslak, hatalar, doldurulan, kaydediyor, kirli,
    yeniForm, duzenle, formuKapat, musteriSec, urunSec, urunKaynagi, kaydet, durumYaz, sil,
    pdfIndir, pdfOnizle, paylas, paylasilabilir, gelenOkundu, onayDegerleriniUygula, musterileriYenile,
    onayFormu, setOnayFormu, onayliEkleFormu, setOnayliEkleFormu, onaylanacak, setOnaylanacak,
  };
}

export type SiparisFormlari = ReturnType<typeof useSiparisFormlari>;
