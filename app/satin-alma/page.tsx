"use client";

import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  AlertTriangle, Ban, Check, CheckCircle2, ChevronDown, Clock, Copy, ExternalLink, History, Inbox, Layers, Link2, Loader2, Mail,
  CalendarDays, CheckCheck, FileText, FlaskConical, PackageCheck, Pencil, Plus, RefreshCw, RotateCcw, Send, ShoppingCart, Tag, Trash2, Undo2, X, XCircle, Zap,
} from "lucide-react";
import AppShell from "@/components/app-shell";
import { SayfaBasligi } from "@/components/sayfa-basligi";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { EmptyState } from "@/components/empty-state";
import { useAuth } from "@/lib/auth-context";
import { bellekAnahtari, useBellekDurumu } from "@/lib/bellek";
import { useToast } from "@/lib/toast-context";
import { supabase } from "@/lib/supabase";
import { miktarOku, satinAlmaCagir } from "@/lib/satin-alma/api";
import { haftaKarsilastir, oncekiListeler, type HaftaRozeti } from "@/lib/satin-alma/karsilastir";
import { YaziAnimasyonu } from "@/components/yazi-animasyonu";
import { ACCENT, CARD_BG, CARD_BORDER, PAGE_BG, ROW_HEADER_BG, TEXT_MUTED } from "@/lib/theme";
import {
  BIRIMLER, HAFTA_GUNLERI, KATEGORILER, adSoyadDuzelt, adSoyadGecerli, birlesikSatirlar, cekAdresi, departmanKisaAd, esitDagit, listeOzeti, miktarBirim, miktarDegisti, miktarYaz, onayliMiktar, onayliMiktarBirim, saTarih,
  sonSiparisAnahtari, sonSiparisHaritasi, sonSiparisYazi, tedarikciGruplari, talepAdresi, urunEslesme, urunNorm,
  type BirlesikSatir, type SaKalem, type SaListe, type SepetEki, type SonSiparis,
} from "@/supabase/functions/_shared/satin-alma";
import SayfaYukleniyor from "@/components/sayfa-yukleniyor";
import { yoneticiMi } from "@/lib/asistan/gorunum";
import { bekleyenleriAyir, satinAlmaGunuMu, topluSanalListe, varsayilanDahil } from "@/lib/satin-alma/toplu";
import { kalemIptalEt, tedarikciKodlariOku, topluListeleriOku, type TopluSatiri } from "@/lib/satin-alma/veri";
import { IPTAL_NEDENLERI, iptalMi, iptalNedeniDuzelt, teslimBekliyor, teslimDurumuHesapla, teslimOzeti, type IptalAlanlari } from "@/lib/satin-alma/iptal";
import {
  birimFiyatYazi, indirimBul, indirimleriTopla, indirimMetniOku, sepetBul, sepetEkKaynagi, sepetEkSatirlari, sepetEkToplami, tahminiToplam, tedarikciKatalogu, tedarikciSiparisHesabi,
  tedarikciUrunHaritasi, tedarikciUrunuBul, teklifKarsilastir, teklifYazi, tlYaz, tutarlariTopla, tutarOzeti,
  type Indirimler, type Sepet, type SepetEkSatiri, type TedarikciUrunu, type TeklifKarsilastirma, type TutarOzeti,
} from "@/lib/satin-alma/tedarikci-kod";
import { sepetEkTedarikciSatirlari, tedarikciListeleri } from "@/lib/satin-alma/tedarikci-liste";
import { departmanlarYazi, ozetSatirlari, satirTutari } from "@/lib/satin-alma/onay-gorunum";

/**
 * SATIN ALMA (26.10.2026) - departman ihtiyac listelerinin onayi.
 * Departmanlar girissiz baglantidan (/talep/[token]) liste gonderir; burada
 * "satin_alma" yetkili kullanici (Burak Bey) kalem bazinda onaylar / reddeder.
 * Karar kaydedilince onaylanan + reddedilen kalemler execution@'ye e-postayla
 * gider (edge function "satin-alma", islem "karar"). Karar SONRADAN DEGISMEZ.
 * Onaylanan kalem varsa onayli satin alma fisi olusur (/cek/[token]); onayli alimlar
 * "Departman gecmisi"nde birikir. TESLIM TAKIBI (03.11.2026; 27.10'da kaldirilmisti,
 * kullanici onayiyla geri): "Onayli fisler"de kalem "Teslim edildi" olarak teslim alanin
 * ad soyadiyla isaretlenir (ya da departman fis baglantisindan kendisi isaretler);
 * hepsi teslim edilince fis "Teslim tamamlandi". Isaretleme fis token'iyla edge
 * "cek_isaretle" (sa_cek_token_isaretle) uzerinden: teslim alanin ADI kaydedilir.
 * 27.10.2026: /cek/[token] "Onayli satin alma fisi" belgesi; "Onayli fisler" sekmesinden
 * fis acilir / baglantisi kopyalanip ilgili departmana iletilir. Departman "Test" bayragi:
 * o departmanin mailleri SADECE test adresine (test adresi) gider. Departman silinebilir
 * (sa_departman_sil: listeleri + kalemleriyle birlikte, kalici).
 * Tablolar istemciye SADECE okunur; yazmalar RPC / edge function ile.
 * 21.11.2026 ON ONAY + HAFTALIK TOPLU LISTE: departman formu once "Ön onay" sekmesinde
 * (Volkan Bey) birikir; cumartesi "Toplu listeyi oluştur" ile secilen formlar TSA-YYYY-NNNN
 * toplu listesiyle Burak Bey'e TEK mail olarak sunulur (acil form "Acil: hemen onaya sun").
 * Burak Bey toplu listeye "Onay bekleyen"de TEK kartta karar verir (edge "toplu_karar");
 * onayli fis / sonuc maili form (departman) bazinda eskisi gibi.
 * 28.10.2026 karar ekrani notlari (urunEslesme: ayni / benzer ad): kalem baska bir
 * departmanin onay bekleyen formunda da varsa, son 30 gunde ayni departmana onaylandiysa
 * ya da ayni formda birden fazla geciyorsa kalemin altinda gosterilir.
 * 31.10.2026: kalemde tedarikci; Departmanlar tablosunda "Haftalik liste" (gun + hatirlatma
 * e-postasi, sa_departman_haftalik). O gun 09:00 TR liste gonderilmediyse pg_cron
 * "satin-alma-haftalik" hatirlatma e-postasi gonderir.
 */

type Departman = { id: string; ad: string; token: string; aktif: boolean; test: boolean; sira: number; haftalik_gun: number | null; hatirlatma_eposta: string | null };
type ListeSatiri = Omit<SaListe, "departman" | "sirket" | "kalemler"> & {
  departman_id: string;
  gonderim_maili_hata: string | null;
  sonuc_maili_hata: string | null;
  satin_alma_kalemleri: SaKalem[];
};
type Liste = SaListe & { departman_id: string; gonderim_maili_hata: string | null; sonuc_maili_hata: string | null; on_onay_email?: string | null };
/** 14.11.2026: degistir = "Degistirerek onayla" (onay_miktar + onay_notu gonderilir) */
type KararSecimi = { karar: "onaylandi" | "reddedildi"; red_nedeni: string; degistir: boolean; onay_miktar: string; onay_notu: string };
type Sekme = "on_onay" | "bekleyen" | "cek" | "gecmis" | "departmanlar";
/** Karar ekraninda kalem notlari (28.10.2026). */
type KalemNotlari = {
  formda: number; // ayni formda ayni urunun diger satir sayisi
  digerleri: { departman: string; liste_no: string | null; kalem: SaKalem; benzer: boolean }[];
  son30: { liste_no: string | null; tarih: string; kalem: SaKalem; benzer: boolean }[];
};
const OTUZ_GUN_MS = 30 * 24 * 60 * 60 * 1000;

function kalemNotlariHesapla(bekleyenler: Liste[], sonuclananlar: Liste[]): Map<string, KalemNotlari> {
  const sonuc = new Map<string, KalemNotlari>();
  const sinir = Date.now() - OTUZ_GUN_MS;
  const yakin = sonuclananlar.filter((o) => o.karar_zamani && new Date(o.karar_zamani).getTime() >= sinir);
  for (const l of bekleyenler) {
    for (const k of l.kalemler) {
      const n: KalemNotlari = { formda: 0, digerleri: [], son30: [] };
      n.formda = l.kalemler.filter((x) => x.id !== k.id && urunEslesme(x.urun, k.urun) === "ayni").length;
      // Diger departmanlarin (ayni test durumundaki) onay bekleyen formlari
      for (const o of bekleyenler) {
        if (o.id === l.id || o.test !== l.test) continue;
        for (const x of o.kalemler) {
          const e = urunEslesme(k.urun, x.urun);
          if (e) n.digerleri.push({ departman: o.departman, liste_no: o.liste_no, kalem: x, benzer: e === "benzer" });
        }
      }
      // Son 30 gunde AYNI departmana onaylananlar
      for (const o of yakin) {
        if (o.departman_id !== l.departman_id) continue;
        for (const x of o.kalemler) {
          if (x.karar !== "onaylandi") continue;
          const e = urunEslesme(k.urun, x.urun);
          if (e) n.son30.push({ liste_no: o.liste_no, tarih: o.karar_zamani as string, kalem: x, benzer: e === "benzer" });
        }
      }
      if (n.formda || n.digerleri.length || n.son30.length) sonuc.set(k.id, n);
    }
  }
  return sonuc;
}

const LISTE_KOLONLARI = "id, liste_no, durum, departman_id, toplu_id, on_onay_email, onaya_sunma_zamani, gonderen_ad, gonderim_zamani, karar_veren_email, karar_zamani, karar_notu, gonderim_maili, gonderim_maili_hata, sonuc_maili, sonuc_maili_hata, cek_durumu, cek_tamamlanma, cek_token, test, satin_alma_kalemleri(id, kategori, urun, miktar, birim, aciliyet, aciklama, talep_eden, karar, red_nedeni, olusturma, alindi, alinma_zamani, alan_ad, tedarikci, onay_miktar, onay_notu, iptal_zamani, iptal_eden, iptal_nedeni)";

const kartStil = { backgroundColor: CARD_BG, borderColor: CARD_BORDER } as React.CSSProperties;
const girdiSinifi = "w-full px-3 py-2 border rounded-lg text-sm text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/40";
const girdiStil = { borderColor: CARD_BORDER, backgroundColor: CARD_BG } as React.CSSProperties;
// 13.11.2026: adres repoda yazmaz (herkese acik); gercek adres sunucuda SATIN_ALMA_TEST_ALICISI secret'inda.
const TEST_ALICISI = "test";
/** Hizli red nedenleri (tek tik; istenirse elle yazilir). */
const RED_NEDENLERI = ["Stokta var", "Bütçe dışı", "Gerekli değil", "Ertelendi"];
/** 28.11.2026: birlesik satirda toplam azaltilinca payi 0'a dusen departmanin red nedeni */
const KUCULTME_NEDENI = "Toplu onayda miktar azaltıldı";

function TestRozeti() {
  return <span className="ml-2 align-middle text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-400 tracking-wide" title={`Test departmanı: e-postalar yalnızca ${TEST_ALICISI} adresine gider`}>TEST</span>;
}

function SatinAlmaIcerik() {
  const { companyId, loading: authLoading, yetkiler, user } = useAuth();
  const { showToast } = useToast();
  const params = useSearchParams();
  const hedefListe = params?.get("liste") || null;
  const hedefToplu = params?.get("toplu") || null;

  // Faz 1 adim 4 (04.12.2026): ekran bellegi - geri donuste son veri aninda, okuma arkada tazeler (lib/bellek.ts)
  const bA = (parca: string) => bellekAnahtari(user?.id, companyId, `satin-alma:${parca}`);
  const [departmanlar, setDepartmanlar] = useBellekDurumu<Departman[]>(bA("departmanlar"), []);
  const [listeler, setListeler, listelerBellekte] = useBellekDurumu<Liste[]>(bA("listeler"), []);
  const [toplular, setToplular] = useBellekDurumu<TopluSatiri[]>(bA("toplular"), []);
  // 29.11.2026: tedarikci urun kodlari (ad_norm -> kod/ad/fiyat); okunamazsa bos
  const [kodlar, setKodlar] = useBellekDurumu<Map<string, TedarikciUrunu>>(bA("kodlar"), () => new Map());
  const [yukleniyor, setYukleniyor] = useState(!listelerBellekte);
  const [yenileniyor, setYenileniyor] = useState(false);
  const [hata, setHata] = useState<string | null>(null);
  const [sekme, setSekme] = useState<Sekme>("bekleyen");
  const hedefIslendi = useRef(false);

  const yetkili = !!yetkiler.sayfa_yetkileri.satin_alma;

  const getir = useCallback(async (sessiz = false) => {
    if (!companyId) return;
    if (sessiz) setYenileniyor(true);
    const [dRes, lRes, tRes, kRes] = await Promise.all([
      supabase.from("satin_alma_departmanlari").select("id, ad, token, aktif, test, sira, haftalik_gun, hatirlatma_eposta").eq("company_id", companyId).order("sira").order("ad"),
      supabase.from("satin_alma_listeleri").select(LISTE_KOLONLARI).eq("company_id", companyId)
        .order("gonderim_zamani", { ascending: false, nullsFirst: true }).limit(300),
      topluListeleriOku(companyId),
      tedarikciKodlariOku(companyId),
    ]);
    setKodlar(tedarikciUrunHaritasi(kRes));
    if (dRes.error || lRes.error || tRes.hata) {
      setHata(`Veriler okunamadı: ${(dRes.error || lRes.error)?.message || tRes.hata}`);
    } else {
      setToplular(tRes.veri);
      const dep = (dRes.data || []) as Departman[];
      const adlar = new Map(dep.map((d) => [d.id, d.ad]));
      const testler = new Set(dep.filter((d) => d.test).map((d) => d.id));
      setDepartmanlar(dep);
      setListeler(((lRes.data || []) as unknown as ListeSatiri[]).map(({ satin_alma_kalemleri, ...l }) => ({
        ...l,
        departman: adlar.get(l.departman_id) || "-",
        // Gonderilmis formda FORMUN test bayragi (gonderim aninda yazilir); taslakta departmaninki
        test: l.durum === "taslak" ? testler.has(l.departman_id) : l.test === true,
        sirket: null,
        kalemler: [...(satin_alma_kalemleri || [])].sort((a, b) => a.olusturma.localeCompare(b.olusturma) || a.id.localeCompare(b.id)),
      })));
      setHata(null);
    }
    setYukleniyor(false);
    setYenileniyor(false);
  }, [companyId, setKodlar, setToplular, setDepartmanlar, setListeler]);

  useEffect(() => { if (!authLoading && yetkili) getir(); }, [authLoading, yetkili, getir]);

  const bekleyenler = useMemo(() => listeler.filter((l) => l.durum === "bekliyor").sort((a, b) => (a.gonderim_zamani || "").localeCompare(b.gonderim_zamani || "")), [listeler]);
  const onOnaylar = useMemo(() => listeler.filter((l) => l.durum === "on_onay").sort((a, b) => (a.gonderim_zamani || "").localeCompare(b.gonderim_zamani || "")), [listeler]);
  const ayrik = useMemo(() => bekleyenleriAyir(bekleyenler), [bekleyenler]);
  const topluBilgi = useMemo(() => new Map(toplular.map((t) => [t.id, t])), [toplular]);
  const sonuclananlar = useMemo(() => listeler.filter((l) => l.durum === "sonuclandi"), [listeler]);
  const taslaklar = useMemo(() => new Map(listeler.filter((l) => l.durum === "taslak").map((l) => [l.departman_id, l])), [listeler]);
  const kalemNotlari = useMemo(() => kalemNotlariHesapla(bekleyenler, sonuclananlar), [bekleyenler, sonuclananlar]);
  // 28.11.2026: urun en son ne zaman / ne kadar / hangi departmana onaylandi (tum departmanlar)
  const sonSiparisler = useMemo(() => sonSiparisHaritasi(sonuclananlar), [sonuclananlar]);
  // 01.12.2026 sepet mutabakati: onaylanmis ama henuz alinmamis kalemler (tedarikci sepetinde olabilir)
  const alinmamislar = useMemo<OnayliKalem[]>(() => sonuclananlar
    .flatMap((l) => l.kalemler.filter(teslimBekliyor).map((k) => ({ k, l })))
    .sort((a, b) => (b.l.karar_zamani || "").localeCompare(a.l.karar_zamani || "")), [sonuclananlar]);

  // Mail'deki "Listeyi incele" baglantisi: ?liste=<id> / ?toplu=<id> -> ilgili sekme + kaydir.
  // 21.11.2026: baglanti yoksa yonetici (Volkan Bey) on onayda form varsa "Ön onay" sekmesiyle acar.
  useEffect(() => {
    if (hedefIslendi.current || yukleniyor) return;
    if (hedefToplu) {
      const varMi = listeler.some((x) => x.toplu_id === hedefToplu);
      if (!varMi) return;
      hedefIslendi.current = true;
      const bekliyor = listeler.some((x) => x.toplu_id === hedefToplu && x.durum === "bekliyor");
      setSekme(bekliyor ? "bekleyen" : "cek");
      if (bekliyor) setTimeout(() => document.getElementById(`liste-${hedefToplu}`)?.scrollIntoView({ behavior: "smooth", block: "start" }), 150);
      return;
    }
    if (!hedefListe) {
      hedefIslendi.current = true;
      if (onOnaylar.length > 0 && yoneticiMi(user?.email)) setSekme("on_onay");
      return;
    }
    const l = listeler.find((x) => x.id === hedefListe);
    if (!l) return;
    hedefIslendi.current = true;
    // Toplu listeyle sunulan form: toplu kartina kaydir
    const kart = l.durum === "bekliyor" && l.toplu_id ? l.toplu_id : l.id;
    setSekme(l.durum === "sonuclandi" ? "cek" : l.durum === "on_onay" ? "on_onay" : "bekleyen");
    setTimeout(() => document.getElementById(`liste-${kart}`)?.scrollIntoView({ behavior: "smooth", block: "start" }), 150);
  }, [hedefListe, hedefToplu, listeler, onOnaylar.length, user?.email, yukleniyor]);

  const fisSayisi = useMemo(() => sonuclananlar.filter((l) => listeOzeti(l).onay > 0).length, [sonuclananlar]);
  const teslimBekleyen = useMemo(() => sonuclananlar.filter((l) => teslimDurumu(l) === "bekliyor").length, [sonuclananlar]);

  // 01.12.2026: karar verilmeden once tedarikci indirimini gir / duzelt (mail gondermez)
  const topluIndirimKaydet = async (topluId: string, indirimler: Indirimler): Promise<boolean> => {
    const r = await satinAlmaCagir<{ toplu_no: string }>({ islem: "toplu_indirim", toplu_id: topluId, indirimler }, true);
    if (!r.ok) { showToast(r.hata, "error"); return false; }
    showToast(`${r.veri.toplu_no} indirimi kaydedildi.`, "success");
    getir(true);
    return true;
  };
  const topluMailTekrar = async (topluId: string) => {
    const r = await satinAlmaCagir<{ mail: string; alicilar: string[] }>({ islem: "toplu_mail_tekrar", toplu_id: topluId }, true);
    if (!r.ok) showToast(r.hata, "error");
    else if (r.veri.mail === "gonderildi") showToast(`E-posta gönderildi: ${r.veri.alicilar.join(", ")}`, "success");
    else showToast("E-posta yine gönderilemedi. Biraz sonra tekrar deneyin.", "error");
    getir(true);
  };

  const mailTekrar = async (l: Liste, tur: "gonderim" | "sonuc") => {
    const r = await satinAlmaCagir<{ mail: string; alicilar: string[] }>({ islem: "mail_tekrar", liste_id: l.id, tur }, true);
    if (!r.ok) showToast(r.hata, "error");
    else if (r.veri.mail === "gonderildi") showToast(`E-posta gönderildi: ${r.veri.alicilar.join(", ")}`, "success");
    else showToast("E-posta yine gönderilemedi. Biraz sonra tekrar deneyin.", "error");
    getir(true);
  };

  if (authLoading || (yetkili && yukleniyor)) {
    return <SayfaYukleniyor className="flex justify-center py-24" boyut={26} />;
  }

  return (
    <div className="max-w-6xl">
      <SayfaBasligi
        ikon={<ShoppingCart size={20} />}
        baslik="Satın Alma"
        aciklama="Departmanların satın alma talepleri önce ön onayda birikir; cumartesi tüm departmanların formları tek toplu listeyle (acilse hemen) Burak Bey'in onayına sunulur. Onaylananlardan oluşan satın alma fişi execution@unex.com.tr adresine gider."
        sag={
          <button onClick={() => getir(true)} disabled={yenileniyor}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border text-sm hover:bg-white/5 disabled:opacity-60" style={{ borderColor: CARD_BORDER, color: TEXT_MUTED }}>
            <RefreshCw size={14} className={yenileniyor ? "animate-spin" : ""} /> Yenile
          </button>
        }
      />

      {hata && <p className="mb-4 text-sm text-red-400 flex items-center gap-1.5" role="alert"><AlertTriangle size={14} /> {hata}</p>}

      <div className="flex flex-wrap gap-1 p-1 rounded-xl border mb-5 w-fit max-w-full" style={kartStil} role="tablist">
        {([
          ["on_onay", `Ön onay (${onOnaylar.length})`],
          ["bekleyen", `Onay bekleyen (${ayrik.toplular.length + ayrik.tekler.length})`],
          ["cek", `Onaylı fişler${fisSayisi ? ` (${fisSayisi}${teslimBekleyen ? ` · ${teslimBekleyen} teslim bekliyor` : ""})` : ""}`],
          ["gecmis", "Departman geçmişi"],
          ["departmanlar", "Departmanlar ve bağlantılar"],
        ] as [Sekme, string][]).map(([k, etiket]) => (
          <button key={k} role="tab" aria-selected={sekme === k} onClick={() => setSekme(k)}
            className="px-3.5 py-1.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap"
            style={sekme === k ? { backgroundColor: "rgba(16,185,129,0.16)", color: "#fff" } : { color: TEXT_MUTED }}>
            {etiket}
          </button>
        ))}
      </div>

      {sekme === "on_onay" && <OnOnayPaneli listeler={onOnaylar} sonSiparisler={sonSiparisler} kodlar={kodlar} alinmamislar={alinmamislar} onDegisti={(mesaj, tur, sekmeye) => { showToast(mesaj, tur); if (sekmeye) setSekme(sekmeye); getir(true); }} />}

      {sekme === "bekleyen" && (
        bekleyenler.length === 0
          ? <EmptyState icon={<Inbox size={40} />} title="Onay bekleyen liste yok" description="Ön onaydan sunulan formlar (cumartesi toplu liste ya da acil form) burada görünür ve e-posta gelir." />
          : <div className="space-y-5">
              {ayrik.toplular.map((t) => {
                const bilgi = topluBilgi.get(t.id);
                const { liste, kalemFormu } = topluSanalListe(t.id, bilgi?.toplu_no || "Toplu liste", t.listeler);
                const kalemOnceki = new Map<string, Liste[]>();
                const formOnceki = new Map(t.listeler.map((l) => [l.id, oncekiListeler(l, listeler)]));
                kalemFormu.forEach((l, kalemId) => kalemOnceki.set(kalemId, formOnceki.get(l.id) || []));
                return (
                  <KararKarti key={t.id} liste={{ ...liste, gonderim_maili: bilgi?.onay_maili ?? null, gonderim_maili_hata: bilgi?.onay_maili_hata ?? null, gonderen_ad: bilgi?.olusturan_email || liste.gonderen_ad, gonderim_zamani: bilgi?.olusturma || liste.gonderim_zamani }}
                    vurgulu={t.id === hedefToplu || t.listeler.some((l) => l.id === hedefListe)} onMailTekrar={mailTekrar} notlar={kalemNotlari} onceki={[]}
                    toplu={{ listeler: t.listeler, kalemFormu, kalemOnceki, onMailTekrar: () => topluMailTekrar(t.id), indirimler: bilgi?.indirimler || {}, onIndirimKaydet: (ind) => topluIndirimKaydet(t.id, ind), sepet: bilgi?.sepet || {}, sunumNotu: bilgi?.sunum_notu ?? null }} sonSiparisler={sonSiparisler} kodlar={kodlar}
                    onKaydedildi={(mesaj, tur) => { showToast(mesaj, tur); getir(true); }} />
                );
              })}
              {ayrik.tekler.map((l) => (
                <KararKarti key={l.id} liste={l} vurgulu={l.id === hedefListe} onMailTekrar={mailTekrar} notlar={kalemNotlari} onceki={oncekiListeler(l, listeler)} sonSiparisler={sonSiparisler} kodlar={kodlar}
                  onKaydedildi={(mesaj, tur) => { showToast(mesaj, tur); getir(true); }} />
              ))}
            </div>
      )}

      {sekme === "cek" && <TedarikciListeleriPaneli listeler={sonuclananlar} toplular={toplular} kodlar={kodlar} />}
      {sekme === "cek" && <CekListeleri listeler={sonuclananlar} departmanlar={departmanlar} hedef={hedefListe} onMailTekrar={mailTekrar} onDegisti={() => getir(true)} />}

      {sekme === "gecmis" && <DepartmanGecmisi listeler={sonuclananlar} departmanlar={departmanlar} />}

      {sekme === "departmanlar" && <Departmanlar departmanlar={departmanlar} taslaklar={taslaklar} listeler={listeler} onDegisti={() => getir(true)} />}
    </div>
  );
}

// ---------------------------------------------------------------------------
// 21.11.2026 ON ONAY (Volkan Bey): formlar hafta boyunca birikir; cumartesi toplu liste,
// acilse tek form hemen Burak Bey'e. Kalem karari burada VERILMEZ (Burak Bey verir).
// ---------------------------------------------------------------------------
/** 01.12.2026 sepet mutabakati: onaylanmis, henuz alinmamis kalem (+ formu) */
type OnayliKalem = { k: SaKalem; l: Liste };
/** On onayda sepet eki girdisi (metin halinde; gecerliligi ekranda ve veritabaninda kontrol edilir) */
type SepetEkGirdisi = { anahtar: string; kalem_id: string; kod: string; miktar: string };

function OnOnayPaneli({ listeler, sonSiparisler, kodlar, alinmamislar, onDegisti }: {
  listeler: Liste[];
  sonSiparisler: Map<string, SonSiparis>;
  kodlar: Map<string, TedarikciUrunu>;
  alinmamislar: OnayliKalem[];
  onDegisti: (mesaj: string, tur: "success" | "error", sekmeye?: Sekme) => void;
}) {
  // Varsayilan secimden FARKLI isaretlenenler (yeni gelen form varsayilanla secili gelir)
  const [degisen, setDegisen] = useState<Set<string>>(() => new Set());
  const [acik, setAcik] = useState<Set<string>>(() => new Set());
  const [onizleme, setOnizleme] = useState(false);
  const [onay, setOnay] = useState<{ tur: "toplu" } | { tur: "acil"; liste: Liste } | null>(null);
  const [calisiyor, setCalisiyor] = useState(false);
  const varsayilan = useMemo(() => varsayilanDahil(listeler), [listeler]);
  const dahil = (l: Liste) => (degisen.has(l.id) ? !varsayilan(l) : varsayilan(l));
  const secilenler = listeler.filter(dahil);
  const karisik = new Set(secilenler.map((l) => l.test === true)).size > 1;
  const kalemler = secilenler.flatMap((l) => l.kalemler.map((k) => ({ ...k, departman: l.departman })));
  const departmanSayisi = new Set(secilenler.map((l) => l.departman)).size;
  const acilSayisi = kalemler.filter((k) => k.aciliyet === "acil").length;
  const gruplar = useMemo(() => tedarikciGruplari(kalemler), [kalemler]);
  // 28.11.2026: onizleme Burak Bey'in gorecegi gibi BIRLESIK (ayni urun tek satir + departman paylari)
  const satirSayisi = useMemo(() => gruplar.reduce((a, g) => a + birlesikSatirlar(g.kalemler.map((k) => ({ k, departman: k.departman }))).length, 0), [gruplar]);
  const cumartesi = satinAlmaGunuMu();
  const testSecili = secilenler.some((l) => l.test);
  // 01.12.2026 tutar ozeti + tedarikci indirimi (genel toplam / indirim / indirimli toplam)
  const [indirimMetni, setIndirimMetni] = useState<Record<string, string>>({});
  const tutarSatirlari = useMemo(() => gruplar.filter((g) => g.tedarikci)
    .map((g) => ({ tedarikci: g.tedarikci as string, t: tahminiToplam(grupTutarGirdisi(g.kalemler), kodlar) })), [gruplar, kodlar]);
  const indirimDurumu = useMemo(() => indirimleriTopla(Object.fromEntries(tutarSatirlari.map((x) => [x.tedarikci, indirimMetni[x.tedarikci] ?? ""]))), [tutarSatirlari, indirimMetni]);
  // 01.12.2026 SEPET MUTABAKATI (kullanici: "Burak Bey onay ekraninda onlarin zaten onceden onaylandigini
  // gorebilmeli"): tedarikci sepetindeki onceden onayli kalemler + tedarikcinin teklif tutari + Burak Bey'e not
  const [ekGirdi, setEkGirdi] = useState<Record<string, SepetEkGirdisi[]>>({});
  const [teklifMetni, setTeklifMetni] = useState<Record<string, string>>({});
  const [sunumNotu, setSunumNotu] = useState("");
  const urunler = useMemo(() => Array.from(kodlar.values()), [kodlar]);
  const adaylar = useMemo(() => alinmamislar.filter((x) => (x.l.test === true) === testSecili), [alinmamislar, testSecili]);
  const sepetDurumu = tutarSatirlari.map((x) => {
    const girdiler = ekGirdi[x.tedarikci] || [];
    const ekler: SepetEki[] = [];
    let eksik = 0;
    for (const g of girdiler) {
      const a = adaylar.find((y) => y.k.id === g.kalem_id);
      const m = miktarOku(g.miktar);
      if (!a || !g.kod || m === null) { eksik += 1; continue; }
      ekler.push({ kalem_id: a.k.id, tedarikci_kodu: g.kod, miktar: m, urun: a.k.urun, kalem_miktar: onayliMiktar(a.k), kalem_birim: a.k.birim, liste_no: a.l.liste_no, departman: a.l.departman });
    }
    const teklif = indirimMetniOku(teklifMetni[x.tedarikci] ?? "");
    return { tedarikci: x.tedarikci, girdiler, ekler, satirlar: sepetEkSatirlari(ekler, urunler, x.tedarikci), eksik, teklif };
  });
  const sepetBilgi = (t: string) => sepetDurumu.find((x) => x.tedarikci === t);
  const ozetler = tutarSatirlari.map((x) => {
    const sd = sepetBilgi(x.tedarikci);
    const o = tutarOzeti(x.t, indirimBul(indirimDurumu.indirimler, x.tedarikci), sd?.satirlar.length ? sepetEkToplami(sd.satirlar) : null);
    return { tedarikci: x.tedarikci, o, teklif: teklifKarsilastir(o.net, sd?.teklif || null) };
  });
  const genelOzet = tutarlariTopla(ozetler.map((x) => x.o));
  const indirimFazla = ozetler.filter((x) => x.o.indirim > x.o.brut).map((x) => x.tedarikci);
  const sepetEksik = sepetDurumu.filter((x) => x.eksik > 0).map((x) => x.tedarikci);
  const teklifHatali = sepetDurumu.filter((x) => x.teklif === null).map((x) => x.tedarikci);
  const notUzun = sunumNotu.trim().length > 1000;
  const indirimEngeli = indirimDurumu.hatali.length > 0 || indirimFazla.length > 0 || sepetEksik.length > 0 || teklifHatali.length > 0 || notUzun;
  const teklifFarklari = ozetler.filter((x) => x.teklif && !x.teklif.tutuyor);
  const sepetGovdesi = () => Object.fromEntries(sepetDurumu
    .filter((x) => x.ekler.length || (x.teklif ?? 0) > 0)
    .map((x) => [x.tedarikci, { teklif: x.teklif || null, ekler: x.ekler.map((e) => ({ kalem_id: e.kalem_id, tedarikci_kodu: e.tedarikci_kodu, miktar: Number(e.miktar) })) }]));
  const ekGuncelle = (tedarikci: string, yeni: SepetEkGirdisi[]) => setEkGirdi((x) => ({ ...x, [tedarikci]: yeni }));
  const kullanilanKalemler = new Set(Object.values(ekGirdi).flat().map((g) => g.kalem_id).filter(Boolean));

  const degistir = (id: string) => setDegisen((s) => { const y = new Set(s); if (y.has(id)) y.delete(id); else y.add(id); return y; });
  const ac = (id: string) => setAcik((s) => { const y = new Set(s); if (y.has(id)) y.delete(id); else y.add(id); return y; });

  const gonder = async () => {
    if (!onay) return;
    setCalisiyor(true);
    if (onay.tur === "toplu") {
      const r = await satinAlmaCagir<{ toplu_no: string; form: number; mail: string; alicilar: string[] }>({ islem: "toplu_sun", liste_ids: secilenler.map((l) => l.id), indirimler: indirimDurumu.indirimler, sepet: sepetGovdesi(), not: sunumNotu.trim() || undefined }, true);
      setCalisiyor(false);
      setOnay(null);
      if (!r.ok) { onDegisti(r.hata, "error"); return; }
      setDegisen(new Set());
      setIndirimMetni({});
      setEkGirdi({});
      setTeklifMetni({});
      setSunumNotu("");
      onDegisti(r.veri.mail === "gonderildi"
        ? `${r.veri.toplu_no} toplu listesi (${r.veri.form} form) Burak Bey'in onayına sunuldu; e-posta ${r.veri.alicilar.join(", ")} adresine gitti.`
        : `${r.veri.toplu_no} onaya sunuldu ancak e-posta gönderilemedi. "Onay bekleyen"den tekrar gönderebilirsiniz.`,
      r.veri.mail === "gonderildi" ? "success" : "error", "bekleyen");
      return;
    }
    const l = onay.liste;
    const r = await satinAlmaCagir<{ liste_no: string; mail: string; alicilar: string[] }>({ islem: "onaya_sun", liste_id: l.id }, true);
    setCalisiyor(false);
    setOnay(null);
    if (!r.ok) { onDegisti(r.hata, "error"); return; }
    onDegisti(r.veri.mail === "gonderildi"
      ? `${l.liste_no} acil olarak Burak Bey'in onayına sunuldu; e-posta ${r.veri.alicilar.join(", ")} adresine gitti.`
      : `${l.liste_no} onaya sunuldu ancak e-posta gönderilemedi. "Onay bekleyen"den tekrar gönderebilirsiniz.`,
    r.veri.mail === "gonderildi" ? "success" : "error");
  };

  if (listeler.length === 0) {
    return <EmptyState icon={<Inbox size={40} />} title="Ön onayda form yok" description="Departmanlar talep formunu gönderdiğinde burada birikir ve size e-posta gelir. Cumartesi biriken formları tek toplu liste olarak Burak Bey'in onayına sunarsınız." />;
  }

  return (
    <div className="space-y-5">
      <section className="rounded-xl border overflow-hidden" style={{ ...kartStil, ...(cumartesi ? { borderColor: ACCENT } : {}) }} data-testid="toplu-panel">
        <header className="px-4 sm:px-5 py-3.5 border-b flex flex-wrap items-center gap-x-4 gap-y-2" style={{ borderColor: CARD_BORDER, backgroundColor: ROW_HEADER_BG }}>
          <CalendarDays size={18} className="shrink-0" style={{ color: cumartesi ? "#34D399" : TEXT_MUTED }} />
          <div className="min-w-0 flex-1">
            <p className="text-base font-bold text-white">Haftalık toplu alışveriş listesi {cumartesi && <span className="ml-1.5 align-middle text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-400 tracking-wide">BUGÜN SATIN ALMA GÜNÜ</span>}</p>
            <p className="text-xs mt-0.5" style={{ color: TEXT_MUTED }}>
              Satın alma günü cumartesi. Seçili <b className="text-white">{secilenler.length} form</b> · {departmanSayisi} departman · <b className="text-white">{kalemler.length} kalem</b>{satirSayisi < kalemler.length ? <> → <b className="text-white">{satirSayisi} satır</b> (aynı ürünler birleşik)</> : ""}{gruplar.some((g) => g.tedarikci) ? ` · ${gruplar.length} tedarikçi` : ""}
              {acilSayisi > 0 && <span className="ml-1.5 text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-red-500/15 text-red-400">{acilSayisi} ACİL</span>}
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            <button onClick={() => setOnizleme((x) => !x)} disabled={!secilenler.length} aria-expanded={onizleme}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium border hover:bg-white/5 disabled:opacity-40" style={{ borderColor: CARD_BORDER, color: TEXT_MUTED }}>
              <ChevronDown size={12} className={`transition-transform ${onizleme ? "" : "-rotate-90"}`} /> Toplu listeyi önizle
            </button>
            <button onClick={() => setOnay({ tur: "toplu" })} disabled={!secilenler.length || karisik || calisiyor || indirimEngeli} data-testid="toplu-sun"
              title={karisik ? "Test departmanının formları gerçek formlarla aynı listeye eklenemez" : indirimEngeli ? "Tutar özetindeki hatayı düzeltin (indirim, sepet kalemi, teklif ya da not)" : undefined}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-sm font-semibold text-white disabled:opacity-40 disabled:cursor-not-allowed hover:brightness-110" style={{ backgroundColor: ACCENT }}>
              {calisiyor && onay?.tur === "toplu" ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />} Toplu listeyi oluştur ve Burak Bey&apos;e sun
            </button>
          </div>
        </header>
        <p className="px-4 sm:px-5 py-2 text-xs border-b" style={{ borderColor: CARD_BORDER, color: TEXT_MUTED }}>
          Hafta boyunca gelen formlar burada birikir. Toplu liste, seçili formların hepsini tek listede Burak Bey&apos;in onayına sunar; Burak Bey tüm kalemlere tek ekranda karar verir. Acil bir form için kartındaki <b className="text-white font-semibold">Acil: hemen onaya sun</b> düğmesini kullanın.
          {karisik && <span className="block mt-1 text-amber-400">Test departmanı formu seçili: test ve gerçek formlar aynı toplu listeye eklenemez.</span>}
        </p>
        {secilenler.length > 0 && ozetler.length > 0 && (
          <div className="px-4 sm:px-5 py-3 border-b" style={{ borderColor: CARD_BORDER }} data-testid="tutar-ozeti">
            <p className="text-[11px] mb-1.5" style={{ color: TEXT_MUTED }}>
              <b className="text-white font-semibold uppercase tracking-wide text-[10.5px]">Tutar özeti</b> · site liste fiyatı, KDV dahil. Tedarikçiden indirim aldıysanız tutarını yazın. Tedarikçinin sepetinde bu listede olmayan, <b className="text-white font-semibold">önceden onaylanmış</b> kalem varsa <b className="text-white font-semibold">Önceden onaylı kalem ekle</b> ile ekleyin (Burak Bey bunları &quot;önceden onaylı&quot; görür, yeniden karar vermez). Tedarikçinin teklif tutarını yazarsanız sistem tutup tutmadığını gösterir.
            </p>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[680px] text-sm">
                <thead>
                  <tr className="text-[10px] uppercase tracking-wide" style={{ color: TEXT_MUTED }}>
                    <th className="text-left font-semibold py-1">Tedarikçi</th><th className="text-right font-semibold">Genel toplam</th><th className="text-right font-semibold">İndirim (TL)</th><th className="text-right font-semibold">İndirimli toplam</th><th className="text-right font-semibold">Tedarikçi teklifi (TL)</th>
                  </tr>
                </thead>
                <tbody>
                  {ozetler.map(({ tedarikci, o, teklif }) => {
                    const hatali = indirimDurumu.hatali.includes(tedarikci) || indirimFazla.includes(tedarikci);
                    const sd = sepetBilgi(tedarikci);
                    return (
                      <React.Fragment key={tedarikci}>
                        <tr className="border-t" style={{ borderColor: CARD_BORDER }} data-testid="tutar-satiri">
                          <td className="py-1.5 pr-3 text-white font-semibold">{tedarikci}{o.eksik > 0 && <span className="block text-[11px] font-normal" style={{ color: TEXT_MUTED }}>{o.eksik} satır fiyatsız, toplama dahil değil</span>}</td>
                          <td className="py-1.5 text-right tabular-nums text-white whitespace-nowrap">
                            {o.hesaplanan ? tlYaz(o.brut) : "—"}
                            {o.ek > 0 && <span className="block text-[10.5px] font-normal" style={{ color: TEXT_MUTED }}>liste {tlYaz(Math.round((o.brut - o.ek) * 100) / 100)} + önceden onaylı <span className="text-emerald-400">{tlYaz(o.ek)}</span></span>}
                          </td>
                          <td className="py-1.5 pl-3 text-right">
                            <input value={indirimMetni[tedarikci] ?? ""} onChange={(e) => setIndirimMetni((x) => ({ ...x, [tedarikci]: e.target.value }))}
                              disabled={!o.hesaplanan || calisiyor} inputMode="decimal" maxLength={14} placeholder="0,00" aria-label={`${tedarikci} indirimi (TL)`} data-testid="indirim-girdi"
                              className="w-28 px-2 py-1 border rounded-md text-xs text-right tabular-nums text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/30 disabled:opacity-40"
                              style={{ ...girdiStil, ...(hatali ? { borderColor: "rgba(239,68,68,0.6)" } : {}) }} />
                          </td>
                          <td className="py-1.5 pl-3 text-right tabular-nums font-bold text-white whitespace-nowrap" data-testid="indirimli-toplam">{o.hesaplanan ? tlYaz(o.net) : "—"}</td>
                          <td className="py-1.5 pl-3 text-right">
                            <input value={teklifMetni[tedarikci] ?? ""} onChange={(e) => setTeklifMetni((x) => ({ ...x, [tedarikci]: e.target.value }))}
                              disabled={!o.hesaplanan || calisiyor} inputMode="decimal" maxLength={14} placeholder="ops." aria-label={`${tedarikci} teklif tutarı (TL)`} data-testid="teklif-girdi"
                              title="Tedarikçinin verdiği (indirimli) sepet tutarı"
                              className="w-28 px-2 py-1 border rounded-md text-xs text-right tabular-nums text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/30 disabled:opacity-40"
                              style={{ ...girdiStil, ...(sd?.teklif === null ? { borderColor: "rgba(239,68,68,0.6)" } : {}) }} />
                            {teklif && <span className="block mt-1"><TeklifRozeti k={teklif} /></span>}
                          </td>
                        </tr>
                        <tr style={{ borderColor: CARD_BORDER }}>
                          <td colSpan={5} className="pb-2">
                            <SepetEkDuzenleyici tedarikci={tedarikci} girdiler={sd?.girdiler || []} satirlar={sd?.satirlar || []} adaylar={adaylar} kodlar={kodlar} urunler={urunler}
                              kullanilan={kullanilanKalemler} kilitli={calisiyor} onDegis={(y) => ekGuncelle(tedarikci, y)} />
                          </td>
                        </tr>
                      </React.Fragment>
                    );
                  })}
                  {ozetler.length > 1 && genelOzet.hesaplanan > 0 && (
                    <tr className="border-t" style={{ borderColor: CARD_BORDER }}>
                      <td className="py-1.5 pr-3 font-semibold" style={{ color: TEXT_MUTED }}>Tüm liste</td>
                      <td className="py-1.5 text-right tabular-nums text-white whitespace-nowrap">{tlYaz(genelOzet.brut)}</td>
                      <td className="py-1.5 pl-3 text-right tabular-nums text-emerald-400 whitespace-nowrap">{genelOzet.indirim > 0 ? `−${tlYaz(genelOzet.indirim)}` : "—"}</td>
                      <td className="py-1.5 pl-3 text-right tabular-nums font-bold text-white whitespace-nowrap">{tlYaz(genelOzet.net)}</td>
                      <td />
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            {indirimDurumu.hatali.length > 0 && <p className="mt-1 text-[11px] text-red-400" role="alert">İndirimi TL olarak yazın (ör. 500 ya da 1.250,50): {indirimDurumu.hatali.join(", ")}.</p>}
            {indirimFazla.length > 0 && <p className="mt-1 text-[11px] text-red-400" role="alert">İndirim genel toplamdan büyük olamaz: {indirimFazla.join(", ")}.</p>}
            {teklifHatali.length > 0 && <p className="mt-1 text-[11px] text-red-400" role="alert">Teklif tutarını TL olarak yazın (ör. 4.133,70): {teklifHatali.join(", ")}.</p>}
            {sepetEksik.length > 0 && <p className="mt-1 text-[11px] text-red-400" role="alert">Önceden onaylı sepet kaleminde kalem, ürün kodu ya da miktar eksik: {sepetEksik.join(", ")}. Tamamlayın ya da satırı kaldırın.</p>}
            {teklifFarklari.length > 0 && <p className="mt-1 text-[11px] text-amber-400">Teklifle fark var: {teklifFarklari.map((x) => x.tedarikci).join(", ")}. Sepette olup burada olmayan bir kalem ya da fiyat farkı olabilir; Burak Bey farkı da görür.</p>}
            <div className="mt-3">
              <label htmlFor="sunum-notu" className="block text-xs font-medium mb-1" style={{ color: TEXT_MUTED }}>Burak Bey&apos;e not (isteğe bağlı · e-postada ve onay ekranında görünür)</label>
              <textarea id="sunum-notu" value={sunumNotu} onChange={(e) => setSunumNotu(e.target.value)} rows={2} maxLength={1000} disabled={calisiyor} data-testid="sunum-notu-girdi"
                placeholder="Ör. Piller Avansas sepetinde indirime girmediği için ayrı sipariş edilecek."
                className={girdiSinifi} style={{ ...girdiStil, ...(notUzun ? { borderColor: "rgba(239,68,68,0.6)" } : {}) }} />
            </div>
          </div>
        )}
        {onizleme && secilenler.length > 0 && (
          <div data-testid="toplu-onizleme">
            <p className="px-4 sm:px-5 py-2 border-b text-[11px]" style={{ borderColor: CARD_BORDER, color: TEXT_MUTED }}>
              Burak Bey listeyi bu şekilde görür: aynı ürün tek satırda, yanında departman payları. Tedarikçiye gidecek Unex logolu sipariş listesini her tedarikçinin satırından önizleyebilirsiniz (karar öncesi miktarlarla, ÖNİZLEME filigranlı).
            </p>
            {gruplar.map((g) => {
              const birlesik = birlesikSatirlar(g.kalemler.map((k) => ({ k, departman: k.departman })));
              const sd = g.tedarikci ? sepetBilgi(g.tedarikci) : undefined;
              return (
                <div key={g.tedarikci ?? "-"}>
                  <div className="px-4 sm:px-5 py-2 border-b flex flex-wrap items-center gap-x-3 gap-y-1" style={{ borderColor: CARD_BORDER, backgroundColor: "rgba(255,255,255,0.03)" }}>
                    <p className="text-sm font-bold text-white">
                      {g.tedarikci ?? "Tedarikçi belirtilmemiş"} <span className="text-xs font-normal" style={{ color: TEXT_MUTED }}>· {g.kalemler.length} kalem{birlesik.length < g.kalemler.length ? ` → ${birlesik.length} satır` : ""}</span>
                    </p>
                    <TahminiToplamEtiketi satirlar={birlesik.map((b) => ({ urun: b.k.urun, miktar: b.toplam, birim: b.k.birim, tedarikci: b.k.tedarikci }))} kodlar={kodlar} indirim={indirimBul(indirimDurumu.indirimler, g.tedarikci)} ekler={sd?.satirlar} teklif={sd?.teklif || null} />
                    {g.tedarikci && <TedarikciPdfDugmesi kalemler={g.kalemler} tedarikci={g.tedarikci} belgeNo="Ön onay" onizleme kodlar={kodlar} indirim={indirimBul(indirimDurumu.indirimler, g.tedarikci)} ekler={sd?.satirlar} />}
                  </div>
                  <ul className="divide-y border-b" style={{ borderColor: CARD_BORDER }}>
                    {birlesik.map((b) => {
                      const son = sonSiparisler.get(sonSiparisAnahtari(b.k.urun, testSecili));
                      return (
                        <li key={b.anahtar} className="px-4 sm:px-5 py-1.5 grid grid-cols-[minmax(0,1fr)_auto] sm:grid-cols-[minmax(0,1fr)_120px_260px] gap-x-3 items-center text-sm" style={{ borderColor: CARD_BORDER }} data-testid="onizleme-satir">
                          <span className="text-white break-words">{b.k.urun}{b.acil && <span className="ml-1.5 align-middle text-[9px] font-bold px-1 py-px rounded bg-red-500/15 text-red-400">ACİL</span>}
                            {b.paylar.length === 1 && b.k.aciklama && <span className="block text-[11px]" style={{ color: TEXT_MUTED }}>{b.k.aciklama}</span>}
                            <TedarikciKodEtiketi kodlar={kodlar} urun={b.k.urun} tedarikci={b.k.tedarikci} miktar={b.toplam} birim={b.k.birim} />
                            {son && <SonSiparisEtiketi s={son} />}
                          </span>
                          <span className="text-right font-semibold text-white whitespace-nowrap tabular-nums">{miktarBirim({ miktar: b.toplam, birim: b.k.birim })}</span>
                          <span className="hidden sm:block min-w-0"><PayCipleri b={b} /></span>
                        </li>
                      );
                    })}
                  </ul>
                  <SepetEkSatirlari ekler={sd?.satirlar || []} />
                </div>
              );
            })}
            {sunumNotu.trim() && <p className="px-4 sm:px-5 py-2 text-xs whitespace-pre-line break-words" style={{ color: "#E2E8F0" }}><b style={{ color: TEXT_MUTED }}>Not:</b> {sunumNotu.trim()}</p>}
          </div>
        )}
      </section>

      {listeler.map((l) => {
        const o = listeOzeti(l);
        const secili = dahil(l);
        const goster = acik.has(l.id);
        return (
          <section key={l.id} id={`liste-${l.id}`} className="rounded-xl border overflow-hidden scroll-mt-4" style={kartStil} data-testid="on-onay-form">
            <header className="px-4 sm:px-5 py-3 flex flex-wrap items-center gap-x-4 gap-y-2">
              <label className="inline-flex items-center gap-2.5 min-w-0 flex-1 cursor-pointer select-none">
                <input type="checkbox" checked={secili} onChange={() => degistir(l.id)} className="w-4 h-4 accent-emerald-500 shrink-0" aria-label={`${l.departman} formunu toplu listeye ekle`} />
                <span className="min-w-0">
                  <span className="block text-sm font-bold text-white">{l.departman} <span className="font-mono text-xs font-medium whitespace-nowrap" style={{ color: TEXT_MUTED }}>· {l.liste_no}</span>{l.test && <TestRozeti />}</span>
                  <span className="block text-xs mt-0.5" style={{ color: TEXT_MUTED }}>
                    {l.gonderen_ad} · {saTarih(l.gonderim_zamani)} · {o.toplam} kalem
                    {o.acil > 0 && <span className="ml-1.5 text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-red-500/15 text-red-400">{o.acil} ACİL</span>}
                    {!secili && <span className="ml-1.5 text-amber-400">· toplu listeye eklenmeyecek</span>}
                  </span>
                </span>
              </label>
              <div className="flex flex-wrap gap-1.5">
                <button onClick={() => ac(l.id)} aria-expanded={goster} className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium border hover:bg-white/5" style={{ borderColor: CARD_BORDER, color: TEXT_MUTED }}>
                  <ChevronDown size={12} className={`transition-transform ${goster ? "" : "-rotate-90"}`} /> Kalemler
                </button>
                <button onClick={() => setOnay({ tur: "acil", liste: l })} disabled={calisiyor} data-testid="acil-sun"
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold border border-red-500/40 text-red-400 hover:bg-red-500/10 disabled:opacity-40">
                  {calisiyor && onay?.tur === "acil" && onay.liste.id === l.id ? <Loader2 size={12} className="animate-spin" /> : <Zap size={12} />} Acil: hemen onaya sun
                </button>
              </div>
            </header>
            {goster && (
              <ul className="divide-y border-t" style={{ borderColor: CARD_BORDER }}>
                {tedarikciGruplari(l.kalemler).flatMap((g) => g.kalemler.map((k) => (
                  <OnOnayKalemSatiri key={k.id} k={k} kodlar={kodlar} kilitli={calisiyor} sonKalem={l.kalemler.length === 1} listeNo={l.liste_no || ""} onKaydedildi={(mesaj, tur) => onDegisti(mesaj, tur)} />
                )))}
              </ul>
            )}
          </section>
        );
      })}

      <ConfirmDialog
        open={!!onay}
        onOpenChange={(a) => { if (!a && !calisiyor) setOnay(null); }}
        title={onay?.tur === "acil" ? `${onay.liste.liste_no} acil olarak onaya sunulsun mu?` : "Toplu liste Burak Bey'in onayına sunulsun mu?"}
        description={onay?.tur === "acil"
          ? `${onay.liste.departman} formu (${onay.liste.kalemler.length} kalem) haftalık listeyi beklemeden Burak Bey'in onayına sunulur ve ${onay.liste.test ? `yalnızca ${TEST_ALICISI} adresine (TEST)` : "bbt@unex.com.tr adresine"} e-posta gider.`
          : `${secilenler.length} form (${departmanSayisi} departman, ${kalemler.length} kalem) tek toplu liste olarak Burak Bey'in onayına sunulur ve ${testSecili ? `yalnızca ${TEST_ALICISI} adresine (TEST)` : "bbt@unex.com.tr adresine"} tek e-posta gider.${genelOzet.hesaplanan ? ` ${genelOzet.ek ? "Sepet toplamı" : "Tahmini tutar"} ${tlYaz(genelOzet.brut)}${genelOzet.ek ? ` (önceden onaylı ${tlYaz(genelOzet.ek)} dahil)` : ""}${genelOzet.indirim ? `, indirim ${tlYaz(genelOzet.indirim)}, indirimli toplam ${tlYaz(genelOzet.net)}` : ""} (KDV dahil).` : ""}${ozetler.filter((x) => x.teklif).map((x) => ` ${x.tedarikci}: ${teklifYazi(x.teklif as TeklifKarsilastirma)}.`).join("")}${sunumNotu.trim() ? " Notunuz e-postada yer alır." : ""}${listeler.length > secilenler.length ? ` Seçilmeyen ${listeler.length - secilenler.length} form ön onayda kalır.` : ""}`}
        confirmLabel="Evet, onaya sun" cancelLabel="Vazgeç"
        onConfirm={gonder} loading={calisiyor} loadingLabel="Gönderiliyor..."
      />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Onay bekleyen liste: kalem bazinda karar
// ---------------------------------------------------------------------------
/** 21.11.2026: haftalik toplu liste karari - tum formlarin kalemleri TEK kartta (liste = sanal liste). */
type TopluKarar = {
  listeler: Liste[]; kalemFormu: Map<string, Liste>; kalemOnceki: Map<string, Liste[]>; onMailTekrar: () => Promise<void>;
  /** 01.12.2026: tedarikci indirimi + karar oncesi duzeltme */
  indirimler: Indirimler; onIndirimKaydet: (indirimler: Indirimler) => Promise<boolean>;
  /** 01.12.2026 sepet mutabakati: onceden onayli sepet kalemleri + tedarikci teklifi; Burak Bey'e not */
  sepet: Sepet; sunumNotu: string | null;
};

// 05.12.2026 sade onay gorunumu: Urun | Departman | Miktar | Tutar | Karar (simge dugmeler)
const SATIR_IZGARA = "grid grid-cols-[minmax(0,1fr)_auto] sm:grid-cols-[minmax(0,1fr)_170px_110px_110px_128px] gap-x-3 gap-y-1 items-center";
const SATIR_IZGARA_SM = "sm:grid sm:grid-cols-[minmax(0,1fr)_170px_110px_110px_128px] gap-x-3";
const KARAR_DUGME = "w-9 h-9 inline-flex items-center justify-center rounded-lg border transition-colors hover:bg-white/5";

function KararKarti({ liste, vurgulu, onKaydedildi, onMailTekrar, notlar, onceki, toplu, sonSiparisler, kodlar }: {
  liste: Liste; vurgulu: boolean; notlar: Map<string, KalemNotlari>; onceki: Liste[]; sonSiparisler: Map<string, SonSiparis>; kodlar: Map<string, TedarikciUrunu>;
  onKaydedildi: (mesaj: string, tur: "success" | "error") => void;
  onMailTekrar: (l: Liste, tur: "gonderim" | "sonuc") => Promise<void>;
  toplu?: TopluKarar;
}) {
  const [secim, setSecim] = useState<Record<string, KararSecimi>>({});
  const [not, setNot] = useState("");
  const [onay, setOnay] = useState(false);
  const [kaydediliyor, setKaydediliyor] = useState(false);
  const [hata, setHata] = useState<string | null>(null);
  const [mailGonderiliyor, setMailGonderiliyor] = useState(false);
  const [kapali, setKapali] = useState<Set<string>>(() => new Set());
  const [yalnizDegisen, setYalnizDegisen] = useState(false);
  // 28.11.2026 birlesik satir "Degistir": yeni toplam (metin) -> departmanlara esit dagitilir
  const [birlesikToplam, setBirlesikToplam] = useState<Record<string, string>>({});
  const o = listeOzeti(liste);
  const onaySayisi = liste.kalemler.filter((k) => secim[k.id]?.karar === "onaylandi").length;
  const redSayisi = liste.kalemler.filter((k) => secim[k.id]?.karar === "reddedildi").length;
  const kalan = liste.kalemler.length - onaySayisi - redSayisi;
  const notluKalem = liste.kalemler.filter((k) => notlar.has(k.id)).length;
  // 14.11.2026 "Degistirerek onayla": gecerli miktar girilmemis satir kaydi engeller
  const degisenOnay = liste.kalemler.filter((k) => secim[k.id]?.karar === "onaylandi" && secim[k.id]?.degistir);
  const gecersizDegisiklik = degisenOnay.filter((k) => miktarOku(secim[k.id].onay_miktar) === null).length;
  const miktariDegisen = degisenOnay.filter((k) => { const m = miktarOku(secim[k.id].onay_miktar); return m !== null && m !== Number(k.miktar); }).length;

  // 14.11.2026: gecen haftaya gore rozetler + tedarikci gruplari
  const rozetler = useMemo(() => new Map(liste.kalemler.map((k) => [k.id, haftaKarsilastir(k, toplu ? toplu.kalemOnceki.get(k.id) || [] : onceki)])), [liste.kalemler, onceki, toplu]);
  const karsilastirmaVar = toplu ? Array.from(toplu.kalemOnceki.values()).some((x) => x.length > 0) : onceki.length > 0;
  const formAdi = (k: SaKalem) => { const d = toplu?.kalemFormu.get(k.id)?.departman; return d ? departmanKisaAd(d) : undefined; };
  const dikkat = (k: SaKalem) => k.aciliyet === "acil" || notlar.has(k.id) || !!rozetler.get(k.id)?.degisti;
  const degisenSayisi = liste.kalemler.filter(dikkat).length;
  const gruplar = useMemo(() => tedarikciGruplari(liste.kalemler), [liste.kalemler]);
  const gruplu = gruplar.some((g) => g.tedarikci);
  // 28.11.2026: toplu listede ayni urun (tedarikci + urun + birim) TEK satir; karar yine kalem bazinda
  type BSatir = BirlesikSatir<{ k: SaKalem; departman: string }>;
  const birlesikGruplar: Map<string, BSatir[] | null> = useMemo(() => new Map<string, BSatir[] | null>(gruplar.map((g) => [g.tedarikci ?? "-",
    toplu ? birlesikSatirlar(g.kalemler.map((k) => ({ k, departman: toplu.kalemFormu.get(k.id)?.departman || "-" }))) : null])), [gruplar, toplu]);
  // 05.12.2026 sade gorunum: satir ayrintisi ve "onceden onayli" satirlari tiklayinca acilir
  const [detay, setDetay] = useState<Set<string>>(() => new Set());
  const [oncekiAcik, setOncekiAcik] = useState<Set<string>>(() => new Set());
  const detayAc = (anahtar: string) => setDetay((s) => { const y = new Set(s); if (y.has(anahtar)) y.delete(anahtar); else y.add(anahtar); return y; });
  const oncekiAc = (anahtar: string) => setOncekiAcik((s) => { const y = new Set(s); if (y.has(anahtar)) y.delete(anahtar); else y.add(anahtar); return y; });
  const satirToplami: number = Array.from(birlesikGruplar.values()).reduce((a: number, b) => a + (b ? b.length : 0), 0);

  const sec = (id: string, karar: KararSecimi["karar"], degistir = false) =>
    setSecim((s) => {
      const once = s[id];
      const k = liste.kalemler.find((x) => x.id === id);
      return { ...s, [id]: {
        karar, red_nedeni: once?.red_nedeni || "", degistir: karar === "onaylandi" && degistir,
        onay_miktar: once?.onay_miktar ?? (k ? miktarYaz(k.miktar) : ""), onay_notu: once?.onay_notu || "",
      } };
    });
  const kararSec = (k: SaKalem): KararSecimi => ({ karar: "onaylandi", red_nedeni: "", degistir: false, onay_miktar: miktarYaz(k.miktar), onay_notu: "" });
  const tumunu = () => { setBirlesikToplam({}); setSecim(Object.fromEntries(liste.kalemler.map((k) => [k.id, kararSec(k)]))); };
  // Hizli akis: once reddedilecekler isaretlenir, sonra karar verilmemis tum kalemler tek tikla onaylanir
  const kalanlariOnayla = (kalemler: SaKalem[] = liste.kalemler) =>
    setSecim((s) => ({ ...s, ...Object.fromEntries(kalemler.filter((k) => !s[k.id]).map((k) => [k.id, kararSec(k)])) }));
  const nedenYaz = (id: string, red_nedeni: string) => setSecim((x) => ({ ...x, [id]: { ...x[id], karar: "reddedildi", red_nedeni, degistir: false } }));
  const onayAlani = (id: string, alanlar: Partial<Pick<KararSecimi, "onay_miktar" | "onay_notu">>) => setSecim((x) => ({ ...x, [id]: { ...x[id], ...alanlar } }));
  const grupAc = (anahtar: string) => setKapali((s) => { const y = new Set(s); if (y.has(anahtar)) y.delete(anahtar); else y.add(anahtar); return y; });

  const kaydet = async () => {
    setHata(null);
    setKaydediliyor(true);
    const r = await satinAlmaCagir<{ mail: string; alicilar: string[]; form?: number; mail_hatali?: number }>({
      ...(toplu ? { islem: "toplu_karar", toplu_id: liste.id } : { islem: "karar", liste_id: liste.id }), not: not.trim(),
      kararlar: liste.kalemler.map((k) => {
        const s = secim[k.id];
        const onaylandi = s?.karar === "onaylandi";
        return {
          id: k.id, karar: s?.karar,
          red_nedeni: s?.karar === "reddedildi" ? s.red_nedeni.trim() : "",
          onay_miktar: onaylandi && s.degistir ? miktarOku(s.onay_miktar) : null,
          onay_notu: onaylandi && s.degistir ? s.onay_notu.trim() : "",
        };
      }),
    }, true);
    setKaydediliyor(false);
    setOnay(false);
    if (!r.ok) { setHata(r.hata); onKaydedildi(r.hata, "error"); return; }
    if (toplu) {
      onKaydedildi(
        r.veri.mail === "gonderildi"
          ? `${liste.liste_no} kaydedildi; ${r.veri.form ?? toplu.listeler.length} departmanın sonucu ${r.veri.alicilar.join(", ")} adresine ayrı ayrı gönderildi.`
          : `${liste.liste_no} kaydedildi ancak ${r.veri.mail_hatali ?? "bazı"} e-posta gönderilemedi. "Onaylı fişler"den tekrar gönderebilirsiniz.`,
        r.veri.mail === "gonderildi" ? "success" : "error",
      );
      return;
    }
    onKaydedildi(
      r.veri.mail === "gonderildi"
        ? `${liste.liste_no} kaydedildi; ${onaySayisi ? "satın alma fişi" : "sonuç"} ${r.veri.alicilar.join(", ")} adresine gönderildi.`
        : `${liste.liste_no} kaydedildi ancak e-posta gönderilemedi. "Onaylı fişler"den tekrar gönderebilirsiniz.`,
      r.veri.mail === "gonderildi" ? "success" : "error",
    );
  };

  // 05.12.2026 SADE GORUNUM (kullanici: "urun ismi, departman, miktar, fiyat gibi sadece ve oz"):
  // satirda yalniz urun / departman / miktar / tutar / karar; kod, birim fiyat, talep eden, son siparis ve
  // notlar satira tiklayinca acilan ayrintida. Fiyati olmayan kalemde tutar "—". Karar mantigi degismedi.
  const kararDugmeleri = (ad: string, aktif: { onay: boolean; degistir: boolean; red: boolean }, f: { onay: () => void; degistir: () => void; red: () => void }, degistirBaslik: string) => (
    <div className="flex justify-end gap-1.5" role="group" aria-label={`${ad} kararı`}>
      <button type="button" onClick={f.onay} aria-pressed={aktif.onay} aria-label={`${ad}: onayla`} title="Onayla" className={KARAR_DUGME}
        style={aktif.onay ? { backgroundColor: "rgba(16,185,129,0.22)", borderColor: "rgba(16,185,129,0.6)", color: "#34D399" } : { borderColor: CARD_BORDER, color: TEXT_MUTED }}>
        <Check size={16} aria-hidden="true" />
      </button>
      <button type="button" onClick={f.degistir} aria-pressed={aktif.degistir} aria-label={`${ad}: miktarı değiştir`} title={degistirBaslik} className={KARAR_DUGME}
        style={aktif.degistir ? { backgroundColor: "rgba(245,158,11,0.2)", borderColor: "rgba(245,158,11,0.6)", color: "#FBBF24" } : { borderColor: CARD_BORDER, color: TEXT_MUTED }}>
        <Pencil size={14} aria-hidden="true" />
      </button>
      <button type="button" onClick={f.red} aria-pressed={aktif.red} aria-label={`${ad}: reddet`} title="Reddet" className={KARAR_DUGME}
        style={aktif.red ? { backgroundColor: "rgba(239,68,68,0.2)", borderColor: "rgba(239,68,68,0.6)", color: "#F87171" } : { borderColor: CARD_BORDER, color: TEXT_MUTED }}>
        <X size={16} aria-hidden="true" />
      </button>
    </div>
  );

  const satirGorunumu = (p: {
    anahtar: string; testid: string; urun: string; etiketler: React.ReactNode; departman: string; miktar: React.ReactNode;
    tutar: number | null; karar: React.ReactNode; arka?: string; detay: React.ReactNode; alt?: React.ReactNode;
  }) => {
    const acikMi = detay.has(p.anahtar);
    return (
      <li key={p.anahtar} className="px-4 sm:px-5 py-1.5" data-testid={p.testid} style={{ borderColor: CARD_BORDER, backgroundColor: p.arka }}>
        <div className={SATIR_IZGARA}>
          <button type="button" onClick={() => detayAc(p.anahtar)} aria-expanded={acikMi} title={acikMi ? "Ayrıntıyı gizle" : "Ayrıntıyı göster"}
            className="min-w-0 text-left flex items-start gap-1.5 py-1 group">
            <ChevronDown size={14} aria-hidden="true" className={`shrink-0 mt-[3px] transition-transform ${acikMi ? "" : "-rotate-90"}`} style={{ color: TEXT_MUTED }} />
            <span className="min-w-0">
              <span className="text-sm font-semibold text-white break-words leading-snug group-hover:underline decoration-white/30 underline-offset-2">{p.urun}</span>
              {p.etiketler}
              <span className="sm:hidden block text-[11px] leading-snug mt-0.5" style={{ color: TEXT_MUTED }}>
                <b className="text-white font-semibold">{p.miktar}</b> · {p.departman}{p.tutar !== null ? ` · ${tlYaz(p.tutar)}` : ""}
              </span>
            </span>
          </button>
          <span className="hidden sm:block text-[13px] leading-snug break-words" style={{ color: "#CBD5E1" }} data-testid="toplu-departman">{p.departman}</span>
          <span className="hidden sm:block text-sm text-right font-semibold text-white whitespace-nowrap tabular-nums">{p.miktar}</span>
          <span className="hidden sm:block text-sm text-right whitespace-nowrap tabular-nums" data-testid="satir-tutari"
            title={p.tutar === null ? "Fiyat bilgisi yok" : "Site fiyatı, KDV dahil"} style={{ color: p.tutar === null ? TEXT_MUTED : "#E2E8F0" }}>
            {p.tutar === null ? "—" : tlYaz(p.tutar)}
          </span>
          {p.karar}
        </div>
        {acikMi && <div className="pl-5 pb-1 space-y-0.5" data-testid="kalem-detay">{p.detay}</div>}
        {p.alt}
      </li>
    );
  };

  const kalemSatiri = (k: SaKalem) => {
    const s = secim[k.id];
    const rozet = rozetler.get(k.id);
    const degistir = s?.karar === "onaylandi" && s.degistir;
    const yeniMiktar = degistir ? miktarOku(s.onay_miktar) : null;
    const son = sonSiparisler.get(sonSiparisAnahtari(k.urun, liste.test));
    const tutarMiktari = degistir && yeniMiktar !== null ? yeniMiktar : Number(k.miktar);
    return satirGorunumu({
      anahtar: k.id, testid: "karar-kalem", urun: k.urun,
      etiketler: <>
        {k.aciliyet === "acil" && <span className="ml-1.5 align-middle text-[9px] font-bold px-1 py-px rounded bg-red-500/15 text-red-400">ACİL</span>}
        {rozet && <HaftaRozetiEtiketi r={rozet} />}
        {notlar.has(k.id) && <span className="ml-1.5 align-middle text-[10px] font-semibold px-1.5 py-px rounded whitespace-nowrap bg-amber-500/15 text-amber-300" title="Ayrıntıda not var">Not</span>}
      </>,
      departman: toplu ? formAdi(k) || "-" : k.talep_eden,
      miktar: degistir && yeniMiktar !== null && yeniMiktar !== Number(k.miktar)
        ? <><span className="line-through font-normal mr-1.5" style={{ color: TEXT_MUTED }}>{miktarYaz(k.miktar)}</span><span className="text-emerald-400">{miktarBirim({ miktar: yeniMiktar, birim: k.birim })}</span></>
        : miktarBirim(k),
      tutar: satirTutari(kodlar, k.urun, k.tedarikci, tutarMiktari, k.birim),
      arka: s?.karar === "reddedildi" ? "rgba(239,68,68,0.05)" : s?.karar === "onaylandi" ? "rgba(16,185,129,0.04)" : undefined,
      karar: kararDugmeleri(k.urun, { onay: s?.karar === "onaylandi" && !s.degistir, degistir: !!degistir, red: s?.karar === "reddedildi" },
        { onay: () => sec(k.id, "onaylandi"), degistir: () => sec(k.id, "onaylandi", true), red: () => sec(k.id, "reddedildi") }, "Miktarı ya da kapsamı değiştirerek onayla"),
      detay: <>
        <p className="text-[11px] leading-snug break-words" style={{ color: TEXT_MUTED }}>
          {KATEGORILER[k.kategori] ?? k.kategori}{k.aciklama ? ` · ${k.aciklama}` : ""}{!gruplu && k.tedarikci ? ` · Tedarikçi: ${k.tedarikci}` : ""} · Talep eden: <span className="text-slate-300">{formAdi(k) ? `${formAdi(k)} · ` : ""}{k.talep_eden}</span>
        </p>
        <TedarikciKodEtiketi kodlar={kodlar} urun={k.urun} tedarikci={k.tedarikci} miktar={tutarMiktari} birim={k.birim} />
        {son && <SonSiparisEtiketi s={son} />}
        {notlar.has(k.id) && <KalemNotSatirlari n={notlar.get(k.id) as KalemNotlari} />}
      </>,
      alt: <>
        {degistir && (
          <div className="mt-1 mb-1 pl-5 flex flex-wrap items-center gap-2" data-testid="degistir-alani">
            <label className="inline-flex items-center gap-1.5 text-[11px] font-medium" style={{ color: TEXT_MUTED }}>
              Onaylanan miktar
              <input value={s.onay_miktar} inputMode="decimal" maxLength={12} aria-label={`${k.urun} onaylanan miktar`}
                onChange={(e) => onayAlani(k.id, { onay_miktar: e.target.value })}
                className="w-20 px-2 py-1 border rounded-md text-xs text-right tabular-nums text-white focus:outline-none focus:ring-2 focus:ring-amber-500/30"
                style={{ ...girdiStil, ...(yeniMiktar === null ? { borderColor: "rgba(239,68,68,0.6)" } : {}) }} />
              <span>{BIRIMLER[k.birim] ?? k.birim}</span>
            </label>
            <input value={s.onay_notu} maxLength={300} aria-label={`${k.urun} onay notu`}
              onChange={(e) => onayAlani(k.id, { onay_notu: e.target.value })}
              placeholder="Onay notu (ör. Yalnız çay alınsın)" className="flex-1 min-w-[200px] px-2.5 py-1 border rounded-md text-xs text-white focus:outline-none focus:ring-2 focus:ring-amber-500/30" style={girdiStil} />
            {yeniMiktar === null && <span className="text-[11px] text-red-400">Miktarı sayı olarak yazın</span>}
          </div>
        )}
        {s?.karar === "reddedildi" && (
          <div className="mt-1 mb-1 pl-5 flex flex-wrap items-center gap-1.5">
            {RED_NEDENLERI.map((n) => (
              <button key={n} onClick={() => nedenYaz(k.id, s.red_nedeni === n ? "" : n)} aria-pressed={s.red_nedeni === n}
                className="px-2 py-1 rounded-md border text-[11px] font-medium transition-colors"
                style={s.red_nedeni === n ? { borderColor: "rgba(239,68,68,0.55)", backgroundColor: "rgba(239,68,68,0.12)", color: "#F87171" } : { borderColor: CARD_BORDER, color: TEXT_MUTED }}>
                {n}
              </button>
            ))}
            <input value={s.red_nedeni} maxLength={300} aria-label={`${k.urun} red nedeni`}
              onChange={(e) => nedenYaz(k.id, e.target.value)}
              placeholder="ya da red nedenini yazın (isteğe bağlı)" className="flex-1 min-w-[200px] px-2.5 py-1 border rounded-md text-xs text-white focus:outline-none focus:ring-2 focus:ring-red-500/30" style={girdiStil} />
          </div>
        )}
      </>,
    });
  };

  // 28.11.2026 BIRLESIK SATIR (toplu liste, 2+ departman): karar tum paylara birlikte uygulanir.
  // "Degistir": yeni toplam esitDagit ile departmanlara dagitilir (kimse istediginden fazla almaz,
  // tam sayi, kalan en cok isteyene); paylar tek tek duzeltilebilir, 0 pay = o departmana verilmez.
  const birlesikSatiri = (b: BirlesikSatir<{ k: SaKalem; departman: string }>) => {
    const ks = b.paylar.map((p) => p.k);
    const ss = ks.map((k) => secim[k.id]);
    const modDegistir = b.anahtar in birlesikToplam;
    const hepsiOnay = !modDegistir && ss.every((x) => x?.karar === "onaylandi" && !x.degistir);
    const hepsiRed = !modDegistir && ss.every((x) => x?.karar === "reddedildi");
    const toplamMetni = birlesikToplam[b.anahtar] ?? "";
    const yeniToplam = modDegistir ? (toplamMetni.trim() === "0" ? 0 : miktarOku(toplamMetni)) : null;
    const modKapat = () => setBirlesikToplam((t) => { const y = { ...t }; delete y[b.anahtar]; return y; });
    const payYazimi = (k: SaKalem, pay: number | string, once?: KararSecimi): KararSecimi => (String(pay).trim() === "0"
      ? { karar: "reddedildi", red_nedeni: KUCULTME_NEDENI, degistir: false, onay_miktar: "0", onay_notu: "" }
      : { karar: "onaylandi", red_nedeni: "", degistir: true, onay_miktar: typeof pay === "number" ? miktarYaz(pay) : pay, onay_notu: once?.onay_notu || "" });
    const paylariYaz = (paylar: number[]) => setSecim((x) => ({ ...x, ...Object.fromEntries(ks.map((k, i) => [k.id, payYazimi(k, paylar[i], x[k.id])])) }));
    const onayla = () => { modKapat(); setSecim((x) => ({ ...x, ...Object.fromEntries(ks.map((k) => [k.id, kararSec(k)])) })); };
    const reddet = () => {
      modKapat();
      setSecim((x) => ({ ...x, ...Object.fromEntries(ks.map((k) => [k.id, { karar: "reddedildi", red_nedeni: x[k.id]?.karar === "reddedildi" && x[k.id].red_nedeni !== KUCULTME_NEDENI ? x[k.id].red_nedeni : "", degistir: false, onay_miktar: miktarYaz(k.miktar), onay_notu: "" } as KararSecimi])) }));
    };
    const degistirAc = () => { setBirlesikToplam((t) => ({ ...t, [b.anahtar]: miktarYaz(b.toplam) })); paylariYaz(ks.map((k) => Number(k.miktar))); };
    const toplamYaz = (metin: string) => {
      setBirlesikToplam((t) => ({ ...t, [b.anahtar]: metin }));
      const n = metin.trim() === "0" ? 0 : miktarOku(metin);
      if (n !== null) paylariYaz(esitDagit(n, ks.map((k) => Number(k.miktar))));
    };
    const payYaz = (id: string, metin: string) => {
      const yeni = { ...secim, [id]: payYazimi(ks.find((k) => k.id === id) as SaKalem, metin, secim[id]) };
      setSecim(yeni);
      const degerler = ks.map((k) => (yeni[k.id]?.karar === "reddedildi" ? 0 : miktarOku(yeni[k.id]?.onay_miktar || "")));
      if (degerler.every((d) => d !== null)) setBirlesikToplam((t) => ({ ...t, [b.anahtar]: miktarYaz(Math.round((degerler as number[]).reduce((a, c) => a + c, 0) * 100) / 100) }));
    };
    const notYaz = (metin: string) => setSecim((x) => ({ ...x, ...Object.fromEntries(ks.filter((k) => x[k.id]?.karar === "onaylandi").map((k) => [k.id, { ...x[k.id], onay_notu: metin }])) }));
    const redNedeni = (n: string) => setSecim((x) => ({ ...x, ...Object.fromEntries(ks.map((k) => [k.id, { ...x[k.id], karar: "reddedildi", red_nedeni: n, degistir: false } as KararSecimi])) }));
    const ortakNot = ks.map((k) => secim[k.id]).find((x) => x?.karar === "onaylandi")?.onay_notu || "";
    const ortakRed = ss[0]?.red_nedeni || "";
    const son = sonSiparisler.get(sonSiparisAnahtari(b.k.urun, liste.test));
    const toplamMiktar = modDegistir && yeniToplam !== null ? yeniToplam : b.toplam;
    return satirGorunumu({
      anahtar: b.anahtar, testid: "birlesik-satir", urun: b.k.urun,
      etiketler: <>
        {b.acil && <span className="ml-1.5 align-middle text-[9px] font-bold px-1 py-px rounded bg-red-500/15 text-red-400">ACİL</span>}
        <span className="ml-1.5 align-middle text-[10px] font-semibold px-1.5 py-px rounded whitespace-nowrap bg-sky-500/15 text-sky-300" title={`${ks.length} departmanın talebi tek satırda`}>{ks.length} departman</span>
      </>,
      departman: departmanlarYazi(b.paylar.map((p) => p.departman)),
      miktar: modDegistir && yeniToplam !== null && yeniToplam !== b.toplam
        ? <><span className="line-through font-normal mr-1.5" style={{ color: TEXT_MUTED }}>{miktarYaz(b.toplam)}</span><span className="text-emerald-400">{miktarBirim({ miktar: yeniToplam, birim: b.k.birim })}</span></>
        : miktarBirim({ miktar: b.toplam, birim: b.k.birim }),
      tutar: satirTutari(kodlar, b.k.urun, b.k.tedarikci, toplamMiktar, b.k.birim),
      arka: hepsiRed ? "rgba(239,68,68,0.05)" : hepsiOnay || modDegistir ? "rgba(16,185,129,0.04)" : undefined,
      karar: kararDugmeleri(b.k.urun, { onay: hepsiOnay, degistir: modDegistir, red: hepsiRed }, { onay: onayla, degistir: degistirAc, red: reddet }, "Toplamı değiştir; departmanlara eşit dağıtılır"),
      detay: <>
        <PayCipleri b={b} />
        <TedarikciKodEtiketi kodlar={kodlar} urun={b.k.urun} tedarikci={b.k.tedarikci} miktar={toplamMiktar} birim={b.k.birim} />
        {son && <SonSiparisEtiketi s={son} />}
      </>,
      alt: <>
        {modDegistir && (
          <div className="mt-1 mb-1 pl-5 space-y-1.5" data-testid="birlesik-degistir">
            <div className="flex flex-wrap items-center gap-2">
              <label className="inline-flex items-center gap-1.5 text-[11px] font-medium" style={{ color: TEXT_MUTED }}>
                Yeni toplam
                <input value={toplamMetni} inputMode="decimal" maxLength={12} aria-label={`${b.k.urun} yeni toplam`} onChange={(e) => toplamYaz(e.target.value)}
                  className="w-20 px-2 py-1 border rounded-md text-xs text-right tabular-nums text-white focus:outline-none focus:ring-2 focus:ring-amber-500/30"
                  style={{ ...girdiStil, ...(yeniToplam === null ? { borderColor: "rgba(239,68,68,0.6)" } : {}) }} />
                <span>{BIRIMLER[b.k.birim] ?? b.k.birim}</span>
              </label>
              <input value={ortakNot} maxLength={300} aria-label={`${b.k.urun} onay notu`} onChange={(e) => notYaz(e.target.value)}
                placeholder="Onay notu (ör. Bu hafta yarısı alınsın)" className="flex-1 min-w-[200px] px-2.5 py-1 border rounded-md text-xs text-white focus:outline-none focus:ring-2 focus:ring-amber-500/30" style={girdiStil} />
              {yeniToplam === null && <span className="text-[11px] text-red-400">Toplamı sayı olarak yazın</span>}
            </div>
            <p className="text-[11px]" style={{ color: TEXT_MUTED }}>Toplam departmanlara eşit dağıtıldı; hiçbir departman istediğinden fazla almaz. Payları aşağıdan düzeltebilirsiniz, 0 yazılan departmana verilmez.</p>
            <ul className="flex flex-wrap gap-x-4 gap-y-1.5">
              {b.paylar.map(({ k, departman }) => {
                const x = secim[k.id];
                const deger = x?.karar === "reddedildi" ? "0" : x?.onay_miktar ?? "";
                const gecersiz = x?.karar === "onaylandi" && miktarOku(deger) === null;
                return (
                  <li key={k.id} className="inline-flex items-center gap-1.5 text-[11px]" style={{ color: TEXT_MUTED }} data-testid="pay-duzelt">
                    <span className="text-white font-medium">{departmanKisaAd(departman)}</span>
                    <span>istedi {miktarYaz(k.miktar)} →</span>
                    <input value={deger} inputMode="decimal" maxLength={12} aria-label={`${departmanKisaAd(departman)} payı`} onChange={(e) => payYaz(k.id, e.target.value)}
                      className="w-14 px-1.5 py-0.5 border rounded-md text-xs text-right tabular-nums text-white focus:outline-none focus:ring-2 focus:ring-amber-500/30"
                      style={{ ...girdiStil, ...(gecersiz ? { borderColor: "rgba(239,68,68,0.6)" } : {}) }} />
                    {x?.karar === "reddedildi" && <span className="text-red-400">verilmeyecek</span>}
                  </li>
                );
              })}
            </ul>
          </div>
        )}
        {hepsiRed && (
          <div className="mt-1 mb-1 pl-5 flex flex-wrap items-center gap-1.5">
            {RED_NEDENLERI.map((n) => (
              <button key={n} onClick={() => redNedeni(ortakRed === n ? "" : n)} aria-pressed={ortakRed === n}
                className="px-2 py-1 rounded-md border text-[11px] font-medium transition-colors"
                style={ortakRed === n ? { borderColor: "rgba(239,68,68,0.55)", backgroundColor: "rgba(239,68,68,0.12)", color: "#F87171" } : { borderColor: CARD_BORDER, color: TEXT_MUTED }}>
                {n}
              </button>
            ))}
            <input value={ortakRed} maxLength={300} aria-label={`${b.k.urun} red nedeni`} onChange={(e) => redNedeni(e.target.value)}
              placeholder="ya da red nedenini yazın (isteğe bağlı)" className="flex-1 min-w-[200px] px-2.5 py-1 border rounded-md text-xs text-white focus:outline-none focus:ring-2 focus:ring-red-500/30" style={girdiStil} />
          </div>
        )}
      </>,
    });
  };
  // 01.12.2026 sepet mutabakati: tedarikci grubundaki onceden onayli sepet kalemleri (bilgi; karar gerekmez)
  const grupEkleri = (tedarikci: string | null): SepetEkSatiri[] => (toplu && tedarikci ? sepetEkSatirlari(sepetBul(toplu.sepet, tedarikci)?.ekler, kodlar.values(), tedarikci) : []);
  const grupTeklifi = (tedarikci: string | null) => (toplu && tedarikci ? sepetBul(toplu.sepet, tedarikci)?.teklif ?? null : null);
  const birlesikGecersiz = Object.values(birlesikToplam as Record<string, string>).filter((v: string) => v.trim() !== "0" && miktarOku(v) === null).length;
  // 01.12.2026: onaylanan kalemlerin (degistirilen miktarla) tahmini tutari; indirim tedarikci grubunda onay varsa duser
  const secimOzeti: TutarOzeti | null = (() => {
    const onayli: SaKalem[] = [];
    for (const k of liste.kalemler) {
      const x = secim[k.id];
      if (x?.karar !== "onaylandi") continue;
      const m = x.degistir ? miktarOku(x.onay_miktar) : Number(k.miktar);
      if (m === null) return null;
      onayli.push({ ...k, miktar: m });
    }
    if (!onayli.length) return null;
    return tutarlariTopla(tedarikciGruplari(onayli).map((g) => {
      const ekler = grupEkleri(g.tedarikci);
      return tutarOzeti(tahminiToplam(grupTutarGirdisi(g.kalemler), kodlar), toplu ? indirimBul(toplu.indirimler, g.tedarikci) : 0, ekler.length ? sepetEkToplami(ekler) : null);
    }));
  })();

  return (
    <section id={`liste-${liste.id}`} className="rounded-xl border overflow-hidden scroll-mt-4"
      style={{ ...kartStil, ...(vurgulu ? { borderColor: ACCENT, boxShadow: `0 0 0 1px ${ACCENT}` } : {}) }}>
      <header className="px-4 sm:px-5 py-3.5 border-b flex flex-wrap items-center gap-x-4 gap-y-2" style={{ borderColor: CARD_BORDER, backgroundColor: ROW_HEADER_BG }}>
        <div className="min-w-0 flex-1">
          <p className="text-base font-bold text-white">{liste.departman} <span className="font-mono text-sm font-medium whitespace-nowrap" style={{ color: TEXT_MUTED }}>· {liste.liste_no}</span>{liste.test && <TestRozeti />}</p>
          <p className="text-xs mt-0.5" style={{ color: TEXT_MUTED }}>
            {toplu && "Sunan: "}{liste.gonderen_ad} · {saTarih(liste.gonderim_zamani)}{toplu ? ` · ${toplu.listeler.length} form` : ""} · {o.toplam} kalem{toplu && satirToplami < o.toplam ? ` → ${satirToplami} satır (aynı ürünler birleşik)` : ""}{gruplu ? ` · ${gruplar.length} tedarikçi` : ""}
            {o.acil > 0 && <span className="ml-1.5 text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-red-500/15 text-red-400">{o.acil} ACİL</span>}
            {notluKalem > 0 && <span className="ml-1.5 text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-amber-500/15 text-amber-400" title="Başka departmanda bekleyen, son 30 günde onaylanan ya da formda tekrar eden kalemler">{notluKalem} kalemde not</span>}
          </p>
          {toplu && (
            <p className="text-xs mt-0.5 break-words" style={{ color: TEXT_MUTED }} data-testid="toplu-formlar">
              Formlar: {toplu.listeler.map((l, i) => <React.Fragment key={l.id}>{i > 0 && ", "}<span className="text-white" title={l.departman}>{departmanKisaAd(l.departman)}</span> ({l.liste_no} · {l.kalemler.length} kalem)</React.Fragment>)}
            </p>
          )}
          {toplu?.sunumNotu && (
            <p className="mt-2 px-3 py-2 rounded-lg border-l-2 text-xs whitespace-pre-line break-words" style={{ borderColor: "#F4A07C", backgroundColor: "rgba(255,255,255,0.04)", color: "#E2E8F0" }} data-testid="sunum-notu">
              <b style={{ color: TEXT_MUTED }}>Not:</b> {toplu.sunumNotu}
            </p>
          )}
          {karsilastirmaVar && (
            <p className="text-xs mt-0.5" style={{ color: TEXT_MUTED }} data-testid="karar-karsilastirma">
              {toplu ? "Departmanların önceki listelerine" : `Önceki listeye (${onceki[0]?.liste_no})`} göre <b className="text-white font-semibold">{degisenSayisi}</b> kalem dikkat istiyor (yeni, miktarı artan, geçen sefer reddedilen, acil ya da notlu); {o.toplam - degisenSayisi} kalem aynı.
            </p>
          )}
        </div>
        {liste.gonderim_maili === "hata" && (
          <button disabled={mailGonderiliyor} onClick={async () => { setMailGonderiliyor(true); await (toplu ? toplu.onMailTekrar() : onMailTekrar(liste, "gonderim")); setMailGonderiliyor(false); }}
            title={liste.gonderim_maili_hata || undefined}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-amber-500/10 text-amber-400 hover:bg-amber-500/20 disabled:opacity-60">
            {mailGonderiliyor ? <Loader2 size={12} className="animate-spin" /> : <Mail size={12} />} Bildirim e-postası gitmedi · tekrar gönder
          </button>
        )}
        <div className="flex flex-wrap gap-1.5">
          {kalan > 0 && kalan < liste.kalemler.length && (
            <button onClick={() => kalanlariOnayla()} className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold border border-emerald-500/40 text-emerald-400 hover:bg-emerald-500/10">
              <Check size={12} /> Kalanları onayla ({kalan})
            </button>
          )}
          <button onClick={tumunu} className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium border hover:bg-white/5" style={{ borderColor: CARD_BORDER, color: TEXT_MUTED }}>
            <Check size={12} /> Tümünü onayla
          </button>
          {Object.keys(secim).length > 0 && (
            <button onClick={() => { setSecim({}); setBirlesikToplam({}); }} className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium border hover:bg-white/5" style={{ borderColor: CARD_BORDER, color: TEXT_MUTED }}>
              <RotateCcw size={12} /> Temizle
            </button>
          )}
        </div>
      </header>

      {(liste.kalemler.length > 3 || karsilastirmaVar) && (
        <div className="px-4 sm:px-5 py-2 text-xs border-b flex flex-wrap items-center gap-x-4 gap-y-1.5" style={{ borderColor: CARD_BORDER, color: TEXT_MUTED }}>
          {liste.kalemler.length > 3 && Object.keys(secim).length === 0 && (
            <span className="flex-1 min-w-[260px]">
              İtiraz ettiğiniz kalemde <X size={11} className="inline -mt-px" aria-label="Reddet" /> ya da <Pencil size={11} className="inline -mt-px" aria-label="Değiştir" /> seçin, sonra <b className="text-white font-semibold">Tümünü onayla</b>. Ayrıntı için ürün adına tıklayın.
            </span>
          )}
          {karsilastirmaVar && degisenSayisi < liste.kalemler.length && (
            <label className="inline-flex items-center gap-1.5 cursor-pointer select-none ml-auto">
              <input type="checkbox" checked={yalnizDegisen} onChange={(e) => setYalnizDegisen(e.target.checked)} className="w-4 h-4 accent-emerald-500" data-testid="yalniz-degisen" />
              <span className="text-white">Yalnız değişenleri göster</span> ({degisenSayisi})
            </label>
          )}
        </div>
      )}

      {/* Kalem tablosu: tek satir = tek kalem; tedarikci varsa tedarikci gruplari */}
      <div className={`hidden ${SATIR_IZGARA_SM} px-4 sm:px-5 py-2 border-b text-[10px] font-semibold uppercase tracking-wide`} style={{ borderColor: CARD_BORDER, color: TEXT_MUTED, backgroundColor: "rgba(255,255,255,0.015)" }}>
        <span className="pl-5">Ürün</span><span>{toplu ? "Departman" : "Talep eden"}</span><span className="text-right">Miktar</span><span className="text-right">Tutar</span><span className="text-right">Karar</span>
      </div>
      {gruplar.map((g) => {
        const anahtar = g.tedarikci ?? "-";
        const acik = !kapali.has(anahtar);
        const gorunen = yalnizDegisen ? g.kalemler.filter(dikkat) : g.kalemler;
        const bs = birlesikGruplar.get(anahtar);
        const gorunenB = bs ? (yalnizDegisen ? bs.filter((b) => b.paylar.some((p) => dikkat(p.k))) : bs) : null;
        const gizli = bs && gorunenB ? bs.length - gorunenB.length : g.kalemler.length - gorunen.length;
        const gOnay = g.kalemler.filter((k) => secim[k.id]?.karar === "onaylandi").length;
        const gRed = g.kalemler.filter((k) => secim[k.id]?.karar === "reddedildi").length;
        const gKalan = g.kalemler.length - gOnay - gRed;
        const ekler = grupEkleri(g.tedarikci);
        // 05.12.2026 sade gorunum: baslikta tedarikci · kalem sayisi · odenecek; hesap dokumu grubun altinda
        const gSatirlar = bs ? bs.map((b) => ({ urun: b.k.urun, miktar: b.toplam, birim: b.k.birim, tedarikci: b.k.tedarikci })) : g.kalemler.map((k) => ({ urun: k.urun, miktar: Number(k.miktar), birim: k.birim, tedarikci: k.tedarikci }));
        const ekToplam = sepetEkToplami(ekler);
        const gOzet = tutarOzeti(tahminiToplam(gSatirlar, kodlar), toplu ? indirimBul(toplu.indirimler, g.tedarikci) : 0, ekler.length ? ekToplam : null);
        const gTeklif = teklifKarsilastir(gOzet.net, grupTeklifi(g.tedarikci));
        const ozetS = ozetSatirlari(gOzet);
        const indirimAlani = !!(toplu && g.tedarikci && tahminiToplam(grupTutarGirdisi(g.kalemler), kodlar).hesaplanan > 0);
        const oncekiGorunur = oncekiAcik.has(anahtar);
        return (
          <div key={anahtar} data-testid="karar-grup">
            {gruplu && (
              <div className="px-4 sm:px-5 py-2.5 border-b flex flex-wrap items-center gap-x-3 gap-y-1.5" style={{ borderColor: CARD_BORDER, backgroundColor: "rgba(255,255,255,0.03)" }}>
                <button onClick={() => grupAc(anahtar)} aria-expanded={acik} className="inline-flex items-center gap-1.5 min-w-0 text-left">
                  <ChevronDown size={14} className={`shrink-0 transition-transform ${acik ? "" : "-rotate-90"}`} style={{ color: TEXT_MUTED }} />
                  <span className="text-[15px] font-bold text-white truncate">{g.tedarikci ?? "Tedarikçi belirtilmemiş"}</span>
                  <span className="text-xs whitespace-nowrap" style={{ color: TEXT_MUTED }}>
                    · {bs ? bs.length : g.kalemler.length} kalem
                    {gOzet.hesaplanan > 0 && <> · {gOzet.indirim > 0 ? "ödenecek" : "tahmini"} <b className="text-white tabular-nums">{tlYaz(gOzet.net)}</b></>}
                  </span>
                </button>
                <span className="text-[11px] whitespace-nowrap" style={{ color: TEXT_MUTED }}>
                  {gOnay > 0 && <span className="text-emerald-400 font-semibold">{gOnay} onay</span>}
                  {gOnay > 0 && gRed > 0 && " · "}
                  {gRed > 0 && <span className="text-red-400 font-semibold">{gRed} red</span>}
                  {(gOnay > 0 || gRed > 0) && gKalan > 0 && " · "}
                  {gKalan > 0 && <span className="text-amber-400">{gKalan} bekliyor</span>}
                </span>
                {gKalan > 0 && (
                  <button onClick={() => kalanlariOnayla(g.kalemler)} data-testid="grubu-onayla"
                    className="ml-auto inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold text-white hover:brightness-110" style={{ backgroundColor: ACCENT }}>
                    <Check size={14} /> {g.tedarikci ? "Tümünü onayla" : "Bu grubu onayla"}{gOnay + gRed > 0 ? ` (kalan ${gKalan})` : ""}
                  </button>
                )}
              </div>
            )}
            {acik && (
              <ul className="divide-y border-b last:border-b-0" style={{ borderColor: CARD_BORDER }}>
                {gorunenB ? gorunenB.map((b) => (b.paylar.length === 1 ? kalemSatiri(b.paylar[0].k) : birlesikSatiri(b))) : gorunen.map(kalemSatiri)}
                {gizli > 0 && (
                  <li className="px-4 sm:px-5 py-1.5 text-[11px] sm:pl-[40px]" style={{ borderColor: CARD_BORDER, color: TEXT_MUTED }}>
                    {gizli} değişmeyen kalem gizli{g.kalemler.filter((k) => !dikkat(k) && !secim[k.id]).length > 0 ? " · “Tümünü onayla” ya da “Kalanları onayla” bunları da onaylar" : ""}
                  </li>
                )}
              </ul>
            )}
            {acik && ekler.length > 0 && (
              <div className={oncekiGorunur ? "" : "border-b"} style={{ borderColor: CARD_BORDER, backgroundColor: "rgba(16,185,129,0.03)" }}>
                <button type="button" onClick={() => oncekiAc(anahtar)} aria-expanded={oncekiGorunur} data-testid="sepet-ekleri-ac"
                  className="w-full px-4 sm:px-5 py-2 flex items-center gap-1.5 text-left text-[13px] hover:bg-white/[0.03]" style={{ color: TEXT_MUTED }}>
                  <ChevronDown size={14} aria-hidden="true" className={`shrink-0 transition-transform ${oncekiGorunur ? "" : "-rotate-90"}`} />
                  <span className="min-w-0">Sepette, önceden onaylı · {ekler.length} kalem · <span className="text-[11px]">karar gerekmez</span></span>
                  {ekToplam.hesaplanan > 0 && <span className="ml-auto text-white tabular-nums whitespace-nowrap">{tlYaz(ekToplam.toplam)}</span>}
                </button>
                {oncekiGorunur && <SepetEkSatirlari ekler={ekler} baslik={false} sinif="border-t" />}
              </div>
            )}
            {acik && (ozetS.length > 0 || indirimAlani || gTeklif) && (
              <div className="px-4 sm:px-5 py-3 border-b flex flex-wrap items-start justify-between gap-3" style={{ borderColor: CARD_BORDER }} data-testid="grup-tutar">
                <div className="flex flex-wrap items-center gap-2 text-[11px]" style={{ color: TEXT_MUTED }}>
                  {indirimAlani && toplu && g.tedarikci && (
                    <IndirimDuzenle tedarikci={g.tedarikci} indirimler={toplu.indirimler} brut={tahminiToplam(grupTutarGirdisi(g.kalemler), kodlar).toplam + ekToplam.toplam} onKaydet={toplu.onIndirimKaydet} />
                  )}
                  {gTeklif && <TeklifRozeti k={gTeklif} />}
                  {ozetS.length > 0 && <span>Site fiyatı, KDV dahil{gOzet.eksik > 0 ? ` · ${gOzet.eksik} kalemde fiyat yok, toplama dahil değil` : ""}</span>}
                </div>
                {ozetS.length > 0 && (
                  <dl className="ml-auto grid grid-cols-[auto_auto] gap-x-6 gap-y-1 text-sm tabular-nums" data-testid="tahmini-toplam">
                    {ozetS.map((x) => (
                      <React.Fragment key={x.tur}>
                        <dt className={x.tur === "toplam" ? "font-semibold text-white" : ""} style={x.tur === "toplam" ? undefined : { color: TEXT_MUTED }}>{x.etiket}</dt>
                        <dd className={`text-right whitespace-nowrap ${x.tur === "toplam" ? "font-bold text-white" : x.tur === "indirim" ? "text-emerald-400" : "text-slate-200"}`} data-testid={x.tur === "toplam" ? "indirimli-toplam" : undefined}>
                          {x.tur === "indirim" ? "−" : x.tur === "ek" ? "+" : ""}{tlYaz(x.tutar)}
                        </dd>
                      </React.Fragment>
                    ))}
                  </dl>
                )}
              </div>
            )}
          </div>
        );
      })}

      <footer className="px-4 sm:px-5 py-4 border-t space-y-3" style={{ borderColor: CARD_BORDER }}>
        <div>
          <label htmlFor={`not-${liste.id}`} className="block text-xs font-medium mb-1" style={{ color: TEXT_MUTED }}>Not (isteğe bağlı, e-postaya eklenir)</label>
          <textarea id={`not-${liste.id}`} value={not} onChange={(e) => setNot(e.target.value)} rows={2} maxLength={500} className={girdiSinifi} style={girdiStil}
            placeholder="Ör. Onaylananlar bu hafta alınsın." />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm" style={{ color: TEXT_MUTED }}>
            <span className="text-emerald-400 font-semibold">{onaySayisi} onay</span>{degisenOnay.length > 0 && <span className="text-amber-400"> ({degisenOnay.length} değiştirilerek)</span>} · <span className="text-red-400 font-semibold">{redSayisi} red</span>
            {kalan > 0 && <> · <span className="text-amber-400 font-semibold">{kalan} karar bekliyor</span></>}
            {gecersizDegisiklik > 0 && <> · <span className="text-red-400 font-semibold">{gecersizDegisiklik} kalemde onaylanan miktar eksik</span></>}
            {secimOzeti && secimOzeti.hesaplanan > 0 && <span className="block mt-0.5" data-testid="secim-tutari">Onayladıklarınız: <TutarOzetiEtiketi o={secimOzeti} onEk="" /></span>}
          </p>
          <button onClick={() => setOnay(true)} disabled={kalan > 0 || gecersizDegisiklik > 0 || birlesikGecersiz > 0 || kaydediliyor}
            title={kalan > 0 ? "Her kalem için Onayla, Değiştir ya da Reddet seçin" : gecersizDegisiklik > 0 ? "Değiştirilen kalemlerde onaylanan miktarı yazın" : undefined}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-semibold text-white disabled:opacity-40 disabled:cursor-not-allowed hover:brightness-110"
            style={{ backgroundColor: ACCENT }}>
            {kaydediliyor ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />} Kararı kaydet ve gönder
          </button>
        </div>
        {hata && <p className="text-sm text-red-400" role="alert">{hata}</p>}
      </footer>

      <ConfirmDialog
        open={onay}
        onOpenChange={(a) => { if (!a) setOnay(false); }}
        title={`${liste.liste_no} kararı kaydedilsin mi?`}
        description={`${onaySayisi} kalem onaylanacak${miktariDegisen ? ` (${miktariDegisen} kalemin miktarı değiştirildi)` : ""}, ${redSayisi} kalem reddedilecek.${toplu ? ` Karar ${toplu.listeler.length} departmanın formuna birlikte kaydedilir; her departmanın sonucu (onaylı fişi)` : onaySayisi ? " Onaylananlardan satın alma fişi oluşur ve" : " Sonuç"} ${liste.test ? `yalnızca ${TEST_ALICISI} adresine (TEST)` : "execution@unex.com.tr adresine"} ${toplu ? "ayrı e-postayla" : "e-postayla"} gider; departman kendi bağlantısında görür. Karar sonradan değiştirilemez.`}
        confirmLabel="Evet, kaydet" cancelLabel="Vazgeç"
        onConfirm={kaydet} loading={kaydediliyor} loadingLabel="Kaydediliyor..."
      />
    </section>
  );
}

/** 28.11.2026: "Son sipariş: 14.11.2026 · 2 koli · Muhasebe" (tum departmanlarda en son onaylanan) */
function SonSiparisEtiketi({ s }: { s: SonSiparis }) {
  return (
    <span className="block text-[11px] leading-snug" style={{ color: TEXT_MUTED }} data-testid="son-siparis" title={s.liste_no ? `${s.liste_no} · ${s.departman}` : s.departman}>
      <History size={10} className="inline -mt-px mr-1" aria-hidden="true" />Son sipariş: <span className="text-slate-300">{sonSiparisYazi(s)}</span>
    </span>
  );
}

/** 29.11.2026: tedarikci urun kodu + adi + tahmini tutar (site fiyati, KDV dahil; teklif degil). */
function TedarikciKodEtiketi({ kodlar, urun, tedarikci, miktar, birim }: { kodlar: Map<string, TedarikciUrunu>; urun: string; tedarikci: string | null | undefined; miktar: number; birim: string }) {
  const u = tedarikciUrunuBul(kodlar, urun, tedarikci);
  if (!u) return null;
  const h = tedarikciSiparisHesabi(miktar, birim, u);
  const tarih = u.tedarikci_fiyat_tarihi ? u.tedarikci_fiyat_tarihi.split("-").reverse().join(".") : "";
  const ad = <><b className="text-sky-300">{u.tedarikci ? `${u.tedarikci} ` : ""}{u.tedarikci_kodu}</b>{u.tedarikci_urun_adi ? ` · ${u.tedarikci_urun_adi}` : ""}</>;
  return (
    <span className="block text-[11px] leading-snug" style={{ color: TEXT_MUTED }} data-testid="tedarikci-kod"
      title={`Site fiyatı, KDV dahil${tarih ? ` (${tarih})` : ""}. Teklif değildir.`}>
      <Tag size={10} className="inline -mt-px mr-1" aria-hidden="true" />
      {u.tedarikci_url ? <a href={u.tedarikci_url} target="_blank" rel="noopener noreferrer" className="hover:underline">{ad}</a> : ad}
      {birimFiyatYazi(u) && <span> · {birimFiyatYazi(u)}</span>}
      {h.tutar !== null && <span className="text-slate-300"> · ≈ {tlYaz(h.tutar)}</span>}
      {h.donusum && <span> · {h.donusum}</span>}
      {h.uyari && <span className="text-amber-400"> · {h.uyari}</span>}
    </span>
  );
}

/** 29.11.2026: tedarikci grubunun tahmini toplami (site fiyati, KDV dahil). Kodlu urun yoksa gosterilmez.
 * 01.12.2026: indirim varsa "Genel toplam · Indirim · Indirimli toplam". */
function TahminiToplamEtiketi({ satirlar, kodlar, indirim = 0, ekler, teklif }: { satirlar: { urun: string; miktar: number; birim: string; tedarikci?: string | null }[]; kodlar: Map<string, TedarikciUrunu>; indirim?: number; ekler?: SepetEkSatiri[]; teklif?: number | string | null }) {
  const o = tutarOzeti(tahminiToplam(satirlar, kodlar), indirim, ekler?.length ? sepetEkToplami(ekler) : null);
  return <TutarOzetiEtiketi o={o} teklif={teklifKarsilastir(o.net, teklif)} />;
}

/** 01.12.2026: o.ek > 0 ise "Sepet toplamı" (onceden onayli sepet kalemleri dahil); teklif girildiyse tutuyor / fark. */
function TutarOzetiEtiketi({ o, onEk = "·", teklif }: { o: TutarOzeti; onEk?: string; teklif?: TeklifKarsilastirma | null }) {
  if (!o.hesaplanan) return null;
  return (
    <span className="text-xs" style={{ color: TEXT_MUTED }} data-testid="tahmini-toplam" title="Tedarikçi sitesindeki liste fiyatlarıyla, KDV dahil.">
      {onEk} {o.ek > 0 ? "Sepet toplamı" : o.indirim > 0 ? "Genel toplam" : "Tahmini"} <b className="text-white tabular-nums whitespace-nowrap">{tlYaz(o.brut)}</b>
      {o.ek > 0 && <span className="whitespace-nowrap"> (önceden onaylı <span className="text-emerald-400 tabular-nums">+{tlYaz(o.ek)}</span> dahil)</span>}
      {o.indirim > 0 && <> · İndirim <b className="text-emerald-400 tabular-nums whitespace-nowrap">−{tlYaz(o.indirim)}</b> · İndirimli <b className="text-white tabular-nums whitespace-nowrap" data-testid="indirimli-toplam">{tlYaz(o.net)}</b></>}
      {teklif ? <> · <TeklifRozeti k={teklif} /></> : <>{" "}<span className="text-[10.5px] whitespace-nowrap">(site fiyatı, KDV dahil{o.eksik ? ` · ${o.eksik} satır fiyatsız` : ""})</span></>}
    </span>
  );
}

/** 01.12.2026: tedarikci teklifi ile hesap tutuyor mu */
function TeklifRozeti({ k }: { k: TeklifKarsilastirma }) {
  return (
    <span className={`inline-flex items-center gap-1 px-1.5 py-px rounded text-[11px] font-semibold whitespace-nowrap ${k.tutuyor ? "bg-emerald-500/15 text-emerald-400" : "bg-red-500/15 text-red-400"}`} data-testid="teklif-durumu">
      {k.tutuyor ? <CheckCircle2 size={11} /> : <AlertTriangle size={11} />} {teklifYazi(k)}
    </span>
  );
}

/** 01.12.2026 sepet mutabakati: sepette olan, ONCEDEN ONAYLANMIS kalemler (bilgi satiri; karar gerekmez). */
function SepetEkSatirlari({ ekler, sinif = "", baslik = true }: { ekler: SepetEkSatiri[]; sinif?: string; baslik?: boolean }) {
  if (!ekler.length) return null;
  return (
    <ul className={`divide-y border-b ${sinif}`} style={{ borderColor: CARD_BORDER, backgroundColor: "rgba(16,185,129,0.04)" }} data-testid="sepet-ekleri">
      {baslik && (
        <li className="px-4 sm:px-5 py-1.5 text-[11px] font-semibold uppercase tracking-wide text-emerald-400" style={{ borderColor: CARD_BORDER }}>
          Sepette · önceden onaylı ({ekler.length}) <span className="normal-case tracking-normal font-normal" style={{ color: TEXT_MUTED }}>· karar gerekmez, sipariş tutarına dahil</span>
        </li>
      )}
      {ekler.map((s) => (
        <li key={s.ek.kalem_id} className="px-4 sm:px-5 py-1.5 grid grid-cols-[minmax(0,1fr)_auto] sm:grid-cols-[minmax(0,1fr)_120px_120px] gap-x-3 items-center text-sm" style={{ borderColor: CARD_BORDER }} data-testid="sepet-eki">
          <span className="min-w-0 break-words text-white">
            {s.ek.urun || s.u?.tedarikci_urun_adi || s.ek.tedarikci_kodu}
            <span className="ml-1.5 align-middle text-[9px] font-bold px-1 py-px rounded bg-emerald-500/15 text-emerald-400 whitespace-nowrap">ÖNCEDEN ONAYLI</span>
            <span className="block text-[11px] leading-snug" style={{ color: TEXT_MUTED }}>
              <Tag size={10} className="inline -mt-px mr-1" aria-hidden="true" /><b className="text-sky-300">{s.u?.tedarikci ? `${s.u.tedarikci} ` : ""}{s.ek.tedarikci_kodu}</b>{s.u?.tedarikci_urun_adi ? ` · ${s.u.tedarikci_urun_adi}` : ""}{s.u && birimFiyatYazi(s.u) ? ` · ${birimFiyatYazi(s.u)}` : ""}
            </span>
            <span className="block text-[11px] leading-snug" style={{ color: TEXT_MUTED }}><CheckCheck size={10} className="inline -mt-px mr-1 text-emerald-400" aria-hidden="true" />Onay: {sepetEkKaynagi(s.ek)}</span>
          </span>
          <span className="text-right font-semibold text-white whitespace-nowrap tabular-nums">{miktarBirim({ miktar: s.miktar, birim: s.birim as SaKalem["birim"] })}</span>
          <span className="hidden sm:block text-right tabular-nums text-white whitespace-nowrap">{s.tutar !== null ? tlYaz(s.tutar) : "—"}</span>
        </li>
      ))}
    </ul>
  );
}

/** 01.12.2026: on onaydaki formun kalemi - urun adi / miktar / birim duzeltme (Burak Bey'e sunmadan once).
 * Kullanici: "on onay kisminda adet kismini ve urun kisimlarinda duzenleme yapilabilmeli."
 * Kurallari veritabani uygular (sa_on_onay_kalem_duzenle); eski hal degisiklik gecmisine duser. */
function OnOnayKalemSatiri({ k, kodlar, kilitli, sonKalem, listeNo, onKaydedildi }: { k: SaKalem; kodlar: Map<string, TedarikciUrunu>; kilitli: boolean; sonKalem: boolean; listeNo: string; onKaydedildi: (mesaj: string, tur: "success" | "error") => void }) {
  const ilkMiktar = () => String(Number(k.miktar)).replace(".", ",");
  const [duzenle, setDuzenle] = useState(false);
  const [urun, setUrun] = useState(k.urun);
  const [miktar, setMiktar] = useState(ilkMiktar);
  const [birim, setBirim] = useState<string>(k.birim);
  const [calisiyor, setCalisiyor] = useState(false);
  const [hata, setHata] = useState<string | null>(null);
  const urunTemiz = urun.replace(/\s+/g, " ").trim();
  const m = miktarOku(miktar);
  const urunHatali = urunTemiz.length < 2 || urunTemiz.length > 200;
  const degisti = urunTemiz !== k.urun || m !== Number(k.miktar) || birim !== k.birim;
  const ac = () => { setUrun(k.urun); setMiktar(ilkMiktar()); setBirim(k.birim); setHata(null); setDuzenle(true); };
  const kaydet = async () => {
    if (urunHatali || m === null || !degisti || calisiyor) return;
    setCalisiyor(true);
    setHata(null);
    const r = await satinAlmaCagir<{ liste_no: string }>({ islem: "on_onay_kalem_duzenle", kalem_id: k.id, urun: urunTemiz, miktar: m, birim }, true);
    setCalisiyor(false);
    if (!r.ok) { setHata(r.hata); return; }
    setDuzenle(false);
    onKaydedildi(`${r.veri.liste_no} · ${urunTemiz} güncellendi (${miktarBirim({ miktar: m, birim: birim as SaKalem["birim"] })}).`, "success");
  };
  const tus = (e: React.KeyboardEvent) => { if (e.key === "Enter") kaydet(); if (e.key === "Escape") setDuzenle(false); };
  // 01.12.2026: on onayda kalem silme (kullanici: "On onayda urun silebilmeliyim"); formun son kalemi silinmez
  const [silOnay, setSilOnay] = useState(false);
  const sil = async () => {
    setCalisiyor(true);
    const r = await satinAlmaCagir<{ liste_no: string }>({ islem: "on_onay_kalem_sil", kalem_id: k.id }, true);
    setCalisiyor(false);
    setSilOnay(false);
    if (!r.ok) { onKaydedildi(r.hata, "error"); return; }
    onKaydedildi(`${r.veri.liste_no} · ${k.urun} formdan kaldırıldı.`, "success");
  };
  return (
    <li className="px-4 sm:px-5 py-1.5 text-sm" style={{ borderColor: CARD_BORDER, ...(duzenle ? { backgroundColor: "rgba(245,158,11,0.05)" } : {}) }} data-testid="on-onay-kalem">
      <div className="grid grid-cols-[minmax(0,1fr)_auto_auto_auto] sm:grid-cols-[minmax(0,1fr)_140px_120px_160px_32px_32px] gap-x-2 sm:gap-x-3 items-center">
        <span className="text-white break-words">{k.urun}{k.aciliyet === "acil" && <span className="ml-1.5 align-middle text-[9px] font-bold px-1 py-px rounded bg-red-500/15 text-red-400">ACİL</span>}{k.aciklama && <span className="block text-[11px]" style={{ color: TEXT_MUTED }}>{k.aciklama}</span>}
          <TedarikciKodEtiketi kodlar={kodlar} urun={k.urun} tedarikci={k.tedarikci} miktar={Number(k.miktar)} birim={k.birim} />
        </span>
        <span className="hidden sm:block text-xs truncate" style={{ color: TEXT_MUTED }}>{k.tedarikci || "-"}</span>
        <span className="text-right font-semibold text-white whitespace-nowrap tabular-nums">{miktarBirim(k)}</span>
        <span className="hidden sm:block text-xs truncate" style={{ color: TEXT_MUTED }}>{k.talep_eden}</span>
        <button onClick={() => (duzenle ? setDuzenle(false) : ac())} disabled={kilitli || calisiyor} aria-expanded={duzenle} aria-label={`${k.urun} kalemini düzenle`} title="Ürün adını, miktarı ya da birimi düzenle" data-testid="kalem-duzenle"
          className="justify-self-end inline-flex items-center justify-center w-7 h-7 rounded-md border hover:bg-white/5 disabled:opacity-40"
          style={{ borderColor: duzenle ? "rgba(245,158,11,0.5)" : CARD_BORDER, color: duzenle ? "#FBBF24" : TEXT_MUTED }}>
          <Pencil size={12} />
        </button>
        <button onClick={() => setSilOnay(true)} disabled={kilitli || calisiyor || sonKalem} aria-label={`${k.urun} kalemini formdan kaldır`} data-testid="kalem-sil"
          title={sonKalem ? "Formdaki son kalem silinemez; bu formu toplu listeye eklemeyin (işaretini kaldırın)" : "Kalemi formdan kaldır"}
          className="justify-self-end inline-flex items-center justify-center w-7 h-7 rounded-md border hover:bg-red-500/10 hover:text-red-400 disabled:opacity-40 disabled:hover:bg-transparent"
          style={{ borderColor: CARD_BORDER, color: TEXT_MUTED }}>
          <Trash2 size={12} />
        </button>
      </div>
      {duzenle && (
        <div className="mt-1.5 flex flex-wrap items-center gap-2" data-testid="kalem-duzenle-alani">
          <input value={urun} onChange={(e) => setUrun(e.target.value)} onKeyDown={tus} autoFocus maxLength={200} aria-label="Ürün adı" placeholder="Ürün adı"
            className="flex-1 min-w-[220px] px-2.5 py-1 border rounded-md text-xs text-white focus:outline-none focus:ring-2 focus:ring-amber-500/30"
            style={{ ...girdiStil, ...(urunHatali ? { borderColor: "rgba(239,68,68,0.6)" } : {}) }} />
          <input value={miktar} onChange={(e) => setMiktar(e.target.value)} onKeyDown={tus} inputMode="decimal" maxLength={12} aria-label="Miktar"
            className="w-20 px-2 py-1 border rounded-md text-xs text-right tabular-nums text-white focus:outline-none focus:ring-2 focus:ring-amber-500/30"
            style={{ ...girdiStil, ...(m === null ? { borderColor: "rgba(239,68,68,0.6)" } : {}) }} />
          <select value={birim} onChange={(e) => setBirim(e.target.value)} aria-label="Birim"
            className="px-2 py-1 border rounded-md text-xs text-white focus:outline-none focus:ring-2 focus:ring-amber-500/30" style={girdiStil}>
            {Object.entries(BIRIMLER).map(([deger, ad]) => <option key={deger} value={deger}>{ad}</option>)}
          </select>
          <button onClick={kaydet} disabled={urunHatali || m === null || !degisti || calisiyor} data-testid="kalem-kaydet"
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold text-white disabled:opacity-40" style={{ backgroundColor: ACCENT }}>
            {calisiyor ? <Loader2 size={12} className="animate-spin" /> : <Check size={12} />} Kaydet
          </button>
          <button onClick={() => setDuzenle(false)} disabled={calisiyor} className="px-2.5 py-1 rounded-md text-xs border hover:bg-white/5" style={{ borderColor: CARD_BORDER, color: TEXT_MUTED }}>Vazgeç</button>
          {urunHatali && <span className="text-[11px] text-red-400">Ürün adı 2–200 karakter olmalı</span>}
          {!urunHatali && m === null && <span className="text-[11px] text-red-400">Miktarı sayı olarak yazın (ör. 2 ya da 2,5)</span>}
          {hata && <span className="w-full text-[11px] text-red-400" role="alert">{hata}</span>}
          <span className="w-full text-[11px]" style={{ color: TEXT_MUTED }}>Değişiklik bu formda kalır ve değişiklik geçmişine kaydedilir; talep eden ve tedarikçi değişmez.</span>
        </div>
      )}
      <ConfirmDialog
        open={silOnay}
        onOpenChange={(a) => { if (!a && !calisiyor) setSilOnay(false); }}
        title={`${k.urun} formdan kaldırılsın mı?`}
        description={`${listeNo} formundan ${miktarBirim(k)} ${k.urun} (${k.talep_eden}) kaldırılır ve Burak Bey'in onay listesine girmez. Silinen kalem değişiklik geçmişinde saklanır. Bu işlem mail göndermez.`}
        confirmLabel="Evet, kaldır" cancelLabel="Vazgeç"
        onConfirm={sil} loading={calisiyor} loadingLabel="Kaldırılıyor..."
      />
    </li>
  );
}

/**
 * 01.12.2026 SEPET MUTABAKATI: tedarikci sepetinde olan, ONCEDEN ONAYLANMIS ve henuz alinmamis kalemler.
 * Kalem (onayli fis) + tedarikcinin urun kodu + sepetteki miktar (tedarikci biriminde). Urun adi katalogda
 * varsa kod ve miktar kendiliginden gelir ("A5 KANTAR ETIKETI" gibi farkli adlarda kodu siz secersiniz).
 */
function SepetEkDuzenleyici({ tedarikci, girdiler, satirlar, adaylar, kodlar, urunler, kullanilan, kilitli, onDegis }: {
  tedarikci: string; girdiler: SepetEkGirdisi[]; satirlar: SepetEkSatiri[]; adaylar: OnayliKalem[];
  kodlar: Map<string, TedarikciUrunu>; urunler: TedarikciUrunu[]; kullanilan: Set<string>; kilitli: boolean;
  onDegis: (yeni: SepetEkGirdisi[]) => void;
}) {
  const katalog = useMemo(() => tedarikciKatalogu(urunler, tedarikci), [urunler, tedarikci]);
  const fisler = useMemo(() => {
    const m = new Map<string, OnayliKalem[]>();
    for (const a of adaylar) { const n = a.l.liste_no || a.l.id; if (!m.has(n)) m.set(n, []); m.get(n)!.push(a); }
    return Array.from(m.entries());
  }, [adaylar]);
  if (!katalog.length) return null;
  const guncelle = (i: number, yama: Partial<SepetEkGirdisi>) => onDegis(girdiler.map((g, j) => (j === i ? { ...g, ...yama } : g)));
  const kalemSec = (i: number, kalemId: string) => {
    const a = adaylar.find((x) => x.k.id === kalemId);
    const yama: Partial<SepetEkGirdisi> = { kalem_id: kalemId };
    if (a && !girdiler[i].kod) {
      // Ayni adli urun katalogda varsa kod + tedarikci birimine cevrilmis miktar
      const u = tedarikciUrunuBul(kodlar, a.k.urun, tedarikci);
      if (u) {
        yama.kod = u.tedarikci_kodu;
        const h = tedarikciSiparisHesabi(Number(onayliMiktar(a.k)), a.k.birim, u);
        if (h.tutar !== null) yama.miktar = String(h.miktar).replace(".", ",");
      }
    }
    guncelle(i, yama);
  };
  const toplam = sepetEkToplami(satirlar);
  return (
    <div className="mt-1 rounded-lg border px-3 py-2" style={{ borderColor: CARD_BORDER, backgroundColor: "rgba(16,185,129,0.03)" }} data-testid="sepet-duzenleyici">
      {girdiler.length > 0 && (
        <ul className="space-y-1.5 mb-2">
          {girdiler.map((g, i) => {
            const u = katalog.find((x) => x.tedarikci_kodu === g.kod) || null;
            const sat = satirlar.find((x) => x.ek.kalem_id === g.kalem_id && x.ek.tedarikci_kodu === g.kod);
            const mHatali = g.miktar.trim() !== "" && miktarOku(g.miktar) === null;
            return (
              <li key={g.anahtar} className="flex flex-wrap items-center gap-1.5" data-testid="sepet-eki-girdi">
                <span className="text-[9px] font-bold px-1 py-px rounded bg-emerald-500/15 text-emerald-400 whitespace-nowrap">ÖNCEDEN ONAYLI</span>
                <select value={g.kalem_id} onChange={(e) => kalemSec(i, e.target.value)} disabled={kilitli} aria-label="Önceden onaylı kalem"
                  className="flex-1 min-w-[220px] max-w-[340px] px-2 py-1 border rounded-md text-xs text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
                  style={{ ...girdiStil, ...(!g.kalem_id ? { borderColor: "rgba(245,158,11,0.5)" } : {}) }}>
                  <option value="">Onaylı fişten kalem seçin…</option>
                  {fisler.map(([no, ks]) => (
                    <optgroup key={no} label={`${no} · ${departmanKisaAd(ks[0].l.departman)} · onay ${saTarih(ks[0].l.karar_zamani).split(" ")[0]}`}>
                      {ks.map(({ k }) => <option key={k.id} value={k.id} disabled={k.id !== g.kalem_id && kullanilan.has(k.id)}>{k.urun} — {onayliMiktarBirim(k)}</option>)}
                    </optgroup>
                  ))}
                </select>
                <span className="text-[11px]" style={{ color: TEXT_MUTED }}>→</span>
                <select value={g.kod} onChange={(e) => guncelle(i, { kod: e.target.value })} disabled={kilitli} aria-label={`${tedarikci} ürünü`}
                  className="flex-1 min-w-[220px] max-w-[360px] px-2 py-1 border rounded-md text-xs text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
                  style={{ ...girdiStil, ...(!g.kod ? { borderColor: "rgba(245,158,11,0.5)" } : {}) }}>
                  <option value="">{tedarikci} ürünü seçin…</option>
                  {katalog.map((x) => <option key={x.tedarikci_kodu} value={x.tedarikci_kodu}>{x.tedarikci_kodu} · {x.tedarikci_urun_adi || x.ad_norm}{birimFiyatYazi(x) ? ` (${birimFiyatYazi(x)})` : ""}</option>)}
                </select>
                <input value={g.miktar} onChange={(e) => guncelle(i, { miktar: e.target.value })} disabled={kilitli} inputMode="decimal" maxLength={10} aria-label="Sepetteki miktar"
                  className="w-16 px-2 py-1 border rounded-md text-xs text-right tabular-nums text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
                  style={{ ...girdiStil, ...(mHatali || !g.miktar.trim() ? { borderColor: "rgba(239,68,68,0.6)" } : {}) }} />
                <span className="text-xs" style={{ color: TEXT_MUTED }}>{u ? (BIRIMLER as Record<string, string>)[u.tedarikci_birim || "adet"] ?? u.tedarikci_birim : ""}</span>
                <span className="text-xs tabular-nums text-white whitespace-nowrap min-w-[78px] text-right">{sat?.tutar !== null && sat?.tutar !== undefined ? tlYaz(sat.tutar) : "—"}</span>
                <button onClick={() => onDegis(girdiler.filter((_, j) => j !== i))} disabled={kilitli} aria-label="Sepet kalemini kaldır" title="Kaldır"
                  className="inline-flex items-center justify-center w-6 h-6 rounded-md border hover:bg-red-500/10 hover:text-red-400 disabled:opacity-40" style={{ borderColor: CARD_BORDER, color: TEXT_MUTED }}>
                  <X size={12} />
                </button>
              </li>
            );
          })}
        </ul>
      )}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <button onClick={() => onDegis([...girdiler, { anahtar: `${Date.now()}-${girdiler.length}`, kalem_id: "", kod: "", miktar: "1" }])}
          disabled={kilitli || adaylar.length === 0 || girdiler.length >= 50} data-testid="sepet-eki-ekle"
          title={adaylar.length === 0 ? "Onaylanmış ve henüz alınmamış kalem yok" : undefined}
          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium border border-emerald-500/40 text-emerald-400 hover:bg-emerald-500/10 disabled:opacity-40">
          <Plus size={11} /> Önceden onaylı kalem ekle
        </button>
        <span className="text-[11px]" style={{ color: TEXT_MUTED }}>
          {satirlar.length > 0
            ? <>Sepette önceden onaylı {satirlar.length} kalem · <span className="text-emerald-400 tabular-nums">{tlYaz(toplam.toplam)}</span> genel toplama dahil</>
            : `${tedarikci} sepetinde bu listede olmayan, daha önce onaylanmış kalem varsa ekleyin.`}
        </span>
      </div>
    </div>
  );
}

/** 01.12.2026: toplu liste karar ekraninda tedarikci indirimini gir / duzelt (karar verilmeden once). */
function IndirimDuzenle({ tedarikci, indirimler, brut, onKaydet }: { tedarikci: string; indirimler: Indirimler; brut: number; onKaydet: (i: Indirimler) => Promise<boolean> }) {
  const mevcut = indirimBul(indirimler, tedarikci);
  const [acik, setAcik] = useState(false);
  const [metin, setMetin] = useState("");
  const [calisiyor, setCalisiyor] = useState(false);
  const n = indirimMetniOku(metin);
  const hata = n === null ? "TL olarak yazın (ör. 500 ya da 1.250,50)" : n > brut ? "İndirim genel toplamdan büyük olamaz" : null;
  const kaydet = async () => {
    if (hata || n === null) return;
    const yeni: Indirimler = Object.fromEntries(Object.entries(indirimler).filter(([ad]) => urunNorm(ad) !== urunNorm(tedarikci)));
    if (n > 0) yeni[tedarikci] = n;
    setCalisiyor(true);
    const ok = await onKaydet(yeni);
    setCalisiyor(false);
    if (ok) setAcik(false);
  };
  if (!acik) {
    return (
      <button onClick={() => { setMetin(mevcut ? mevcut.toLocaleString("tr-TR", { maximumFractionDigits: 2 }) : ""); setAcik(true); }} data-testid="indirim-duzenle"
        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium border hover:bg-white/5" style={{ borderColor: CARD_BORDER, color: TEXT_MUTED }}>
        <Tag size={11} /> {mevcut ? "İndirimi düzelt" : "İndirim gir"}
      </button>
    );
  }
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5" data-testid="indirim-alani">
      <label className="inline-flex items-center gap-1 text-[11px]" style={{ color: TEXT_MUTED }}>
        İndirim
        <input value={metin} onChange={(e) => setMetin(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") kaydet(); if (e.key === "Escape") setAcik(false); }}
          autoFocus inputMode="decimal" maxLength={14} placeholder="0,00" aria-label={`${tedarikci} indirimi (TL)`}
          className="w-24 px-2 py-0.5 border rounded-md text-xs text-right tabular-nums text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
          style={{ ...girdiStil, ...(hata ? { borderColor: "rgba(239,68,68,0.6)" } : {}) }} /> TL
      </label>
      <button onClick={kaydet} disabled={!!hata || calisiyor} className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold text-white disabled:opacity-40" style={{ backgroundColor: ACCENT }}>
        {calisiyor ? <Loader2 size={11} className="animate-spin" /> : <Check size={11} />} Kaydet
      </button>
      <button onClick={() => setAcik(false)} disabled={calisiyor} className="px-2 py-0.5 rounded-md text-[11px] border hover:bg-white/5" style={{ borderColor: CARD_BORDER, color: TEXT_MUTED }}>Vazgeç</button>
      {hata && metin.trim() !== "" && <span className="text-[11px] text-red-400">{hata}</span>}
    </span>
  );
}

/** 01.12.2026: tedarikci grubunun satirlari (birlesik toplam miktarla) -> tahmini toplam girdisi */
const grupTutarGirdisi = (kalemler: SaKalem[]) => birlesikSatirlar(kalemler.map((k) => ({ k, departman: "" })))
  .map((b) => ({ urun: b.k.urun, miktar: b.toplam, birim: b.k.birim, tedarikci: b.k.tedarikci }));

/** 28.11.2026: birlesik satirda departman paylari ("Muhasebe 3 · Unex Lidaş 1") */
function PayCipleri({ b }: { b: BirlesikSatir<{ k: SaKalem; departman: string }> }) {
  const tek = b.paylar.length === 1;
  return (
    <span className="flex flex-wrap gap-1" data-testid="departman-paylari">
      {b.paylar.map(({ k, departman }) => (
        <span key={k.id} className="inline-flex items-center gap-1 px-1.5 py-px rounded text-[11px] whitespace-nowrap bg-white/5" style={{ color: TEXT_MUTED }}
          title={`${departman} · ${k.talep_eden}${k.aciklama ? ` · ${k.aciklama}` : ""}`}>
          <span className="text-white font-medium">{departmanKisaAd(departman)}</span>{!tek && <span className="tabular-nums">{miktarYaz(k.miktar)}</span>}
        </span>
      ))}
    </span>
  );
}

/** 28.11.2026: Unex logolu tedarikci siparis listesi PDF (Avansas temsilcisine eklenecek liste). */
function TedarikciPdfDugmesi({ kalemler, tedarikci, belgeNo, onizleme, kodlar, indirim = 0, ekler }: { kalemler: SaKalem[]; tedarikci: string; belgeNo: string; onizleme: boolean; kodlar?: Map<string, TedarikciUrunu>; indirim?: number; ekler?: SepetEkSatiri[] }) {
  const [calisiyor, setCalisiyor] = useState(false);
  const { showToast } = useToast();
  // 01.12.2026: sepetteki onceden onayli kalemler de listeye girer (tedarikci sepetiyle birebir)
  const liste = useMemo(() => {
    const l = tedarikciListeleri(kalemler, onizleme ? "onizleme" : "onayli", kodlar).find((t) => t.tedarikci === tedarikci);
    return l && ekler?.length ? { ...l, satirlar: [...l.satirlar, ...sepetEkTedarikciSatirlari(ekler)] } : l;
  }, [kalemler, tedarikci, onizleme, kodlar, ekler]);
  if (!liste || !liste.satirlar.length) return null;
  const indir = async () => {
    setCalisiyor(true);
    try {
      const { indirTedarikciPdf } = await import("@/lib/satin-alma/tedarikci-pdf");
      indirTedarikciPdf(liste, { belgeNo, onizleme, indirim });
    } catch {
      showToast("PDF oluşturulamadı. Sayfayı yenileyip tekrar deneyin.", "error");
    }
    setCalisiyor(false);
  };
  return (
    <button onClick={indir} disabled={calisiyor} data-testid="tedarikci-pdf"
      title={onizleme ? "Karar öncesi miktarlarla, ÖNİZLEME filigranlı" : "Onaylanan kalemler ve miktarlarla"}
      className="ml-auto inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium border hover:bg-white/5 disabled:opacity-50" style={{ borderColor: CARD_BORDER, color: TEXT_MUTED }}>
      {calisiyor ? <Loader2 size={12} className="animate-spin" /> : <FileText size={12} />} {onizleme ? "Sipariş listesi önizle (PDF)" : "Sipariş listesi (PDF)"}
    </button>
  );
}

/** 28.11.2026: karari verilmis toplu listelerin tedarikci siparis listeleri (onaylanan miktarlarla, Unex logolu PDF).
 * Son 3 toplu liste; tedarikcisi olan onayli kalem yoksa gosterilmez. */
function TedarikciListeleriPaneli({ listeler, toplular, kodlar }: { listeler: Liste[]; toplular: TopluSatiri[]; kodlar: Map<string, TedarikciUrunu> }) {
  const bloklar = useMemo(() => toplular.slice(0, 10).map((t) => {
    const formlar = listeler.filter((l) => l.toplu_id === t.id && l.durum === "sonuclandi");
    const kalemler = formlar.flatMap((l) => l.kalemler);
    return { t, kalemler, tedarikciler: tedarikciListeleri(kalemler, "onayli") };
  }).filter((b) => b.tedarikciler.length > 0).slice(0, 3), [listeler, toplular]);
  if (!bloklar.length) return null;
  return (
    <section className="rounded-xl border overflow-hidden mb-4" style={kartStil} data-testid="tedarikci-listeleri">
      <header className="px-4 sm:px-5 py-3 border-b" style={{ borderColor: CARD_BORDER, backgroundColor: ROW_HEADER_BG }}>
        <p className="text-sm font-bold text-white">Tedarikçi sipariş listeleri</p>
        <p className="text-xs mt-0.5" style={{ color: TEXT_MUTED }}>Onaylanan kalemler tedarikçiye göre, aynı ürünler birleşik ve departman bilgisi olmadan. Unex logolu PDF&apos;i indirip tedarikçinin müşteri temsilcisine ekleyebilirsiniz.</p>
      </header>
      <ul className="divide-y" style={{ borderColor: CARD_BORDER }}>
        {bloklar.map(({ t, kalemler, tedarikciler }) => (
          <li key={t.id} className="px-4 sm:px-5 py-2.5 flex flex-wrap items-center gap-x-3 gap-y-2" style={{ borderColor: CARD_BORDER }}>
            <span className="text-sm text-white font-semibold font-mono">{t.toplu_no}</span>
            <span className="text-xs" style={{ color: TEXT_MUTED }}>{saTarih(t.olusturma)}</span>
            <span className="flex flex-wrap gap-1.5 ml-auto">
              {tedarikciler.map((x) => (
                <span key={x.tedarikci} className="inline-flex items-center gap-1.5 text-xs" style={{ color: TEXT_MUTED }}>
                  <span className="text-white">{x.tedarikci}</span> · {x.satirlar.length} satır
                  <TedarikciPdfDugmesi kalemler={kalemler} tedarikci={x.tedarikci} belgeNo={t.toplu_no} onizleme={false} kodlar={kodlar} indirim={indirimBul(t.indirimler, x.tedarikci)}
                    ekler={sepetEkSatirlari(sepetBul(t.sepet, x.tedarikci)?.ekler, kodlar.values(), x.tedarikci)} />
                </span>
              ))}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Gecen haftaya gore rozet (14.11.2026) */
function HaftaRozetiEtiketi({ r }: { r: HaftaRozeti }) {
  const renk: Record<HaftaRozeti["tur"], string> = {
    yeni: "bg-sky-500/15 text-sky-300", artti: "bg-amber-500/15 text-amber-300", birim: "bg-amber-500/15 text-amber-300",
    red: "bg-red-500/15 text-red-300", azaldi: "bg-white/5 text-slate-300", ayni: "bg-white/5 text-slate-400", her_hafta: "bg-emerald-500/10 text-emerald-300",
  };
  return <span className={`ml-1.5 align-middle text-[10px] font-semibold px-1.5 py-px rounded whitespace-nowrap ${renk[r.tur]}`} data-testid="hafta-rozeti" data-tur={r.tur}>{r.metin}</span>;
}

/** Karar ekrani kalem notlari: form ici tekrar, diger departman, son 30 gun. */
function KalemNotSatirlari({ n }: { n: KalemNotlari }) {
  // Ayni formdaki eslesmeler tek satirda (ornegin "Klasör · 3 Adet, klasör · 2 Adet")
  const gruplar: { departman: string; liste_no: string | null; satirlar: KalemNotlari["digerleri"] }[] = [];
  for (const d of n.digerleri) {
    const g = gruplar.find((x) => x.liste_no === d.liste_no);
    if (g) g.satirlar.push(d); else gruplar.push({ departman: d.departman, liste_no: d.liste_no, satirlar: [d] });
  }
  const kalem = (x: SaKalem, benzer: boolean) => <>{benzer && <span className="opacity-80">Benzer · </span>}<b className="font-semibold">{x.urun}</b> · {miktarBirim(x)}</>;
  return (
    <ul className="mt-1 space-y-0.5 text-[11.5px] leading-snug">
      {n.formda > 0 && (
        <li className="flex items-start gap-1.5 text-amber-400"><AlertTriangle size={12} className="shrink-0 mt-px" /> Bu formda {n.formda + 1} kez geçiyor; tek kalem olarak onaylamayı düşünün.</li>
      )}
      {gruplar.slice(0, 3).map((g) => (
        <li key={`d-${g.liste_no}`} className="flex items-start gap-1.5 text-amber-300/90">
          <Layers size={12} className="shrink-0 mt-px" />
          <span className="min-w-0 break-words">Başka departmanda da onay bekliyor: <b className="font-semibold">{g.departman}</b> · {g.satirlar.map((d, i) => <React.Fragment key={d.kalem.id}>{i > 0 && ", "}{kalem(d.kalem, d.benzer)}</React.Fragment>)} <span style={{ color: TEXT_MUTED }}>({g.liste_no})</span></span>
        </li>
      ))}
      {gruplar.length > 3 && <li className="pl-[18px]" style={{ color: TEXT_MUTED }}>ve {gruplar.length - 3} form daha</li>}
      {n.son30.slice(0, 3).map((x) => (
        <li key={`s-${x.kalem.id}`} className="flex items-start gap-1.5 text-sky-300/90">
          <History size={12} className="shrink-0 mt-px" />
          <span className="min-w-0 break-words">Son 30 günde bu departmana onaylandı: {kalem(x.kalem, x.benzer)} · {saTarih(x.tarih).slice(0, 10)} <span style={{ color: TEXT_MUTED }}>({x.liste_no})</span></span>
        </li>
      ))}
      {n.son30.length > 3 && <li className="pl-[18px]" style={{ color: TEXT_MUTED }}>ve {n.son30.length - 3} onay daha</li>}
    </ul>
  );
}

function KalemBilgisi({ k }: { k: SaKalem }) {
  return (
    <div className="min-w-0 flex-1">
      <p className="text-[10px] font-semibold uppercase tracking-wide" style={{ color: TEXT_MUTED }}>{KATEGORILER[k.kategori] ?? k.kategori}</p>
      <p className="text-sm font-semibold text-white break-words">
        {k.urun}
        {k.aciliyet === "acil" && <span className="ml-2 align-middle text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-red-500/15 text-red-400">ACİL</span>}
      </p>
      <p className="text-sm" style={{ color: TEXT_MUTED }}><span className="font-semibold text-white">{onayliMiktarBirim(k)}</span>{miktarDegisti(k) && <span className="text-amber-400"> (talep {miktarBirim(k)})</span>} · {k.talep_eden}</p>
      {k.onay_notu && <p className="text-xs mt-0.5 font-semibold text-emerald-400 break-words">Onay notu: {k.onay_notu}</p>}
      {k.aciklama && <p className="text-xs mt-0.5 break-words" style={{ color: TEXT_MUTED }}>{k.aciklama}</p>}
      {k.tedarikci && <p className="text-xs mt-0.5" style={{ color: TEXT_MUTED }}>Tedarikçi: {k.tedarikci}</p>}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Cek listeleri (sonuclanan listeler)
// ---------------------------------------------------------------------------
/** Fisin teslim durumu (kalemlerden; cek_durumu ile ayni sonuc). */
function teslimDurumu(l: Liste): "red" | "bekliyor" | "tamamlandi" {
  // 05.12.2026: iptal edilen kalem teslim beklemez (lib/satin-alma/iptal.ts)
  return teslimDurumuHesapla(l.kalemler);
}

function CekRozeti({ l }: { l: Liste }) {
  const o = teslimOzeti(l.kalemler);
  const d = teslimDurumu(l);
  if (d === "red") return <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full whitespace-nowrap bg-red-500/10 text-red-400">Tamamı reddedildi</span>;
  if (d === "tamamlandi") return <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full whitespace-nowrap bg-emerald-500/10 text-emerald-400" data-testid="teslim-rozet">Teslim tamamlandı · {o.onay} kalem{o.iptal ? ` · ${o.iptal} iptal` : ""}</span>;
  return <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full whitespace-nowrap bg-amber-500/10 text-amber-400" data-testid="teslim-rozet">Teslim bekliyor · {o.kapanan}/{o.onay}</span>;
}

function CekListeleri({ listeler, departmanlar, hedef, onMailTekrar, onDegisti }: {
  listeler: Liste[]; departmanlar: Departman[]; hedef: string | null;
  onMailTekrar: (l: Liste, tur: "gonderim" | "sonuc") => Promise<void>;
  onDegisti: () => void;
}) {
  const [departman, setDepartman] = useState("");
  const [durum, setDurum] = useState<"" | "bekliyor" | "tamamlandi" | "red">("");
  const [acik, setAcik] = useState<string | null>(hedef);
  const [gonderiliyor, setGonderiliyor] = useState<string | null>(null);
  const { showToast } = useToast();
  const fisKopyala = async (l: Liste) => {
    if (!l.cek_token) return;
    try { await navigator.clipboard.writeText(cekAdresi(l.cek_token)); showToast(`${l.liste_no} fiş bağlantısı kopyalandı; ${l.departman} departmanına iletebilirsiniz.`, "success"); }
    catch { showToast("Kopyalanamadı; fişi açıp adres çubuğundan kopyalayın.", "error"); }
  };
  const gorunen = listeler.filter((l) =>
    (!departman || l.departman_id === departman) &&
    (!durum || teslimDurumu(l) === durum));

  if (listeler.length === 0) return <EmptyState icon={<CheckCircle2 size={40} />} title="Henüz onaylı fiş yok" description="Bir talebi onayladığınızda onaylanan kalemlerden satın alma fişi oluşur." />;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <select aria-label="Departman" value={departman} onChange={(e) => setDepartman(e.target.value)} className="px-3 py-1.5 border rounded-lg text-sm text-white" style={girdiStil}>
          <option value="">Tüm departmanlar</option>
          {departmanlar.map((d) => <option key={d.id} value={d.id}>{d.ad}</option>)}
        </select>
        <select aria-label="Durum" value={durum} onChange={(e) => setDurum(e.target.value as typeof durum)} className="px-3 py-1.5 border rounded-lg text-sm text-white" style={girdiStil}>
          <option value="">Tüm durumlar</option>
          <option value="bekliyor">Teslim bekleyen</option>
          <option value="tamamlandi">Teslim tamamlanan</option>
          <option value="red">Tamamı reddedildi</option>
        </select>
      </div>
      {gorunen.length === 0 ? <p className="text-sm py-6 text-center" style={{ color: TEXT_MUTED }}>Filtreye uyan liste yok.</p> : (
      <div className="rounded-xl border overflow-hidden" style={kartStil}>
        <ul className="divide-y" style={{ borderColor: CARD_BORDER }}>
          {gorunen.map((l) => {
            const o = listeOzeti(l);
            const acikMi = acik === l.id;
            return (
              <li key={l.id} id={`liste-${l.id}`} className="scroll-mt-4" style={{ borderColor: CARD_BORDER }}>
                <button onClick={() => setAcik(acikMi ? null : l.id)} aria-expanded={acikMi} className="w-full px-4 sm:px-5 py-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-left hover:bg-white/[0.02]">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-white">{l.departman} <span className="font-mono text-xs font-normal whitespace-nowrap" style={{ color: TEXT_MUTED }}>· {l.liste_no}</span>{l.test && <TestRozeti />}</p>
                    <p className="text-xs mt-0.5" style={{ color: TEXT_MUTED }}>Onay {saTarih(l.karar_zamani)}{l.karar_veren_email ? ` · ${l.karar_veren_email}` : ""} · {o.onay} onay{o.red ? ` · ${o.red} red` : ""}</p>
                  </div>
                  <CekRozeti l={l} />
                  {l.sonuc_maili === "hata" && <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-400 whitespace-nowrap">E-posta gitmedi</span>}
                  <ChevronDown size={15} className={`shrink-0 transition-transform ${acikMi ? "rotate-180" : ""}`} style={{ color: TEXT_MUTED }} />
                </button>
                {acikMi && (
                  <div className="px-4 sm:px-5 pb-4">
                    <p className="text-xs mb-2" style={{ color: TEXT_MUTED }}>Gönderen: <span className="text-white">{l.gonderen_ad}</span> · {saTarih(l.gonderim_zamani)}{l.karar_notu ? <> · Not: <span className="text-white">{l.karar_notu}</span></> : null}</p>
                    <TeslimPaneli l={l} onDegisti={onDegisti} />
                    <div className="mt-3 flex flex-wrap gap-2">
                      {l.cek_token && (
                        <>
                          <a href={cekAdresi(l.cek_token).replace("https://ihracatasistanim.com", "")} target="_blank" rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-white hover:brightness-110" style={{ backgroundColor: ACCENT }}>
                            <FileText size={12} /> Satın alma fişini aç
                          </a>
                          <button onClick={() => fisKopyala(l)} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border hover:bg-white/5" style={{ borderColor: CARD_BORDER, color: TEXT_MUTED }}>
                            <Copy size={12} /> Fiş bağlantısını kopyala
                          </button>
                        </>
                      )}
                      <button disabled={gonderiliyor === l.id} onClick={async () => { setGonderiliyor(l.id); await onMailTekrar(l, "sonuc"); setGonderiliyor(null); }}
                        title={l.sonuc_maili_hata || undefined}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium disabled:opacity-60 ${l.sonuc_maili === "hata" ? "bg-amber-500/10 text-amber-400 hover:bg-amber-500/20" : "border hover:bg-white/5"}`}
                        style={l.sonuc_maili === "hata" ? undefined : { borderColor: CARD_BORDER, color: TEXT_MUTED }}>
                        {gonderiliyor === l.id ? <Loader2 size={12} className="animate-spin" /> : <Mail size={12} />}
                        {o.onay ? "Fiş e-postasını yeniden gönder" : "Sonuç e-postasını yeniden gönder"}
                      </button>
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Teslim paneli (03.11.2026): fisin kalemleri + "Teslim edildi" isaretleme.
// Fis token'iyla edge "cek_isaretle" cagrilir (departmanin fis sayfasiyla AYNI yol);
// teslim alanin ad soyadi zorunlu (sunucuda da). Geri alma onay penceresiyle.
// ---------------------------------------------------------------------------
function TeslimPaneli({ l, onDegisti }: { l: Liste; onDegisti: () => void }) {
  const { showToast } = useToast();
  const [ad, setAd] = useState("");
  const [isleniyor, setIsleniyor] = useState<string | null>(null);
  const [geriAlinacak, setGeriAlinacak] = useState<SaKalem | null>(null);
  // 05.12.2026 iptal: neden secimi penceresi + iptali geri al onayi
  const [iptalEdilecek, setIptalEdilecek] = useState<SaKalem | null>(null);
  const [iptalNedeni, setIptalNedeni] = useState(IPTAL_NEDENLERI[0]);
  const [iptalGeriAlinacak, setIptalGeriAlinacak] = useState<SaKalem | null>(null);
  const bekleyen = l.kalemler.filter(teslimBekliyor);
  const iptalBilgi = (k: SaKalem) => k as SaKalem & IptalAlanlari;

  const cagir = async (k: SaKalem, alindi: boolean) => {
    if (!l.cek_token) { showToast("Bu fişin bağlantısı yok; teslim işaretlenemez.", "error"); return false; }
    const r = await satinAlmaCagir({ islem: "cek_isaretle", token: l.cek_token, kalem_id: k.id, alindi, ad: alindi ? adSoyadDuzelt(ad) : "" });
    if (!r.ok) { showToast(r.hata, "error"); return false; }
    return true;
  };
  const adKontrol = () => {
    if (adSoyadGecerli(ad)) return true;
    showToast("Teslim alan kişinin adını ve soyadını yazın.", "error");
    document.getElementById(`teslim-alan-${l.id}`)?.focus();
    return false;
  };
  const isaretle = async (k: SaKalem) => {
    if (!adKontrol()) return;
    setIsleniyor(k.id);
    if (await cagir(k, true)) showToast(`${k.urun} teslim edildi olarak işaretlendi (${adSoyadDuzelt(ad)}).`, "success");
    setIsleniyor(null); onDegisti();
  };
  const tumunu = async () => {
    if (!adKontrol()) return;
    setIsleniyor("hepsi");
    let n = 0;
    for (const k of bekleyen) { if (!(await cagir(k, true))) break; n++; }
    if (n) showToast(`${l.liste_no}: ${n} kalem teslim edildi olarak işaretlendi.`, "success");
    setIsleniyor(null); onDegisti();
  };
  const iptalEt = async () => {
    if (!iptalEdilecek) return;
    const neden = iptalNedeniDuzelt(iptalNedeni);
    if (!neden) { showToast("İptal nedenini yazın.", "error"); return; }
    setIsleniyor(iptalEdilecek.id);
    const hata = await kalemIptalEt(iptalEdilecek.id, true, neden);
    if (hata) showToast(hata, "error"); else showToast(`${iptalEdilecek.urun} iptal edildi (${neden}).`, "success");
    setIsleniyor(null); setIptalEdilecek(null); onDegisti();
  };
  const iptaliGeriAl = async () => {
    if (!iptalGeriAlinacak) return;
    setIsleniyor(iptalGeriAlinacak.id);
    const hata = await kalemIptalEt(iptalGeriAlinacak.id, false);
    if (hata) showToast(hata, "error"); else showToast(`${iptalGeriAlinacak.urun} iptali geri alındı; yeniden teslim bekliyor.`, "success");
    setIsleniyor(null); setIptalGeriAlinacak(null); onDegisti();
  };
  const geriAl = async () => {
    if (!geriAlinacak) return;
    setIsleniyor(geriAlinacak.id);
    if (await cagir(geriAlinacak, false)) showToast(`${geriAlinacak.urun} teslimi geri alındı.`, "success");
    setIsleniyor(null); setGeriAlinacak(null); onDegisti();
  };

  return (
    <>
      {bekleyen.length > 0 && l.cek_token && (
        <div className="mb-2 flex flex-wrap items-end gap-2 p-3 rounded-lg border" style={{ borderColor: CARD_BORDER, backgroundColor: ROW_HEADER_BG }}>
          <label className="flex-1 min-w-[180px] max-w-xs">
            <span className="block text-[10px] font-semibold uppercase tracking-wide mb-1" style={{ color: TEXT_MUTED }}>Teslim alan (ad soyad)</span>
            <input id={`teslim-alan-${l.id}`} value={ad} onChange={(e) => setAd(e.target.value)} maxLength={80} placeholder="Ad Soyad" autoComplete="off" className={girdiSinifi} style={girdiStil} />
          </label>
          <button onClick={tumunu} disabled={isleniyor !== null} data-testid="teslim-tumunu"
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold text-white hover:brightness-110 disabled:opacity-60" style={{ backgroundColor: ACCENT }}>
            {isleniyor === "hepsi" ? <Loader2 size={13} className="animate-spin" /> : <CheckCheck size={14} />} Tümünü teslim edildi ({bekleyen.length})
          </button>
          <p className="w-full text-[11px]" style={{ color: TEXT_MUTED }}>Departman da fiş bağlantısından teslim aldığı kalemleri kendisi işaretleyebilir.</p>
        </div>
      )}
      <ul className="divide-y rounded-lg border" style={{ borderColor: CARD_BORDER }}>
        {l.kalemler.map((k) => (
          <li key={k.id} className="px-3 py-2.5 flex flex-wrap sm:flex-nowrap items-start gap-3" style={{ borderColor: CARD_BORDER }} data-testid="teslim-kalem">
            {k.karar === "onaylandi"
              ? (k.alindi ? <PackageCheck size={18} className="shrink-0 mt-0.5 text-emerald-400" aria-label="Teslim edildi" />
                : iptalMi(iptalBilgi(k)) ? <Ban size={18} className="shrink-0 mt-0.5" style={{ color: TEXT_MUTED }} aria-label="İptal edildi" />
                : <Clock size={18} className="shrink-0 mt-0.5 text-amber-400" aria-label="Teslim bekliyor" />)
              : <XCircle size={18} className="shrink-0 mt-0.5 text-red-400" aria-label="Reddedildi" />}
            <KalemBilgisi k={k} />
            <div className="shrink-0 w-full sm:w-auto pl-[30px] sm:pl-0 sm:text-right">
              {k.karar !== "onaylandi" ? (
                <><span className="inline-flex items-center gap-1 text-xs font-semibold text-red-400">Reddedildi</span>{k.red_nedeni && <p className="text-xs mt-0.5 max-w-[220px]" style={{ color: TEXT_MUTED }}>{k.red_nedeni}</p>}</>
              ) : k.alindi ? (
                <>
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-400"><CheckCircle2 size={13} /> Teslim edildi</span>
                  <p className="text-[11px] mt-0.5" style={{ color: TEXT_MUTED }}>{saTarih(k.alinma_zamani)}{k.alan_ad ? <> · <span className="text-white">{k.alan_ad}</span></> : null}</p>
                  {l.cek_token && (
                    <button onClick={() => setGeriAlinacak(k)} disabled={isleniyor !== null} className="mt-1 inline-flex items-center gap-1 text-[11px] hover:text-white disabled:opacity-60" style={{ color: TEXT_MUTED }} aria-label={`${k.urun} teslimini geri al`}>
                      <Undo2 size={11} /> Geri al
                    </button>
                  )}
                </>
              ) : iptalMi(iptalBilgi(k)) ? (
                <>
                  <span className="inline-flex items-center gap-1 text-xs font-semibold" style={{ color: TEXT_MUTED }} data-testid="teslim-iptal"><Ban size={13} /> İptal edildi</span>
                  <p className="text-[11px] mt-0.5 max-w-[240px]" style={{ color: TEXT_MUTED }}>{iptalBilgi(k).iptal_nedeni}{iptalBilgi(k).iptal_zamani ? ` · ${saTarih(iptalBilgi(k).iptal_zamani)}` : ""}</p>
                  <button onClick={() => setIptalGeriAlinacak(k)} disabled={isleniyor !== null} className="mt-1 inline-flex items-center gap-1 text-[11px] hover:text-white disabled:opacity-60" style={{ color: TEXT_MUTED }} aria-label={`${k.urun} iptalini geri al`}>
                    <Undo2 size={11} /> İptali geri al
                  </button>
                </>
              ) : (
                <div className="inline-flex flex-wrap items-center gap-1.5 sm:justify-end">
                  {l.cek_token ? (
                    <button onClick={() => isaretle(k)} disabled={isleniyor !== null} data-testid="teslim-isaretle"
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold border hover:bg-emerald-500/10 disabled:opacity-60 whitespace-nowrap" style={{ borderColor: "rgba(16,185,129,0.4)", color: "#34D399" }}>
                      {isleniyor === k.id ? <Loader2 size={12} className="animate-spin" /> : <Check size={12} />} Teslim edildi
                    </button>
                  ) : <span className="text-xs font-semibold text-amber-400">Teslim bekliyor</span>}
                  <button onClick={() => { setIptalNedeni(IPTAL_NEDENLERI[0]); setIptalEdilecek(k); }} disabled={isleniyor !== null} data-testid="teslim-iptal-et"
                    title="Gerek kalmadıysa kalemi iptal edin; teslim beklemez, fiş tamamlanabilir."
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border hover:bg-white/5 disabled:opacity-60 whitespace-nowrap" style={{ borderColor: CARD_BORDER, color: TEXT_MUTED }}>
                    <Ban size={12} /> İptal
                  </button>
                </div>
              )}
            </div>
          </li>
        ))}
      </ul>
      <ConfirmDialog
        open={!!geriAlinacak}
        onOpenChange={(a) => { if (!a && isleniyor === null) setGeriAlinacak(null); }}
        title="Teslim geri alınsın mı?"
        description={geriAlinacak ? `${geriAlinacak.urun} (${onayliMiktarBirim(geriAlinacak)}) yeniden "Teslim bekliyor" olur; teslim alan bilgisi (${geriAlinacak.alan_ad || "-"}) silinir.` : ""}
        confirmLabel="Evet, geri al" cancelLabel="Vazgeç" destructive
        onConfirm={geriAl} loading={isleniyor !== null} loadingLabel="Geri alınıyor..."
      />
      <ConfirmDialog
        open={!!iptalEdilecek}
        onOpenChange={(a) => { if (!a && isleniyor === null) setIptalEdilecek(null); }}
        title="Kalem iptal edilsin mi?"
        description={iptalEdilecek ? `${iptalEdilecek.urun} (${onayliMiktarBirim(iptalEdilecek)}) alınmayacak: teslim beklemez, fiş tamamlanabilir. Onay kaydı silinmez; istenirse iptal geri alınır.` : ""}
        confirmLabel="Evet, iptal et" cancelLabel="Vazgeç" destructive
        onConfirm={iptalEt} loading={isleniyor !== null} loadingLabel="İptal ediliyor..."
      >
        <div className="mt-1">
          <p className="text-[11px] font-semibold uppercase tracking-wide mb-1.5" style={{ color: TEXT_MUTED }}>İptal nedeni</p>
          <div className="flex flex-wrap gap-1.5 mb-2">
            {IPTAL_NEDENLERI.map((n) => (
              <button key={n} type="button" onClick={() => setIptalNedeni(n)}
                className={`px-2 py-1 rounded-md text-[11px] border ${iptalNedeni === n ? "text-white bg-white/10" : "hover:bg-white/5"}`} style={{ borderColor: CARD_BORDER, color: iptalNedeni === n ? undefined : TEXT_MUTED }}>{n}</button>
            ))}
          </div>
          <input value={iptalNedeni} onChange={(e) => setIptalNedeni(e.target.value)} maxLength={300} aria-label="İptal nedeni" className={girdiSinifi} style={girdiStil} />
        </div>
      </ConfirmDialog>
      <ConfirmDialog
        open={!!iptalGeriAlinacak}
        onOpenChange={(a) => { if (!a && isleniyor === null) setIptalGeriAlinacak(null); }}
        title="İptal geri alınsın mı?"
        description={iptalGeriAlinacak ? `${iptalGeriAlinacak.urun} (${onayliMiktarBirim(iptalGeriAlinacak)}) yeniden "Teslim bekliyor" olur.` : ""}
        confirmLabel="Evet, geri al" cancelLabel="Vazgeç"
        onConfirm={iptaliGeriAl} loading={isleniyor !== null} loadingLabel="Geri alınıyor..."
      />
    </>
  );
}

// ---------------------------------------------------------------------------
// Departman gecmisi: onaylanan alimlar departmanin altinda birikir
// ---------------------------------------------------------------------------
type GecmisKalemi = SaKalem & { liste_no: string | null; liste_id: string; karar_zamani: string | null };

function DepartmanGecmisi({ listeler, departmanlar }: { listeler: Liste[]; departmanlar: Departman[] }) {
  const [acik, setAcik] = useState<string | null>(null);
  const [arama, setArama] = useState("");
  const gruplar = useMemo(() => {
    const m = new Map<string, GecmisKalemi[]>();
    for (const l of listeler) for (const k of l.kalemler) {
      if (k.karar !== "onaylandi") continue;
      const dizi = m.get(l.departman_id) || [];
      dizi.push({ ...k, liste_no: l.liste_no, liste_id: l.id, karar_zamani: l.karar_zamani });
      m.set(l.departman_id, dizi);
    }
    m.forEach((d) => d.sort((a, b) => (b.karar_zamani || "").localeCompare(a.karar_zamani || "")));
    return m;
  }, [listeler]);
  const ara = arama.trim().toLocaleLowerCase("tr");
  const uyar = (k: GecmisKalemi) => !ara || `${k.urun} ${k.aciklama || ""} ${k.talep_eden} ${k.liste_no || ""} ${KATEGORILER[k.kategori] || ""}`.toLocaleLowerCase("tr").includes(ara);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <input value={arama} onChange={(e) => setArama(e.target.value)} placeholder="Ürün, kişi ya da liste no ara" aria-label="Geçmişte ara"
          className="px-3 py-1.5 border rounded-lg text-sm text-white w-72 max-w-full" style={girdiStil} />
        <p className="text-xs" style={{ color: TEXT_MUTED }}>Onaylanan tüm alımlar departmanının altında saklanır.</p>
      </div>
      <div className="space-y-2">
        {departmanlar.map((d) => {
          const tum = gruplar.get(d.id) || [];
          const kalemler = tum.filter(uyar);
          const listeSayisi = new Set(tum.map((k) => k.liste_id)).size;
          const teslimEdilen = tum.filter((k) => k.alindi).length;
          const iptalSayisi = tum.filter((k) => !k.alindi && iptalMi(k as SaKalem & IptalAlanlari)).length;
          const acikMi = acik === d.id || (!!ara && kalemler.length > 0);
          return (
            <section key={d.id} className="rounded-xl border overflow-hidden" style={kartStil}>
              <button onClick={() => setAcik(acik === d.id ? null : d.id)} aria-expanded={acikMi} disabled={tum.length === 0}
                className="w-full px-4 sm:px-5 py-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-left hover:bg-white/[0.02] disabled:cursor-default">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-white">{d.ad}{d.test && <TestRozeti />}{!d.aktif && <span className="ml-2 text-[10px] font-semibold px-1.5 py-0.5 rounded bg-white/5" style={{ color: TEXT_MUTED }}>Pasif</span>}</p>
                  <p className="text-xs mt-0.5" style={{ color: TEXT_MUTED }}>
                    {tum.length ? `${tum.length} onaylı kalem · ${listeSayisi} liste · son onay ${saTarih(tum[0].karar_zamani)}` : "Henüz onaylı alım yok"}
                  </p>
                </div>
                {tum.length > 0 && <span className="text-xs font-semibold whitespace-nowrap"><span className="text-emerald-400">{teslimEdilen} teslim edildi</span>{iptalSayisi > 0 && <span style={{ color: TEXT_MUTED }}> · {iptalSayisi} iptal</span>}{tum.length - teslimEdilen - iptalSayisi > 0 && <span className="text-amber-400"> · {tum.length - teslimEdilen - iptalSayisi} bekliyor</span>}</span>}
                {tum.length > 0 && <ChevronDown size={15} className={`shrink-0 transition-transform ${acikMi ? "rotate-180" : ""}`} style={{ color: TEXT_MUTED }} />}
              </button>
              {acikMi && kalemler.length > 0 && (
                <div className="overflow-x-auto border-t" style={{ borderColor: CARD_BORDER }}>
                  <table className="min-w-full">
                    <thead>
                      <tr style={{ backgroundColor: ROW_HEADER_BG }}>
                        {["Onay", "Liste", "Ürün", "Miktar", "Talep eden", "Teslim"].map((b, i) => (
                          <th key={b} className={`px-4 py-2.5 text-[10px] font-semibold uppercase tracking-wide whitespace-nowrap ${i === 3 ? "text-right" : "text-left"}`} style={{ color: TEXT_MUTED }}>{b}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {kalemler.map((k) => (
                        <tr key={k.id} className="border-t" style={{ borderColor: CARD_BORDER }}>
                          <td className="px-4 py-2.5 text-xs whitespace-nowrap" style={{ color: TEXT_MUTED }}>{saTarih(k.karar_zamani).slice(0, 10)}</td>
                          <td className="px-4 py-2.5 text-xs font-mono whitespace-nowrap" style={{ color: TEXT_MUTED }}>{k.liste_no}</td>
                          <td className="px-4 py-2.5 text-sm">
                            <span className="text-white font-medium">{k.urun}</span>
                            <span className="block text-[11px]" style={{ color: TEXT_MUTED }}>{KATEGORILER[k.kategori] ?? k.kategori}{k.aciklama ? ` · ${k.aciklama}` : ""}{k.onay_notu ? ` · Onay notu: ${k.onay_notu}` : ""}</span>
                          </td>
                          <td className="px-4 py-2.5 text-sm text-right text-white font-semibold whitespace-nowrap">{onayliMiktarBirim(k)}{miktarDegisti(k) && <span className="block text-[11px] font-normal text-amber-400">talep {miktarBirim(k)}</span>}</td>
                          <td className="px-4 py-2.5 text-sm whitespace-nowrap" style={{ color: TEXT_MUTED }}>{k.talep_eden}</td>
                          <td className="px-4 py-2.5 text-xs whitespace-nowrap">
                            {k.alindi
                              ? <span className="text-emerald-400 font-semibold">{saTarih(k.alinma_zamani).slice(0, 10)}{k.alan_ad ? <span className="font-normal" style={{ color: TEXT_MUTED }}> · {k.alan_ad}</span> : null}</span>
                              : iptalMi(k as SaKalem & IptalAlanlari)
                                ? <span className="font-semibold" style={{ color: TEXT_MUTED }} title={(k as SaKalem & IptalAlanlari).iptal_nedeni || undefined}>İptal edildi</span>
                                : <span className="text-amber-400 font-semibold">Bekliyor</span>}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Departmanlar ve girissiz baglantilar
// ---------------------------------------------------------------------------
function Departmanlar({ departmanlar, taslaklar, listeler, onDegisti }: { departmanlar: Departman[]; taslaklar: Map<string, Liste>; listeler: Liste[]; onDegisti: () => void }) {
  const { showToast } = useToast();
  const [yeniAd, setYeniAd] = useState("");
  const [ekleniyor, setEkleniyor] = useState(false);
  const [duzenlenen, setDuzenlenen] = useState<{ id: string; ad: string } | null>(null);
  const [isleniyor, setIsleniyor] = useState<string | null>(null);
  const [yenilenecek, setYenilenecek] = useState<Departman | null>(null);
  const [silinecek, setSilinecek] = useState<Departman | null>(null);
  const [siliniyor, setSiliniyor] = useState(false);
  const [haftalik, setHaftalik] = useState<{ id: string; gun: string; eposta: string } | null>(null);

  const haftalikKaydet = async (d: Departman) => {
    if (!haftalik) return;
    const gun = haftalik.gun ? Number(haftalik.gun) : null;
    setIsleniyor(d.id);
    const { error } = await supabase.rpc("sa_departman_haftalik", { p_id: d.id, p_gun: gun, p_eposta: gun ? haftalik.eposta.trim() || null : null });
    setIsleniyor(null);
    if (error) { showToast(error.message, "error"); return; }
    showToast(gun ? `${d.ad}: haftalık liste günü ${HAFTA_GUNLERI[gun]}.` : `${d.ad}: haftalık liste kapatıldı.`, "success");
    setHaftalik(null);
    onDegisti();
  };

  // Silme onayi: departmanla birlikte KALICI silinecek liste / kalem sayisi
  const silinecekOzet = useMemo(() => {
    if (!silinecek) return null;
    const ait = listeler.filter((l) => l.departman_id === silinecek.id);
    return {
      liste: ait.length,
      kalem: ait.reduce((t, l) => t + l.kalemler.length, 0),
      bekleyen: ait.filter((l) => l.durum === "bekliyor" || l.durum === "on_onay").length,
      fis: ait.filter((l) => l.durum === "sonuclandi" && listeOzeti(l).onay > 0).length,
      gonderilen: ait.filter((l) => l.durum !== "taslak").length,
    };
  }, [silinecek, listeler]);

  const sil = async () => {
    if (!silinecek) return;
    setSiliniyor(true);
    const { data, error } = await supabase.rpc("sa_departman_sil", { p_id: silinecek.id });
    setSiliniyor(false);
    if (error) { showToast(error.message, "error"); return; }
    const r = (data || {}) as { liste?: number; kalem?: number };
    showToast(`${silinecek.ad} silindi${r.liste ? ` (${r.liste} liste, ${r.kalem ?? 0} kalem ile birlikte)` : ""}. Bağlantısı artık çalışmaz.`, "success");
    setSilinecek(null);
    onDegisti();
  };

  const kaydet = async (id: string | null, ad: string, aktif: boolean, test?: boolean) => {
    const { error } = await supabase.rpc("sa_departman_kaydet", { p_id: id, p_ad: ad, p_aktif: aktif, ...(test === undefined ? {} : { p_test: test }) });
    if (error) { showToast(error.message, "error"); return false; }
    onDegisti();
    return true;
  };

  const ekle = async () => {
    if (yeniAd.trim().length < 2) { showToast("Departman adını yazın.", "error"); return; }
    setEkleniyor(true);
    if (await kaydet(null, yeniAd, true)) { setYeniAd(""); showToast("Departman eklendi; bağlantısını kopyalayıp iletebilirsiniz.", "success"); }
    setEkleniyor(false);
  };

  const kopyala = async (d: Departman) => {
    try { await navigator.clipboard.writeText(talepAdresi(d.token)); showToast(`${d.ad} bağlantısı kopyalandı.`, "success"); }
    catch { showToast("Kopyalanamadı; bağlantıyı açıp adres çubuğundan kopyalayın.", "error"); }
  };

  const tokenYenile = async () => {
    if (!yenilenecek) return;
    setIsleniyor(yenilenecek.id);
    const { error } = await supabase.rpc("sa_departman_token_yenile", { p_id: yenilenecek.id });
    setIsleniyor(null);
    if (error) showToast(error.message, "error");
    else showToast(`${yenilenecek.ad}: yeni bağlantı oluşturuldu. Eski bağlantı artık çalışmaz.`, "success");
    setYenilenecek(null);
    onDegisti();
  };

  return (
    <div className="space-y-4">
      <div className="text-sm rounded-xl border px-4 py-3" style={{ ...kartStil, color: TEXT_MUTED }}>
        {/* 27.10.2026: diger bilgi metinleri gibi yazi animasyonuyla (bicim korunur) */}
        <YaziAnimasyonu harfMs={10} enUzunMs={1300} parcalar={[
          { metin: "Her departmanın " }, { metin: "girişsiz, kalıcı", sinif: "font-bold text-white" },
          { metin: " bir bağlantısı var. Bağlantıyı departmandaki yetkili arkadaşlara iletin; ortak listeye kalem ekleyip gönderebilirler. Bağlantı başkasının eline geçtiyse " },
          { metin: "Yenile", sinif: "font-bold text-white" }, { metin: " ile eskisini geçersiz kılın." },
        ]} />
      </div>
      <div className="rounded-xl border overflow-x-auto" style={kartStil}>
        <table className="min-w-full">
          <thead>
            <tr className="border-b" style={{ borderColor: CARD_BORDER, backgroundColor: ROW_HEADER_BG }}>
              {["Departman", "Durum", "E-posta", "Haftalık liste", "Hazırlanan liste", "Bağlantı", ""].map((b) => (
                <th key={b} className="text-left px-4 py-3 text-[10px] font-semibold uppercase tracking-wide whitespace-nowrap" style={{ color: TEXT_MUTED }}>{b}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {departmanlar.map((d) => {
              const taslak = taslaklar.get(d.id);
              return (
                <tr key={d.id} className="border-b last:border-0" style={{ borderColor: CARD_BORDER }}>
                  <td className="px-4 py-3">
                    {duzenlenen?.id === d.id ? (
                      <div className="flex items-center gap-1.5">
                        <input value={duzenlenen.ad} onChange={(e) => setDuzenlenen({ id: d.id, ad: e.target.value })} maxLength={60} autoFocus aria-label="Departman adı"
                          onKeyDown={async (e) => { if (e.key === "Enter" && await kaydet(d.id, duzenlenen.ad, d.aktif)) setDuzenlenen(null); if (e.key === "Escape") setDuzenlenen(null); }}
                          className="px-2 py-1 border rounded-md text-sm text-white w-48" style={girdiStil} />
                        <button aria-label="Kaydet" onClick={async () => { if (await kaydet(d.id, duzenlenen.ad, d.aktif)) setDuzenlenen(null); }} className="p-1 text-emerald-400 hover:text-emerald-300"><Check size={15} /></button>
                        <button aria-label="Vazgeç" onClick={() => setDuzenlenen(null)} className="p-1 hover:text-white" style={{ color: TEXT_MUTED }}><X size={15} /></button>
                      </div>
                    ) : (
                      <div className="flex items-center gap-2">
                        <span className={`text-sm font-medium ${d.aktif ? "text-white" : ""}`} style={d.aktif ? undefined : { color: TEXT_MUTED }}>{d.ad}</span>
                        <button aria-label={`${d.ad} adını düzenle`} onClick={() => setDuzenlenen({ id: d.id, ad: d.ad })} className="p-1 hover:text-white" style={{ color: "#4A5262" }}><Pencil size={12} /></button>
                      </div>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <button disabled={isleniyor === d.id} onClick={async () => { setIsleniyor(d.id); await kaydet(d.id, d.ad, !d.aktif); setIsleniyor(null); }}
                      className={`text-xs font-semibold px-2 py-1 rounded-full whitespace-nowrap ${d.aktif ? "bg-emerald-500/10 text-emerald-400" : "bg-white/5"}`}
                      style={d.aktif ? undefined : { color: TEXT_MUTED }}
                      title={d.aktif ? "Pasifleştir: bağlantı çalışmaz" : "Aktifleştir"}>
                      {d.aktif ? "Aktif" : "Pasif"}
                    </button>
                  </td>
                  <td className="px-4 py-3">
                    <button disabled={isleniyor === d.id} onClick={async () => {
                      setIsleniyor(d.id);
                      if (await kaydet(d.id, d.ad, d.aktif, !d.test)) showToast(d.test ? `${d.ad}: e-postalar artık gerçek alıcılara gider.` : `${d.ad} test departmanı oldu: e-postalar yalnızca ${TEST_ALICISI} adresine gider.`, "success");
                      setIsleniyor(null);
                    }}
                      className={`inline-flex items-center gap-1 text-xs font-semibold px-2 py-1 rounded-full whitespace-nowrap ${d.test ? "bg-amber-500/15 text-amber-400" : "bg-white/5"}`}
                      style={d.test ? undefined : { color: TEXT_MUTED }}
                      title={d.test ? "Gerçek alıcılara geçir (execution@ / bbt@)" : `Test yap: e-postalar yalnızca ${TEST_ALICISI} adresine gider`}>
                      {d.test ? <><FlaskConical size={11} /> Test</> : "Gerçek"}
                    </button>
                  </td>
                  <td className="px-4 py-3 text-sm">
                    {haftalik?.id === d.id ? (
                      <div className="flex flex-wrap items-center gap-1.5 min-w-[340px]">
                        <select value={haftalik.gun} onChange={(e) => setHaftalik({ ...haftalik, gun: e.target.value })} aria-label="Haftalık liste günü"
                          className="px-2 py-1 border rounded-md text-sm text-white" style={girdiStil}>
                          <option value="">Yok</option>
                          {Object.entries(HAFTA_GUNLERI).map(([g, ad]) => <option key={g} value={g}>{ad}</option>)}
                        </select>
                        <input value={haftalik.eposta} onChange={(e) => setHaftalik({ ...haftalik, eposta: e.target.value })} maxLength={240}
                          placeholder="Hatırlatma e-postası (virgülle, en fazla 3)" aria-label="Hatırlatma e-postası" disabled={!haftalik.gun}
                          className="px-2 py-1 border rounded-md text-sm text-white w-60 disabled:opacity-40" style={girdiStil} />
                        <button aria-label="Kaydet" data-testid="haftalik-kaydet" disabled={isleniyor === d.id} onClick={() => haftalikKaydet(d)} className="p-1 text-emerald-400 hover:text-emerald-300 disabled:opacity-50">
                          {isleniyor === d.id ? <Loader2 size={15} className="animate-spin" /> : <Check size={15} />}
                        </button>
                        <button aria-label="Vazgeç" onClick={() => setHaftalik(null)} className="p-1 hover:text-white" style={{ color: TEXT_MUTED }}><X size={15} /></button>
                      </div>
                    ) : (
                      <button onClick={() => setHaftalik({ id: d.id, gun: d.haftalik_gun ? String(d.haftalik_gun) : "", eposta: d.hatirlatma_eposta || "" })}
                        data-testid="haftalik-dugme" className="text-left text-xs hover:text-white" style={{ color: TEXT_MUTED }}
                        title="Haftalık liste günü: o gün 09:00'a kadar liste gönderilmediyse hatırlatma e-postası gider; onay e-postasının konusu “Haftalık satın alma listesi” olur.">
                        {d.haftalik_gun ? (
                          <span className="whitespace-nowrap"><b className="text-white">{HAFTA_GUNLERI[d.haftalik_gun]}</b>
                            <span className="block text-[11px] max-w-[220px] truncate">{d.hatirlatma_eposta ? `Hatırlatma: ${d.hatirlatma_eposta.split(",").join(", ")}` : "Hatırlatma e-postası yok"}</span></span>
                        ) : <span className="inline-flex items-center gap-1 whitespace-nowrap"><Clock size={12} /> Ayarla</span>}
                      </button>
                    )}
                  </td>
                  <td className="px-4 py-3 text-sm whitespace-nowrap" style={{ color: TEXT_MUTED }}>
                    {taslak ? <span className="inline-flex items-center gap-1"><Clock size={12} className="text-amber-400" /> {taslak.kalemler.length} kalem, gönderilmedi</span> : "—"}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-1.5 whitespace-nowrap">
                      <button onClick={() => kopyala(d)} disabled={!d.aktif} className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium border hover:bg-white/5 disabled:opacity-40" style={{ borderColor: CARD_BORDER, color: TEXT_MUTED }}>
                        <Copy size={12} /> Kopyala
                      </button>
                      <a href={talepAdresi(d.token).replace("https://ihracatasistanim.com", "")} target="_blank" rel="noopener noreferrer"
                        className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium border hover:bg-white/5 ${d.aktif ? "" : "pointer-events-none opacity-40"}`} style={{ borderColor: CARD_BORDER, color: TEXT_MUTED }}>
                        <ExternalLink size={12} /> Aç
                      </a>
                      <button onClick={() => setYenilenecek(d)} className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium border hover:bg-white/5" style={{ borderColor: CARD_BORDER, color: TEXT_MUTED }}>
                        <Link2 size={12} /> Yenile
                      </button>
                    </div>
                  </td>
                  <td className="px-2 py-3 text-right">
                    <button onClick={() => setSilinecek(d)} aria-label={`${d.ad} departmanını sil`} title="Departmanı sil"
                      className="p-1.5 rounded-md hover:bg-red-500/10 hover:text-red-400 transition-colors" style={{ color: "#4A5262" }}>
                      <Trash2 size={14} />
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <input value={yeniAd} onChange={(e) => setYeniAd(e.target.value)} maxLength={60} placeholder="Yeni departman adı" aria-label="Yeni departman adı"
          onKeyDown={(e) => { if (e.key === "Enter") ekle(); }}
          className="px-3 py-2 border rounded-lg text-sm text-white w-64 max-w-full" style={girdiStil} />
        <button onClick={ekle} disabled={ekleniyor} className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-sm font-medium bg-amber-500/10 text-amber-400 hover:bg-amber-500/20 disabled:opacity-60">
          {ekleniyor ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} />} Departman ekle
        </button>
      </div>

      <ConfirmDialog
        open={yenilenecek !== null}
        onOpenChange={(a) => { if (!a) setYenilenecek(null); }}
        title={`${yenilenecek?.ad || ""} bağlantısı yenilensin mi?`}
        description="Eski bağlantı hemen çalışmaz hale gelir. Hazırlanan liste ve geçmiş korunur; yeni bağlantıyı departmana tekrar iletmeniz gerekir."
        confirmLabel="Evet, yenile" cancelLabel="Vazgeç"
        onConfirm={tokenYenile} loading={isleniyor === yenilenecek?.id} loadingLabel="Yenileniyor..."
      />

      <ConfirmDialog
        open={silinecek !== null}
        onOpenChange={(a) => { if (!a && !siliniyor) setSilinecek(null); }}
        title={`${silinecek?.ad || ""} departmanı silinsin mi?`}
        description={silinecekOzet && silinecekOzet.liste > 0
          ? `Departmanla birlikte ${silinecekOzet.liste} liste ve ${silinecekOzet.kalem} kalem KALICI olarak silinir${silinecekOzet.gonderilen ? ` (${silinecekOzet.gonderilen} gönderilmiş liste${silinecekOzet.bekleyen ? `, ${silinecekOzet.bekleyen} onay bekleyen` : ""}${silinecekOzet.fis ? `, ${silinecekOzet.fis} onaylı fiş` : ""})` : ""}. Departmanın talep bağlantısı ve fiş bağlantıları çalışmaz hale gelir. Bu işlem geri alınamaz. Geçmişi korumak istiyorsanız silmek yerine Pasif yapın.`
          : "Departmanın talep bağlantısı çalışmaz hale gelir. Bu departmana ait liste yok. Bu işlem geri alınamaz."}
        confirmLabel="Evet, kalıcı sil" cancelLabel="Vazgeç" destructive
        onConfirm={sil} loading={siliniyor} loadingLabel="Siliniyor..."
      />
    </div>
  );
}

export default function SatinAlmaSayfasi() {
  return (
    <Suspense fallback={<SayfaYukleniyor className="min-h-screen flex items-center justify-center" style={{ backgroundColor: PAGE_BG }} boyut={24} />}>
      <AppShell>
        <SatinAlmaIcerik />
      </AppShell>
    </Suspense>
  );
}
