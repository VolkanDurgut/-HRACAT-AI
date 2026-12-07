/**
 * lib/ihracat-evrak-seti.ts (07.12.2026)
 *
 * Kullanici: "Draft onayi alinan ihracat dosyasi icin 'İhracat Evrakları Hazır' seklinde ihracat evraklari mail eki ile
 * beraber gonderilmeli. Ilk etapta sadece execution@unex.com.tr."
 * Musteri onayi isaretlenince (components/draft-onay-karti.tsx) ORIJINAL belgeler (filigransiz; Evraklar sekmesindeki
 * "Orijinal" butonlariyla ayni builder'lar) vektor PDF olarak uretilir ve edge draft-evrak-mail'e tur "orijinal" ile gider.
 * Adlar: "ORIJINAL- <sira>- <KOD>- <booking>- <proforma>.pdf" (lib/evrak-dosya-adi.ts).
 *   1 INVOICE, 2 PACKING, 4 COO, 5 PHYTO, 6 HEALTH, 7 QUALITY / 8 FUMIGATION (musteri istiyorsa).
 *   3 BL YOK: sistemde orijinal BL dosyasi bulunmuyor (kartin Orijinal satirinda da BL bos).
 * Veritabanina YAZMAZ.
 */
import type { Dosya, Rezervasyon, Konteyner } from "@/lib/supabase";
import { buildCommercialInvoiceHtml } from "@/lib/invoice-builder";
import { buildPackingListHtml } from "@/lib/packing-list-builder";
import { buildCertificateOfOriginHtml } from "@/lib/certificate-of-origin-builder";
import { buildPhytosanitaryCertificateHtml } from "@/lib/phytosanitary-certificate-builder";
import { buildHealthCertificateHtml } from "@/lib/health-certificate-builder";
import { buildKaliteSertifikasiHtml } from "@/lib/kalite-sertifikasi-builder";
import { buildFumigationHtml } from "@/lib/fumigation-builder";
import { checkKaliteSertifikasiReadiness, checkFumigationReadiness } from "@/lib/document-readiness";
import { MusteriEvrakAyarlari, BOS_MUSTERI_EVRAK_AYARLARI, dosyaEvrakIstiyorMu } from "@/lib/musteri-evrak-ayarlari";
import { buildEvrakPdfDosyaAdi, EVRAK_KISA_KODLARI } from "@/lib/evrak-dosya-adi";
import { draftSetiUret, type DraftSetiPlani } from "@/lib/draft-evrak-seti";
import { supabase } from "@/lib/supabase";

/** Hangi orijinal belgelerin hangi adla eklenecegi (saf). Istenip bilgisi eksik olan 7/8 eklenmez, nedeniyle listelenir. */
export function orijinalSetiPlani(
  dosya: Dosya, rezervasyonlar: Rezervasyon[], konteynerler: Konteyner[],
  ayarlar: MusteriEvrakAyarlari = BOS_MUSTERI_EVRAK_AYARLARI,
): DraftSetiPlani {
  const a = [dosya, rezervasyonlar, konteynerler] as const;
  const ad = (sira: number, kod: string) => buildEvrakPdfDosyaAdi("orijinal", sira, kod, dosya, rezervasyonlar);
  const K = EVRAK_KISA_KODLARI;
  const belgeler: DraftSetiPlani["belgeler"] = [
    { sira: 1, kod: K.ci, ad: ad(1, K.ci), html: buildCommercialInvoiceHtml(...a) },
    { sira: 2, kod: K.pl, ad: ad(2, K.pl), html: buildPackingListHtml(...a) },
    { sira: 4, kod: K.coo, ad: ad(4, K.coo), html: buildCertificateOfOriginHtml(...a) },
    { sira: 5, kod: K.phyto, ad: ad(5, K.phyto), html: buildPhytosanitaryCertificateHtml(...a) },
    { sira: 6, kod: K.health, ad: ad(6, K.health), html: buildHealthCertificateHtml(...a) },
  ];
  const eklenmeyenler: string[] = [];
  if (dosyaEvrakIstiyorMu(dosya, "Quality")) {
    const h = checkKaliteSertifikasiReadiness(...a);
    if (h.hazir) belgeler.push({ sira: 7, kod: K.qc, ad: ad(7, K.qc), html: buildKaliteSertifikasiHtml(...a, ayarlar.kaliteAyar) });
    else eklenmeyenler.push(`Quality Certificate (eksik: ${h.eksikler.join(", ")})`);
  }
  if (dosyaEvrakIstiyorMu(dosya, "Fumigation")) {
    const h = checkFumigationReadiness(...a);
    if (h.hazir) belgeler.push({ sira: 8, kod: K.fc, ad: ad(8, K.fc), html: buildFumigationHtml(...a, ayarlar.fumigationAyar) });
    else eklenmeyenler.push(`Fumigation Certificate (eksik: ${h.eksikler.join(", ")})`);
  }
  return { belgeler, eklenmeyenler };
}

export type EvrakMailSonucu = { ek_sayisi: number; alicilar: string[]; eklenmeyenler: string[] };

/** Tarayicida: orijinal seti uretir ve "İhracat Evrakları Hazır" mailini gonderir. Hata mesaji Turkce firlatilir. */
export async function ihracatEvraklariMailiGonder(
  dosya: Dosya, rezervasyonlar: Rezervasyon[], konteynerler: Konteyner[], ayarlar: MusteriEvrakAyarlari,
  ilerleme?: (metin: string) => void,
): Promise<EvrakMailSonucu> {
  const plan = orijinalSetiPlani(dosya, rezervasyonlar, konteynerler, ayarlar);
  const ekler = await draftSetiUret(plan, (i, n) => ilerleme?.(`Belge ${i}/${n} hazırlanıyor…`));
  ilerleme?.("Gönderiliyor…");
  const { data: oturum } = await supabase.auth.getSession();
  const jeton = oturum?.session?.access_token;
  if (!jeton) throw new Error("Oturum bulunamadı. Lütfen yeniden giriş yapın.");
  const res = await fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/functions/v1/draft-evrak-mail`, {
    method: "POST",
    headers: { "Content-Type": "application/json", apikey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "", Authorization: `Bearer ${jeton}` },
    body: JSON.stringify({ dosya_id: dosya.id, tur: "orijinal", ekler, eklenmeyenler: plan.eklenmeyenler }),
  });
  const veri = await res.json().catch(() => ({}));
  if (!res.ok || !veri.basarili) throw new Error(veri.hata || `Mail gönderilemedi (HTTP ${res.status}).`);
  return { ek_sayisi: veri.ek_sayisi, alicilar: veri.alicilar || [], eklenmeyenler: plan.eklenmeyenler };
}
