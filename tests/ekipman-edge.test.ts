/**
 * Edge 'ekipman' (sofor ekrani + okuma) - sahte ag ile uctan uca (02.12.2026).
 * Kullanici: "Gerekli testleri yapiniz. Karsilasacagimiz hatalari tespit edebilmeliyiz."
 * Gercek Supabase / Gemini'ye GITMEZ: Deno.serve yakalanir, fetch sahte. Veriler kurgusaldir.
 * Denetlenen: token / yol / sayi kapilari, iki fotograf siniri, depoda olmayan dosya, bitir -> okuma (2 gorsel tek
 * istekte), okuma servisi hatasi ve anahtarsiz durum, panel "yeniden oku" yetkisi, veritabani hata metninin sofore
 * aynen ulasmasi, sofor ekrani / edge / veritabani fotograf sayilarinin esitligi.
 */
import { test, before } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL, fileURLToPath } from "node:url";
import { FOTO_ADIMLARI } from "@/lib/arac-atama/kurallar";

const KOK = fileURLToPath(new URL("..", import.meta.url));
const TOKEN = "0123456789abcdef0123456789abcdef";
const SIRKET = "11111111-1111-4111-8111-111111111111";
const ATAMA = "22222222-2222-4222-8222-222222222222";
const BILDIRIM = "33333333-3333-4333-8333-333333333333";
const URL_ = "https://ornek.supabase.test";

type Cagri = { url: string; govde: unknown; yetki: string | null };
type Durum = { fotolar: string[]; durum: string; dosyaVar: boolean; gemini: "ok" | "hata"; rpcHata: string | null; okumaYazilan: Record<string, unknown> | null; kullaniciGorur: boolean };

let isleyici: (req: Request) => Promise<Response>;
let durum: Durum;
let cagrilar: Cagri[] = [];
const ortam: Record<string, string> = { SUPABASE_URL: URL_, SUPABASE_SERVICE_ROLE_KEY: "servis", SUPABASE_ANON_KEY: "anon", GEMINI_API_KEY: "gemini" };

function sifirla(d: Partial<Durum> = {}) {
  durum = { fotolar: [], durum: "yukleniyor", dosyaVar: true, gemini: "ok", rpcHata: null, okumaYazilan: null, kullaniciGorur: true, ...d };
  cagrilar = [];
}

const cevap = (veri: unknown, status = 200) => new Response(JSON.stringify(veri), { status, headers: { "Content-Type": "application/json" } });

async function sahteFetch(girdi: string | URL | Request, init?: RequestInit): Promise<Response> {
  const url = String(girdi instanceof Request ? girdi.url : girdi);
  const govde = typeof init?.body === "string" ? (() => { try { return JSON.parse(init.body as string); } catch { return init.body; } })() : null;
  const yetki = new Headers(init?.headers).get("Authorization");
  cagrilar.push({ url, govde, yetki });
  if (url.startsWith(`${URL_}/rest/v1/rpc/`)) {
    const ad = url.split("/").pop()!;
    if (durum.rpcHata && ad !== "ekipman_okuma_yaz") return cevap({ message: durum.rpcHata }, 400);
    if (ad === "ekipman_token_atama") return cevap({ id: ATAMA, company_id: SIRKET, token_son: null });
    if (ad === "ekipman_token_bilgi") return cevap({ booking_no: "BK1000001", kapasite: 1, plaka: "34TST001", bildirimler: [] });
    if (ad === "ekipman_token_foto") { durum.fotolar.push((govde as { p_yol: string }).p_yol); return cevap({ foto: durum.fotolar.length }); }
    if (ad === "ekipman_token_bitir") { durum.durum = "onay_bekliyor"; return cevap({ ok: true }); }
    if (ad === "ekipman_okuma_yaz") { durum.okumaYazilan = govde as Record<string, unknown>; return cevap(null); }
    if (ad === "ekipman_token_baslat") return cevap({ ids: [BILDIRIM] });
    return cevap({ message: `bilinmeyen rpc ${ad}` }, 404);
  }
  if (url.startsWith(`${URL_}/rest/v1/ekipman_bildirimleri`)) {
    if (yetki === "Bearer servis") return cevap([{ id: BILDIRIM, atama_id: ATAMA, company_id: SIRKET, fotolar: durum.fotolar, durum: durum.durum }]);
    return cevap(durum.kullaniciGorur ? [{ id: BILDIRIM }] : []);
  }
  if (url.startsWith(`${URL_}/storage/v1/object/upload/sign/`)) return cevap({ url: "/object/upload/sign/x?token=imza123" });
  if (url.startsWith(`${URL_}/storage/v1/object/info/`)) return cevap({}, durum.dosyaVar ? 200 : 404);
  if (url.startsWith(`${URL_}/storage/v1/object/`)) return new Response(new Uint8Array([0xff, 0xd8, 0xff, 0xd9]), { status: 200 });
  if (url.startsWith("https://generativelanguage.googleapis.com/")) {
    if (durum.gemini === "hata") return cevap({ error: "x" }, 503);
    const metin = JSON.stringify({ konteyner_no: "TSTU 100000 3", konteyner_adaylari: [], muhur_no: "A 12345", tip_kodu: "22G1", dara_kg: 2100, guven: "yuksek" });
    return cevap({ candidates: [{ content: { parts: [{ text: metin }] } }] });
  }
  return cevap({ hata: `beklenmeyen istek ${url}` }, 599);
}

async function istek(govde: Record<string, unknown>, yetki = "Bearer anon", method = "POST"): Promise<{ status: number; veri: Record<string, unknown> }> {
  const res = await isleyici(new Request("https://edge.test/ekipman", { method, headers: { "Content-Type": "application/json", Authorization: yetki }, body: method === "POST" ? JSON.stringify(govde) : undefined }));
  const metin = await res.text();
  return { status: res.status, veri: metin && metin !== "ok" ? JSON.parse(metin) : {} };
}

const yolu = (dosya = "fabc123") => `${SIRKET}/${ATAMA}/${BILDIRIM}/${dosya}.jpg`;

before(async () => {
  // Edge kodunu Deno'suz yukle: jsr tip satiri cikarilir, goreli _shared yollari mutlak yapilir.
  const g = globalThis as unknown as Record<string, unknown>;
  g.Deno = { env: { get: (k: string) => ortam[k] }, serve: (h: (req: Request) => Promise<Response>) => { isleyici = h; } };
  g.fetch = sahteFetch as typeof fetch;
  const kaynak = readFileSync(join(KOK, "supabase/functions/ekipman/index.ts"), "utf8")
    .replace(/^import "jsr:[^"]+";\s*$/m, "")
    .replace(/from "\.\.\/_shared\/([^"]+)"/g, (_m, ad) => `from "${pathToFileURL(join(KOK, "supabase/functions/_shared", ad)).href}"`);
  const dizin = mkdtempSync(join(tmpdir(), "ekipman-edge-"));
  const dosya = join(dizin, "index.ts");
  writeFileSync(dosya, kaynak);
  await import(pathToFileURL(dosya).href);
  assert.ok(isleyici, "Deno.serve yakalanmadi");
});

test("kapilar: OPTIONS, GET, gecersiz token, bilinmeyen islem", async () => {
  sifirla();
  const o = await isleyici(new Request("https://edge.test/ekipman", { method: "OPTIONS" }));
  assert.equal(o.status, 200);
  assert.equal((await istek({}, "Bearer anon", "GET")).status, 405);
  assert.equal((await istek({ islem: "bilgi", token: "kisa" })).status, 404);
  assert.equal((await istek({ islem: "bilgi", token: TOKEN.toUpperCase() })).status, 404);
  assert.equal((await istek({ islem: "uydurma", token: TOKEN })).status, 400);
});

test("bilgi: veritabani yaniti aynen (plaka dahil)", async () => {
  sifirla();
  const r = await istek({ islem: "bilgi", token: TOKEN });
  assert.equal(r.status, 200);
  assert.equal(r.veri.plaka, "34TST001");
});

test("yukle_url: yol sunucuda uretilir; iki fotograftan sonra izin verilmez", async () => {
  sifirla();
  const r = await istek({ islem: "yukle_url", token: TOKEN, bildirim: BILDIRIM });
  assert.equal(r.status, 200);
  assert.match(String(r.veri.yol), new RegExp(`^${SIRKET}/${ATAMA}/${BILDIRIM}/[0-9a-z_-]{1,40}\\.jpg$`));
  assert.equal(r.veri.imza, "imza123");
  sifirla({ fotolar: [yolu("a"), yolu("b")] });
  const dolu = await istek({ islem: "yukle_url", token: TOKEN, bildirim: BILDIRIM });
  assert.equal(dolu.status, 400);
  assert.match(String(dolu.veri.hata), /fotoğrafları tamam/);
  sifirla({ durum: "onay_bekliyor" });
  assert.equal((await istek({ islem: "yukle_url", token: TOKEN, bildirim: BILDIRIM })).status, 400);
  assert.equal((await istek({ islem: "yukle_url", token: TOKEN, bildirim: "x" })).status, 400);
});

test("foto: bicimsiz yol reddedilir; depoda olmayan dosya kaydedilmez; olan kaydedilir", async () => {
  sifirla();
  const kotu = await istek({ islem: "foto", token: TOKEN, bildirim: BILDIRIM, yol: "../baska/dosya.jpg" });
  assert.equal(kotu.status, 400);
  sifirla({ dosyaVar: false });
  const yok = await istek({ islem: "foto", token: TOKEN, bildirim: BILDIRIM, yol: yolu() });
  assert.equal(yok.status, 400);
  assert.match(String(yok.veri.hata), /yüklenemedi/);
  assert.equal(durum.fotolar.length, 0);
  sifirla();
  const ok = await istek({ islem: "foto", token: TOKEN, bildirim: BILDIRIM, yol: yolu() });
  assert.equal(ok.status, 200);
  assert.equal(ok.veri.foto, 1);
});

test("bitir: onay bekliyor + okuma iki gorseli TEK istekte okur ve oneri yazar", async () => {
  sifirla({ fotolar: [yolu("kont"), yolu("muhur")] });
  const r = await istek({ islem: "bitir", token: TOKEN, bildirim: BILDIRIM });
  assert.equal(r.status, 200);
  assert.equal(durum.durum, "onay_bekliyor");
  const gemini = cagrilar.filter((c) => c.url.startsWith("https://generativelanguage"));
  assert.equal(gemini.length, 1);
  const parcalar = (gemini[0].govde as { contents: { parts: Array<Record<string, unknown>> }[] }).contents[0].parts;
  assert.equal(parcalar.filter((p) => "inline_data" in p).length, 2);
  assert.match(String(parcalar[0].text), /mühür/);
  assert.doesNotMatch(String(parcalar[0].text), /diğer ucu/);
  assert.equal(durum.okumaYazilan?.p_konteyner, "TSTU1000003");
  assert.equal(durum.okumaYazilan?.p_muhur, "A12345");
});

test("okuma hatasi: servis cokse de bitir basarili, hata oneriye yazilir; anahtar yoksa da", async () => {
  sifirla({ fotolar: [yolu("a"), yolu("b")], gemini: "hata" });
  const r = await istek({ islem: "bitir", token: TOKEN, bildirim: BILDIRIM });
  assert.equal(r.status, 200);
  assert.equal(durum.okumaYazilan?.p_konteyner, null);
  assert.match(String((durum.okumaYazilan?.p_okuma as { hata?: string }).hata), /okuma servisi 503/);
  const eski = ortam.GEMINI_API_KEY;
  delete ortam.GEMINI_API_KEY;
  try {
    sifirla({ fotolar: [yolu("a"), yolu("b")] });
    assert.equal((await istek({ islem: "bitir", token: TOKEN, bildirim: BILDIRIM })).status, 200);
    assert.match(String((durum.okumaYazilan?.p_okuma as { hata?: string }).hata), /ayarlı değil/);
  } finally { ortam.GEMINI_API_KEY = eski; }
});

test("veritabani hata metni sofore aynen ulasir (or. iki fotograf gerekli)", async () => {
  sifirla({ rpcHata: "İki fotoğraf gerekli (konteyner numarası ve mühür)." });
  const r = await istek({ islem: "bitir", token: TOKEN, bildirim: BILDIRIM });
  assert.equal(r.status, 400);
  assert.equal(r.veri.hata, "İki fotoğraf gerekli (konteyner numarası ve mühür).");
});

test("panel 'yeniden oku': anon anahtarla ve gormeye yetkisi olmayan oturumla 403", async () => {
  sifirla({ fotolar: [yolu("a"), yolu("b")] });
  assert.equal((await istek({ islem: "oku", bildirim: BILDIRIM }, "Bearer anon")).status, 403);
  sifirla({ fotolar: [yolu("a"), yolu("b")], kullaniciGorur: false });
  assert.equal((await istek({ islem: "oku", bildirim: BILDIRIM }, "Bearer kullanici-oturumu")).status, 403);
  sifirla({ fotolar: [yolu("a"), yolu("b")] });
  assert.equal((await istek({ islem: "oku", bildirim: BILDIRIM }, "Bearer kullanici-oturumu")).status, 200);
});

test("fotograf sayisi uc yerde ayni: sofor ekrani, edge, veritabani (son migration)", async () => {
  const { EKIPMAN_FOTO_SAYISI } = await import(pathToFileURL(join(KOK, "supabase/functions/_shared/ekipman-okuma.ts")).href);
  assert.equal(FOTO_ADIMLARI.length, EKIPMAN_FOTO_SAYISI);
  const dizin = join(KOK, "supabase/migrations");
  const son = readdirSync(dizin).sort().filter((f) => readFileSync(join(dizin, f), "utf8").includes("function public.ekipman_token_bitir(")).pop()!;
  const sql = readFileSync(join(dizin, son), "utf8");
  const govde = sql.slice(sql.indexOf("function public.ekipman_token_bitir("));
  const m = govde.match(/cardinality\(v_b\.fotolar\) < (\d+)/);
  assert.ok(m, "bitir sinir kurali bulunamadi");
  assert.equal(Number(m![1]), EKIPMAN_FOTO_SAYISI, `${son}: veritabani ${m![1]} fotograf istiyor`);
});
