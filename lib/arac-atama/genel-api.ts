/**
 * Sofor ekrani (/ekipman/[token], girissiz) icin "ekipman" edge cagrisi + fotograf kucultme (02.12.2026).
 * Oturum gerektirmez; yetki 32 haneli tahmin edilemez token ile. Veritabanina dogrudan erisim YOK.
 */
import { supabase } from "@/lib/supabase";

export type GenelCevap<T> = { ok: true; veri: T } | { ok: false; hata: string; durum: number };

export async function ekipmanCagir<T>(govde: Record<string, unknown>, oturum?: string | null): Promise<GenelCevap<T>> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anahtar = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "";
  try {
    const res = await fetch(`${url}/functions/v1/ekipman`, {
      method: "POST",
      headers: { "Content-Type": "application/json", apikey: anahtar, Authorization: `Bearer ${oturum || anahtar}` },
      body: JSON.stringify(govde),
    });
    const veri = await res.json().catch(() => ({}));
    if (!res.ok) return { ok: false, hata: (veri as { hata?: string }).hata || "Beklenmeyen bir hata oluştu.", durum: res.status };
    return { ok: true, veri: veri as T };
  } catch {
    return { ok: false, hata: "İnternet bağlantısı yok gibi görünüyor. Bağlantı gelince tekrar deneyin.", durum: 0 };
  }
}

/** Telefon fotografini en uzun kenar 1600 px JPEG'e indirir (yukleme hizli, okuma icin yeterli). */
export async function fotografiKucult(dosya: File, enUzun = 1600, kalite = 0.85): Promise<Blob> {
  try {
    const bmp = await createImageBitmap(dosya, { imageOrientation: "from-image" } as ImageBitmapOptions);
    const oran = Math.min(1, enUzun / Math.max(bmp.width, bmp.height));
    const w = Math.round(bmp.width * oran), h = Math.round(bmp.height * oran);
    const tuval = document.createElement("canvas");
    tuval.width = w; tuval.height = h;
    const ctx = tuval.getContext("2d");
    if (!ctx) throw new Error("tuval");
    ctx.drawImage(bmp, 0, 0, w, h);
    bmp.close?.();
    const blob = await new Promise<Blob | null>((ok) => tuval.toBlob(ok, "image/jpeg", kalite));
    if (blob && blob.size > 0) return blob;
  } catch { /* asagida ham dosya */ }
  if (dosya.type === "image/jpeg") return dosya;
  throw new Error("Fotoğraf işlenemedi. Lütfen kameradan tekrar çekin.");
}

/** Imzali yukleme: yol ve imza edge'den gelir (depoya baska yola yazilamaz). */
export async function fotografYukle(yol: string, imza: string, veri: Blob): Promise<void> {
  const { error } = await supabase.storage.from("ekipman-fotolari").uploadToSignedUrl(yol, imza, veri, { contentType: "image/jpeg" });
  if (error) throw new Error("Fotoğraf yüklenemedi. Çekim alanında internet zayıf olabilir; tekrar deneyin.");
}

export const tokenGecerli = (t: string | undefined) => !!t && /^[0-9a-f]{32}$/.test(t);
