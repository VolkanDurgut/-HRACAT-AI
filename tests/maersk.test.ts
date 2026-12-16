import { test } from "node:test";
import assert from "node:assert/strict";
import {
  EN_FAZLA_TEKRAR, MAERSK_YOLLARI, TOKEN_PAYI_MS, beklemeSuresi, gemiSorgusuHazirla, gemiYolu, gemileriNormalle, imoGecerli,
  kesimSorgusuHazirla, kesimYolu, kesimleriNormalle, maerskHataMetni, maerskIstemcisi, tekrarEdilir, tokenGecerli,
  tokenYanitiAyristir,
} from "@/supabase/functions/_shared/maersk";

// KURGU kimlik bilgileri ve veriler (gercek anahtar / gemi / sefer degil). Ag erisimi YOK: fetch sahte.
const ANAHTAR = "kurgu-anahtar-0001";
const GIZLI = "kurgu-gizli-0001";
const KOK = "https://kurgu.invalid";

type Cagri = { url: string; method: string; headers: Record<string, string>; body: string | null };
type Cevap = { durum: number; govde?: unknown; ham?: string; retryAfter?: string; hata?: boolean };

function sahteFetch(cevaplar: Cevap[]) {
  const cagrilar: Cagri[] = [];
  const f = (async (url: string | URL | Request, init?: RequestInit) => {
    const h = new Headers(init?.headers);
    const headers: Record<string, string> = {};
    h.forEach((v, k) => { headers[k.toLowerCase()] = v; });
    cagrilar.push({ url: String(url), method: init?.method || "GET", headers, body: init?.body ? String(init.body) : null });
    const c = cevaplar.shift();
    if (!c) throw new Error("beklenmeyen çağrı");
    if (c.hata) throw new TypeError("ağ hatası");
    const metin = c.ham ?? (c.govde === undefined ? "" : JSON.stringify(c.govde));
    return new Response(metin, { status: c.durum, headers: c.retryAfter ? { "Retry-After": c.retryAfter } : {} });
  }) as typeof fetch;
  return { f, cagrilar };
}

function istemci(cevaplar: Cevap[], saat = { t: 1_000_000 }) {
  const { f, cagrilar } = sahteFetch(cevaplar);
  const beklemeler: number[] = [];
  const m = maerskIstemcisi({
    anahtar: ANAHTAR, gizli: GIZLI, kok: KOK, fetch: f, simdi: () => saat.t,
    bekle: async (ms) => { beklemeler.push(ms); },
  });
  return { m, cagrilar, beklemeler, saat };
}

const TOKEN = (ad = "kurgu-token-A", sn = 3600) => ({ durum: 200, govde: { access_token: ad, token_type: "Bearer", expires_in: sn } });

// ---------------------------------------------------------------------------
test("token yanıtı: geçerli, eksik ve yanlış türler", () => {
  assert.deepEqual(tokenYanitiAyristir({ access_token: "x", token_type: "Bearer", expires_in: 120 }, 1000), { token: "x", bitis_ms: 121_000 });
  assert.equal(tokenYanitiAyristir({ access_token: "x" }, 0)?.bitis_ms, 3_600_000, "expires_in yoksa 1 saat");
  assert.equal(tokenYanitiAyristir({ token_type: "Bearer" }, 0), null);
  assert.equal(tokenYanitiAyristir({ access_token: "  " }, 0), null);
  assert.equal(tokenYanitiAyristir({ access_token: "x", token_type: "mac" }, 0), null);
  assert.equal(tokenYanitiAyristir("metin", 0), null);
  assert.equal(tokenYanitiAyristir(null, 0), null);
});

test("token geçerliliği: bitişten önce pay bırakılır", () => {
  const t = { token: "x", bitis_ms: 100_000 };
  assert.equal(tokenGecerli(t, 100_000 - TOKEN_PAYI_MS - 1), true);
  assert.equal(tokenGecerli(t, 100_000 - TOKEN_PAYI_MS), false);
  assert.equal(tokenGecerli(null, 0), false);
});

test("tekrar kuralı ve bekleme süresi", () => {
  assert.equal(tekrarEdilir(429), true);
  assert.equal(tekrarEdilir(503), true);
  assert.equal(tekrarEdilir(400), false);
  assert.equal(tekrarEdilir(401), false);
  assert.equal(tekrarEdilir(404), false);
  assert.equal(beklemeSuresi(1, null), 800);
  assert.equal(beklemeSuresi(2, null), 1600);
  assert.equal(beklemeSuresi(1, "3"), 3000);
  assert.equal(beklemeSuresi(1, "999"), 10_000, "üst sınır");
  assert.equal(beklemeSuresi(1, "abc"), 800);
});

test("hata metinleri Türkçe ve sabit; ham gövde içermez", () => {
  for (const d of [0, 400, 401, 403, 404, 429, 500, 503, 418]) {
    const m = maerskHataMetni(d);
    assert.ok(m.startsWith("Maersk"), m);
    assert.ok(!m.includes("{"), m);
  }
  assert.match(maerskHataMetni(403), /onay/);
});

// ---------------------------------------------------------------------------
test("IMO kontrol hanesi", () => {
  assert.equal(imoGecerli("9074729"), true); // IMO kurali ornegi: 9*7+0*6+7*5+4*4+7*3+2*2 = 139 -> 9
  assert.equal(imoGecerli("9074728"), false);
  assert.equal(imoGecerli("907472"), false);
  assert.equal(imoGecerli("90747290"), false);
  assert.equal(imoGecerli("ABCDEFG"), false);
});

test("gemi sorgusu: ayrıştırma, sınırlar ve yol", () => {
  const s = gemiSorgusuHazirla("9074729, 9074729 ;9176187", "");
  assert.ok(!("hata" in s));
  if ("hata" in s) return;
  assert.deepEqual(s.imolar, ["9074729", "9176187"], "tekrar ayıklanır");
  assert.equal(gemiYolu(s), `${MAERSK_YOLLARI.gemiler}?vesselIMONumbers=9074729%2C9176187`);
  const k = gemiSorgusuHazirla(undefined, ["l1x", "ab12"]);
  assert.ok(!("hata" in k) && gemiYolu(k).endsWith("?carrierVesselCodes=L1X%2CAB12"));
  assert.ok("hata" in gemiSorgusuHazirla("", ""));
  assert.ok("hata" in gemiSorgusuHazirla("1234568", ""), "kontrol hanesi tutmayan IMO");
  assert.ok("hata" in gemiSorgusuHazirla("", "A&B"), "geçersiz karakter");
  assert.ok("hata" in gemiSorgusuHazirla(Array.from({ length: 21 }, () => "9074729").map((x, i) => (i ? `X${i}` : x)), ""));
});

test("kesim sorgusu: doğrulama ve yol", () => {
  const s = kesimSorgusuHazirla({ ulke: "tr", liman: " Istanbul ", imo: "9074729", sefer: "643s" });
  assert.ok(!("hata" in s));
  if ("hata" in s) return;
  assert.deepEqual(s, { ulke: "TR", liman: "Istanbul", imo: "9074729", sefer: "643S" });
  assert.equal(kesimYolu(s), `${MAERSK_YOLLARI.kesimler}?ISOCountryCode=TR&portOfLoad=Istanbul&vesselIMONumber=9074729&voyage=643S`);
  assert.ok("hata" in kesimSorgusuHazirla({ ulke: "TUR", liman: "Istanbul", imo: "9074729", sefer: "643S" }));
  assert.ok("hata" in kesimSorgusuHazirla({ ulke: "TR", liman: "Ist<script>", imo: "9074729", sefer: "643S" }));
  assert.ok("hata" in kesimSorgusuHazirla({ ulke: "TR", liman: "Istanbul", imo: "9074728", sefer: "643S" }));
  assert.ok("hata" in kesimSorgusuHazirla({ ulke: "TR", liman: "Istanbul", imo: "9074729", sefer: "64/3" }));
});

test("gemi yanıtı normalleştirme", () => {
  const liste = gemileriNormalle([
    { vesselIMONumber: "9074729", carrierVesselCode: "KR1", vesselName: "KURGU YILDIZ", vesselFlagCode: "DK", vesselCallSign: "KRG1" },
    { vesselIMONumber: 9176187, vesselName: "KURGU AY" },
    null, "metin", {},
  ]);
  assert.equal(liste.length, 2);
  assert.deepEqual(liste[0], { imo: "9074729", kod: "KR1", ad: "KURGU YILDIZ", bayrak: "DK", cagri_isareti: "KRG1" });
  assert.equal(liste[1].imo, "9176187");
  assert.equal(gemileriNormalle({ vessels: [{ vesselName: "KURGU" }] }).length, 1);
  assert.deepEqual(gemileriNormalle(null), []);
});

test("kesim yanıtı normalleştirme (dizi ve tek nesne)", () => {
  const govde = [{
    shipmentDeadlines: [{
      terminalName: "KURGU TERMINAL",
      deadlines: [
        { deadlineName: "Commercial Cargo Cutoff", deadlineLocal: "2026-12-20T18:00:00" },
        { deadlineName: "Shipping Instructions Deadline", deadlineLocal: "2026-12-19T12:00:00" },
        { deadlineLocal: "2026-12-19T12:00:00" },
      ],
    }],
  }];
  const t = kesimleriNormalle(govde);
  assert.equal(t.length, 1);
  assert.equal(t[0].terminal, "KURGU TERMINAL");
  assert.deepEqual(t[0].kesimler.map((k) => k.ad), ["Commercial Cargo Cutoff", "Shipping Instructions Deadline"]);
  assert.equal(kesimleriNormalle({ shipmentDeadlines: { terminalName: "T2", deadlines: [] } })[0].terminal, "T2");
  assert.deepEqual(kesimleriNormalle(null), []);
});

// ---------------------------------------------------------------------------
test("istemci: token isteği biçimi ve önbellek", async () => {
  const { m, cagrilar, saat } = istemci([TOKEN("kurgu-token-A", 3600), { durum: 200, govde: [] }, { durum: 200, govde: [] }]);
  const r1 = await m.getir("/kurgu", { oauth: true });
  const r2 = await m.getir("/kurgu", { oauth: true });
  assert.equal(r1.ok && r2.ok, true);
  assert.equal(cagrilar.length, 3, "ikinci istekte yeni token alınmaz");
  const tk = cagrilar[0];
  assert.equal(tk.method, "POST");
  assert.equal(tk.url, `${KOK}${MAERSK_YOLLARI.token}`);
  assert.equal(tk.headers["consumer-key"], ANAHTAR);
  assert.equal(tk.headers["content-type"], "application/x-www-form-urlencoded");
  const p = new URLSearchParams(tk.body || "");
  assert.equal(p.get("grant_type"), "client_credentials");
  assert.equal(p.get("client_id"), ANAHTAR);
  assert.equal(p.get("client_secret"), GIZLI);
  for (const c of cagrilar.slice(1)) {
    assert.equal(c.method, "GET");
    assert.equal(c.headers["consumer-key"], ANAHTAR);
    assert.equal(c.headers.authorization, "Bearer kurgu-token-A");
    assert.equal(c.body, null);
  }
  // Sure dolmaya yaklasinca yenilenir
  saat.t += 3600_000 - TOKEN_PAYI_MS + 1;
  assert.equal(m.tokenVar(), false);
});

test("istemci: OAuth gerekmeyen istekte token alınmaz, yalnız Consumer-Key gider", async () => {
  const { m, cagrilar } = istemci([{ durum: 200, govde: [{ vesselName: "KURGU" }] }]);
  const r = await m.getir("/reference-data/vessels?vesselIMONumbers=9074729");
  assert.equal(r.ok, true);
  assert.equal(cagrilar.length, 1);
  assert.equal(cagrilar[0].headers["consumer-key"], ANAHTAR);
  assert.equal(cagrilar[0].headers.authorization, undefined);
});

test("istemci: eşzamanlı isteklerde tek token isteği", async () => {
  const { m, cagrilar } = istemci([TOKEN(), { durum: 200, govde: [] }, { durum: 200, govde: [] }]);
  await Promise.all([m.getir("/a", { oauth: true }), m.getir("/b", { oauth: true })]);
  assert.equal(cagrilar.filter((c) => c.method === "POST").length, 1);
});

test("istemci: 401'de token bir kez yenilenir, ikinci 401'de durur", async () => {
  const { m, cagrilar } = istemci([TOKEN("t1"), { durum: 401 }, TOKEN("t2"), { durum: 200, govde: [] }]);
  const r = await m.getir("/x", { oauth: true });
  assert.equal(r.ok, true);
  assert.equal(cagrilar[3].headers.authorization, "Bearer t2");

  const b = istemci([TOKEN("t1"), { durum: 401 }, TOKEN("t2"), { durum: 401 }]);
  const r2 = await b.m.getir("/x", { oauth: true });
  assert.equal(r2.ok, false);
  assert.equal(r2.durum, 401);
  assert.equal(b.cagrilar.length, 4, "sonsuz döngü yok");
});

test("istemci: 429 / 5xx sınırlı tekrar, Retry-After kullanılır", async () => {
  const { m, cagrilar, beklemeler } = istemci([{ durum: 429, retryAfter: "2" }, { durum: 503 }, { durum: 200, govde: [] }]);
  const r = await m.getir("/x");
  assert.equal(r.ok, true);
  assert.equal(r.deneme, 3);
  assert.deepEqual(beklemeler, [2000, 1600]);
  assert.equal(cagrilar.length, 3);

  const s = istemci(Array.from({ length: EN_FAZLA_TEKRAR + 1 }, () => ({ durum: 500 })));
  const r2 = await s.m.getir("/x");
  assert.equal(r2.ok, false);
  assert.equal(s.cagrilar.length, EN_FAZLA_TEKRAR + 1, "en fazla 1 + EN_FAZLA_TEKRAR deneme");
});

test("istemci: 4xx tekrar edilmez; ağ hatası sınırlı tekrar", async () => {
  const a = istemci([{ durum: 404 }]);
  const r = await a.m.getir("/x");
  assert.equal(r.ok, false);
  assert.equal(r.durum, 404);
  assert.equal(a.cagrilar.length, 1);

  const b = istemci([{ durum: 0, hata: true }, { durum: 200, govde: [] }]);
  assert.equal((await b.m.getir("/x")).ok, true);
});

test("istemci: başarısız yanıtta ham gövde dışarı verilmez", async () => {
  const { m } = istemci([{ durum: 400, govde: { error: "detay", client_secret: GIZLI } }]);
  const r = await m.getir("/x");
  assert.equal(r.ok, false);
  assert.equal(r.govde, null);
  assert.ok(!JSON.stringify(r).includes(GIZLI));
});

test("istemci: token alınamazsa API çağrılmaz; bozuk token yanıtı 502", async () => {
  const a = istemci([{ durum: 401 }]);
  const r = await a.m.getir("/x", { oauth: true });
  assert.equal(r.ok, false);
  assert.equal(r.durum, 401);
  assert.equal(a.cagrilar.length, 1, "yalnız token isteği");

  const b = istemci([{ durum: 200, govde: { yanlis: true } }]);
  const t = await b.m.tokenAl();
  assert.deepEqual(t, { ok: false, durum: 502 });
  assert.equal(b.m.tokenVar(), false);
});

test("istemci: anahtar yoksa ağa çıkmaz", async () => {
  const { f, cagrilar } = sahteFetch([]);
  const m = maerskIstemcisi({ anahtar: "", gizli: "", kok: KOK, fetch: f, bekle: async () => {} });
  assert.deepEqual(await m.tokenAl(), { ok: false, durum: 401 });
  assert.equal(cagrilar.length, 0);
});

test("istemci: yalnız göreli Maersk yolu kabul edilir (dış adrese istek yok)", async () => {
  const { m } = istemci([]);
  await assert.rejects(m.getir("https://baska.example/x"));
  await assert.rejects(m.getir("//baska.example/x"));
});

test("kaynak sözleşmesi: Maersk'e token dışında yalnız GET; secret / token loglanmaz", async () => {
  const { readFileSync } = await import("node:fs");
  const ortak = readFileSync("supabase/functions/_shared/maersk.ts", "utf8");
  const edge = readFileSync("supabase/functions/maersk/index.ts", "utf8");
  assert.equal((ortak.match(/method: "POST"/g) || []).length, 1, "tek POST: token isteği");
  assert.doesNotMatch(ortak + edge, /method: "(PUT|PATCH|DELETE)"/);
  assert.doesNotMatch(ortak + edge, /console\.(log|info|warn|error)/);
  assert.doesNotMatch(edge, /token:\s*maersk|access_token/, "edge yanıtında token yok");
  assert.match(edge, /MAERSK_CONSUMER_KEY/);
  assert.match(edge, /MAERSK_CLIENT_SECRET/);
  assert.match(edge, /ic_sayfa_yetkisi/);
  assert.match(edge, /auth_company_id/);
});
