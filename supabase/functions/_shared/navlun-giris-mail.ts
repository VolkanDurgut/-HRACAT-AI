// ============================================================================
// NAVLUN GIRISI BILDIRIMI - mail sablonu (08.12.2026) - SAF (Deno/Next bagimliligi yok)
// ============================================================================
// Kullanici: "Yukleme plani eklendiginde rezervasyonlar otomatik girilsin. Daha sonrasinda ilgili acentelerin navlun tutarlarinin
// girilebilmesi icin operation@unex.com.tr adresine mail gonderilsin. Ve yukleme planinda olan acente ve varis limanlari musteri
// ismi ve konteyner adeti bilgisi ile beraber gozuksun ... Lokaller otomatik olarak 400 gelsin."
// Kalip: ortak operasyon maili (UNEX AI bandi). Liste plan_navlun_bekleyenler ile AYNI (ekrandaki panel); dugme panele gider.
// Fiyat bilgisi YOK (navlun girilecek; teklifler ekranda).
// 08.12.2026 (kullanici): "Her guncel yukleme plani yuklendiginde ... musteri ismi, kont adet, acente bilgisi ve ETD. Girilecek
// navlun tutarlari Volkan Bey'e (operation@unex.com.tr) ... bu haftaki navlun tutarlarini ondan talep etmeliyiz, uygun bir sekilde."
// -> hitap "Volkan Bey merhaba,", talep metni, tablo yukleme haftasina gore gruplu (Excel hafta basligi), sutun sirasi
//    MUSTERI | KONT. | ACENTE | ETD | VARIS LIMANI | BOOKING.
// Test: tests/navlun-giris-mail.test.ts
// ============================================================================

import { OP_UNEX_AI_ETIKETI, opKacis, operasyonMailHtml } from "./operasyon-mail.ts";

export const NAVLUN_GIRIS_YOLU = "/siparisler?sekme=plan#navlun-bekleyen";
export const NAVLUN_LOKAL_VARSAYILAN = 400;
/** Alici operation@unex.com.tr = Volkan Bey (kullanici, 08.12.2026) */
export const NAVLUN_GIRIS_HITAP = "Volkan Bey merhaba,";
export const NAVLUN_GIRIS_DUGMESI = "Navlunları Gir";

export type NavlunGirisSatiri = {
  plan_id: string; booking_no: string; musteri: string | null; varis_limani: string | null; acente: string | null;
  konteyner: number | null; etd: string | null; dosya_no: string | null; bildirim_tarihi: string | null;
  /** Yukleme plani haftasi (Excel hafta basligi; edge sevkiyat_plani'ndan ekler) */
  hafta?: number | null; yil?: number | null; hafta_baslik?: string | null;
};

const trTarih = (iso: string | null | undefined) => (iso ? `${iso.slice(8, 10)}.${iso.slice(5, 7)}.${iso.slice(0, 4)}` : "—");
const kont = (l: NavlunGirisSatiri[]) => l.reduce((t, s) => t + (s.konteyner || 0), 0);

/** Ilk kez bildirilenler (bildirim_tarihi bos) */
export const yeniSatirlar = (l: NavlunGirisSatiri[]) => l.filter((s) => !s.bildirim_tarihi);

export type HaftaGrubu = { anahtar: string; etiket: string; satirlar: NavlunGirisSatiri[] };

/** Yukleme haftasina gore gruplar (yil, hafta sirali; haftasiz en sonda). Grup ici ETD, musteri sirali. */
export function haftaGruplari(l: NavlunGirisSatiri[]): HaftaGrubu[] {
  const m = new Map<string, HaftaGrubu & { sira: number }>();
  for (const s of l) {
    const var_ = s.hafta !== null && s.hafta !== undefined;
    const anahtar = var_ ? `${s.yil ?? 0}-${String(s.hafta).padStart(2, "0")}` : "yok";
    if (!m.has(anahtar)) {
      const etiket = var_ ? ((s.hafta_baslik || "").replace(/\s+/g, " ").trim() || `${s.hafta}. HAFTA`) : "HAFTASI BELİRTİLMEMİŞ";
      m.set(anahtar, { anahtar, etiket, satirlar: [], sira: var_ ? (s.yil ?? 0) * 100 + (s.hafta as number) : 999999 });
    }
    (m.get(anahtar) as HaftaGrubu).satirlar.push(s);
  }
  return Array.from(m.values()).sort((a, b) => a.sira - b.sira).map(({ anahtar, etiket, satirlar }) => ({
    anahtar, etiket,
    satirlar: [...satirlar].sort((a, b) => (a.etd || "9999").localeCompare(b.etd || "9999") || (a.musteri || "").localeCompare(b.musteri || "", "tr")),
  }));
}

export function navlunGirisKonusu(l: NavlunGirisSatiri[], gun: string, test: boolean): string {
  return `${test ? "[TEST] " : ""}Navlun tutarları talebi · ${l.length} booking · ${kont(l)} konteyner · ${trTarih(gun)}`;
}

function tablo(l: NavlunGirisSatiri[]): string {
  const th = (m: string, sag = false) => `<th style="padding:8px 10px;font-size:11px;letter-spacing:1px;color:#64748B;text-align:${sag ? "right" : "left"};border-bottom:2px solid #E2E8F0;white-space:nowrap;">${m}</th>`;
  const td = (m: string, ek = "") => `<td style="padding:8px 10px;font-size:13px;color:#1E293B;border-bottom:1px solid #EEF2F7;vertical-align:top;${ek}">${m}</td>`;
  const gruplar = haftaGruplari(l).map((g) => {
    const baslik = `<tr><td colspan="6" style="padding:7px 10px;background:#F1F5F9;border-bottom:1px solid #E2E8F0;font-size:12px;font-weight:700;color:#1B2352;letter-spacing:0.5px;">${opKacis(g.etiket)}<span style="font-weight:400;color:#64748B;"> · ${g.satirlar.length} booking · ${kont(g.satirlar)} konteyner</span></td></tr>`;
    const satirlar = g.satirlar.map((s) => {
      const yeni = !s.bildirim_tarihi ? ` <span style="display:inline-block;margin-left:4px;padding:0 5px;border-radius:3px;background:#DCFCE7;color:#166534;font-size:10px;font-weight:700;">YENİ</span>` : "";
      return `<tr>${td(`<b>${opKacis(s.musteri || "—")}</b>${yeni}<br><span style="font-size:11px;color:#64748B;">${opKacis(s.dosya_no || "Dosya açılmadı")}</span>`)}${
        td(`<b>${s.konteyner ?? "—"}</b>`, "text-align:right;")}${td(opKacis(s.acente || "—"))}${td(trTarih(s.etd), "white-space:nowrap;")}${
        td(opKacis(s.varis_limani || "—"))}${td(`<span style="font-family:Consolas,monospace;font-size:12px;">${opKacis(s.booking_no)}</span>`)}</tr>`;
    }).join("");
    return baslik + satirlar;
  }).join("");
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 14px;border:1px solid #E2E8F0;border-radius:4px;border-collapse:separate;">
<tr>${th("MÜŞTERİ")}${th("KONT.", true)}${th("ACENTE")}${th("ETD")}${th("VARIŞ LİMANI")}${th("BOOKING")}</tr>${gruplar}</table>`;
}

export function navlunGirisMailHtml(l: NavlunGirisSatiri[], o: { site: string; test: boolean; canliAlicilar?: string[] }): string {
  return operasyonMailHtml({
    site: o.site,
    ustEtiket: OP_UNEX_AI_ETIKETI,
    baslik: "Navlun tutarları talebi",
    testMetni: o.test
      ? `TEST MAİLİ — yalnız test adresine gönderildi.${o.canliAlicilar && o.canliAlicilar.length ? ` Canlıda alıcı: ${o.canliAlicilar.join(", ")}` : ""}`
      : null,
    hitap: NAVLUN_GIRIS_HITAP,
    // 08.12.2026 kullanicinin onayladigi metin (paragraflar <br><br>)
    girisHtml: `Güncel yükleme planına göre bu hafta <b>${l.length} booking</b> (${kont(l)} konteyner) için navlun tutarları henüz girilmedi.`
      + `<br><br>Fatura talimatlarının zamanında hazırlanabilmesi için tutarları iletmenizi rica ederiz.`
      + `<br><br>Konteyner başına navlunu ve lokal masrafı "${NAVLUN_GIRIS_DUGMESI}" düğmesinden kaydedebilirsiniz.`,
    ekHtml: tablo(l),
    dugmeler: [{ metin: NAVLUN_GIRIS_DUGMESI, href: `${o.site}${NAVLUN_GIRIS_YOLU}`, birincil: true }],
    dugmeNotuHtml: "Sipariş Listesi › Yükleme Planı › Navlun Girişi Bekleyen Yüklemeler (oturum gerekir). Son navlun teklifleri ekranda listelenir.",
    altNotHtml: "İyi çalışmalar dileriz.<br>Bu mail güncel yükleme planı sisteme yüklendiğinde otomatik gönderilir; navlunu girilen booking listeden düşer.",
  });
}
