/**
 * 02.12.2026 Booking onayi okuma (edge rezervasyon-oku): mail metni ve / veya ekran goruntusu / PDF. Sonuc yalniz
 * ONERIDIR (lib/siparis/plan-rezervasyon.ts okumayiFormaUygula); veritabanina yazilmaz.
 */
import { supabase } from "@/lib/supabase";
import type { RezervasyonOkuma } from "@/supabase/functions/_shared/rezervasyon-okuma";

export const OKUMA_DOSYA_TURLERI = ["image/png", "image/jpeg", "image/webp", "application/pdf"];
export const OKUMA_EN_FAZLA_BAYT = 6 * 1024 * 1024;

async function base64(dosya: Blob): Promise<string> {
  const b = new Uint8Array(await dosya.arrayBuffer());
  let s = "";
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, Array.from(b.subarray(i, i + 0x8000)));
  return btoa(s);
}

export async function rezervasyonOku(girdi: { metin?: string; dosya?: Blob | null }): Promise<{ alanlar: RezervasyonOkuma; okunan: number }> {
  const metin = (girdi.metin || "").trim();
  const dosya = girdi.dosya || null;
  if (!metin && !dosya) throw new Error("Mail metnini yapıştırın ya da ekran görüntüsü / PDF ekleyin.");
  if (dosya && !OKUMA_DOSYA_TURLERI.includes(dosya.type)) throw new Error("Dosya PNG, JPG, WEBP ya da PDF olmalı.");
  if (dosya && dosya.size > OKUMA_EN_FAZLA_BAYT) throw new Error("Dosya en fazla 6 MB olabilir.");
  const { data: { session } } = await supabase.auth.getSession();
  if (!session?.access_token) throw new Error("Oturum bulunamadı; yeniden giriş yapın.");
  const res = await fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/functions/v1/rezervasyon-oku`, {
    method: "POST",
    headers: { Authorization: `Bearer ${session.access_token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ metin: metin || undefined, dosya: dosya ? { mime: dosya.type, veri: await base64(dosya) } : undefined }),
  });
  const veri = await res.json().catch(() => null) as { alanlar?: RezervasyonOkuma; okunan?: number; error?: string } | null;
  if (res.status === 404) throw new Error("Okuma servisi henüz kurulmadı (rezervasyon-oku).");
  if (!res.ok || !veri?.alanlar) throw new Error(veri?.error || "Okunamadı; bilgileri elle girin.");
  return { alanlar: veri.alanlar, okunan: veri.okunan ?? 0 };
}
