/**
 * FATURA TALIMATI MAIL EKI (16.12.2026)
 * Kullanici: "FATURA TALIMATI GONDERILEN MAILDE EKTE PDF OLARAK GONDERILMELI." -> onaylandi.
 * Mail edge fonksiyonda (supabase/functions/fatura-onay) gonderilir; PDF ayni ureticiyle (dosya sayfasindaki
 * "Fatura Talimati Indir" ve /fatura-onay sayfasi) SUNUCUDA uretilsin diye bu modul SAF tutulur:
 * Supabase / tarayici (document, canvas) YOK. Veri disaridan verilir; bayrak PNG'si de disaridan (tarayicida
 * bayrakPng canvas ile cizer, edge'de onceden uretilmis PNG haritasi kullanilir).
 * Edge paketi: scripts/fatura-talimati-paketi.mjs -> supabase/functions/_shared/fatura-talimati-pdf.paket.js
 * (bu dosya ya da bagimliliklari degisince paket yeniden uretilir; test eskimisini yakalar).
 */
import type { Dosya, Konteyner, Rezervasyon } from "@/lib/supabase";
import { faturaTalimatiPdfOlustur } from "@/lib/fatura-talimati-pdf-builder";
import { birlesikTalimatPdfOlustur, birlesikPdfAdi } from "@/lib/birlesik-fatura/pdf";
import { birlesikFaturaModeli, type GrupUyesi } from "@/lib/birlesik-fatura/model";
import { dosyaTicaretUlkesi } from "@/lib/ulke-bul";
import { ulkeKodu } from "@/lib/bayraklar";
import type { TalimatParcaGirdisi } from "@/lib/diib/bolunme-talimat";

/** Tek dosyalik talimatin PDF adi (sayfadaki indirme ile ayni). */
export const talimatPdfAdi = (dosyaNo: string | null | undefined) => `Fatura_Talimati_${(dosyaNo || "dosya").replace(/[^a-zA-Z0-9_-]/g, "_")}.pdf`;

export type TalimatEkGirdisi = {
  dosya: Dosya;
  rezervasyonlar: Rezervasyon[];
  konteynerler: Konteyner[];
  /** DIIB bolunmesi (2'den az parca -> []) */
  bolunme: TalimatParcaGirdisi[];
  /** Birlesik fatura grubu (en az 2 dosya) ya da null */
  grup: { uyeler: GrupUyesi[]; bolunmeliDosyalar: string[] } | null;
};

/** Ulke kodu (ISO-2) -> bayrak PNG data URI; bilinmiyorsa null. */
export type BayrakBulucu = (kod: string) => string | null;

/**
 * Mail eki: PDF (base64, data URI on eki YOK) + dosya adi. Grup varsa grubun TEK birlesik talimati
 * (eksik dosya varsa "ON" talimat, sayfadaki ile ayni kural).
 */
export function faturaTalimatiEki(g: TalimatEkGirdisi, bayrakBul: BayrakBulucu): { ad: string; base64: string } {
  if (g.grup && g.grup.uyeler.length >= 2) {
    const model = birlesikFaturaModeli(g.grup.uyeler, g.grup.bolunmeliDosyalar);
    const on = model.eksikDosyalar.length > 0;
    const kod = ulkeKodu(dosyaTicaretUlkesi(model.ticaretUlkesiElle, model.aliciAdresi));
    const doc = birlesikTalimatPdfOlustur(model, on, kod ? bayrakBul(kod) : null);
    return { ad: birlesikPdfAdi(model, on), base64: base64Al(doc.output("datauristring")) };
  }
  const kod = ulkeKodu(dosyaTicaretUlkesi(g.dosya.ticaret_ulkesi, g.dosya.alici_adresi));
  const doc = faturaTalimatiPdfOlustur(g.dosya, g.rezervasyonlar, g.konteynerler, false, g.bolunme, kod ? bayrakBul(kod) : null);
  return { ad: talimatPdfAdi(g.dosya.dosya_no), base64: base64Al(doc.output("datauristring")) };
}

function base64Al(dataUri: string): string {
  const i = dataUri.indexOf("base64,");
  if (i < 0) throw new Error("PDF base64 olarak alınamadı.");
  return dataUri.slice(i + 7);
}
