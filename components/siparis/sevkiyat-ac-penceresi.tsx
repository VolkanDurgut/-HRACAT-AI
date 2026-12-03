"use client";
/**
 * SEVKIYAT AC penceresi (03.12.2026): siparis takibindeki siparisin siradaki sevkiyat dosyasi SAYFADAN CIKMADAN acilir.
 * Eskiden Siparis Listesi / Ana Panel "Sevkiyat ac" Ihracatlar'a gidiyordu (?siparis=); Ihracatlar "Devam Eden Siparisler"
 * bolumu kaldirildi, akis buraya tasindi. Pencere (SiparisDevamPenceresi) ve dosya olusturma kodu aynen
 * (lib/siparis/sevkiyat-ac.ts). Booking'i olan sevkiyatta (?booking=&fcl=) secim booking FCL'iyle dolu acilir ve dosyanin
 * Rezervasyon sekmesine booking hazir gider.
 */
import React, { useEffect, useState } from "react";
import { useAuth } from "@/lib/auth-context";
import { useToast } from "@/lib/toast-context";
import { useGecisliYonlendirme } from "@/components/sayfa-gecisi";
import type { AnaSiparis, Dosya } from "@/lib/supabase";
import type { SiparisKalemDurumu } from "@/lib/siparis-takip";
import { SiparisDevamPenceresi, type DevamOnayi } from "@/components/siparis-devam-penceresi";
import { bookingAdresEki, mtsdenFcl, type BookingBilgisi } from "@/lib/siparis-devam";
import { acikSiparisTakibiBul, sevkiyatDosyasiOlustur, sevkiyatVerisiOku } from "@/lib/siparis/sevkiyat-ac";
import { testOrtami } from "@/lib/ortam";
import { provaKalemleri } from "@/lib/prova";
import { ProvaPenceresi, type ProvaOzeti } from "@/components/prova-penceresi";

export type SevkiyatIstegi = { proformaNo: string; booking: BookingBilgisi | null };

export function SevkiyatAcPenceresi({ istek, onKapat }: { istek: SevkiyatIstegi | null; onKapat: () => void }) {
  const { user, companyId } = useAuth();
  const { showToast } = useToast();
  const gecisliGit = useGecisliYonlendirme();
  // 22.11.2026 TEST ORTAMI (lib/ortam.ts): sevkiyat dosyasi YAZILMAZ, olusacak kayit prova penceresinde gosterilir.
  const prova = testOrtami();
  const [pencere, setPencere] = useState<{ siparis: AnaSiparis; kalemler: SiparisKalemDurumu[]; ornekDosya: Dosya | null } | null>(null);
  const [olusturuluyor, setOlusturuluyor] = useState(false);
  const [provaOzeti, setProvaOzeti] = useState<ProvaOzeti | null>(null);

  useEffect(() => {
    setPencere(null);
    if (!istek || !companyId) return;
    let iptal = false;
    (async () => {
      try {
        const siparis = await acikSiparisTakibiBul(companyId, istek.proformaNo);
        if (iptal) return;
        if (!siparis) { showToast(`${istek.proformaNo} için açık sipariş takibi bulunamadı.`, "error"); onKapat(); return; }
        const v = await sevkiyatVerisiOku(companyId, siparis);
        if (iptal) return;
        if (!v.kalemler.some((k) => k.acikMts > 0)) { showToast(`${siparis.proforma_no} siparişinde dosyası açılmamış miktar kalmadı.`, "error"); onKapat(); return; }
        setPencere({ siparis, ...v });
      } catch {
        if (!iptal) { showToast("Sipariş bilgileri okunamadı. Lütfen tekrar deneyin.", "error"); onKapat(); }
      }
    })();
    return () => { iptal = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [istek, companyId]);

  const onayla = async (onay: DevamOnayi) => {
    if (!user || !companyId || !pencere || !istek) return;
    const { siparis, ornekDosya } = pencere;
    const bk = istek.booking;
    if (prova) {
      const acik = pencere.kalemler.reduce((t, k) => t + k.acikMts, 0);
      setProvaOzeti({
        baslik: `${siparis.proforma_no} · ${siparis.alici_firma || ""}`,
        karar: `${siparis.proforma_no} siparişine yeni sevkiyat dosyası eklenir; ardından rezervasyon ekranına geçilir.`,
        satirlar: [
          ...(bk ? [{ etiket: "Booking", deger: `${bk.no} · ${bk.fcl} FCL` }] : []),
          { etiket: "Sipariş toplam taahhüt", deger: `${(siparis.toplam_mts || 0).toLocaleString("tr-TR")} MTS` },
          { etiket: "Dosyası açılmamış (önce)", deger: `${acik.toLocaleString("tr-TR", { maximumFractionDigits: 2 })} MTS · ${mtsdenFcl(acik).toLocaleString("tr-TR")} FCL` },
          { etiket: "Marka", deger: onay.marka || ornekDosya?.marka || "" },
          { etiket: "Detaylı ambalaj", deger: onay.detayliAmbalaj || "" },
        ],
        kalemler: provaKalemleri(onay.kalemler),
        paraBirimi: siparis.para_birimi || "USD",
      });
      return;
    }
    setOlusturuluyor(true);
    try {
      const d = await sevkiyatDosyasiOlustur({ companyId, userId: user.id, siparis, ornekDosya, onay });
      showToast("Yeni sevkiyat dosyası oluşturuldu. Rezervasyon bilgilerini girin.", "success");
      if (!d.diibVar) showToast("Güncel DİİB numarası okunamadı; dosyada Ek Bilgiler'den girin.", "error");
      gecisliGit(`/dosya/${d.id}?tab=rezervasyon&action=new${bk ? bookingAdresEki(bk.no, bk.fcl) : ""}`);
    } catch {
      showToast("Dosya oluşturulurken hata oluştu.", "error");
      setOlusturuluyor(false);
    }
  };

  return (
    <>
      {pencere && istek && (
        <SiparisDevamPenceresi
          proformaNo={pencere.siparis.proforma_no}
          aliciFirma={pencere.siparis.alici_firma}
          paraBirimi={pencere.siparis.para_birimi || "USD"}
          kalemler={pencere.kalemler}
          ornekDetayliAmbalaj={pencere.ornekDosya?.detayli_ambalaj || null}
          ornekMarka={pencere.ornekDosya?.marka || null}
          olusturuluyor={olusturuluyor}
          onKapat={() => { if (!olusturuluyor) { setPencere(null); onKapat(); } }}
          onOnayla={onayla}
          booking={istek.booking}
          prova={prova}
        />
      )}
      {provaOzeti && <ProvaPenceresi ozet={provaOzeti} onKapat={() => setProvaOzeti(null)} />}
    </>
  );
}
