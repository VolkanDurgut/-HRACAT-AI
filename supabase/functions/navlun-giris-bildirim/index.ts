import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { navlunGirisKonusu, navlunGirisMailHtml, yeniSatirlar, type NavlunGirisSatiri } from "../_shared/navlun-giris-mail.ts";
import { raporAyari } from "../_shared/rapor-alici.ts";
import { etiketliKonu, UNEX_AI_GONDEREN } from "../_shared/unex-ai.ts";
import { KH_SITE } from "../_shared/konsimento-hatirlatma-sabitler.ts";

// ============================================================================
// NAVLUN GIRISI BILDIRIMI (navlun-giris-bildirim) - 08.12.2026
// ============================================================================
// Kullanici: "Yukleme plani eklendiginde rezervasyonlar otomatik girilsin. Daha sonrasinda ilgili acentelerin navlun tutarlarinin
// girilebilmesi icin operation@unex.com.tr adresine mail gonderilsin." + "Mail gonderme kismi icin her zaman test hesabi ile
// baslayacagiz; ben onayladiktan sonra canliya alacagiz."
// Liste: plan_navlun_bekleyenler() KULLANICININ oturumuyla (yetki veritabaninda: "proformalar"); ekrandaki panelle AYNI.
// ALICILAR: Ayarlar > Rapor Alicilari 'navlun_giris' (kurulumda CANLI DEGIL; alici operation@unex.com.tr).
//   Canli degilken her gonderim "[TEST]" ve YALNIZ test adresine (secret NAVLUN_GIRIS_TEST_ALICISI; yoksa gonderilmez).
// 08.12.2026: "Navlun tutarlari talebi" - Volkan Bey hitabi, tablo yukleme haftasina gore gruplu (_shared/navlun-giris-mail.ts).
// CAGRI (yalniz oturumlu kullanici, kendi sirketi):
//   {"aktarim": true} -> yukleme plani aktarimindan sonra (ekran). Canli: yalniz ILK KEZ bildirilen booking varsa gider; gonderilenler
//                        isaretlenir (sevkiyat_plani.navlun_bildirim_tarihi). Test: test adresine (24 saatte en fazla 5).
//   {"deneme": true}  -> mail GITMEZ; konu + HTML doner (Ayarlar > Onizle).
//   {"test": true}    -> "[TEST]" mail YALNIZ test adresine (24 saatte en fazla 5).
// ============================================================================

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY");
const basliklar = { apikey: SERVICE_ROLE_KEY, Authorization: `Bearer ${SERVICE_ROLE_KEY}` };
const EPOSTA_RE = /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TEST_SINIRI = 5;
const CANLI_SINIRI = 20;
const VARSAYILAN_ALICI = ["operation@unex.com.tr"];

function adresler(ad: string): string[] {
  const liste = (Deno.env.get(ad) || "").split(",").map((a) => a.trim().toLowerCase()).filter((a) => EPOSTA_RE.test(a));
  return Array.from(new Set(liste)).slice(0, 6);
}
// Test adresi koda yazilmaz ve baska raporun test adresine dusulmez: yalniz bu secret (yoksa mail gitmez)
const TEST_ALICISI = adresler("NAVLUN_GIRIS_TEST_ALICISI");

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (veri: unknown, status = 200) => new Response(JSON.stringify(veri), { status, headers: { ...cors, "Content-Type": "application/json" } });
const trBugun = () => new Date(Date.now() + 3 * 3600_000).toISOString().slice(0, 10);

async function oku<T>(yol: string): Promise<T[]> {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${yol}`, { headers: basliklar });
  if (!res.ok) throw new Error(`${yol.split("?")[0]} okunamadı (HTTP ${res.status}): ${(await res.text()).slice(0, 200)}`);
  return (await res.json()) as T[];
}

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

/** Oturumlu kullanici + sirketi; liste kullanicinin yetkisiyle okunur (yetkisiz -> null) */
async function kullaniciVeListe(req: Request): Promise<{ companyId: string; eposta: string; liste: NavlunGirisSatiri[] } | null> {
  const baslik = req.headers.get("Authorization") || "";
  const token = baslik.startsWith("Bearer ") ? baslik.slice(7).trim() : null;
  if (jwtRolu(token) !== "authenticated") return null;
  const kRes = await fetch(`${SUPABASE_URL}/auth/v1/user`, { headers: { apikey: SERVICE_ROLE_KEY, Authorization: `Bearer ${token}` } });
  if (!kRes.ok) { await kRes.body?.cancel(); return null; }
  const k = (await kRes.json()) as { id?: string; email?: string };
  if (!k.id || !UUID_RE.test(k.id)) return null;
  const roller = await oku<{ company_id: string | null }>(`kullanici_rolleri?select=company_id&user_id=eq.${k.id}`);
  const companyId = roller.find((r) => !!r.company_id)?.company_id;
  if (!companyId) return null;
  const lRes = await fetch(`${SUPABASE_URL}/rest/v1/rpc/plan_navlun_bekleyenler`, {
    method: "POST", headers: { apikey: ANON_KEY, Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: "{}",
  });
  if (!lRes.ok) { await lRes.body?.cancel(); return null; }
  const liste = ((await lRes.json()) as NavlunGirisSatiri[]).filter((s) => s && s.plan_id && UUID_RE.test(s.plan_id)).slice(0, 200);
  // 08.12.2026: yukleme plani haftasi (mail tablosu haftaya gore gruplu; yalniz okuma, ayni sirket)
  if (liste.length) {
    const haftalar = await oku<{ id: string; hafta: number | null; yil: number | null; hafta_baslik: string | null }>(
      `sevkiyat_plani?select=id,hafta,yil,hafta_baslik&company_id=eq.${companyId}&id=in.(${liste.map((x) => x.plan_id).join(",")})`);
    const h = new Map(haftalar.map((x) => [x.id, x]));
    for (const x of liste) { const y = h.get(x.plan_id); x.hafta = y?.hafta ?? null; x.yil = y?.yil ?? null; x.hafta_baslik = y?.hafta_baslik ?? null; }
  }
  return { companyId, eposta: (k.email || "").toLowerCase(), liste };
}

async function sonGonderimSayisi(companyId: string, test: boolean): Promise<number> {
  const esik = new Date(Date.now() - 24 * 3600_000).toISOString();
  const l = await oku<{ id: string }>(`navlun_bildirimleri?select=id&company_id=eq.${companyId}&test=is.${test}&olusturma=gte.${encodeURIComponent(esik)}`);
  return l.length;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 200, headers: cors });
  try {
    const govde = (await req.json().catch(() => ({}))) as { deneme?: boolean; test?: boolean; aktarim?: boolean };
    const k = await kullaniciVeListe(req);
    if (!k) return json({ ok: false, hata: "Bu bildirim için yetkiniz yok." }, 403);
    if (govde.deneme !== true && govde.test !== true && govde.aktarim !== true) return json({ ok: false, hata: "Geçersiz istek." }, 400);
    const gun = trBugun();
    const ayar = await raporAyari(SUPABASE_URL, basliklar, k.companyId, "navlun_giris", { canli: false, alicilar: VARSAYILAN_ALICI });
    const canli = govde.aktarim === true && ayar.canli;
    const liste = k.liste;

    if (govde.deneme === true) {
      return json({ ok: true, deneme: true, tarih: gun, sonuclar: [{ tarih: gun, konu: etiketliKonu("Hatırlatma", navlunGirisKonusu(liste, gun, !ayar.canli)),
        alicilar: ayar.canli ? ayar.alicilar : TEST_ALICISI, cc: ayar.canli ? ayar.cc : [], canli: ayar.canli, ozet: { booking: liste.length, yeni: yeniSatirlar(liste).length },
        html: navlunGirisMailHtml(liste, { site: KH_SITE, test: !ayar.canli, canliAlicilar: ayar.alicilar }) }] });
    }
    if (!liste.length) return json({ ok: true, gonderildi: false, atlandi: "" });
    // Canli: yalniz ilk kez bildirilen booking varsa (her aktarimda ayni liste tekrar gitmez)
    const yeni = yeniSatirlar(liste);
    if (canli && !yeni.length) return json({ ok: true, gonderildi: false, atlandi: "" });

    const alicilar = canli ? ayar.alicilar : TEST_ALICISI;
    const cc = canli ? ayar.cc : [];
    if (!alicilar.length) return json({ ok: true, gonderildi: false, test: !canli, atlandi: "Navlun bildirimi: test adresi tanımlı değil." });
    if (await sonGonderimSayisi(k.companyId, !canli) >= (canli ? CANLI_SINIRI : TEST_SINIRI)) {
      return json({ ok: true, gonderildi: false, test: !canli, atlandi: `Navlun bildirimi: son 24 saatte en fazla ${canli ? CANLI_SINIRI : TEST_SINIRI} ${canli ? "" : "test "}maili gönderilebilir.` });
    }
    if (!RESEND_API_KEY) throw new Error("RESEND_API_KEY tanımlı değil.");

    const konu = etiketliKonu("Hatırlatma", navlunGirisKonusu(liste, gun, !canli));
    const html = navlunGirisMailHtml(liste, { site: KH_SITE, test: !canli, canliAlicilar: ayar.alicilar });
    const mRes = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${RESEND_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: UNEX_AI_GONDEREN, to: alicilar, ...(cc.length ? { cc } : {}), subject: konu, html }),
    });
    if (!mRes.ok) throw new Error(`Mail gönderilemedi (HTTP ${mRes.status}): ${(await mRes.text()).slice(0, 300)}`);

    await fetch(`${SUPABASE_URL}/rest/v1/navlun_bildirimleri`, {
      method: "POST", headers: { ...basliklar, "Content-Type": "application/json", Prefer: "return=minimal" },
      body: JSON.stringify({ company_id: k.companyId, test: !canli, alicilar: [...alicilar, ...cc].join(","), satir: liste.length, yeni: yeni.length,
        tetikleyen: `${govde.aktarim ? "aktarim" : "test"}:${k.eposta}`.slice(0, 200) }),
    });
    if (canli) {
      const idler = liste.map((s) => s.plan_id).filter((id) => UUID_RE.test(id));
      if (idler.length) {
        await fetch(`${SUPABASE_URL}/rest/v1/sevkiyat_plani?company_id=eq.${k.companyId}&id=in.(${idler.join(",")})&navlun_bildirim_tarihi=is.null`, {
          method: "PATCH", headers: { ...basliklar, "Content-Type": "application/json", Prefer: "return=minimal" },
          body: JSON.stringify({ navlun_bildirim_tarihi: new Date().toISOString() }),
        });
      }
    }
    return json({ ok: true, gonderildi: true, test: !canli, tarih: gun, konu, alici: alicilar, satir: liste.length, yeni: yeni.length,
      sonuclar: [{ gonderildi: true, test: !canli, tarih: gun, konu, alici: alicilar }] });
  } catch (e) {
    const mesaj = e instanceof Error ? e.message : String(e);
    console.error("navlun-giris-bildirim hata:", mesaj);
    return json({ ok: false, hata: mesaj }, 500);
  }
});
