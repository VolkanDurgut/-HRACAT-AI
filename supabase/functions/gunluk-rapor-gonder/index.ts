import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import {
  acikMusteriler,
  MUSTERI_DURUM_RENGI,
  MUSTERI_DURUM_ETIKETI,
  DURUM_METNI,
  durumRozetMetni,
  ekipmanOzetMetni,
  gunlukRaporHesapla,
  istanbulBugun,
  gunEkle,
  sevkiyatSatiriMetni,
  type GunlukRapor,
  type RaporDosyasi,
  type RaporKonteyneri,
  type RaporRezervasyonu,
  type SevkiyatSatiri,
  type CutoffDurumu,
} from "../_shared/gunluk-rapor.ts";
import { SLOTLAR, SUPER_ADMIN_EPOSTALARI, jwtRolu, yetkisizCagriKarari, type Slot } from "./yetki.ts";
import { etiketliKonu, UNEX_AI_GONDEREN } from "../_shared/unex-ai.ts";

// ============================================================================
// GUNLUK SEVKIYAT RAPORU MAILI (gunluk-rapor-gonder) - 07.10.2026
// ============================================================================
// pg_cron ile her gun 3 kez tetiklenir (Turkiye saati, UTC+3 sabit):
//   "gunluk-rapor-sabah" 06:00 UTC = 09:00 TR -> DUNUN raporu (gunu kapatir; 10.10.2026'dan beri, once 08:00 / 08:45)
//   "gunluk-rapor-ogle"  09:00 UTC = 12:00 TR -> BUGUNUN ara raporu (09.10.2026)
//   "gunluk-rapor-aksam" 14:00 UTC = 17:00 TR -> BUGUNUN raporu
//   19.11.2026 (kullanici: "gun icinde cok rapor gidiyor"): sabah ve ogle isleri KAPALI (cron.alter_job active=false);
//   yalniz aksam 17:00 gider. Geri acmak icin migration 20261119160000 notuna bakin.
//   25.11.2026 (kullanici: "Ihracat raporunu da 18.00 olarak dikkate alalim"): aksam 18:00 TR (cron 15:00 UTC; yetki.ts
//   SLOT_TR_SAATI.aksam = 18; once edge, sonra cron). Alicilar: GUNLUK_RAPOR_ALICILARI secret'i (export2 cikti; sales, manager eklendi).
// Icerik /rapor/gunluk sayfasiyla AYNI hesaptan gelir (_shared/gunluk-rapor.ts):
// ozet kutulari + gun icinde yuklenen konteynerler + sevkiyat tablosu
// ("MUSTERI | 4x | MARKA | Yukleme Tamamlandi ✔") + tamamlananlarin plaka/tonaji
// (09.10.2026 revize: sira bu; ozet kutulari sadelesti) (07.10.2026 revize: "Kisa Ozet" metni ve
// alt bilgi notu kullanici istegiyle kaldirildi). Musteriye GITMEZ; sirket ici alicilara.
// 12.10.2026: maildeki sevkiyat tablosunda BOOKING NO YOK (sadece dosya no) -
// booking ile yapilan posta aramalarinda gunde 3 rapor acente maillerini
// gommesin (kullanici karari). Booking /rapor/gunluk sayfasinda gorunmeye devam eder.
// 19.10.2026: her sevkiyatta talimat / beyanname CUT-OFF (ETD sutununda) + ozetin
// altinda "Cut-off Uyarisi" kutusu (tamamlanmamis, 24 saatten az kalan / gecen; 17.11.2026: 48 -> 24).
// Kalan sureler GONDERIM ANINA gore (sabah raporu dunu ozetler ama cut-off guncel).
//
// Alici: SADECE GUNLUK_RAPOR_ALICILARI (virgulle birden fazla) secret'i.
// 09.10.2026: yedek adresine (GERI_BILDIRIM_ALICI) dusme KALDIRILDI - secret
// yoksa mail GONDERILMEZ, hata doner (rapor yanlis adrese gitmesin).
// Gonderen adi: "Unex AI" (20.11.2026; eskiden "{sirket} Ihracat AI").
//
// TEKRAR KORUMASI: cron herkese acik anon anahtarla cagirir. Her (gun, slot,
// sirket) icin rapor_gonderimleri tablosuna kayit atilir (benzersiz); ayni
// slot ikinci kez gonderilmez -> anahtari bilen biri posta kutusunu dolduramaz.
// Gonderim basarisizsa kayit silinir (sonraki deneme gonderebilsin).
//
// CAGRI YETKISI (16.10.2026): bkz. yetki.ts. Anon anahtarla (pg_cron) sadece o
// anki zamanlanmis slot gonderilir; deneme ve slot/tarih secimi SADECE yetkili
// kullanici (admin rolu / super admin) oturumuyla ve yalnizca kendi sirketi icin.
//
// DENEME MODU (yetkili kullanici): govdede {"deneme": true} -> mail GITMEZ, kayit YAZILMAZ; yanitta
// ozet + konu + mail HTML'i doner (onizleme/test icin). {"slot":"sabah"|"aksam"}
// (ve "ogle") ile slot zorlanabilir; verilmezse TR saatine gore secilir
// (11'den once sabah, 15'ten once ogle, sonra aksam).
// ============================================================================

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY");
const ALICILAR = (Deno.env.get("GUNLUK_RAPOR_ALICILARI") || "")
  .split(",")
  .map((a) => a.trim())
  .filter(Boolean);
const UYGULAMA_URL = "https://ihracatasistanim.com";
// Unex logosunun renkleri: lacivert + seftali/turuncu (sayfa ile ayni)
const LACIVERT = "#283474";
const MARKA_TURUNCU = "#F4A07C";
const SAYFA_BOYUTU = 1000;

/** Sabah raporu DUNU kapatir; ogle ve aksam BUGUNU raporlar. */
const SLOT_BASLIK: Record<Slot, string> = {
  sabah: "Sabah raporu · 09:00 (dünün özeti)",
  ogle: "Öğle raporu · 12:00",
  aksam: "Akşam raporu · 18:00",
};
const SLOT_KONU: Record<Slot, string> = { sabah: "(Dün)", ogle: "Öğle", aksam: "Akşam" };

const basliklar = { apikey: SERVICE_ROLE_KEY, Authorization: `Bearer ${SERVICE_ROLE_KEY}` };

/** 5xx / ag hatasinda 2 kez daha dener (yedekleme-gonder ile ayni kural). */
async function tekrarla(istek: () => Promise<Response>): Promise<Response> {
  for (let sira = 0; ; sira++) {
    try {
      const res = await istek();
      if (res.status < 500 || sira >= 2) return res;
      await res.body?.cancel();
    } catch (e) {
      if (sira >= 2) throw e;
    }
    await new Promise((r) => setTimeout(r, 2000 * (sira + 1)));
  }
}

/** Sayfali GET; hata olursa firlatir (sessizce bos donmez). */
async function hepsiniCek<T>(yol: string): Promise<T[]> {
  const satirlar: T[] = [];
  for (let bas = 0; ; bas += SAYFA_BOYUTU) {
    const ayrac = yol.includes("?") ? "&" : "?";
    const res = await tekrarla(() => fetch(`${SUPABASE_URL}/rest/v1/${yol}${ayrac}limit=${SAYFA_BOYUTU}&offset=${bas}`, { headers: basliklar }));
    if (!res.ok) throw new Error(`${yol.split("?")[0]} okunamadı (HTTP ${res.status}): ${(await res.text()).slice(0, 200)}`);
    const sayfa = (await res.json()) as T[];
    satirlar.push(...sayfa);
    if (sayfa.length < SAYFA_BOYUTU) break;
  }
  return satirlar;
}

const inListe = (idler: string[]) => `(${idler.map((i) => `"${i}"`).join(",")})`;

async function sirketRaporu(companyId: string, tarih: string): Promise<GunlukRapor> {
  const acik = await hepsiniCek<RaporDosyasi>(
    `ihracat_dosyalari?select=id,dosya_no,alici_firma,marka,fatura_dosya_url,fatura_no,fatura_tarihi,varis_limani,konsimento_dosya_url,draft_bl_dosya_url,beyanname_dosya_url,konsimento_harici_tarihi&company_id=eq.${companyId}&durum=in.(${encodeURIComponent("Açık")},Acik)&order=id`
  );
  const acikIdler = acik.map((d) => d.id);
  const kolonlar = "id,dosya_id,konteyner_no,muhur_no,plaka,marka,tare_kg,vgm_kg,dba_dosya_url,dba_yukleme_tarihi,dba_kontrol_sonucu";
  const [rezler, acikKont, dbaKont] = await Promise.all([
    acikIdler.length
      ? hepsiniCek<RaporRezervasyonu>(`rezervasyonlar?select=dosya_id,konteyner_adedi,booking_no,gemi_adi,gemi_kalkis_tarihi,talimat_cutoff,beyanname_cutoff&company_id=eq.${companyId}&dosya_id=in.${inListe(acikIdler)}&order=id`)
      : Promise.resolve([]),
    acikIdler.length
      ? hepsiniCek<RaporKonteyneri>(`konteynerler?select=${kolonlar}&company_id=eq.${companyId}&dosya_id=in.${inListe(acikIdler)}&order=id`)
      : Promise.resolve([]),
    hepsiniCek<RaporKonteyneri>(`konteynerler?select=${kolonlar}&company_id=eq.${companyId}&dba_dosya_url=not.is.null&order=id`),
  ]);
  const acikSet = new Set(acikIdler);
  const digerIdler = Array.from(new Set(dbaKont.map((k) => k.dosya_id).filter((id) => !acikSet.has(id))));
  const diger = digerIdler.length
    ? await hepsiniCek<RaporDosyasi>(`ihracat_dosyalari?select=id,dosya_no,alici_firma,marka&company_id=eq.${companyId}&id=in.${inListe(digerIdler)}&order=id`)
    : [];
  return gunlukRaporHesapla(tarih, acik, rezler, [...acikKont, ...dbaKont], diger, Date.now());
}

// ---------------------------------------------------------------- mail HTML
const esc = (s: unknown) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const sayi = (n: number) => n.toLocaleString("tr-TR");
const tarihTR = (t: string | null) => (t ? `${t.slice(8, 10)}.${t.slice(5, 7)}.${t.slice(0, 4)}` : "—");

function durumHucresi(s: SevkiyatSatiri, gunEtiket: string): string {
  const [renk, zemin, metin] =
    s.durum === "tamamlandi"
      ? ["#047857", "#D1FAE5", DURUM_METNI.tamamlandi]
      : s.durum === "yukleniyor"
      ? ["#B45309", "#FEF3C7", durumRozetMetni(s)]
      : ["#475569", "#F1F5F9", DURUM_METNI.bekliyor];
  // Rapor gunu kac konteyner dolduruldu/tartildi (DBA'daki tartim tarihine gore)
  const ek = s.gunTamamlandi
    ? `<div style="color:#047857;font-size:10px;margin-top:2px">${gunEtiket} tamamlandı</div>`
    : s.gunYuklenen > 0
    ? `<div style="color:#64748B;font-size:10px;margin-top:2px">${gunEtiket} ${s.gunYuklenen} konteyner yüklendi</div>`
    : "";
  return `<span style="display:inline-block;padding:2px 9px;border-radius:999px;background:${zemin};color:${renk};font-size:11px;font-weight:bold;white-space:nowrap">${metin}</span>${ek}${ekipmanCubugu(s)}`;
}

/**
 * Devam eden / baslamamis sevkiyatta ekipman dagilimi: 3 renkli cubuk
 * (dolu = yesil, ekipmani alinmis bos = amber, ekipmani alinmamis = gri) +
 * "Ekipman alındı 6/10 · Dolum bekleyen 3". Tamamlananda gosterilmez.
 */
function ekipmanCubugu(s: SevkiyatSatiri): string {
  const metin = ekipmanOzetMetni(s);
  if (!metin || s.konteynerAdedi <= 0) return "";
  const gen = 130;
  const parca = (adet: number, renk: string) => {
    const w = Math.round((gen * adet) / s.konteynerAdedi);
    return adet > 0 && w > 0 ? `<td style="width:${w}px;height:6px;background:${renk};font-size:0;line-height:0">&nbsp;</td>` : "";
  };
  return `<table role="presentation" cellpadding="0" cellspacing="0" style="margin-top:5px;width:${gen}px;border-collapse:collapse;border-radius:3px;overflow:hidden"><tr>${parca(s.yuklenen, "#10B981")}${parca(s.dolumBekleyen, "#F59E0B")}${parca(s.ekipmanAlinmayan, "#CBD5E1")}</tr></table><div style="color:#475569;font-size:10px;margin-top:3px;white-space:nowrap">${esc(metin)}</div>`;
}

/** Cut-off seviyesine gore yazi / zemin rengi (uygulamadaki sayacla ayni esikler). */
const CUTOFF_RENK: Record<CutoffDurumu["seviye"], [string, string]> = {
  tamam: ["#047857", "#D1FAE5"],
  yok: ["#94A3B8", "transparent"],
  normal: ["#475569", "transparent"],
  yaklasiyor: ["#B45309", "#FEF3C7"],
  kritik: ["#B91C1C", "#FEE2E2"],
  gecti: ["#B91C1C", "#FEE2E2"],
};

/** "Talimat 21.10 10:00" + durum ("✔ Draft BL alındı" / "1 gün 3 sa kaldı" / "Süresi geçti"). */
function cutoffSatiri(c: CutoffDurumu): string {
  const [renk, zemin] = CUTOFF_RENK[c.seviye];
  const vurgulu = c.seviye === "yaklasiyor" || c.seviye === "kritik" || c.seviye === "gecti";
  const durum = c.seviye === "tamam" ? `✔ ${esc(c.aciklama)}` : esc(c.aciklama);
  const durumHtml = vurgulu
    ? `<span style="display:inline-block;padding:1px 6px;border-radius:999px;background:${zemin};color:${renk};font-weight:bold">${durum}</span>`
    : `<span style="color:${renk}${c.seviye === "tamam" ? ";font-weight:bold" : ""}">${durum}</span>`;
  return `<div style="margin-top:4px;font-size:10px;line-height:1.4;white-space:nowrap"><span style="color:#64748B">${c.tur}</span> <b style="color:#1E293B">${c.kisa || "—"}</b><br>${durumHtml}</div>`;
}

function etdCutoffHucresi(s: SevkiyatSatiri): string {
  return `<div style="color:#64748B;font-size:11px;white-space:nowrap">ETD <b style="color:#1E293B">${tarihTR(s.etd)}</b></div>${cutoffSatiri(s.talimatCutoff)}${cutoffSatiri(s.beyannameCutoff)}`;
}

/** Ozetin altinda: tamamlanmamis ve 24 saatten az kalmis / gecmis cut-off'lar (yoksa bos). */
function cutoffUyariKutusu(r: GunlukRapor, olusturma: string): string {
  if (!r.cutoffUyarilari.length) return "";
  const acil = r.cutoffUyarilari.some((u) => u.durum.seviye === "kritik" || u.durum.seviye === "gecti");
  const [cerceve, zemin, baslikRenk] = acil ? ["#DC2626", "#FEF2F2", "#B91C1C"] : ["#D97706", "#FFFBEB", "#B45309"];
  const satirlar = r.cutoffUyarilari
    .map((u) => {
      const [renk, z] = CUTOFF_RENK[u.durum.seviye];
      return `<tr><td style="padding:3px 8px 3px 0;font-size:12px;color:#1E293B;white-space:nowrap"><b>${u.durum.tur}</b></td><td style="padding:3px 8px 3px 0;font-size:12px;color:#1E293B">${esc(u.musteri)} <span style="color:#64748B;font-size:11px">(${esc(u.dosya_no)})</span></td><td style="padding:3px 8px 3px 0;font-size:12px;color:#1E293B;white-space:nowrap">${esc(u.durum.metin || "—")}</td><td style="padding:3px 0;text-align:right;white-space:nowrap"><span style="display:inline-block;padding:1px 7px;border-radius:999px;background:${z};color:${renk};font-size:11px;font-weight:bold">${esc(u.durum.aciklama)}</span></td></tr>`;
    })
    .join("");
  return `<div style="margin-top:14px;border:1px solid ${cerceve};border-left:4px solid ${cerceve};background:${zemin};border-radius:4px;padding:8px 12px">
    <div style="font-size:11px;font-weight:bold;letter-spacing:.5px;text-transform:uppercase;color:${baslikRenk}">Cut-off Uyarısı (${r.cutoffUyarilari.length}) <span style="font-weight:normal;text-transform:none;letter-spacing:0;color:#64748B">· ${esc(olusturma)} itibarıyla · belgesi yüklenmemiş, 24 saatten az kalan / geçen</span></div>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:4px;border-collapse:collapse">${satirlar}</table>
  </div>`;
}

function faturaHucresi(s: SevkiyatSatiri): string {
  if (!s.faturaKesildi) return `<span style="display:inline-block;padding:2px 9px;border-radius:999px;background:#FEE2E2;color:#B91C1C;font-size:11px;font-weight:bold;white-space:nowrap">Kesilmedi</span>`;
  const alt = [s.faturaNo ? esc(s.faturaNo) : null, s.faturaTarihi ? tarihTR(s.faturaTarihi) : null].filter(Boolean).join("<br>");
  return `<span style="display:inline-block;padding:2px 9px;border-radius:999px;background:#D1FAE5;color:#047857;font-size:11px;font-weight:bold;white-space:nowrap">Kesildi</span>${alt ? `<div style="color:#64748B;font-size:10px;margin-top:2px;line-height:1.35">${alt}</div>` : ""}`;
}

function mailHtml(sirketAdi: string, r: GunlukRapor, slot: Slot): string {
  const o = r.ozet;
  const gunEtiket = slot === "sabah" ? "Dün" : "Bugün";
  const baslikGun = gunEtiket;
  const th = (t: string, sag = false) => `<th style="background:${LACIVERT};color:#fff;font-size:10px;text-transform:uppercase;letter-spacing:.5px;padding:7px 8px;text-align:${sag ? "right" : "left"};font-weight:bold">${t}</th>`;
  const td = (t: string, ek = "") => `<td style="padding:6px 8px;border-bottom:1px solid #E2E8F0;font-size:12px;color:#1E293B;${ek}">${t}</td>`;
  // Ozet kutulari: kenarlik hucrenin kendisinde -> uc kutu her zaman ayni yukseklikte
  const kutu = (etiket: string, deger: string, alt: string, renk: string) =>
    `<td style="width:32%;vertical-align:top;border:1px solid #E2E8F0;border-top:3px solid ${renk};border-radius:4px;padding:8px 10px"><div style="font-size:10px;font-weight:bold;color:#64748B;text-transform:uppercase">${etiket}</div><div style="font-size:22px;font-weight:bold;color:${renk};line-height:1.2">${deger}</div><div style="font-size:11px;color:#475569;line-height:1.45">${alt}</div></td>`;
  const kutuArasi = `<td style="width:2%;font-size:0;line-height:0">&nbsp;</td>`;
  // Acik Sevkiyat kutusu (25.10.2026): TUM musteriler, durum rengiyle (sayfa ile ayni kural)
  const musteriListesi = acikMusteriler(r);
  const musteriDurumlari = (["tamamlandi", "islemde", "baslamadi"] as const).filter((d) => musteriListesi.some((m) => m.durum === d));
  const musterilerHtml = musteriListesi.length
    ? musteriListesi.map((m) => `<span style="color:${MUSTERI_DURUM_RENGI[m.durum]};${m.durum === "baslamadi" ? "" : "font-weight:bold;"}">${esc(m.metin)}</span>`).join("<br>") +
      (musteriDurumlari.length > 1
        ? `<div style="margin-top:5px;font-size:10px;color:#94A3B8;line-height:1.4">${musteriDurumlari.map((d) => `<span style="white-space:nowrap"><span style="color:${MUSTERI_DURUM_RENGI[d]}">&#9679;</span> ${MUSTERI_DURUM_ETIKETI[d]}</span>`).join(" &middot; ")}</div>`
        : "")
    : "açık sevkiyat yok";
  const olusturma = new Date(Date.now()).toLocaleString("tr-TR", { timeZone: "Europe/Istanbul", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

  const sevkiyatSatirlari = r.sevkiyatlar.length
    ? r.sevkiyatlar
        .map((s, i) => `<tr style="${i % 2 ? "background:#F8FAFC" : ""}">${td(`<b>${esc(s.musteri)}</b>`)}${td(`<b>${s.konteynerAdedi}x</b>`, "text-align:center;white-space:nowrap")}${td(`<b>${esc(s.marka)}</b>`)}${td(durumHucresi(s, gunEtiket))}${td(faturaHucresi(s))}${td(`<span style="color:#64748B;font-size:11px">${esc(s.dosya_no)}</span>`, "white-space:nowrap")}${td(etdCutoffHucresi(s))}</tr>`)
        .join("")
    : `<tr><td colspan="7" style="padding:10px;color:#94A3B8;font-style:italic;font-size:12px">Açık sevkiyat bulunmuyor.</td></tr>`;

  const yuklenenSatirlari = r.gunYuklenenler.length
    ? r.gunYuklenenler
        .map((k, i) => `<tr style="${i % 2 ? "background:#F8FAFC" : ""}">${td(esc(k.saat || "—"), "color:#64748B")}${td(`<b style="font-family:monospace">${esc(k.konteyner_no)}</b>`)}${td(esc(k.musteri))}${td(esc(k.marka))}${td(esc(k.muhur_no || "-"))}${td(esc(k.plaka || "-"))}${td(k.net != null ? sayi(k.net) : "-", "text-align:right;font-weight:bold")}</tr>`)
        .join("") +
      `<tr><td colspan="6" style="padding:8px;font-size:11px;font-weight:bold;color:#475569;border-top:2px solid #CBD5E1">TOPLAM — ${r.gunYuklenenler.length} konteyner</td><td style="padding:8px;font-size:11px;font-weight:bold;text-align:right;border-top:2px solid #CBD5E1">${o.gunYuklenenNetKg ? sayi(o.gunYuklenenNetKg) + " kg" : ""}</td></tr>`
    : `<tr><td colspan="7" style="padding:10px;color:#94A3B8;font-style:italic;font-size:12px">${baslikGun} yüklenen konteyner bulunmuyor.</td></tr>`;

  // Yuklemesi tamamlanan sevkiyatlar: yukleme yapan plaka + tonaj (konteyner bazinda)
  const tamamlananlar = r.sevkiyatlar.filter((s) => s.durum === "tamamlandi");
  const tamamlananSatirlari = tamamlananlar
    .map((s) => {
      const baslik = `<tr><td colspan="5" style="padding:7px 8px;background:#F1F5F9;border-top:1px solid #CBD5E1;font-size:12px;color:#0F172A"><b>${esc(s.musteri)}</b> · ${esc(s.marka)} · ${s.konteynerAdedi}x${s.varisLimani ? ` · <span style="color:${LACIVERT}">Varış: <b>${esc(s.varisLimani)}</b></span>` : ""} <span style="color:#64748B;font-size:11px">(${esc(s.dosya_no)})</span></td><td colspan="2" style="padding:7px 8px;background:#F1F5F9;border-top:1px solid #CBD5E1;font-size:12px;font-weight:bold;text-align:right;white-space:nowrap">Toplam ${s.yuklenenNetKg ? sayi(s.yuklenenNetKg) + " kg" : "-"}</td></tr>`;
      const yuklenen = s.konteynerler.filter((k) => k.yuklendi);
      const hucre = (k?: (typeof yuklenen)[number]) =>
        k
          ? `${td(`<span style="font-family:monospace">${esc(k.konteyner_no)}</span>`, "font-size:11px;padding:4px 6px 4px 8px")}${td(`<b>${esc(k.plaka || "-")}</b>`, "font-size:11px;padding:4px 6px;white-space:nowrap")}${td(k.net != null ? sayi(k.net) : "-", "font-size:11px;padding:4px 8px 4px 6px;text-align:right;white-space:nowrap")}`
          : `${td("")}${td("")}${td("")}`;
      let satirlar = "";
      for (let i = 0; i < yuklenen.length; i += 2) {
        satirlar += `<tr>${hucre(yuklenen[i])}<td style="width:12px;border-bottom:1px solid #E2E8F0"></td>${hucre(yuklenen[i + 1])}</tr>`;
      }
      return baslik + satirlar;
    })
    .join("");
  const tamamlananBolumu = tamamlananlar.length
    ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse">
    <tr>${th("Konteyner No")}${th("Plaka")}${th("Net (kg)", true)}${th("")}${th("Konteyner No")}${th("Plaka")}${th("Net (kg)", true)}</tr>
    ${tamamlananSatirlari}
  </table>`
    : `<div style="padding:10px;color:#94A3B8;font-style:italic;font-size:12px">Yüklemesi tamamlanan açık sevkiyat bulunmuyor.</div>`;

  const bolumBaslik = (t: string) => `<div style="margin:22px 0 8px;font-size:11px;font-weight:bold;letter-spacing:1px;text-transform:uppercase;color:${LACIVERT};border-left:4px solid ${MARKA_TURUNCU};padding-left:8px">${t}</div>`;

  return `<!DOCTYPE html><html lang="tr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"></head>
<body style="margin:0;padding:0;background:#F1F5F9;font-family:Arial,Helvetica,sans-serif">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F1F5F9;padding:20px 0"><tr><td align="center">
<table role="presentation" width="760" cellpadding="0" cellspacing="0" style="max-width:760px;width:100%;background:#fff;border-radius:6px;padding:24px">
<tr><td>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-bottom:4px solid ${LACIVERT};padding-bottom:10px"><tr>
    <td style="width:56px;vertical-align:middle"><img src="${UYGULAMA_URL}/images/logo.png" width="48" height="48" alt="${esc(sirketAdi || "Logo")}" style="display:block;width:48px;height:48px;border:0"></td>
    <td style="vertical-align:middle"><div style="font-size:18px;font-weight:bold;color:${LACIVERT}">UNEX-AI</div><div style="font-size:11px;font-weight:bold;letter-spacing:1.5px;color:#64748B;text-transform:uppercase">Güncel İhracat Raporu</div></td>
    <td style="text-align:right"><div style="font-size:14px;font-weight:bold;color:${LACIVERT}">${tarihTR(r.tarih)}</div><div style="font-size:11px;color:#94A3B8">${SLOT_BASLIK[slot]}</div></td>
  </tr></table>

  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:14px;border-collapse:separate"><tr>
    ${kutu(`${baslikGun} Yüklenen`, String(o.gunYuklenenKonteyner), o.gunYuklenenNetKg ? `konteyner · ${sayi(o.gunYuklenenNetKg)} kg` : "konteyner", LACIVERT)}${kutuArasi}
    ${kutu("Açık Sevkiyat", String(o.acikSevkiyat), musterilerHtml, "#047857")}${kutuArasi}
    ${kutu("Yüklenecek Konteyner", String(o.bekleyenKonteyner), "açık sevkiyatlarda kalan", "#B45309")}
  </tr></table>
  ${cutoffUyariKutusu(r, olusturma)}

  ${bolumBaslik(`${baslikGun} Yüklenen Konteynerler`)}
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse">
    <tr>${th("Saat")}${th("Konteyner No")}${th("Müşteri")}${th("Marka")}${th("Mühür No")}${th("Plaka")}${th("Net (kg)", true)}</tr>
    ${yuklenenSatirlari}
  </table>

  ${bolumBaslik("Sevkiyat Durumu — Açık Dosyalar")}
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse">
    <tr>${th("Müşteri")}${th("Adet")}${th("Marka")}${th("Yükleme Durumu")}${th("Fatura")}${th("Dosya")}${th("ETD · Cut-off")}</tr>
    ${sevkiyatSatirlari}
  </table>
  <div style="margin-top:6px;font-size:11px;color:#94A3B8">Booking numaraları rapor sayfasında yer alır (aşağıdaki “Raporu uygulamada aç”).</div>

  ${bolumBaslik("Yüklemesi Tamamlanan Sevkiyatlar — Plaka ve Tonaj")}
  ${tamamlananBolumu}

  <div style="margin-top:24px;text-align:center">
    <a href="${UYGULAMA_URL}/rapor/gunluk?tarih=${r.tarih}" style="display:inline-block;background:#10B981;color:#fff;text-decoration:none;font-size:13px;font-weight:bold;padding:10px 18px;border-radius:6px">Raporu uygulamada aç</a>
  </div>
</td></tr></table>
</td></tr></table></body></html>`;
}

function mailKonusu(r: GunlukRapor, slot: Slot): string {
  const o = r.ozet;
  const parcalar = [`${o.gunYuklenenKonteyner} konteyner yüklendi`];
  if (o.gunTamamlanan) parcalar.push(`${o.gunTamamlanan} sevkiyatın yüklemesi bitti`);
  parcalar.push(o.bekleyenKonteyner ? `${o.bekleyenKonteyner} konteyner yükleme bekliyor` : "bekleyen konteyner yok");
  if (r.cutoffUyarilari.length) parcalar.push(`${r.cutoffUyarilari.length} cut-off uyarısı`);
  return `Güncel İhracat Raporu — ${tarihTR(r.tarih)} ${SLOT_KONU[slot]} | ${parcalar.join(" · ")}`;
}

// ---------------------------------------------------------------- kayit
/** Bu (gun, slot, sirket) icin gonderim hakki alir; zaten varsa false. */
async function gonderimHakkiAl(tarih: string, slot: string, companyId: string): Promise<boolean> {
  const res = await tekrarla(() =>
    fetch(`${SUPABASE_URL}/rest/v1/rapor_gonderimleri?on_conflict=rapor_tarihi,slot,company_id`, {
      method: "POST",
      headers: { ...basliklar, "Content-Type": "application/json", Prefer: "resolution=ignore-duplicates,return=representation" },
      body: JSON.stringify({ rapor_tarihi: tarih, slot, company_id: companyId, durum: "gonderiliyor" }),
    })
  );
  if (!res.ok) throw new Error(`rapor_gonderimleri yazılamadı (HTTP ${res.status}): ${(await res.text()).slice(0, 200)}`);
  const satir = (await res.json()) as unknown[];
  return satir.length > 0;
}

async function kayitGuncelle(tarih: string, slot: string, companyId: string, alanlar: Record<string, unknown> | null) {
  const filtre = `rapor_tarihi=eq.${tarih}&slot=eq.${slot}&company_id=eq.${companyId}`;
  await fetch(`${SUPABASE_URL}/rest/v1/rapor_gonderimleri?${filtre}`, {
    method: alanlar ? "PATCH" : "DELETE",
    headers: { ...basliklar, "Content-Type": "application/json", Prefer: "return=minimal" },
    body: alanlar ? JSON.stringify(alanlar) : undefined,
  });
}

// Gonderen adi (20.11.2026): "Unex AI" (_shared/unex-ai.ts), konu "[Rapor] ...".

// ---------------------------------------------------------------- yetki
/**
 * Gecerli bir KULLANICI oturumu (anon anahtar degil) ve admin rolu / super admin
 * ise kullanicinin sirketini dondurur; aksi halde null (yetkisiz cagri).
 */
async function yetkiliKullaniciSirketi(req: Request): Promise<string | null> {
  const baslik = req.headers.get("Authorization") || "";
  const token = baslik.startsWith("Bearer ") ? baslik.slice(7).trim() : null;
  if (jwtRolu(token) !== "authenticated") return null; // anon anahtar / bos: ag cagrisi yapilmaz
  const kullaniciRes = await fetch(`${SUPABASE_URL}/auth/v1/user`, { headers: { apikey: SERVICE_ROLE_KEY, Authorization: `Bearer ${token}` } });
  if (!kullaniciRes.ok) {
    await kullaniciRes.body?.cancel();
    return null;
  }
  const kullanici = (await kullaniciRes.json()) as { id?: string; email?: string };
  if (!kullanici.id) return null;
  const roller = await hepsiniCek<{ company_id: string | null; rol: string | null }>(
    `kullanici_rolleri?select=company_id,rol&user_id=eq.${encodeURIComponent(kullanici.id)}`
  );
  const kayit = roller.find((r) => !!r.company_id);
  if (!kayit?.company_id) return null;
  const superAdmin = SUPER_ADMIN_EPOSTALARI.includes((kullanici.email || "").toLowerCase());
  return superAdmin || kayit.rol === "admin" ? kayit.company_id : null;
}

function jsonYanit(veri: unknown, status = 200): Response {
  return new Response(JSON.stringify(veri), { status, headers: { "Content-Type": "application/json" } });
}

// ---------------------------------------------------------------- handler
Deno.serve(async (req: Request) => {
  try {
    const govde = (await req.json().catch(() => ({}))) as { deneme?: boolean; slot?: string; tarih?: string };
    const yetkiliSirket = await yetkiliKullaniciSirketi(req);
    const yetkili = yetkiliSirket !== null;

    let slot: Slot;
    if (yetkili) {
      // Yetkili kullanici: eski davranis (slot secimi / TR saatine gore)
      const trSaat = Number(new Date().toLocaleString("en-GB", { timeZone: "Europe/Istanbul", hour: "2-digit", hour12: false }));
      slot = SLOTLAR.includes(govde.slot as Slot) ? (govde.slot as Slot) : trSaat < 11 ? "sabah" : trSaat < 15 ? "ogle" : "aksam";
    } else {
      // Anon anahtar (pg_cron): sadece o anki zamanlanmis slot; deneme yok
      const karar = yetkisizCagriKarari(govde, Date.now());
      if (!karar.izin) return jsonYanit({ ok: false, hata: karar.hata }, karar.durum);
      slot = karar.slot;
    }
    const deneme = yetkili && govde.deneme === true;
    const bugun = istanbulBugun();
    // Sabah raporu DUNU kapatir; tarih sadece (yetkili) deneme modunda elle verilebilir.
    const tarih = deneme && govde.tarih && /^\d{4}-\d{2}-\d{2}$/.test(govde.tarih) ? govde.tarih : slot === "sabah" ? gunEkle(bugun, -1) : bugun;

    // Raporlanacak sirketler: acik dosyasi olanlar (yetkili kullanicida sadece kendi sirketi).
    const sirketDosyalari = await hepsiniCek<{ company_id: string }>(`ihracat_dosyalari?select=company_id&durum=in.(${encodeURIComponent("Açık")},Acik)&order=id`);
    const sirketIdler = Array.from(new Set(sirketDosyalari.map((d) => d.company_id).filter(Boolean)))
      .filter((id) => !yetkili || id === yetkiliSirket);
    const sirketler = sirketIdler.length
      ? await hepsiniCek<{ id: string; company_name: string | null }>(`companies?select=id,company_name&id=in.${inListe(sirketIdler)}&order=id`)
      : [];

    const sonuclar: unknown[] = [];
    for (const s of sirketler) {
      const rapor = await sirketRaporu(s.id, tarih);
      const konu = etiketliKonu("Rapor", mailKonusu(rapor, slot));
      const html = mailHtml(s.company_name || "", rapor, slot);
      if (deneme) {
        sonuclar.push({ sirket: s.company_name, tarih, slot, konu, ozet: rapor.ozet, sevkiyat_satirlari: rapor.sevkiyatlar.map(sevkiyatSatiriMetni), html });
        continue;
      }
      if (ALICILAR.length === 0) throw new Error("GUNLUK_RAPOR_ALICILARI tanımlı değil; mail gönderilmedi.");
      if (!(await gonderimHakkiAl(tarih, slot, s.id))) {
        sonuclar.push({ sirket: s.company_name, tarih, slot, atlandi: "Bu rapor zaten gönderilmiş." });
        continue;
      }
      if (!RESEND_API_KEY) {
        await kayitGuncelle(tarih, slot, s.id, null);
        throw new Error("RESEND_API_KEY tanımlı değil.");
      }
      const mailRes = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${RESEND_API_KEY}`, "Content-Type": "application/json" },
        body: JSON.stringify({ from: UNEX_AI_GONDEREN, to: ALICILAR, subject: konu, html }),
      });
      if (!mailRes.ok) {
        const hata = (await mailRes.text()).slice(0, 300);
        await kayitGuncelle(tarih, slot, s.id, null); // sonraki deneme gonderebilsin
        throw new Error(`Mail gönderilemedi (HTTP ${mailRes.status}): ${hata}`);
      }
      await kayitGuncelle(tarih, slot, s.id, { durum: "gonderildi", alicilar: ALICILAR.join(", "), ozet: rapor.ozet, gonderim_zamani: new Date().toISOString() });
      sonuclar.push({ sirket: s.company_name, tarih, slot, gonderildi: true, ozet: rapor.ozet });
    }

    if (!yetkili) {
      // Anon cagriya sirket adi / ozet donmez; sadece sayilar (izleme icin yeterli)
      const say = (alan: string) => sonuclar.filter((x) => !!(x as Record<string, unknown>)[alan]).length;
      return jsonYanit({ ok: true, slot, tarih, gonderilen: say("gonderildi"), atlanan: say("atlandi") });
    }
    return jsonYanit({ ok: true, deneme, slot, tarih, sonuclar });
  } catch (e) {
    const mesaj = e instanceof Error ? e.message : String(e);
    console.error("gunluk-rapor-gonder hata:", mesaj);
    return new Response(JSON.stringify({ ok: false, hata: mesaj }), { status: 500, headers: { "Content-Type": "application/json" } });
  }
});
