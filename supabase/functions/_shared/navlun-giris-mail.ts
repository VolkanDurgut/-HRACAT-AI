// ============================================================================
// NAVLUN GIRISI BILDIRIMI - mail sablonu (08.12.2026) - SAF (Deno/Next bagimliligi yok)
// ============================================================================
// Kullanici: "Yukleme plani eklendiginde rezervasyonlar otomatik girilsin. Daha sonrasinda ilgili acentelerin navlun tutarlarinin
// girilebilmesi icin operation@unex.com.tr adresine mail gonderilsin. Ve yukleme planinda olan acente ve varis limanlari musteri
// ismi ve konteyner adeti bilgisi ile beraber gozuksun ... Lokaller otomatik olarak 400 gelsin."
// Kalip: ortak operasyon maili (UNEX AI bandi). Liste plan_navlun_bekleyenler ile AYNI (ekrandaki panel); dugme panele gider.
// Fiyat bilgisi YOK (navlun girilecek; teklifler ekranda).
// Test: tests/navlun-giris-mail.test.ts
// ============================================================================

import { OP_UNEX_AI_ETIKETI, opKacis, operasyonMailHtml } from "./operasyon-mail.ts";

export const NAVLUN_GIRIS_YOLU = "/siparisler?sekme=plan#navlun-bekleyen";
export const NAVLUN_LOKAL_VARSAYILAN = 400;

export type NavlunGirisSatiri = {
  plan_id: string; booking_no: string; musteri: string | null; varis_limani: string | null; acente: string | null;
  konteyner: number | null; etd: string | null; dosya_no: string | null; bildirim_tarihi: string | null;
};

const trTarih = (iso: string | null | undefined) => (iso ? `${iso.slice(8, 10)}.${iso.slice(5, 7)}.${iso.slice(0, 4)}` : "—");

/** Ilk kez bildirilenler (bildirim_tarihi bos) */
export const yeniSatirlar = (l: NavlunGirisSatiri[]) => l.filter((s) => !s.bildirim_tarihi);

export function navlunGirisKonusu(l: NavlunGirisSatiri[], gun: string, test: boolean): string {
  const k = l.reduce((t, s) => t + (s.konteyner || 0), 0);
  return `${test ? "[TEST] " : ""}Navlun girişi bekleniyor · ${l.length} booking · ${k} konteyner · ${trTarih(gun)}`;
}

function tablo(l: NavlunGirisSatiri[]): string {
  const th = (m: string, sag = false) => `<th style="padding:8px 10px;font-size:11px;letter-spacing:1px;color:#64748B;text-align:${sag ? "right" : "left"};border-bottom:2px solid #E2E8F0;white-space:nowrap;">${m}</th>`;
  const td = (m: string, ek = "") => `<td style="padding:8px 10px;font-size:13px;color:#1E293B;border-bottom:1px solid #EEF2F7;vertical-align:top;${ek}">${m}</td>`;
  const satirlar = l.map((s) => {
    const yeni = !s.bildirim_tarihi ? ` <span style="display:inline-block;margin-left:4px;padding:0 5px;border-radius:3px;background:#DCFCE7;color:#166534;font-size:10px;font-weight:700;">YENİ</span>` : "";
    return `<tr>${td(`<b>${opKacis(s.musteri || "—")}</b>${yeni}<br><span style="font-size:11px;color:#64748B;">${opKacis(s.dosya_no || "Dosya açılmadı")}</span>`)}${
      td(opKacis(s.varis_limani || "—"))}${td(opKacis(s.acente || "—"))}${
      td(`<b>${s.konteyner ?? "—"}</b>`, "text-align:right;")}${td(trTarih(s.etd), "white-space:nowrap;")}${
      td(`<span style="font-family:Consolas,monospace;font-size:12px;">${opKacis(s.booking_no)}</span>`)}</tr>`;
  }).join("");
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 14px;border:1px solid #E2E8F0;border-radius:4px;border-collapse:separate;">
<tr>${th("MÜŞTERİ")}${th("VARIŞ LİMANI")}${th("ACENTE")}${th("KONT.", true)}${th("ETD")}${th("BOOKING")}</tr>${satirlar}</table>`;
}

export function navlunGirisMailHtml(l: NavlunGirisSatiri[], o: { site: string; test: boolean; canliAlicilar?: string[] }): string {
  const yeni = yeniSatirlar(l).length;
  const k = l.reduce((t, s) => t + (s.konteyner || 0), 0);
  return operasyonMailHtml({
    site: o.site,
    ustEtiket: OP_UNEX_AI_ETIKETI,
    baslik: "Navlun girişi bekleniyor",
    testMetni: o.test
      ? `TEST MAİLİ — yalnız test adresine gönderildi.${o.canliAlicilar && o.canliAlicilar.length ? ` Canlıda alıcı: ${o.canliAlicilar.join(", ")}` : ""}`
      : null,
    hitap: "Merhaba,",
    girisHtml: `Yükleme planı güncellendi. Aşağıdaki <b>${l.length} booking</b> (${k} konteyner) için güncel navlun tutarlarının girilmesi bekleniyor`
      + `${yeni && yeni < l.length ? ` (<b>${yeni}</b> yeni)` : ""}. Navlun konteyner başına girilir; lokal masraf <b>${NAVLUN_LOKAL_VARSAYILAN}</b> olarak gelir, gerekirse değiştirilebilir.`,
    ekHtml: tablo(l),
    dugmeler: [{ metin: "Navlunları Gir", href: `${o.site}${NAVLUN_GIRIS_YOLU}`, birincil: true }],
    dugmeNotuHtml: "Sipariş Listesi › Yükleme Planı › Navlun Girişi Bekleyen Yüklemeler (oturum gerekir). Son navlun teklifleri ekranda listelenir.",
    altNotHtml: "Bu mail yükleme planı sisteme aktarıldığında otomatik gönderilir. Navlunu girilen booking listeden düşer.",
  });
}
