import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { odemeListeHtml, odemeListeKonusu, odemeListeOzeti, odemeListesi, type OdemeDosyasi, type OdemeHatirlatmasi, type OdemeRezervasyonu } from "../_shared/odeme-liste-mail.ts";
import { siparisNormalize } from "../_shared/siparis-liste.ts";
import { bakiyeCoz, dosyaOdemeDurumlari, kalanOdemeleri, type DosyaOdemeDurumu } from "../_shared/siparis-odeme.ts";
import { raporAyari } from "../_shared/rapor-alici.ts";
import { etiketliKonu, UNEX_AI_GONDEREN } from "../_shared/unex-ai.ts";

// ============================================================================
// ODEME HATIRLATMA LISTESI (odeme-hatirlatma-listesi) - 12.12.2026
// ============================================================================
// Kullanici: "ETD/ETA raporu yuklendiginde hatirlatilacak musteriler mail olarak gonderilmeli. Ilk etapta test olarak
// [test adresine] gonderilecek. Ben onay verdikten sonra canliya alacagiz." Secim: IC LISTE MAILI (ekibe tek mail; musteriye gitmez).
// Liste ETD/ETA sayfasiyla ayni kural (_shared/odeme-liste-mail.ts). Hesap + HTML: _shared/odeme-liste-mail.ts.
// ALICILAR: Ayarlar > Rapor Alicilari 'odeme_listesi' (kurulumda CANLI DEGIL). Canli degilken her gonderim "[TEST]" ve YALNIZ
//   test adresine (secret ODEME_LISTE_TEST_ALICISI; yoksa gonderilmez). Test adresi koda yazilmaz.
// CAGRI (yalniz oturumlu kullanici, kendi sirketi):
//   {"yukleme_id": "<uuid>"} -> ETD/ETA Excel yuklemesinden hemen sonra (ekran). Yukleme bu sirketin, son 30 dakikada yapilmis
//                               ve daha once bildirilmemis olmali (yukleme basina tek mail). Test: 24 saatte en fazla 10.
//   {"deneme": true}         -> mail GITMEZ; konu + HTML doner (Ayarlar > Onizle).
//   {"test": true}           -> "[TEST]" mail YALNIZ test adresine (24 saatte en fazla 10).
// ============================================================================

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY");
const basliklar = { apikey: SERVICE_ROLE_KEY, Authorization: `Bearer ${SERVICE_ROLE_KEY}` };
const EPOSTA_RE = /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TEST_SINIRI = 10;
const CANLI_SINIRI = 20;
const YUKLEME_PENCERESI_DK = 30;
const VARSAYILAN_ALICI = ["export@unex.com.tr"];
const SAYFA = 1000;

function adresler(ad: string): string[] {
  const liste = (Deno.env.get(ad) || "").split(",").map((a) => a.trim().toLowerCase()).filter((a) => EPOSTA_RE.test(a));
  return Array.from(new Set(liste)).slice(0, 6);
}
const TEST_ALICISI = adresler("ODEME_LISTE_TEST_ALICISI");

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (veri: unknown, status = 200) => new Response(JSON.stringify(veri), { status, headers: { ...cors, "Content-Type": "application/json" } });
const trBugun = () => new Date(Date.now() + 3 * 3600_000).toISOString().slice(0, 10);

async function oku<T>(yol: string): Promise<T[]> {
  const satirlar: T[] = [];
  for (let bas = 0; ; bas += SAYFA) {
    const ayrac = yol.includes("?") ? "&" : "?";
    const res = await fetch(`${SUPABASE_URL}/rest/v1/${yol}${ayrac}limit=${SAYFA}&offset=${bas}`, { headers: basliklar });
    if (!res.ok) throw new Error(`${yol.split("?")[0]} okunamadı (HTTP ${res.status}): ${(await res.text()).slice(0, 200)}`);
    const sayfa = (await res.json()) as T[];
    satirlar.push(...sayfa);
    if (sayfa.length < SAYFA) return satirlar;
  }
}
async function rpc(ad: string, govde: Record<string, unknown>): Promise<unknown> {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${ad}`, { method: "POST", headers: { ...basliklar, "Content-Type": "application/json" }, body: JSON.stringify(govde) });
  if (!res.ok) throw new Error(`${ad} okunamadı (HTTP ${res.status}): ${(await res.text()).slice(0, 200)}`);
  return await res.json();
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
async function kullanici(req: Request): Promise<{ companyId: string; eposta: string } | null> {
  const baslik = req.headers.get("Authorization") || "";
  const token = baslik.startsWith("Bearer ") ? baslik.slice(7).trim() : null;
  if (jwtRolu(token) !== "authenticated") return null;
  const kRes = await fetch(`${SUPABASE_URL}/auth/v1/user`, { headers: { apikey: SERVICE_ROLE_KEY, Authorization: `Bearer ${token}` } });
  if (!kRes.ok) { await kRes.body?.cancel(); return null; }
  const k = (await kRes.json()) as { id?: string; email?: string };
  if (!k.id || !UUID_RE.test(k.id)) return null;
  const roller = await oku<{ company_id: string | null }>(`kullanici_rolleri?select=company_id&user_id=eq.${k.id}`);
  const companyId = roller.find((r) => !!r.company_id)?.company_id;
  return companyId && UUID_RE.test(companyId) ? { companyId, eposta: (k.email || "").toLowerCase() } : null;
}

/** Sayfayla ayni veri: gemisi kalkmis rezervasyonlar + dosyalar + hatirlatma kayitlari + tahsilat defteri (okunamazsa eski kural) */
async function liste(companyId: string, bugun: string) {
  const rez = await oku<OdemeRezervasyonu>(`rezervasyonlar?select=id,dosya_id,booking_no,konteyner_adedi,gemi_kalkis_tarihi,eta,konsimento_durumu,acente_ismi&company_id=eq.${companyId}&gemi_kalkis_tarihi=lte.${bugun}&order=id`);
  const idler = Array.from(new Set(rez.map((r) => r.dosya_id).filter((x): x is string => !!x && UUID_RE.test(x))));
  const dosyalar: OdemeDosyasi[] = [];
  for (let i = 0; i < idler.length; i += 150) {
    dosyalar.push(...await oku<OdemeDosyasi>(`ihracat_dosyalari?select=id,dosya_no,alici_firma,varis_limani&company_id=eq.${companyId}&id=in.(${idler.slice(i, i + 150).join(",")})&order=id`));
  }
  const hat = await oku<OdemeHatirlatmasi>(`odeme_hatirlatmalari?select=rezervasyon_id,gonderim_zamani&company_id=eq.${companyId}&order=id`);
  let defter: Record<string, DosyaOdemeDurumu> = {};
  try {
    const [s, b] = await Promise.all([rpc("siparis_listesi_veri", { p_company: companyId }), rpc("siparis_bakiye_durumu_veri", { p_company: companyId })]);
    const sip = (Array.isArray(s) ? s : []).map((x) => siparisNormalize(x as Record<string, unknown>));
    defter = dosyaOdemeDurumlari(sip, kalanOdemeleri(sip, bakiyeCoz(b)));
  } catch (e) {
    console.error("odeme-hatirlatma-listesi: tahsilat defteri okunamadi (eski kural):", e instanceof Error ? e.message : e);
  }
  return odemeListesi(rez, dosyalar, hat, defter, bugun);
}

async function gonderimSayisi(companyId: string, test: boolean): Promise<number> {
  const esik = new Date(Date.now() - 24 * 3600_000).toISOString();
  return (await oku<{ id: string }>(`odeme_liste_bildirimleri?select=id&company_id=eq.${companyId}&test=is.${test}&olusturma=gte.${encodeURIComponent(esik)}&order=id`)).length;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 200, headers: cors });
  try {
    const govde = (await req.json().catch(() => ({}))) as { deneme?: boolean; test?: boolean; yukleme_id?: unknown };
    const k = await kullanici(req);
    if (!k) return json({ ok: false, hata: "Bu bildirim için yetkiniz yok." }, 403);
    const yuklemeId = typeof govde.yukleme_id === "string" && UUID_RE.test(govde.yukleme_id) ? govde.yukleme_id : null;
    if (govde.deneme !== true && govde.test !== true && !yuklemeId) return json({ ok: false, hata: "Geçersiz istek." }, 400);
    const bugun = trBugun();
    const ayar = await raporAyari(SUPABASE_URL, basliklar, k.companyId, "odeme_listesi", { canli: false, alicilar: VARSAYILAN_ALICI });

    // Yukleme dogrulamasi: bu sirketin, son 30 dakikada yapilmis, daha once bildirilmemis yuklemesi
    let dosyaAdi: string | null = null;
    if (yuklemeId && govde.deneme !== true && govde.test !== true) {
      const y = (await oku<{ id: string; dosya_adi: string | null; yukleme_zamani: string }>(`odeme_excel_yuklemeleri?select=id,dosya_adi,yukleme_zamani&company_id=eq.${k.companyId}&id=eq.${yuklemeId}`))[0];
      if (!y) return json({ ok: false, hata: "Yükleme bulunamadı." }, 404);
      if (Date.now() - Date.parse(y.yukleme_zamani) > YUKLEME_PENCERESI_DK * 60_000) return json({ ok: true, gonderildi: false, atlandi: "Yükleme eski; liste maili gönderilmedi." });
      if ((await oku<{ id: string }>(`odeme_liste_bildirimleri?select=id&yukleme_id=eq.${yuklemeId}`)).length) return json({ ok: true, gonderildi: false, atlandi: "Bu yüklemenin listesi zaten gönderildi." });
      dosyaAdi = (y.dosya_adi || "").slice(0, 120) || null;
    }

    const l = await liste(k.companyId, bugun);
    const canli = !!yuklemeId && govde.test !== true && govde.deneme !== true && ayar.canli;
    if (govde.deneme === true) {
      return json({ ok: true, deneme: true, tarih: bugun, sonuclar: [{ tarih: bugun, konu: etiketliKonu("Hatırlatma", odemeListeKonusu(l, bugun, !ayar.canli)),
        alicilar: ayar.canli ? ayar.alicilar : TEST_ALICISI, cc: ayar.canli ? ayar.cc : [], canli: ayar.canli, ozet: odemeListeOzeti(l),
        html: odemeListeHtml(l, bugun, { test: !ayar.canli, canliAlicilar: ayar.alicilar }) }] });
    }
    const alicilar = canli ? ayar.alicilar : TEST_ALICISI;
    const cc = canli ? ayar.cc : [];
    if (!alicilar.length) return json({ ok: true, gonderildi: false, test: !canli, atlandi: "Ödeme listesi: test adresi tanımlı değil." });
    if (await gonderimSayisi(k.companyId, !canli) >= (canli ? CANLI_SINIRI : TEST_SINIRI)) {
      return json({ ok: true, gonderildi: false, test: !canli, atlandi: `Ödeme listesi: son 24 saatte en fazla ${canli ? CANLI_SINIRI : TEST_SINIRI} ${canli ? "" : "test "}maili gönderilebilir.` });
    }
    if (!RESEND_API_KEY) throw new Error("RESEND_API_KEY tanımlı değil.");

    // Kayit once (yukleme basina tek mail: yukleme_id benzersiz); mail gitmezse kayit silinir
    const kRes = await fetch(`${SUPABASE_URL}/rest/v1/odeme_liste_bildirimleri`, {
      method: "POST", headers: { ...basliklar, "Content-Type": "application/json", Prefer: "return=representation" },
      body: JSON.stringify({ company_id: k.companyId, yukleme_id: yuklemeId && govde.test !== true ? yuklemeId : null, test: !canli,
        alicilar: [...alicilar, ...cc].join(","), satir: l.length, tetikleyen: `${yuklemeId && govde.test !== true ? "yukleme" : "test"}:${k.eposta}`.slice(0, 200) }),
    });
    if (kRes.status === 409) { await kRes.body?.cancel(); return json({ ok: true, gonderildi: false, atlandi: "Bu yüklemenin listesi zaten gönderildi." }); }
    if (!kRes.ok) throw new Error(`odeme_liste_bildirimleri yazılamadı (HTTP ${kRes.status}): ${(await kRes.text()).slice(0, 200)}`);
    const kayitId = ((await kRes.json()) as { id: string }[])[0]?.id;

    const konu = etiketliKonu("Hatırlatma", odemeListeKonusu(l, bugun, !canli));
    const html = odemeListeHtml(l, bugun, { test: !canli, canliAlicilar: ayar.alicilar, dosyaAdi });
    const mRes = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${RESEND_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: UNEX_AI_GONDEREN, to: alicilar, ...(cc.length ? { cc } : {}), subject: konu, html }),
    });
    if (!mRes.ok) {
      const hata = (await mRes.text()).slice(0, 300);
      if (kayitId) await fetch(`${SUPABASE_URL}/rest/v1/odeme_liste_bildirimleri?id=eq.${kayitId}`, { method: "DELETE", headers: basliklar });
      throw new Error(`Mail gönderilemedi (HTTP ${mRes.status}): ${hata}`);
    }
    return json({ ok: true, gonderildi: true, test: !canli, tarih: bugun, konu, alici: alicilar, satir: l.length,
      sonuclar: [{ gonderildi: true, test: !canli, tarih: bugun, konu, alici: alicilar }] });
  } catch (e) {
    const mesaj = e instanceof Error ? e.message : String(e);
    console.error("odeme-hatirlatma-listesi hata:", mesaj);
    return json({ ok: false, hata: mesaj }, 500);
  }
});
