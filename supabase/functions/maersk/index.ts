import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import {
  gemiSorgusuHazirla, gemiYolu, gemileriNormalle, kesimleriNormalle, kesimSorgusuHazirla, kesimYolu,
  maerskHataMetni, maerskIstemcisi,
} from "../_shared/maersk.ts";

// ============================================================================
// MAERSK (maersk) - 16.12.2026 · GOREV 012/A · Asama 1: baglanti altyapisi, YALNIZ OKUMA
// ============================================================================
// Maersk Developer Portal uygulamasi "UNEX AI" (musteri kodu MAERSK_CUSTOMER_CODE).
// Anahtarlar: Supabase Edge Function Secrets MAERSK_CONSUMER_KEY / MAERSK_CLIENT_SECRET (repoya / loga / yanita yazilmaz).
// Islemler (govde {"islem": ...}):
//   "baglanti-testi" : OAuth token alinabiliyor mu (token degeri DONMEZ).
//   "vessels"        : {"imo":"9332999,9458030"} veya {"kod":"..."} -> Maersk gemi bilgisi.
//   "deadlines"      : {"ulke":"TR","liman":"Istanbul","imo":"9xxxxxx","sefer":"643S"} -> terminal bazli kesimler.
// Maersk'e token istegi disinda yalniz GET gider. Veritabanina YAZMAZ, mail GONDERMEZ.
// Yetki: oturum acmis kullanici + "etd_eta" sayfa yetkisi + sirket (hat-takip ile ayni kural, kullanicinin KENDI JWT'si).
// Onay bekleyen urunler (Track & Trace, B/L, Booking, VGM, Invoice, Credit) bu fonksiyonda YOK (Asama 2+).
// Kapatma: secret MAERSK_KAPALI = "evet".
// ============================================================================

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY") || "";
const ANAHTAR = (Deno.env.get("MAERSK_CONSUMER_KEY") || "").trim();
const GIZLI = (Deno.env.get("MAERSK_CLIENT_SECRET") || "").trim();
const MUSTERI_KODU = (Deno.env.get("MAERSK_CUSTOMER_CODE") || "").trim();
const KAPALI = (Deno.env.get("MAERSK_KAPALI") || "").trim().toLowerCase() === "evet";

// Fonksiyon ornegi canli kaldigi surece token bellekte tekrar kullanilir.
const maersk = maerskIstemcisi({ anahtar: ANAHTAR, gizli: GIZLI, fetch });

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (veri: unknown, status = 200) =>
  new Response(JSON.stringify(veri), { status, headers: { "Content-Type": "application/json", ...CORS } });
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function jwtRolu(token: string | null): string | null {
  const parca = token?.split(".")[1];
  if (!parca) return null;
  try {
    const b64 = parca.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(parca.length / 4) * 4, "=");
    const r = (JSON.parse(atob(b64)) as { role?: unknown }).role;
    return typeof r === "string" ? r : null;
  } catch {
    return null;
  }
}

/** Kullanicinin KENDI yetkisiyle: ic_sayfa_yetkisi('etd_eta') + auth_company_id() (hat-takip ile ayni kural). */
async function kullaniciYetkisi(req: Request): Promise<{ id: string; sirket: string } | null> {
  const baslik = req.headers.get("Authorization") || "";
  const token = baslik.startsWith("Bearer ") ? baslik.slice(7).trim() : null;
  if (!token || jwtRolu(token) !== "authenticated" || !ANON_KEY) return null;
  const kb = { apikey: ANON_KEY, Authorization: `Bearer ${token}`, "Content-Type": "application/json" };
  try {
    const kRes = await fetch(`${SUPABASE_URL}/auth/v1/user`, { headers: kb });
    if (!kRes.ok) { await kRes.body?.cancel(); return null; }
    const k = (await kRes.json()) as { id?: string };
    if (!k.id || !UUID.test(k.id)) return null;
    const [y, c] = await Promise.all([
      fetch(`${SUPABASE_URL}/rest/v1/rpc/ic_sayfa_yetkisi`, { method: "POST", headers: kb, body: JSON.stringify({ p_anahtar: "etd_eta" }) }),
      fetch(`${SUPABASE_URL}/rest/v1/rpc/auth_company_id`, { method: "POST", headers: kb, body: "{}" }),
    ]);
    if (!y.ok || !c.ok) { await y.body?.cancel(); await c.body?.cancel(); return null; }
    const yetki = await y.json();
    const sirket = await c.json();
    return yetki === true && typeof sirket === "string" && UUID.test(sirket) ? { id: k.id, sirket } : null;
  } catch {
    return null;
  }
}

async function baglantiTesti(): Promise<Record<string, unknown>> {
  const t = await maersk.tokenAl(true);
  return {
    ok: t.ok,
    anahtar_tanimli: !!ANAHTAR,
    secret_tanimli: !!GIZLI,
    musteri_kodu_tanimli: !!MUSTERI_KODU,
    hata: t.ok ? null : maerskHataMetni(t.durum),
  };
}

async function gemiler(g: Record<string, unknown>): Promise<Record<string, unknown>> {
  const s = gemiSorgusuHazirla(g.imo, g.kod);
  if ("hata" in s) return { ok: false, hata: s.hata };
  const r = await maersk.getir(gemiYolu(s));
  if (!r.ok) return { ok: false, hata: maerskHataMetni(r.durum), durum: r.durum };
  const liste = gemileriNormalle(r.govde);
  return { ok: true, gemiler: liste, adet: liste.length, sure_ms: r.sure_ms };
}

async function kesimler(g: Record<string, unknown>): Promise<Record<string, unknown>> {
  const s = kesimSorgusuHazirla(g);
  if ("hata" in s) return { ok: false, hata: s.hata };
  // Ocean Deadlines musteri kodu gerektiren urun: OAuth Bearer + Consumer-Key.
  const r = await maersk.getir(kesimYolu(s), { oauth: true });
  if (!r.ok) return { ok: false, hata: maerskHataMetni(r.durum), durum: r.durum };
  const liste = kesimleriNormalle(r.govde);
  return { ok: true, sorgu: s, terminaller: liste, sure_ms: r.sure_ms };
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 200, headers: CORS });
  if (req.method !== "POST") return json({ hata: "Yalnız POST." }, 405);

  const kullanici = await kullaniciYetkisi(req);
  if (!kullanici) return json({ hata: "Bu işlem için ETD/ETA yetkisi gerekir." }, 401);

  let g: Record<string, unknown> = {};
  try { g = await req.json(); } catch { /* bos govde */ }

  if (KAPALI) return json({ ok: false, hata: "Maersk bağlantısı kapalı (MAERSK_KAPALI)." });
  if (!ANAHTAR || !GIZLI) {
    return json({ ok: false, hata: "Maersk anahtarları tanımlı değil (MAERSK_CONSUMER_KEY / MAERSK_CLIENT_SECRET).",
      anahtar_tanimli: !!ANAHTAR, secret_tanimli: !!GIZLI });
  }

  try {
    if (g.islem === "baglanti-testi") return json(await baglantiTesti());
    if (g.islem === "vessels") return json(await gemiler(g));
    if (g.islem === "deadlines") return json(await kesimler(g));
    return json({ ok: false, hata: "Bilinmeyen işlem." }, 400);
  } catch {
    // Ayrinti (anahtar / token / ham govde icerebilecek) disari verilmez.
    return json({ ok: false, hata: "Maersk isteği işlenemedi." }, 500);
  }
});
