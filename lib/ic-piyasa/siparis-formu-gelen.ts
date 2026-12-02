/**
 * Gelen siparis formunu okuma (02.12.2026): "siparis formu gonderildiginde metinde olsa gorsel de olsa okunabilmeli."
 *  1) Metin katmani olan PDF (sistemin ya da Excel sablonunun PDF'i) -> tarayicida, ucretsiz, yerel okuyucu.
 *  2) Taranmis / fotografli form, ekran goruntusu, PDF'te metin yoksa ya da mail / WhatsApp metni -> edge
 *     `siparis-formu-oku` (yapay zeka). Sonuc ayni bicimde (SiparisFormuOkuma) ve YALNIZ ONERIDIR.
 * Ayrica: imzali kopya gorselse depoya PDF olarak konur (is emri sipariş formu yolu PDF olmak zorunda).
 */
import jsPDF from "jspdf";
import { supabase } from "@/lib/supabase";
import { pdfBilgiMetni, siparisFormuParcalari, siparisFormunuOku, type SiparisFormuOkuma } from "./siparis-formu-oku";
import { formNoBul } from "./siparis-formu-olustur";
import type { SiparisFormuYzOkuma } from "@/supabase/functions/_shared/siparis-formu-okuma";

export const GELEN_DOSYA_TURLERI = ["application/pdf", "image/png", "image/jpeg", "image/webp"];
export const GELEN_EN_FAZLA_BAYT = 6 * 1024 * 1024;

export type GelenOkuma = {
  kaynak: "metin" | "yapay_zeka";
  okuma: SiparisFormuOkuma;
  formNo: string | null;
  imzali: boolean | null;
  ambalaj: string | null;
};

async function base64(dosya: Blob): Promise<string> {
  const b = new Uint8Array(await dosya.arrayBuffer());
  let s = "";
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, Array.from(b.subarray(i, i + 0x8000)));
  return btoa(s);
}

async function yapayZekaIleOku(girdi: { metin?: string; dosya?: Blob | null }): Promise<GelenOkuma> {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session?.access_token) throw new Error("Oturum bulunamadı; yeniden giriş yapın.");
  const dosya = girdi.dosya || null;
  const res = await fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/functions/v1/siparis-formu-oku`, {
    method: "POST",
    headers: { Authorization: `Bearer ${session.access_token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ metin: girdi.metin || undefined, dosya: dosya ? { mime: dosya.type, veri: await base64(dosya) } : undefined }),
  });
  const veri = await res.json().catch(() => null) as { alanlar?: SiparisFormuYzOkuma; okunan?: number; error?: string } | null;
  if (res.status === 404) throw new Error("Görsel okuma servisi henüz kurulmadı (siparis-formu-oku). Bilgileri elle girin.");
  if (!res.ok || !veri?.alanlar) throw new Error(veri?.error || "Okunamadı; bilgileri elle girin.");
  if (!veri.okunan) throw new Error("Belgede sipariş bilgisi bulunamadı; bilgileri elle girin.");
  const { formNo, imzali, ambalaj, ...okuma } = veri.alanlar;
  return { kaynak: "yapay_zeka", okuma: okuma as SiparisFormuOkuma, formNo, imzali, ambalaj };
}

/**
 * Form numarasi: sablonda form no alani yok (03.12.2026) -> sirayla belge metni, dosya adi
 * ("SF-2026-0001 - Musteri - Razmol - 1.12.2026.pdf"), PDF bilgi alanlari. Bulunamazsa null (form elle secilir).
 */
async function formNumarasi(dosya: File | Blob | null, ...metinler: (string | null | undefined)[]): Promise<string | null> {
  for (const m of metinler) {
    const n = m ? formNoBul(m) : null;
    if (n) return n;
  }
  const ad = dosya && "name" in dosya ? (dosya as File).name : "";
  const n = ad ? formNoBul(ad) : null;
  if (n) return n;
  return dosya && dosya.type === "application/pdf" ? formNoBul(await pdfBilgiMetni(dosya)) : null;
}

/** Dosya (PDF / gorsel) ve / veya yapistirilan metin -> okuma. Metinli PDF once ucretsiz okunur. */
export async function gelenFormuOku(girdi: { dosya?: File | Blob | null; metin?: string }): Promise<GelenOkuma> {
  const dosya = girdi.dosya || null;
  const metin = (girdi.metin || "").trim();
  if (!dosya && !metin) throw new Error("Form dosyası ekleyin ya da sipariş metnini yapıştırın.");
  if (dosya && !GELEN_DOSYA_TURLERI.includes(dosya.type)) throw new Error("Dosya PDF, PNG, JPG ya da WEBP olmalı.");
  if (dosya && dosya.size > GELEN_EN_FAZLA_BAYT) throw new Error("Dosya en fazla 6 MB olabilir.");
  if (dosya && dosya.type === "application/pdf" && !metin) {
    try {
      const parcalar = await siparisFormuParcalari(dosya);
      const s = siparisFormunuOku(parcalar);
      if (s.tamam) {
        return { kaynak: "metin", okuma: s.veri, formNo: await formNumarasi(dosya, parcalar.map((p) => p.metin).join(" ")), imzali: null, ambalaj: null };
      }
    } catch {
      /* metin okunamadi -> yapay zeka */
    }
  }
  const yz = await yapayZekaIleOku({ metin, dosya });
  return { ...yz, formNo: yz.formNo || (await formNumarasi(dosya, metin)) };
}

/** Gorsel (imzali formun fotografi) -> tek sayfalik A4 PDF; PDF ise aynen doner. */
export async function pdfeCevir(dosya: File): Promise<File> {
  if (dosya.type === "application/pdf") return dosya;
  const url = URL.createObjectURL(dosya);
  try {
    const img = await new Promise<HTMLImageElement>((coz, red) => {
      const i = new Image();
      i.onload = () => coz(i);
      i.onerror = () => red(new Error("Görsel açılamadı."));
      i.src = url;
    });
    // JPEG'e cevir (PNG / WEBP de olsa): boyut kucuk, jsPDF her tarayicida destekler
    const tuval = document.createElement("canvas");
    const olcek = Math.min(1, 2200 / Math.max(img.naturalWidth, img.naturalHeight));
    tuval.width = Math.round(img.naturalWidth * olcek);
    tuval.height = Math.round(img.naturalHeight * olcek);
    const c = tuval.getContext("2d");
    if (!c) throw new Error("Görsel işlenemedi.");
    c.fillStyle = "#ffffff";
    c.fillRect(0, 0, tuval.width, tuval.height);
    c.drawImage(img, 0, 0, tuval.width, tuval.height);
    const jpeg = tuval.toDataURL("image/jpeg", 0.85);
    const yatay = tuval.width > tuval.height;
    const doc = new jsPDF({ unit: "pt", format: "a4", orientation: yatay ? "landscape" : "portrait" });
    const sw = doc.internal.pageSize.getWidth();
    const sh = doc.internal.pageSize.getHeight();
    const k = Math.min((sw - 40) / tuval.width, (sh - 40) / tuval.height);
    const w = tuval.width * k;
    const h = tuval.height * k;
    doc.addImage(jpeg, "JPEG", (sw - w) / 2, (sh - h) / 2, w, h);
    const ad = dosya.name.replace(/\.[^.]+$/, "") + ".pdf";
    return new File([doc.output("blob")], ad, { type: "application/pdf" });
  } finally {
    URL.revokeObjectURL(url);
  }
}
