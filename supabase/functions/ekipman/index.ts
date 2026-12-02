import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { GEMINI_MODELS } from "../_shared/gemini-helper.ts";
import { EKIPMAN_FOTO_SAYISI, OKUMA_TALIMATI, okumaSonucu, type OkumaHam } from "../_shared/ekipman-okuma.ts";

// ============================================================================
// EKIPMAN (ekipman) - 02.12.2026. Sofor ekrani (/ekipman/[token]) + fotograf okuma.
// ============================================================================
// Kullanici: "Sofor linke tikladiginda tek ekrana sigacak sade bir yapi gorecek: booking ve ekipman bilgisi, gida
// uygunlugu hatirlatmasi, konteyner gorsel yukleme alani. Konteyner numarasi yanlis yazilirsa bize masraf cikar."
// Islemler (govde { islem, ... }):
//  - bilgi      {token}               : booking / depo / 1x-2x / bu linkle gonderilenler (musteri adi, fiyat YOK)
//  - baslat     {token}               : yeni sefer (kapasite kadar konteyner kaydi; yarim kalmis sefer varsa o)
//  - yukle_url  {token, bildirim}     : depoya imzali yukleme izni (yol sunucuda uretilir)
//  - foto       {token, bildirim, yol}: yuklenen dosya depoda VARSA kayda eklenir
//  - bitir      {token, bildirim}     : 2 fotograf (konteyner numarasi + muhur) tamam -> ONAY BEKLIYOR; okuma arka planda
// 02.12.2026: "3 gorsele gerek yok. Sadece konteyner ve muhur" -> EKIPMAN_FOTO_SAYISI = 2 (migration 20261202140000).
//  - oku        {bildirim} + kullanici oturumu: paneldeki "Yeniden oku"
// Veritabanina YALNIZ service_role ve migration 20261202100000 fonksiyonlariyla erisir. Okuma sonucu yalniz ONERIDIR:
// konteyner listesine ofis onayi (ekipman_bildirim_onayla) olmadan hicbir sey yazilmaz.
// verify_jwt ACIK (anon anahtarla cagrilir; ic-piyasa ile ayni kalip).
// ============================================================================

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const KOVA = "ekipman-fotolari";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const servis = { apikey: SERVICE_ROLE_KEY, Authorization: `Bearer ${SERVICE_ROLE_KEY}`, "Content-Type": "application/json" };
const TOKEN = /^[0-9a-f]{32}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

function json(veri: unknown, status = 200): Response {
  return new Response(JSON.stringify(veri), { status, headers: { ...cors, "Content-Type": "application/json" } });
}

class Hata extends Error {
  constructor(mesaj: string, public durum = 400) { super(mesaj); }
}

async function rpc<T>(ad: string, govde: Record<string, unknown>): Promise<T> {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${ad}`, { method: "POST", headers: servis, body: JSON.stringify(govde) });
  const metin = await res.text();
  if (!res.ok) {
    let mesaj = "İşlem yapılamadı.";
    try { mesaj = (JSON.parse(metin) as { message?: string }).message || mesaj; } catch { /* metin */ }
    throw new Hata(mesaj, 400);
  }
  return (metin ? JSON.parse(metin) : null) as T;
}

type Atama = { id: string | null; company_id: string; token_son: string | null };

async function atamaAl(token: string): Promise<Atama> {
  const a = await rpc<Atama>("ekipman_token_atama", { p_token: token });
  if (!a || !a.id) throw new Hata("Bağlantı geçersiz.", 404);
  return a;
}

async function bildirimAl(id: string): Promise<{ id: string; atama_id: string; company_id: string; fotolar: string[]; durum: string } | null> {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/ekipman_bildirimleri?id=eq.${id}&select=id,atama_id,company_id,fotolar,durum`, { headers: servis });
  const satirlar = res.ok ? await res.json() as Array<{ id: string; atama_id: string; company_id: string; fotolar: string[]; durum: string }> : [];
  return satirlar[0] ?? null;
}

function base64(bayt: Uint8Array): string {
  let s = "";
  const parca = 0x8000;
  for (let i = 0; i < bayt.length; i += parca) s += String.fromCharCode(...bayt.subarray(i, i + parca));
  return btoa(s);
}

/** Fotograflar (konteyner + muhur) tek istekte okunur; sonuc YALNIZ oneri olarak yazilir. */
async function oku(bildirimId: string): Promise<void> {
  const b = await bildirimAl(bildirimId);
  if (!b || !b.fotolar?.length) return;
  const anahtar = Deno.env.get("GEMINI_API_KEY");
  if (!anahtar) {
    await rpc("ekipman_okuma_yaz", { p_bildirim: bildirimId, p_konteyner: null, p_muhur: null, p_okuma: { hata: "okuma servisi ayarlı değil" } });
    return;
  }
  const parcalar: Array<Record<string, unknown>> = [{ text: OKUMA_TALIMATI }];
  for (const yol of b.fotolar) {
    const res = await fetch(`${SUPABASE_URL}/storage/v1/object/${KOVA}/${yol}`, { headers: { apikey: SERVICE_ROLE_KEY, Authorization: `Bearer ${SERVICE_ROLE_KEY}` } });
    if (!res.ok) continue;
    parcalar.push({ inline_data: { mime_type: "image/jpeg", data: base64(new Uint8Array(await res.arrayBuffer())) } });
  }
  let ham: OkumaHam | null = null;
  let hata: string | null = null;
  for (const model of GEMINI_MODELS) {
    try {
      const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${anahtar}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ contents: [{ parts: parcalar }], generationConfig: { temperature: 0, responseMimeType: "application/json" } }),
      });
      if (!res.ok) { hata = `okuma servisi ${res.status}`; continue; }
      const veri = await res.json();
      const metin = veri?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (metin) { ham = JSON.parse(metin) as OkumaHam; hata = null; break; }
    } catch (e) {
      hata = String((e as Error)?.message || e).slice(0, 200);
    }
  }
  const sonuc = okumaSonucu(ham);
  await rpc("ekipman_okuma_yaz", {
    p_bildirim: bildirimId, p_konteyner: sonuc.konteyner, p_muhur: sonuc.muhur,
    p_okuma: { ...sonuc, ham, hata, zaman: new Date().toISOString() },
  });
}

async function kullaniciGorebilirMi(req: Request, bildirimId: string): Promise<boolean> {
  const yetki = req.headers.get("Authorization") || "";
  if (!yetki.startsWith("Bearer ") || yetki.slice(7) === ANON_KEY) return false;
  // RLS: yalniz kendi sirketi + kantar / ihracatlar yetkisi okuyabilir
  const res = await fetch(`${SUPABASE_URL}/rest/v1/ekipman_bildirimleri?id=eq.${bildirimId}&select=id`, {
    headers: { apikey: ANON_KEY, Authorization: yetki },
  });
  if (!res.ok) return false;
  return ((await res.json()) as unknown[]).length === 1;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ hata: "Desteklenmeyen istek." }, 405);
  try {
    const govde = await req.json().catch(() => ({})) as Record<string, unknown>;
    const islem = String(govde.islem || "");
    const token = String(govde.token || "");
    const bildirim = String(govde.bildirim || "");

    if (islem === "oku") {
      if (!UUID.test(bildirim)) throw new Hata("Kayıt gerekli.");
      if (!(await kullaniciGorebilirMi(req, bildirim))) throw new Hata("Yetkiniz yok.", 403);
      await oku(bildirim);
      return json({ ok: true });
    }

    if (!TOKEN.test(token)) return json({ hata: "Bağlantı geçersiz." }, 404);

    if (islem === "bilgi") {
      const bilgi = await rpc<Record<string, unknown> | null>("ekipman_token_bilgi", { p_token: token });
      if (!bilgi) return json({ hata: "Bağlantı geçersiz." }, 404);
      return json(bilgi);
    }
    if (islem === "baslat") {
      return json(await rpc("ekipman_token_baslat", { p_token: token }));
    }
    if (islem === "yukle_url") {
      if (!UUID.test(bildirim)) throw new Hata("Kayıt gerekli.");
      const a = await atamaAl(token);
      const b = await bildirimAl(bildirim);
      if (!b || b.atama_id !== a.id || b.durum !== "yukleniyor") throw new Hata("Bu konteyner için fotoğraf alınmıyor.");
      if ((b.fotolar?.length ?? 0) >= EKIPMAN_FOTO_SAYISI) throw new Hata("Bu konteynerin fotoğrafları tamam.");
      const yol = `${a.company_id}/${a.id}/${b.id}/f${Date.now().toString(36)}${crypto.randomUUID().slice(0, 6)}.jpg`;
      const res = await fetch(`${SUPABASE_URL}/storage/v1/object/upload/sign/${KOVA}/${yol}`, { method: "POST", headers: servis, body: "{}" });
      const veri = await res.json().catch(() => ({})) as { url?: string; token?: string };
      const imza = veri.token || (veri.url ? new URL(veri.url, SUPABASE_URL).searchParams.get("token") : null);
      if (!res.ok || !imza) throw new Hata("Yükleme izni alınamadı. Tekrar deneyin.", 502);
      return json({ yol, imza });
    }
    if (islem === "foto") {
      const yol = String(govde.yol || "");
      if (!UUID.test(bildirim) || !/^[0-9a-f-]{36}\/[0-9a-f-]{36}\/[0-9a-f-]{36}\/[0-9a-z_-]{1,40}\.jpg$/.test(yol)) throw new Hata("Geçersiz istek.");
      // Dosya gercekten depoda mi?
      const var_ = await fetch(`${SUPABASE_URL}/storage/v1/object/info/${KOVA}/${yol}`, { headers: { apikey: SERVICE_ROLE_KEY, Authorization: `Bearer ${SERVICE_ROLE_KEY}` } });
      if (!var_.ok) throw new Hata("Fotoğraf yüklenemedi. Tekrar çekin.");
      return json(await rpc("ekipman_token_foto", { p_token: token, p_bildirim: bildirim, p_yol: yol }));
    }
    if (islem === "bitir") {
      if (!UUID.test(bildirim)) throw new Hata("Kayıt gerekli.");
      const sonuc = await rpc<Record<string, unknown>>("ekipman_token_bitir", { p_token: token, p_bildirim: bildirim });
      // Okuma arka planda: sofor beklemez
      // deno-lint-ignore no-explicit-any
      const er = (globalThis as any).EdgeRuntime;
      const is = oku(bildirim).catch((e) => console.error("okuma", e));
      if (er?.waitUntil) er.waitUntil(is); else await is;
      return json(sonuc);
    }
    return json({ hata: "Bilinmeyen işlem." }, 400);
  } catch (e) {
    const durum = e instanceof Hata ? e.durum : 500;
    const mesaj = e instanceof Hata ? e.message : "Beklenmeyen bir hata oluştu.";
    if (!(e instanceof Hata)) console.error(e);
    return json({ hata: mesaj }, durum);
  }
});
