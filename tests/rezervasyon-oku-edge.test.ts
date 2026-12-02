/**
 * Edge 'rezervasyon-oku' (booking onayindan doldurma) - sahte ag ile uctan uca (02.12.2026).
 * Gercek Supabase / Gemini'ye GITMEZ: Deno.serve yakalanir, fetch sahte. Veriler KURGU.
 * Denetlenen: oturumsuz / anon, yetkisiz (okuma ve kota kaydi YOK), bos govde, gecersiz dosya, kota dolu (okuma YOK),
 * metin ve gorsel okuma (cevap dogrulanip bicimlenir), okuma servisi hatasinda bos sonuc.
 */
import { test, before } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL, fileURLToPath } from "node:url";

const KOK = fileURLToPath(new URL("..", import.meta.url));
const URL_ = "https://ornek.supabase.test";
const ortam: Record<string, string> = { SUPABASE_URL: URL_, SUPABASE_SERVICE_ROLE_KEY: "servis", SUPABASE_ANON_KEY: "anon", GEMINI_API_KEY: "gemini" };

type Durum = { yetkili: boolean; kullanim: number; gemini: "ok" | "hata"; geminiGovde: unknown; log: number };
let durum: Durum;
let isleyici: (req: Request) => Promise<Response>;
const sifirla = (d: Partial<Durum> = {}) => { durum = { yetkili: true, kullanim: 3, gemini: "ok", geminiGovde: null, log: 0, ...d }; };
const cevap = (veri: unknown, status = 200, ek: Record<string, string> = {}) =>
  new Response(JSON.stringify(veri), { status, headers: { "Content-Type": "application/json", ...ek } });

async function sahteFetch(girdi: string | URL | Request, init?: RequestInit): Promise<Response> {
  const url = String(girdi instanceof Request ? girdi.url : girdi);
  const yontem = init?.method || "GET";
  if (url === `${URL_}/rest/v1/rpc/ic_sayfa_yetkisi`) return cevap(durum.yetkili);
  if (url === `${URL_}/auth/v1/user`) return cevap({ id: "44444444-4444-4444-8444-444444444444" });
  if (url.startsWith(`${URL_}/rest/v1/kullanici_rolleri`)) return cevap([{ company_id: "11111111-1111-4111-8111-111111111111" }]);
  if (url.startsWith(`${URL_}/rest/v1/companies`)) return cevap([{ ai_document_limit: 10, ai_usage_period_start: "2026-12-01T00:00:00Z" }]);
  if (url.startsWith(`${URL_}/rest/v1/ai_usage_logs`)) {
    if (yontem === "POST") { durum.log++; return new Response(null, { status: 201 }); }
    return cevap([], 200, { "content-range": `0-0/${durum.kullanim}` });
  }
  if (url.startsWith("https://generativelanguage.googleapis.com/")) {
    durum.geminiGovde = JSON.parse(String(init?.body));
    if (durum.gemini === "hata") return cevap({ error: "x" }, 503);
    const metin = JSON.stringify({ booking_no: "tstbk4001", gemi: "kurgu vessel", sefer: "078e", acente: "kurgu line", konteyner_adedi: "2",
      etd: "14.12.2026", talimat_cutoff: "09.12.2026 12:00", beyan_cutoff: "31.02.2026 10:00", free_time_gun: "14" });
    return cevap({ candidates: [{ content: { parts: [{ text: metin }] } }] });
  }
  return cevap({ hata: `beklenmeyen istek ${url}` }, 599);
}

async function istek(govde: unknown, yetki = "Bearer kullanici-jwt", method = "POST") {
  const res = await isleyici(new Request("https://edge.test/rezervasyon-oku", {
    method, headers: { "Content-Type": "application/json", Authorization: yetki }, body: method === "POST" ? JSON.stringify(govde) : undefined,
  }));
  const metin = await res.text();
  return { status: res.status, veri: (metin ? JSON.parse(metin) : {}) as Record<string, unknown> };
}

const MAIL = "Booking Confirmation\nBooking No: TSTBK4001\nVessel: KURGU VESSEL 078E\nETD 14.12.2026\nSI cut-off 09.12.2026 12:00";

before(async () => {
  const g = globalThis as unknown as Record<string, unknown>;
  g.Deno = { env: { get: (k: string) => ortam[k] }, serve: (h: (req: Request) => Promise<Response>) => { isleyici = h; } };
  g.fetch = sahteFetch as typeof fetch;
  const kaynak = readFileSync(join(KOK, "supabase/functions/rezervasyon-oku/index.ts"), "utf8")
    .replace(/^import "jsr:[^"]+";\s*$/m, "")
    .replace(/from "\.\.\/_shared\/([^"]+)"/g, (_m, ad) => `from "${pathToFileURL(join(KOK, "supabase/functions/_shared", ad)).href}"`);
  const dizin = mkdtempSync(join(tmpdir(), "rezervasyon-oku-"));
  const dosya = join(dizin, "index.ts");
  writeFileSync(dosya, kaynak);
  await import(pathToFileURL(dosya).href);
  assert.ok(isleyici, "Deno.serve yakalanmadi");
});

test("kapilar: OPTIONS, GET, anon / oturumsuz, yetkisiz (okuma ve kota kaydi yok)", async () => {
  sifirla();
  assert.equal((await isleyici(new Request("https://edge.test/x", { method: "OPTIONS" }))).status, 200);
  assert.equal((await istek({}, "Bearer kullanici-jwt", "GET")).status, 405);
  assert.equal((await istek({ metin: MAIL }, "Bearer anon")).status, 401);
  assert.equal((await istek({ metin: MAIL }, "")).status, 401);
  sifirla({ yetkili: false });
  assert.equal((await istek({ metin: MAIL })).status, 403);
  assert.equal(durum.geminiGovde, null);
  assert.equal(durum.log, 0);
});

test("girdi denetimi: bos, kisa metin, gecersiz dosya turu", async () => {
  sifirla();
  assert.equal((await istek({})).status, 400);
  assert.equal((await istek({ metin: "kisa" })).status, 400);
  assert.equal((await istek({ dosya: { mime: "text/html", veri: "QUJD" } })).status, 400);
  assert.equal(durum.geminiGovde, null);
});

test("kota dolu: okuma yapilmaz", async () => {
  sifirla({ kullanim: 10 });
  const r = await istek({ metin: MAIL });
  assert.equal(r.status, 403);
  assert.equal(durum.geminiGovde, null);
});

test("metin okuma: cevap dogrulanir ve bicimlenir; kota kaydi yazilir", async () => {
  sifirla();
  const r = await istek({ metin: MAIL });
  assert.equal(r.status, 200);
  const a = r.veri.alanlar as Record<string, unknown>;
  assert.equal(a.booking_no, "TSTBK4001");
  assert.equal(a.gemi, "KURGU VESSEL");
  assert.equal(a.etd, "2026-12-14");
  assert.equal(a.talimat_cutoff, "2026-12-09T12:00");
  assert.equal(a.beyan_cutoff, null, "olmayan tarih yazilmaz");
  assert.equal(a.konteyner_adedi, 2);
  assert.equal(r.veri.okunan, 8);
  assert.equal(durum.log, 1);
  const parcalar = (durum.geminiGovde as { contents: { parts: Array<Record<string, unknown>> }[] }).contents[0].parts;
  assert.equal(parcalar.length, 2);
  assert.match(String(parcalar[1].text), /TSTBK4001/);
});

test("gorsel + metin birlikte gider; okuma servisi hatasinda bos sonuc", async () => {
  sifirla();
  const r = await istek({ metin: MAIL, dosya: { mime: "image/png", veri: "iVBORw0KGgo=" } });
  assert.equal(r.status, 200);
  const parcalar = (durum.geminiGovde as { contents: { parts: Array<Record<string, unknown>> }[] }).contents[0].parts;
  assert.equal(parcalar.length, 3);
  assert.deepEqual(parcalar[2], { inline_data: { mime_type: "image/png", data: "iVBORw0KGgo=" } });
  sifirla({ gemini: "hata" });
  const h = await istek({ dosya: { mime: "application/pdf", veri: "JVBERi0=" } });
  assert.equal(h.status, 200);
  assert.equal(h.veri.okunan, 0);
});
