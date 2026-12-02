import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { GEMINI_MODELS, corsHeaders, errorResponse, successResponse } from "../_shared/gemini-helper.ts";
import { kotaKontrolVeLogla } from "../_shared/kota-kontrol.ts";
import { REZERVASYON_OKUMA_TALIMATI, okunanAlanSayisi, rezervasyonOkumaSonucu, type RezervasyonOkumaHam } from "../_shared/rezervasyon-okuma.ts";

// ============================================================================
// REZERVASYON OKU (rezervasyon-oku) - 02.12.2026. Yukleme Plani "Rezervasyon gir / Duzenle" penceresinin hizli doldurmasi.
// Kullanici: "Ekran goruntusu veya mail metni eklenirse dogru bir sekilde eslestirme saglayabilir miyiz?"
// Govde (JSON): { metin?: string (<= 30.000 karakter), dosya?: { mime: image/png|jpeg|webp|application/pdf, veri: base64 (<= 8 MB) } }
// Cevap: { alanlar: RezervasyonOkuma, okunan: sayi } - YALNIZ ONERI; veritabanina hicbir sey yazmaz.
// Yetki: oturum + "proformalar" sayfa yetkisi; AI kotasi (kota-kontrol, ai_usage_logs) diger okumalarla ortak.
// verify_jwt ACIK. Deploy: npx supabase functions deploy rezervasyon-oku --project-ref <ref>
// ============================================================================

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const MIME = new Set(["image/png", "image/jpeg", "image/webp", "application/pdf"]);
const EN_FAZLA_BASE64 = 8 * 1024 * 1024;
const EN_FAZLA_METIN = 30000;

/** Kullanici "proformalar" yetkili mi (kendi oturumuyla; RLS / fonksiyon kendi sirketine bakar) */
async function yetkiliMi(token: string): Promise<boolean> {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/ic_sayfa_yetkisi`, {
    method: "POST",
    headers: { apikey: ANON_KEY, Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ p_anahtar: "proformalar" }),
  });
  if (!res.ok) return false;
  return (await res.json()) === true;
}

async function oku(parcalar: Array<Record<string, unknown>>): Promise<RezervasyonOkumaHam | null> {
  const anahtar = Deno.env.get("GEMINI_API_KEY");
  if (!anahtar) throw new Error("Okuma servisi ayarlı değil.");
  for (const model of GEMINI_MODELS) {
    for (let deneme = 1; deneme <= 2; deneme++) {
      try {
        const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${anahtar}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [{ parts: [{ text: REZERVASYON_OKUMA_TALIMATI }, ...parcalar] }],
            generationConfig: { temperature: 0, responseMimeType: "application/json" },
          }),
        });
        if (!res.ok) {
          console.error(`rezervasyon-oku ${model} ${res.status}`);
          if ((res.status === 429 || res.status >= 500) && deneme < 2) { await new Promise((r) => setTimeout(r, 1500)); continue; }
          break;
        }
        const veri = await res.json();
        const metin = veri?.candidates?.[0]?.content?.parts?.[0]?.text;
        if (!metin) break;
        const ham = JSON.parse(metin);
        return Array.isArray(ham) ? (ham[0] ?? null) : ham;
      } catch (e) {
        console.error("rezervasyon-oku hata", e);
        if (deneme < 2) continue;
      }
    }
  }
  return null;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 200, headers: corsHeaders });
  if (req.method !== "POST") return errorResponse("Desteklenmeyen istek.", 405);
  try {
    const yetki = req.headers.get("Authorization") || "";
    if (!yetki.startsWith("Bearer ") || yetki.slice(7) === ANON_KEY) return errorResponse("Yetkilendirme gerekli. Lütfen giriş yapın.", 401);
    const token = yetki.slice(7);
    if (!(await yetkiliMi(token))) return errorResponse("Yetkiniz yok.", 403);

    const govde = await req.json().catch(() => ({})) as { metin?: unknown; dosya?: { mime?: unknown; veri?: unknown } };
    const metin = typeof govde.metin === "string" ? govde.metin.trim().slice(0, EN_FAZLA_METIN) : "";
    const mime = typeof govde.dosya?.mime === "string" ? govde.dosya.mime : "";
    const veri = typeof govde.dosya?.veri === "string" ? govde.dosya.veri : "";
    if (!metin && !veri) return errorResponse("Mail metni ya da ekran görüntüsü / PDF ekleyin.", 400);
    if (veri && (!MIME.has(mime) || veri.length > EN_FAZLA_BASE64 || !/^[A-Za-z0-9+/=]+$/.test(veri.slice(0, 200)))) {
      return errorResponse("Dosya PNG, JPG, WEBP ya da PDF olmalı (en fazla 6 MB).", 400);
    }
    if (!veri && metin.length < 20) return errorResponse("Metin çok kısa; booking onayının tamamını yapıştırın.", 400);

    const kota = await kotaKontrolVeLogla(token, "rezervasyon-oku");
    if (!kota.izin) return errorResponse(kota.mesaj, 403);

    // Metin ve dosya birlikte gelebilir (mail metni + ekteki ekran goruntusu)
    const parcalar: Array<Record<string, unknown>> = [];
    if (metin) parcalar.push({ text: `BELGE METNİ:\n${metin}` });
    if (veri) parcalar.push({ inline_data: { mime_type: mime, data: veri } });
    const ham = await oku(parcalar);
    const alanlar = rezervasyonOkumaSonucu(ham);
    return successResponse({ alanlar, okunan: okunanAlanSayisi(alanlar) });
  } catch (err) {
    return errorResponse(err instanceof Error ? err.message : "Okunamadı.", 500);
  }
});
