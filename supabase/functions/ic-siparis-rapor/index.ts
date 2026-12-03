import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import JSZip from "npm:jszip@3.10.1";
import { jsPDF } from "npm:jspdf@4.2.1";
import { xlsxParcalari } from "../_shared/xlsx-yaz.ts";
import {
  RAPOR_ALIS_ALANLARI, RAPOR_IS_EMRI_ALANLARI, alisSatirlari, raporGirdileri, satisSatirlari,
  type HamAlis, type HamIsEmri, type HamSevk, type HamTeslim,
} from "../_shared/ic-siparis-raporu.ts";
import { raporExcelAdi, raporSayfasi } from "../_shared/ic-siparis-raporu-xlsx.ts";
import { ozetHesapla, ozetPdfAdi, ozetPdfOlustur, tonSayi } from "../_shared/ic-siparis-raporu-ozet.ts";
import { icSiparisRaporHtml, icSiparisRaporKonusu } from "../_shared/ic-siparis-raporu-mail.ts";
import { raporAyari } from "../_shared/rapor-alici.ts";
import { etiketliKonu, UNEX_AI_GONDEREN } from "../_shared/unex-ai.ts";

// ============================================================================
// IC PIYASA SIPARIS RAPORU MAILI (ic-siparis-rapor) - 03.12.2026
// ============================================================================
// Kullanici: "Ic piyasa siparis raporu exceli ekteki Maersk ozet raporu gibi PDF olarak da iletilmeli. Yani hem Excel hem PDF.
// 'Siparis raporu ve ozet rapor ektedir.' seklinde UNEX AI mail olarak iletmeli. Ama ilk olarak test adresine gonderecegiz."
// Veri: /ic-piyasa/rapor ekraniyla AYNI (ic_is_emirleri + ic_sevkler + ic_alis_siparisleri + ic_alis_teslimler; service_role,
// YALNIZ OKUMA; birlestirme _shared/ic-siparis-raporu.ts). Tamamlanan penceresi 7 gun (ekranin varsayilani).
// Ekler: Excel (ekrandaki "Excel İndir" ile ayni sayfa) + ozet PDF (ekrandaki "Özet PDF" ile ayni cizim).
// Tema: ortak operasyon kalibi (konsimento hatirlatma maili).
// ALICILAR: Ayarlar > Rapor Alicilari, rapor = 'ic_siparis' (migration 20261203100000; kurulumda SATIR YOK = canli degil).
// Test adresi koda YAZILMAZ: IC_SIPARIS_RAPOR_TEST_ALICISI, yoksa SIPARIS_RAPOR_TEST_ALICISI secret'i.
// CAGRI (bugun yalniz elle; zamanlanmis gonderim canliya alinirken eklenecek - cron YOK):
//  - Yetkili kullanici (admin / super admin), yalniz KENDI sirketi:
//      {"deneme": true} -> mail GITMEZ; konu + ozet + HTML doner (Ayarlar > Onizle).
//      {"test": true}   -> "[TEST]" mail YALNIZ test adresine (24 saatte en fazla 5).
//  - Diger her cagri reddedilir.
// ============================================================================

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY");
const basliklar = { apikey: SERVICE_ROLE_KEY, Authorization: `Bearer ${SERVICE_ROLE_KEY}` };
const SUPER_ADMIN_EPOSTALARI = ["execution@unex.com.tr", "bbt@unex.com.tr"];
const EPOSTA_RE = /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TAMAMLANAN_GUN = 7;
const TEST_SINIRI = 5;

function adresler(ad: string): string[] {
  const liste = (Deno.env.get(ad) || "").split(",").map((a) => a.trim().toLowerCase()).filter((a) => EPOSTA_RE.test(a));
  return Array.from(new Set(liste)).slice(0, 6);
}
const TEST_ALICISI = adresler("IC_SIPARIS_RAPOR_TEST_ALICISI").length ? adresler("IC_SIPARIS_RAPOR_TEST_ALICISI") : adresler("SIPARIS_RAPOR_TEST_ALICISI");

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
/** Sayfali okuma (PostgREST tek seferde en fazla 1000 satir) */
async function hepsiniOku<T>(yol: string): Promise<T[]> {
  const sonuc: T[] = [];
  for (let bas = 0; bas < 50_000; bas += 1000) {
    const parca = await oku<T>(`${yol}&limit=1000&offset=${bas}`);
    sonuc.push(...parca);
    if (parca.length < 1000) break;
  }
  return sonuc;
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
async function yetkiliKullaniciSirketi(req: Request): Promise<string | null> {
  const baslik = req.headers.get("Authorization") || "";
  const token = baslik.startsWith("Bearer ") ? baslik.slice(7).trim() : null;
  if (jwtRolu(token) !== "authenticated") return null;
  const kRes = await fetch(`${SUPABASE_URL}/auth/v1/user`, { headers: { apikey: SERVICE_ROLE_KEY, Authorization: `Bearer ${token}` } });
  if (!kRes.ok) { await kRes.body?.cancel(); return null; }
  const k = (await kRes.json()) as { id?: string; email?: string };
  if (!k.id || !UUID_RE.test(k.id)) return null;
  const roller = await oku<{ company_id: string | null; rol: string | null }>(`kullanici_rolleri?select=company_id,rol&user_id=eq.${k.id}`);
  const kayit = roller.find((r) => !!r.company_id);
  if (!kayit?.company_id) return null;
  const superAdmin = SUPER_ADMIN_EPOSTALARI.includes((k.email || "").toLowerCase());
  return superAdmin || kayit.rol === "admin" ? kayit.company_id : null;
}

function base64(u8: Uint8Array): string {
  let s = "";
  for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode(...u8.subarray(i, i + 0x8000));
  return btoa(s);
}

/** Ekranla ayni veri -> satirlar + ozet */
async function raporHazirla(companyId: string, gun: string) {
  const s = (alanlar: string) => encodeURIComponent(alanlar.replace(/\s+/g, ""));
  const emirler = await hepsiniOku<HamIsEmri>(`ic_is_emirleri?select=${s(RAPOR_IS_EMRI_ALANLARI)}&company_id=eq.${companyId}&durum=neq.iptal&order=olusturma.asc,id.asc`);
  const sevkler = await hepsiniOku<HamSevk>(`ic_sevkler?select=id,is_emri_id,net_kg&company_id=eq.${companyId}&is_emri_id=not.is.null&order=id.asc`);
  const alislar = await hepsiniOku<HamAlis>(`ic_alis_siparisleri?select=${s(RAPOR_ALIS_ALANLARI)}&company_id=eq.${companyId}&durum=neq.iptal&order=siparis_tarihi.asc,id.asc`);
  const teslimler = await hepsiniOku<HamTeslim>(`ic_alis_teslimler?select=alis_id,net_kg,gecmis,sevk_id&company_id=eq.${companyId}&order=id.asc`);
  const g = raporGirdileri({ emirler, sevkler, alislar, teslimler });
  const satis = satisSatirlari(g.satis, gun, TAMAMLANAN_GUN);
  const alis = alisSatirlari(g.alis, gun, TAMAMLANAN_GUN);
  const v = ozetHesapla(gun, satis, alis, TAMAMLANAN_GUN);
  const ozet = {
    acikSatis: v.satisAcik.length, bekleyenTon: tonSayi(v.satisBekleyenKg), sevkTon: tonSayi(v.satisSevkKg),
    acikAlis: v.alisAcik.length, alisBekleyenTon: tonSayi(v.alisBekleyenKg), tamamlanan: v.satisTamam.length + v.alisTamam.length,
  };
  return { satis, alis, v, ozet };
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 200, headers: cors });
  try {
    const govde = (await req.json().catch(() => ({}))) as { deneme?: boolean; test?: boolean };
    const companyId = await yetkiliKullaniciSirketi(req);
    if (!companyId) return json({ ok: false, hata: "Bu rapor yalnızca yöneticiler tarafından önizlenebilir / test edilebilir." }, 403);
    if (govde.deneme !== true && govde.test !== true) return json({ ok: false, hata: "Yalnızca önizleme ya da test maili istenebilir." }, 400);
    const deneme = govde.deneme === true;
    const gun = trBugun();

    const ayar = await raporAyari(SUPABASE_URL, basliklar, companyId, "ic_siparis", { canli: false, alicilar: [] });
    const { satis, alis, v, ozet } = await raporHazirla(companyId, gun);
    const excelAdi = raporExcelAdi(gun);
    const pdfAdi = ozetPdfAdi(gun);
    // Bugun her gonderim test: canli acik olsa da elle cagri YALNIZ test adresine gider
    const html = icSiparisRaporHtml(v, { test: true, canliAlicilar: ayar.alicilar, canliCc: ayar.cc, excelAdi, pdfAdi });
    const konu = etiketliKonu("Rapor", icSiparisRaporKonusu(gun, true));
    if (deneme) {
      return json({ ok: true, deneme: true, tarih: gun, sonuclar: [{ tarih: gun, konu, alicilar: TEST_ALICISI, cc: [], canli: ayar.canli, ozet, html }] });
    }
    if (!TEST_ALICISI.length) return json({ ok: true, tarih: gun, sonuclar: [{ atlandi: "Test adresi tanımlı değil (IC_SIPARIS_RAPOR_TEST_ALICISI / SIPARIS_RAPOR_TEST_ALICISI)." }] });
    if (!RESEND_API_KEY) throw new Error("RESEND_API_KEY tanımlı değil.");

    const esik = new Date(Date.now() - 24 * 3600_000).toISOString();
    const son = await oku<{ id: string }>(`ic_siparis_rapor_gonderimleri?select=id&company_id=eq.${companyId}&elle=is.true&olusturma=gte.${encodeURIComponent(esik)}`);
    if (son.length >= TEST_SINIRI) return json({ ok: true, tarih: gun, sonuclar: [{ atlandi: `Son 24 saatte en fazla ${TEST_SINIRI} test maili gönderilebilir.` }] });

    const k = await fetch(`${SUPABASE_URL}/rest/v1/ic_siparis_rapor_gonderimleri`, {
      method: "POST",
      headers: { ...basliklar, "Content-Type": "application/json", Prefer: "return=representation" },
      body: JSON.stringify({ company_id: companyId, gun, durum: "gonderiliyor", test: true, elle: true }),
    });
    if (!k.ok) throw new Error(`ic_siparis_rapor_gonderimleri yazılamadı (HTTP ${k.status}): ${(await k.text()).slice(0, 200)}`);
    const kayitId = ((await k.json()) as { id: string }[])[0]?.id;

    // Ekler: Excel (ekrandaki ile ayni sayfa) + ozet PDF
    const zip = new JSZip();
    for (const f of xlsxParcalari([raporSayfasi(gun, satis, alis, true)])) zip.file(f.yol, f.icerik);
    const excel = await zip.generateAsync({ type: "base64", compression: "DEFLATE" });
    const pdf = base64(new Uint8Array(ozetPdfOlustur(jsPDF, v).output("arraybuffer") as ArrayBuffer));

    const mRes = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${RESEND_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: UNEX_AI_GONDEREN, to: TEST_ALICISI, subject: konu, html,
        attachments: [{ filename: excelAdi, content: excel }, { filename: pdfAdi, content: pdf }],
      }),
    });
    if (!mRes.ok) {
      const hata = (await mRes.text()).slice(0, 300);
      if (kayitId) await fetch(`${SUPABASE_URL}/rest/v1/ic_siparis_rapor_gonderimleri?id=eq.${kayitId}`, { method: "DELETE", headers: basliklar });
      throw new Error(`Mail gönderilemedi (HTTP ${mRes.status}): ${hata}`);
    }
    if (kayitId) {
      await fetch(`${SUPABASE_URL}/rest/v1/ic_siparis_rapor_gonderimleri?id=eq.${kayitId}`, {
        method: "PATCH",
        headers: { ...basliklar, "Content-Type": "application/json", Prefer: "return=minimal" },
        body: JSON.stringify({ durum: "gonderildi", alicilar: TEST_ALICISI.join(","), ozet, gonderim_zamani: new Date().toISOString() }),
      });
    }
    return json({ ok: true, tarih: gun, sonuclar: [{ gonderildi: true, test: true, tarih: gun, konu, alici: TEST_ALICISI, ozet }] });
  } catch (e) {
    const mesaj = e instanceof Error ? e.message : String(e);
    console.error("ic-siparis-rapor hata:", mesaj);
    return json({ ok: false, hata: mesaj }, 500);
  }
});
