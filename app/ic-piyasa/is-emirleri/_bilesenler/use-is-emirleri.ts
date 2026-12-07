"use client";

/**
 * Is Emirleri yeni gorunum - veri, secim ve islemler (Faz 2, 05.12.2026).
 * Davranis klasik gorunumle ayni: ekran bellegi (ayni anahtarlar), dakikada bir tazeleme, ?gemi= ile yeni is emri
 * formu gemi secili acilir, ?is_emri= ile is emri detayi acik gelir. Sorgular lib/ic-piyasa/is-emri-veri.ts'de.
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import { useAuth } from "@/lib/auth-context";
import { bellekAnahtari, useBellekDurumu } from "@/lib/bellek";
import { useToast } from "@/lib/toast-context";
import { bildirimSayaciniYenile } from "@/components/ic-piyasa-sekmeler";
import { kantarCanliOku } from "@/lib/kantar-canli-veri";
import type { KantarBekleyenIs } from "@/lib/kantar-canli";
import { DURUM_ETIKET, type IcDevir, type IcMusteri, type IcSevk, type IsEmriDurum } from "@/lib/ic-piyasa/is-emri";
import {
  belgeBaglantisi, cikisIsle as cikisIsleVeri, cikisSaatiIso, devirGeriAl as devirGeriAlVeri, isEmirleriniOku, isEmriDurumUygula,
  sevkSil as sevkSilVeri, type CikisIslemi, type DurumHedefi, type EmirSatiri, type IsEmriBildirimi,
} from "@/lib/ic-piyasa/is-emri-veri";
import { aramayaUyar, sekmeSayilari, sekmeyeUyar, type IsEmriSekmesi } from "@/lib/ic-piyasa/is-emri-gorunum";

const UUID = /^[0-9a-f-]{36}$/i;

export function useIsEmirleri() {
  const { companyId, yetkiler, loading: authLoading, user } = useAuth();
  const { showToast } = useToast();
  const yetkili = !!yetkiler.sayfa_yetkileri.ic_piyasa;

  // Ekran bellegi: klasik gorunumle AYNI anahtarlar (gorunum degisince veri aninda gelir)
  const bA = (parca: string) => bellekAnahtari(user?.id, companyId, `ic-is-emirleri:${parca}`);
  const [emirler, setEmirler, emirlerBellekte] = useBellekDurumu<EmirSatiri[]>(bA("emirler"), []);
  const [sevkler, setSevkler] = useBellekDurumu<IcSevk[]>(bA("sevkler"), []);
  const [bildirimler, setBildirimler] = useBellekDurumu<IsEmriBildirimi[]>(bA("bildirimler"), []);
  const [musteriler, setMusteriler] = useBellekDurumu<IcMusteri[]>(bA("musteriler"), []);
  const [devirler, setDevirler] = useBellekDurumu<IcDevir[]>(bA("devirler"), []);
  const [kantarBekleyen, setKantarBekleyen] = useBellekDurumu<Map<string, KantarBekleyenIs> | null>(bA("kantarBekleyen"), null);
  const [gemiAdlari, setGemiAdlari] = useBellekDurumu<Record<string, string>>(bA("gemiAdlari"), {});
  const [yukleniyor, setYukleniyor] = useState(!emirlerBellekte);
  const [okumaHatasi, setOkumaHatasi] = useState<string | null>(null);
  const [isleniyor, setIsleniyor] = useState(false);

  const [sekme, setSekme] = useState<IsEmriSekmesi>("acik");
  const [arama, setArama] = useState("");
  const [seciliId, setSeciliId] = useState<string | null>(null);

  const getir = useCallback(async () => {
    if (!companyId) return;
    setOkumaHatasi(null);
    const s = await isEmirleriniOku(companyId);
    if ("hata" in s) { setOkumaHatasi(s.hata); setYukleniyor(false); return; }
    setBildirimler(s.veri.bildirimler);
    setDevirler(s.veri.devirler);
    setGemiAdlari(s.veri.gemiAdlari);
    setEmirler(s.veri.emirler);
    setSevkler(s.veri.sevkler);
    setMusteriler(s.veri.musteriler);
    setYukleniyor(false);
    // Kantarda tartilip irsaliyesi bekleyen araclar (okunamazsa bos; sayfa bozulmaz)
    kantarCanliOku().then((k) => setKantarBekleyen(k?.isEmirleri ?? null)).catch(() => setKantarBekleyen(null));
    bildirimSayaciniYenile();
  }, [companyId, setBildirimler, setDevirler, setGemiAdlari, setEmirler, setSevkler, setMusteriler, setKantarBekleyen]);

  useEffect(() => { if (!authLoading && yetkili) getir(); }, [authLoading, yetkili, getir]);

  // Kantarci sevk girdikce ilerleme guncel kalsin (sayfa acikken dakikada bir)
  useEffect(() => {
    if (!yetkili) return;
    const z = window.setInterval(() => { if (document.visibilityState === "visible") getir(); }, 60_000);
    return () => window.clearInterval(z);
  }, [yetkili, getir]);

  // ?gemi=<id>: yeni is emri formu gemi secili acilir (Gemi sayfasi). ?is_emri=<id>: detay acik gelir (Siparis Formu, Ana Panel)
  const [varsayilanGemi, setVarsayilanGemi] = useState<string | null>(null);
  const [hedefEmir, setHedefEmir] = useState<string | null>(null);
  useEffect(() => {
    if (authLoading || !yetkili) return;
    const p = new URLSearchParams(window.location.search);
    const g = p.get("gemi"), id = p.get("is_emri");
    if ((g && UUID.test(g)) || (id && UUID.test(id))) window.history.replaceState(null, "", window.location.pathname);
    if (g && UUID.test(g)) setVarsayilanGemi(g);
    if (id && UUID.test(id)) setHedefEmir(id);
  }, [authLoading, yetkili]);
  useEffect(() => {
    if (!hedefEmir) return;
    const e = emirler.find((x) => x.id === hedefEmir);
    if (!e) return;
    // Hedef is emri hangi sekmedeyse o sekme acilir, sonra detay
    if (e.durum !== "acik") setSekme("tumu");
    setSeciliId(hedefEmir);
    setHedefEmir(null);
  }, [hedefEmir, emirler]);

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

  const sayilar = useMemo(() => sekmeSayilari(emirler, sevkMap), [emirler, sevkMap]);
  const liste = useMemo(
    () => emirler.filter((e) => sekmeyeUyar(sekme, e, sevkMap.get(e.id) || []) && aramayaUyar(e, sevkMap.get(e.id) || [], arama)),
    [emirler, sekme, arama, sevkMap],
  );
  const secili = useMemo(() => emirler.find((e) => e.id === seciliId) || null, [emirler, seciliId]);

  const belgeAc = async (yol: string, ad = "İrsaliye") => {
    const pencere = window.open("", "_blank");
    const s = await belgeBaglantisi(yol);
    if ("hata" in s) { pencere?.close(); showToast(`${ad} açılamadı: ${s.hata}`, "error"); return; }
    if (pencere) pencere.location.href = s.url; else window.location.href = s.url;
  };

  const durumUygula = async (emir: EmirSatiri, hedef: DurumHedefi): Promise<boolean> => {
    if (!companyId) return false;
    setIsleniyor(true);
    const hata = await isEmriDurumUygula(emir, hedef, companyId);
    setIsleniyor(false);
    if (hata) { showToast(hata, "error"); return false; }
    showToast(
      hedef === "tamamen_sil" ? `${emir.is_emri_no} araç kayıtları ve irsaliyeleriyle silindi.`
        : hedef === "sil" ? `${emir.is_emri_no} silindi.` : `${emir.is_emri_no}: ${DURUM_ETIKET[hedef as IsEmriDurum]}.`,
      "success",
    );
    if (hedef === "sil" || hedef === "tamamen_sil") setSeciliId(null);
    getir();
    return true;
  };

  const cikisIsle = async (sevk: IcSevk, islem: CikisIslemi, saat?: string): Promise<boolean> => {
    let iso: string | null = null;
    if (islem === "planla") {
      iso = cikisSaatiIso(saat || "");
      if (!iso) { showToast("Saati SS:DD biçiminde girin.", "error"); return false; }
    }
    setIsleniyor(true);
    const hata = await cikisIsleVeri(sevk.id, islem, iso);
    setIsleniyor(false);
    if (hata) { showToast(hata, "error"); return false; }
    showToast(islem === "cikti" ? `${sevk.plaka} yola çıktı; müşteri mesajı Bildirimler'e hazırlandı.` : islem === "planla" ? `${sevk.plaka} çıkışı planlandı.` : `${sevk.plaka}: bugün çıkmayacak.`, "success");
    getir();
    return true;
  };

  const sevkSil = async (sevk: IcSevk): Promise<boolean> => {
    if (!companyId) return false;
    setIsleniyor(true);
    const hata = await sevkSilVeri(sevk, companyId);
    setIsleniyor(false);
    if (hata) { showToast(`Silinemedi: ${hata}`, "error"); return false; }
    showToast(`${sevk.plaka} sevki silindi.`, "success");
    getir();
    return true;
  };

  const devirGeriAl = async (d: IcDevir): Promise<boolean> => {
    setIsleniyor(true);
    const hata = await devirGeriAlVeri(d.id);
    setIsleniyor(false);
    if (hata) { showToast(hata, "error"); return false; }
    showToast("Devir geri alındı.", "success");
    getir();
    return true;
  };

  const takipKopyala = async (token: string) => {
    try { await navigator.clipboard.writeText(`${window.location.origin}/takip/${token}`); showToast("Takip bağlantısı kopyalandı.", "success"); }
    catch { showToast("Kopyalanamadı.", "error"); }
  };

  return {
    companyId, authLoading, yetkili, yukleniyor, okumaHatasi, isleniyor, getir,
    emirler, sevkler, musteriler, devirler, gemiAdlari, kantarBekleyen, sevkMap, bildirimMap,
    sekme, setSekme, arama, setArama, sayilar, liste, secili, seciliId, setSeciliId,
    varsayilanGemi, setVarsayilanGemi,
    belgeAc, durumUygula, cikisIsle, sevkSil, devirGeriAl, takipKopyala,
  };
}

export type IsEmirleriDurumu = ReturnType<typeof useIsEmirleri>;
