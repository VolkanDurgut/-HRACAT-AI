import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { UNEX_AI_GONDEREN } from "../_shared/unex-ai.ts";
import { derinTemizle, guvenliKes } from "../_shared/metin-temizle.ts";
import { BETIK_SIRASI, BETIKLER, mesaiIcinde, nabizDurumu, uyariGerekli, type BetikAdi, type Nabiz } from "../_shared/betik-nabiz.ts";
import { uyariMaili } from "../_shared/betik-uyari-maili.ts";

// ============================================================================
// ARSIV BETIK KAPISI (arsiv-betik) - 30.11.2026
// ============================================================================
// Olay (25-29.11.2026): Pazar "gelen" paketi sunucuda hata verdi -> Apps Script imleci ilerletmedi, ayni araligi
// 10 dakikada bir yeniden okudu -> arsiv Gmail'in gunluk kotasi doldu -> navlunTara da durdu -> Google iki
// tetikleyiciyi kapatti -> Navlun sayfasi 3 gun guncellenmedi, kimse fark etmedi. (Kullanici onayi: Asama 1 + 4.)
//
// Arsiv Gmail'deki betikler (docs/apps-script/*.gs) artik bu kapidan gecer:
//  {"islem":"pazar_gelen","mesajlar":[...]}  : metin temizlenir (_shared/metin-temizle.ts) -> pazar_gelen_kaydet.
//      Paket hata verirse mailler TEK TEK kaydedilir; kaydedilemeyen betik_hatali_mesajlar'a yazilir; yanit 200
//      (betik imleci ilerler, ayni aralik sonsuz okunmaz).
//  {"islem":"navlun_kaydet","mesajlar":[...]}: temizlenir -> navlun-bildirimi {"islem":"kaydet"} (okuma mantigi
//      orada, degismedi). Paket hata verirse tek tek; kaydedilemeyen betik_hatali_mesajlar'a; yanit 200.
//  {"islem":"nabiz","betik","durum":"tamam|hata|kota","ozet":{},"hata":""}: her calismanin izi (betik_nabizlari).
//  Yetki: baslik x-pazar-anahtar = secret PAZAR_GELEN_ANAHTAR (betiklerdeki ANAHTAR; yeni gizli bilgi yok).
//  {"islem":"kontrol"} (pg_cron 'arsiv-betik-kontrol', 30 dk; x-cron-anahtar = vault 'betik_nabiz_anahtari'):
//      3 saat sessiz / basarisiz betik varsa TEK uyari maili (olay basina bir kez, 24 saatte bir hatirlatma,
//      TR 07-21). Alici: BETIK_UYARI_CANLI = "evet" ise BETIK_UYARI_ALICISI (varsayilan execution@), degilse YALNIZ
//      BETIK_UYARI_TEST_ALICISI ("[TEST]"); test alicisi tanimli degilse mail GITMEZ.
// Gizli bilgi kodda yok. Mail icerigi ic bilgi (betik adi, saat, hata metni); musteri verisi yok.
// ============================================================================

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY");
const ANAHTAR = (Deno.env.get("PAZAR_GELEN_ANAHTAR") || "").trim();
const CANLI = (Deno.env.get("BETIK_UYARI_CANLI") || "").trim().toLowerCase() === "evet";
const EPOSTA = /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/;
const adresler = (ad: string, varsayilan: string[]) => {
  const l = (Deno.env.get(ad) || "").split(",").map((a) => a.trim().toLowerCase()).filter((a) => EPOSTA.test(a));
  return l.length ? Array.from(new Set(l)).slice(0, 5) : varsayilan;
};
const CANLI_ALICI = adresler("BETIK_UYARI_ALICISI", ["execution@unex.com.tr"]);
const TEST_ALICI = adresler("BETIK_UYARI_TEST_ALICISI", []);
const servis = { apikey: SERVICE_ROLE_KEY, Authorization: `Bearer ${SERVICE_ROLE_KEY}` };
const SURE_BUTCESI_MS = 45_000; // Apps Script UrlFetch ~60 sn bekler; kapi ondan once cevap vermeli

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-pazar-anahtar, x-cron-anahtar",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (veri: unknown, status = 200) => new Response(JSON.stringify(veri), { status, headers: { ...cors, "Content-Type": "application/json" } });

function anahtarDogru(gelen: string): boolean {
  if (ANAHTAR.length < 24 || gelen.length !== ANAHTAR.length) return false;
  let fark = 0;
  for (let i = 0; i < gelen.length; i++) fark |= gelen.charCodeAt(i) ^ ANAHTAR.charCodeAt(i);
  return fark === 0;
}

async function rpc<T>(ad: string, govde: unknown): Promise<{ ok: boolean; veri: T | null; hata: string }> {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${ad}`, {
    method: "POST", headers: { ...servis, "Content-Type": "application/json" }, body: JSON.stringify(govde),
  });
  const metin = await res.text();
  if (!res.ok) {
    let hata = metin.slice(0, 300);
    try { hata = (JSON.parse(metin) as { message?: string }).message || hata; } catch { /* metin */ }
    return { ok: false, veri: null, hata };
  }
  return { ok: true, veri: (metin ? JSON.parse(metin) : null) as T, hata: "" };
}

type Sayac = Record<string, number>;
const topla = (a: Sayac, b: unknown) => {
  if (b && typeof b === "object") for (const [k, v] of Object.entries(b as Record<string, unknown>)) if (typeof v === "number") a[k] = (a[k] || 0) + v;
};
const hataliKaydet = (kaynak: "navlun" | "pazar", m: Record<string, unknown>, hata: string) =>
  rpc("betik_hatali_kaydet", { p_kaynak: kaynak, p_mesaj: { mesaj_id: m.mesaj_id, gonderen: m.gonderen, konu: m.konu, tarih: m.tarih }, p_hata: hata.slice(0, 500) });

/** Pazar: pazar-gorev "gelen" ile ayni alanlar ve sinirlar; metin guvenli kesilir. */
async function pazarGelen(liste: unknown[]): Promise<Sayac> {
  const mesajlar = liste.slice(0, 100).filter((m): m is Record<string, unknown> => !!m && typeof m === "object").map((m) => ({
    mesaj_id: guvenliKes(m.mesaj_id, 300), gonderen: guvenliKes(m.gonderen, 200), gonderen_ad: guvenliKes(m.gonderen_ad, 200),
    konu: guvenliKes(m.konu, 300), ozet: guvenliKes(m.ozet, 2000), tarih: guvenliKes(m.tarih, 40),
  }));
  const ozet: Sayac = { gonderilen: mesajlar.length, kaydedilen: 0, cevap: 0, eslesmeyen: 0, atlanan: 0, hatali: 0 };
  if (!mesajlar.length) return ozet;
  const k = await rpc<Sayac>("pazar_gelen_kaydet", { p_mesajlar: mesajlar });
  if (k.ok) { topla(ozet, k.veri); return ozet; }
  for (const m of mesajlar) {
    const t = await rpc<Sayac>("pazar_gelen_kaydet", { p_mesajlar: [m] });
    if (t.ok) topla(ozet, t.veri);
    else { ozet.hatali += 1; await hataliKaydet("pazar", m, t.hata || "kaydedilemedi"); }
  }
  return ozet;
}

/** Navlun: okuma navlun-bildirimi'nde (degismedi); kapi yalniz temizler ve paketi gerekirse boler. */
async function navlunGonder(mesajlar: Record<string, unknown>[]): Promise<{ ok: boolean; veri: Sayac; hata: string }> {
  const res = await fetch(`${SUPABASE_URL}/functions/v1/navlun-bildirimi`, {
    method: "POST",
    headers: { ...servis, "Content-Type": "application/json", "x-pazar-anahtar": ANAHTAR },
    body: JSON.stringify({ islem: "kaydet", mesajlar }),
  });
  const metin = await res.text();
  let veri: Sayac = {};
  try { veri = JSON.parse(metin || "{}"); } catch { /* bos */ }
  return { ok: res.ok, veri, hata: res.ok ? "" : `${res.status}: ${(veri as { hata?: string }).hata || metin.slice(0, 200)}` };
}

async function navlunKaydet(liste: unknown[], t0: number): Promise<Sayac> {
  const mesajlar = (derinTemizle(liste.slice(0, 40)) as unknown[]).filter((m): m is Record<string, unknown> => !!m && typeof m === "object");
  const ozet: Sayac = { gonderilen: mesajlar.length, yeni: 0, guncellenen: 0, okunamadi: 0, atlanan: 0, hatali: 0 };
  if (!mesajlar.length) return ozet;
  const p = await navlunGonder(mesajlar);
  if (p.ok) { topla(ozet, p.veri); return ozet; }
  for (const m of mesajlar) {
    if (Date.now() - t0 > SURE_BUTCESI_MS) { ozet.hatali += 1; await hataliKaydet("navlun", m, "Süre doldu; Navlun sayfasındaki 'Yeniden oku' ile tekrar okutun."); continue; }
    const t = await navlunGonder([m]);
    if (t.ok) topla(ozet, t.veri);
    else { ozet.hatali += 1; await hataliKaydet("navlun", m, t.hata || "kaydedilemedi"); }
  }
  return ozet;
}

async function kontrol(): Promise<Record<string, unknown>> {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/betik_nabizlari?select=betik,son_calisma,son_basari,son_durum,son_hata,ardisik_hata,uyari_zamani`, { headers: servis });
  if (!res.ok) throw new Error(`nabiz okunamadi ${res.status}`);
  const satirlar = (await res.json()) as Nabiz[];
  const simdi = Date.now();
  const durumlar = satirlar.map((n) => ({ betik: n.betik, ...nabizDurumu(n, simdi) }));
  const gerekli = satirlar.filter((n) => uyariGerekli(n, simdi))
    .sort((a, b) => BETIK_SIRASI.indexOf(a.betik as BetikAdi) - BETIK_SIRASI.indexOf(b.betik as BetikAdi));
  if (!gerekli.length) return { durumlar, uyari: "gerekmiyor" };
  if (!mesaiIcinde(simdi)) return { durumlar, uyari: "mesai disi (sabah gonderilecek)" };
  const alici = CANLI ? CANLI_ALICI : TEST_ALICI;
  if (!alici.length) return { durumlar, uyari: "test alicisi tanimli degil; gonderilmedi" };
  if (!RESEND_API_KEY) return { durumlar, uyari: "RESEND_API_KEY yok" };
  const m = uyariMaili(gerekli, simdi, !CANLI);
  const g = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${RESEND_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: UNEX_AI_GONDEREN, to: alici, subject: m.konu, html: m.html }),
  });
  if (!g.ok) return { durumlar, uyari: `gonderilemedi ${g.status}` };
  await rpc("betik_uyari_isaretle", { p_betikler: gerekli.map((n) => n.betik) });
  return { durumlar, uyari: CANLI ? "gonderildi" : "test adresine gonderildi", betikler: gerekli.map((n) => n.betik) };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ hata: "Yalnız POST." }, 405);
  const t0 = Date.now();
  try {
    const govde = await req.json().catch(() => ({})) as Record<string, unknown>;
    const islem = String(govde.islem || "");

    if (islem === "kontrol") {
      const a = req.headers.get("x-cron-anahtar") || "";
      const d = await rpc<boolean>("betik_nabiz_anahtari_dogru", { p_anahtar: a });
      if (!d.ok || d.veri !== true) return json({ hata: "Yetkisiz." }, 401);
      return json(await kontrol());
    }

    if (!ANAHTAR) return json({ hata: "Arşiv kapısı kapalı (PAZAR_GELEN_ANAHTAR yok)." }, 503);
    if (!anahtarDogru(req.headers.get("x-pazar-anahtar") || "")) return json({ hata: "Yetkisiz." }, 401);

    if (islem === "pazar_gelen") return json(await pazarGelen(Array.isArray(govde.mesajlar) ? govde.mesajlar : []));
    if (islem === "navlun_kaydet") return json(await navlunKaydet(Array.isArray(govde.mesajlar) ? govde.mesajlar : [], t0));
    if (islem === "nabiz") {
      const betik = String(govde.betik || "");
      if (!(betik in BETIKLER)) return json({ hata: "Geçersiz betik." }, 400);
      const durum = ["tamam", "hata", "kota"].includes(String(govde.durum)) ? String(govde.durum) : "hata";
      const ozet = govde.ozet && typeof govde.ozet === "object" && !Array.isArray(govde.ozet) ? derinTemizle(govde.ozet) : null;
      const r = await rpc("betik_nabiz_kaydet", { p_betik: betik, p_durum: durum, p_ozet: ozet, p_hata: guvenliKes(govde.hata, 500) || null });
      return r.ok ? json({ ok: true }) : json({ hata: r.hata }, 500);
    }
    return json({ hata: "Bilinmeyen işlem." }, 400);
  } catch (e) {
    console.error("arsiv-betik:", e instanceof Error ? e.message : e);
    return json({ hata: "Beklenmeyen hata." }, 500);
  }
});

