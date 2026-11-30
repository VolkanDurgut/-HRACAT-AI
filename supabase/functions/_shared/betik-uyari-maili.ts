import { etiketliKonu } from "./unex-ai.ts";
import { BETIKLER, nabizDurumu, type BetikAdi, type Nabiz } from "./betik-nabiz.ts";

/**
 * Arsiv betigi uyari maili (30.11.2026, edge arsiv-betik "kontrol"). B2B kurumsal sablon (lacivert / beyaz, tablo
 * duzeni, Outlook uyumlu). Ic bilgi: betik adi, saat, hata metni. Musteri verisi yok.
 * SAF: Node testinde calisir (tests/betik-nabiz.test.ts).
 */
const SITE = "https://ihracatasistanim.com";
const kacis = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
const trSaat = (iso: string | null) => iso
  ? new Date(iso).toLocaleString("tr-TR", { timeZone: "Europe/Istanbul", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" })
  : "-";

export function uyariMaili(satirlar: Nabiz[], simdi: number, test: boolean): { konu: string; html: string } {
  const adlar = satirlar.map((n) => BETIKLER[n.betik as BetikAdi]?.ad || n.betik);
  const konu = etiketliKonu("Önemli", `${test ? "[TEST] " : ""}Arşiv betiği çalışmıyor: ${adlar.join(", ")}`);
  const kartlar = satirlar.map((n) => {
    const t = BETIKLER[n.betik as BetikAdi];
    const d = nabizDurumu(n, simdi);
    return `<tr><td style="padding:12px 14px;border-bottom:1px solid #E6E8EC;">
      <p style="margin:0;font-size:14px;font-weight:bold;color:#161B2E;">${kacis(t?.ad || n.betik)} <span style="color:#B42318;font-weight:bold;">· ${kacis(d.baslik)}</span></p>
      <p style="margin:4px 0 0;font-size:12px;color:#5B6275;">Son çalışma: ${kacis(trSaat(n.son_calisma))} · Son başarılı: ${kacis(trSaat(n.son_basari))}${n.son_hata ? ` · Hata: ${kacis(n.son_hata.slice(0, 200))}` : ""}</p>
      <p style="margin:4px 0 0;font-size:12px;color:#161B2E;">${kacis(t?.etki || "")}</p></td></tr>`;
  }).join("");
  const html = `<!DOCTYPE html><html lang="tr"><body style="margin:0;padding:0;background:#F4F5F7;font-family:Arial,Helvetica,sans-serif;color:#161B2E;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F4F5F7;"><tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="640" cellpadding="0" cellspacing="0" style="max-width:640px;width:100%;background:#FFFFFF;border:1px solid #D5D9E0;border-radius:8px;">
<tr><td style="padding:18px 20px;border-bottom:3px solid #B42318;">
  <p style="margin:0;font-size:11px;letter-spacing:.12em;color:#5B6275;font-weight:bold;">UNEX-AI · SİSTEM UYARISI</p>
  <p style="margin:6px 0 0;font-size:18px;font-weight:bold;color:#1B2352;">Arşiv betiği çalışmıyor</p>
  <p style="margin:6px 0 0;font-size:13px;color:#5B6275;">Arşiv Gmail hesabındaki (unex.execution.arsiv) Apps Script betiği en az 3 saattir çalışmıyor ya da hata veriyor (süreler aşağıda). Mailler arşivde duruyor; betik yeniden çalışınca kaldığı yerden okunur.</p>
</td></tr>
<tr><td><table role="presentation" width="100%" cellpadding="0" cellspacing="0">${kartlar}</table></td></tr>
<tr><td style="padding:14px 20px;">
  <p style="margin:0 0 6px;font-size:12px;font-weight:bold;color:#1B2352;">NE YAPILMALI</p>
  <ol style="margin:0;padding-left:18px;font-size:12px;color:#161B2E;line-height:1.6;">
    <li>script.google.com'u arşiv hesabıyla açın, "Pazar Gelen Cevap" projesine girin.</li>
    <li>Yürütmeler ekranında başarısız satırın hata mesajına bakın; Tetikleyiciler ekranında satırların durumunu kontrol edin.</li>
    <li>Hata "kota" ise ertesi gün kendiliğinden düzelir; tetikleyici kapandıysa düzenleyicide <b>kur</b>, <b>navlunKur</b> ve <b>etiketKur</b>'u çalıştırın.</li>
  </ol>
  <p style="margin:12px 0 0;"><a href="${SITE}/navlun" style="display:inline-block;background:#1B2352;color:#FFFFFF;text-decoration:none;font-size:12px;font-weight:bold;padding:8px 14px;border-radius:6px;">Navlun Bildirimi sayfasını aç</a></p>
</td></tr>
<tr><td style="padding:10px 20px;border-top:1px solid #E6E8EC;font-size:11px;color:#8A90A0;">Bu uyarı aynı olay için bir kez gönderilir; sorun sürerse 24 saatte bir hatırlatılır. Gönderen: UNEX-AI.</td></tr>
</table></td></tr></table></body></html>`;
  return { konu, html };
}

