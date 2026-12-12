/**
 * ODEME HATIRLATMA LISTESI MAILI (12.12.2026) - hesap + HTML. SAF: veri yok, ag yok. Edge: odeme-hatirlatma-listesi.
 * Kullanici: "ETD/ETA raporu yuklendiginde hatirlatilacak musteriler mail olarak gonderilmeli. Ilk etapta test adresine;
 * ben onay verdikten sonra canliya alacagiz." + secim: "Ic liste maili" (ekibe tek mail; hatirlatmayi yine ekip yapar).
 * Liste kurali ETD/ETA sayfasiyla AYNI (_shared/siparis-odeme.ts odemeBekliyorDefterli): gemi kalkmis (ETD <= bugun),
 * konsimento "odeme alindi" (Telex / Seawaybill / Vesaik) degil ve tahsilat defterinde dosyanin tamami odenmemis.
 * Musteriye GITMEZ.
 */
import { odemeBekliyorDefterli, type DosyaOdemeDurumu } from "./siparis-odeme.ts";
import { RAPOR_LACIVERT, RAPOR_SEFTALI, RAPOR_URL, esc } from "./rapor-kabugu.ts";

export const ODEME_LISTE_BASLIGI = "Unex AI - Ödeme Hatırlatma Listesi";

export type OdemeRezervasyonu = {
  id: string; dosya_id: string | null; booking_no: string | null; konteyner_adedi: number | null;
  gemi_kalkis_tarihi: string | null; eta: string | null; konsimento_durumu: string | null; acente_ismi: string | null;
};
export type OdemeDosyasi = { id: string; dosya_no: string | null; alici_firma: string | null; varis_limani: string | null };
export type OdemeHatirlatmasi = { rezervasyon_id: string | null; gonderim_zamani: string };

export type OdemeListeSatiri = {
  rezervasyon_id: string; dosya_no: string | null; firma: string; booking: string | null; kont: number; liman: string | null;
  acente: string | null; etd: string; eta: string | null; vardi: boolean; konsimento: string | null;
  kalan: { para: string; tutar: number }[]; hatirlatma: number; sonHatirlatma: string | null;
};

const gun = (iso: string | null | undefined) => (iso ? iso.slice(0, 10) : null);

/** ETD/ETA sayfasindaki "odeme bekleyen" kurali; varmis olanlar (ETA <= bugun) ustte, en eski ETA once. */
export function odemeListesi(rez: OdemeRezervasyonu[], dosyalar: OdemeDosyasi[], hatirlatmalar: OdemeHatirlatmasi[],
  defter: Record<string, DosyaOdemeDurumu>, bugun: string): OdemeListeSatiri[] {
  const dosya = new Map(dosyalar.map((d) => [d.id, d]));
  const hat = new Map<string, { n: number; son: string }>();
  for (const h of hatirlatmalar) {
    if (!h.rezervasyon_id) continue;
    const x = hat.get(h.rezervasyon_id) || { n: 0, son: "" };
    x.n++; if (h.gonderim_zamani > x.son) x.son = h.gonderim_zamani;
    hat.set(h.rezervasyon_id, x);
  }
  const out: OdemeListeSatiri[] = [];
  for (const r of rez) {
    const d = r.dosya_id ? dosya.get(r.dosya_id) : undefined;
    const etd = gun(r.gemi_kalkis_tarihi);
    if (!etd) continue;
    const df = d?.dosya_no ? defter[d.dosya_no] : undefined;
    if (!odemeBekliyorDefterli({ etd, konsimento_durumu: r.konsimento_durumu }, df, bugun)) continue;
    const eta = gun(r.eta);
    const h = hat.get(r.id);
    out.push({
      rezervasyon_id: r.id, dosya_no: d?.dosya_no ?? null, firma: (d?.alici_firma || "-").trim(), booking: r.booking_no, kont: r.konteyner_adedi || 0,
      liman: d?.varis_limani ?? null, acente: r.acente_ismi, etd, eta, vardi: !!eta && eta <= bugun, konsimento: r.konsimento_durumu,
      kalan: df?.kalan || [], hatirlatma: h?.n || 0, sonHatirlatma: h?.son || null,
    });
  }
  return out.sort((a, b) => Number(b.vardi) - Number(a.vardi) || (a.eta || "9999").localeCompare(b.eta || "9999")
    || a.firma.localeCompare(b.firma, "tr") || (a.booking || "").localeCompare(b.booking || ""));
}

const trTarih = (iso: string) => `${iso.slice(8, 10)}.${iso.slice(5, 7)}.${iso.slice(0, 4)}`;
const kisa = (iso: string | null) => (iso ? `${iso.slice(8, 10)}.${iso.slice(5, 7)}` : "-");
const para = (k: { para: string; tutar: number }) => `${k.tutar.toLocaleString("tr-TR", { maximumFractionDigits: 0 })} ${k.para === "USD" ? "$" : k.para === "EUR" ? "€" : k.para}`;
const KONSIMENTO_ADI: Record<string, string> = { x: "X", alindi: "Alındı", kargo: "Kargo", kuehne: "Kuehne", acente: "Acente" };

export function odemeListeOzeti(l: OdemeListeSatiri[]) {
  return { sevkiyat: l.length, musteri: new Set(l.map((x) => x.firma.toLocaleUpperCase("tr-TR"))).size, vardi: l.filter((x) => x.vardi).length, hic: l.filter((x) => !x.hatirlatma).length };
}

export function odemeListeKonusu(l: OdemeListeSatiri[], bugun: string, test = false): string {
  const o = odemeListeOzeti(l);
  return `${test ? "[TEST] " : ""}${ODEME_LISTE_BASLIGI} · ${trTarih(bugun)} · ${o.sevkiyat ? `${o.sevkiyat} sevkiyat · ${o.musteri} müşteri` : "ödeme bekleyen yok"}`;
}

/** Ic liste maili: Unex AI basligi + kisa metin + ozet + tablo + ETD/ETA sayfasi dugmesi (siparis raporu sablonuyla ayni dil). */
export function odemeListeHtml(l: OdemeListeSatiri[], bugun: string, s: { test?: boolean; canliAlicilar?: string[]; dosyaAdi?: string | null } = {}): string {
  const o = odemeListeOzeti(l);
  const th = (ad: string, sag = false, gen = "") => `<th style="background:${RAPOR_LACIVERT};color:#fff;font-size:10px;text-transform:uppercase;letter-spacing:.4px;padding:6px 8px;text-align:${sag ? "right" : "left"};white-space:nowrap${gen ? `;width:${gen}` : ""}">${ad}</th>`;
  const td = (h: string, sag = false, ek = "") => `<td style="padding:6px 8px;border-bottom:1px solid #EEF2F7;font-size:12.5px;line-height:1.35;color:#1E293B;vertical-align:top;${sag ? "text-align:right;white-space:nowrap;" : ""}${ek}">${h}</td>`;
  const gri = (h: string) => `<span style="color:#64748B">${h}</span>`;
  const satirlar = l.map((x, i) => `<tr style="${i % 2 ? "background:#F8FAFC" : ""}">${[
    td(`<b>${esc(x.firma)}</b>${x.liman ? `<br>${gri(esc(x.liman))}` : ""}`),
    td(`${esc(x.booking || "-")}${x.dosya_no ? `<br>${gri(esc(x.dosya_no))}` : ""}`),
    td(String(x.kont), true),
    td(`${kisa(x.eta)}${x.vardi ? `<br><span style="color:#B91C1C;font-weight:bold">vardı</span>` : x.eta ? "" : `<br>${gri("ETA yok")}`}`, true),
    td(esc(x.konsimento ? KONSIMENTO_ADI[x.konsimento] || x.konsimento : "-")),
    td(x.kalan.length ? x.kalan.map(para).join("<br>") : gri("-"), true),
    td(x.hatirlatma ? `${kisa(gun(x.sonHatirlatma))}<br>${gri(`${x.hatirlatma}. hatırlatma`)}` : `<span style="color:#B45309;font-weight:bold">hiç yok</span>`, true),
  ].join("")}</tr>`).join("");
  const tablo = l.length
    ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse"><tr>${th("Müşteri / liman")}${th("Booking / dosya")}${th("Kont.", true)}${th("ETA", true)}${th("Konşimento")}${th("Kalan", true)}${th("Son hatırlatma", true)}</tr>${satirlar}</table>`
    : `<div style="font-size:13px;color:#64748B;padding:4px 0">Ödemesi beklenen sevkiyat yok.</div>`;
  const kutu = (deger: string, etiket: string, renk = RAPOR_LACIVERT) => `<td style="width:25%;padding:8px 10px;border:1px solid #E2E8F0;border-radius:6px"><div style="font-size:20px;font-weight:bold;color:${renk}">${deger}</div><div style="font-size:11px;color:#64748B">${etiket}</div></td>`;
  const testSeridi = s.test ? `<div style="margin-bottom:12px;padding:8px 12px;border:1px solid #FCD34D;background:#FEF3C7;border-radius:6px;font-size:12px;color:#92400E">TEST MAİLİ · Canlıda alıcılar: ${esc((s.canliAlicilar || []).join(", ") || "Ayarlar > Rapor Alıcıları'nda belirlenecek")}</div>` : "";
  return `<!DOCTYPE html><html lang="tr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${esc(ODEME_LISTE_BASLIGI)}</title></head>
<body style="margin:0;padding:0;background:#F1F5F9;font-family:Arial,Helvetica,sans-serif">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F1F5F9;padding:16px 0"><tr><td align="center">
<table role="presentation" width="720" cellpadding="0" cellspacing="0" style="max-width:720px;width:100%;background:#fff;border-radius:8px;padding:22px 24px">
<tr><td>
  ${testSeridi}
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-bottom:3px solid ${RAPOR_LACIVERT};padding-bottom:10px"><tr>
    <td style="width:60px;vertical-align:middle"><img src="${RAPOR_URL}/images/logo-mail.png" width="48" height="40" alt="Unex" style="display:block;width:48px;height:40px;border:0"></td>
    <td style="vertical-align:middle"><div style="font-size:20px;font-weight:bold;color:${RAPOR_LACIVERT}">${esc(ODEME_LISTE_BASLIGI)}</div></td>
    <td style="text-align:right;vertical-align:middle;font-size:13px;font-weight:bold;color:${RAPOR_LACIVERT};white-space:nowrap">${trTarih(bugun)}</td>
  </tr></table>
  <div style="margin-top:18px;font-size:14px;line-height:1.6;color:#1E293B">Merhaba İhracat Ekibi,<br>ETD/ETA raporu yüklendi${s.dosyaAdi ? ` (${esc(s.dosyaAdi)})` : ""}. Ödemesi beklenen sevkiyatlar aşağıdadır; hatırlatmaları ETD/ETA sayfasından gönderebilirsiniz.</div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="6" style="margin-top:12px;border-top:3px solid ${RAPOR_SEFTALI}"><tr>
    ${kutu(String(o.sevkiyat), "ödeme bekleyen sevkiyat")}${kutu(String(o.musteri), "müşteri")}${kutu(String(o.vardi), "yükü varmış", o.vardi ? "#B91C1C" : RAPOR_LACIVERT)}${kutu(String(o.hic), "hiç hatırlatılmamış", o.hic ? "#B45309" : RAPOR_LACIVERT)}
  </tr></table>
  <div style="margin-top:16px">${tablo}</div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:18px;border-top:1px solid #EEF2F7"><tr>
    <td style="padding-top:14px;font-size:11px;color:#64748B;line-height:1.5">Ödeme bekleyen = gemisi kalkmış, konşimentosu Telex / Seawaybill / Vesaik olmayan ve tahsilat defterinde tamamı ödenmemiş sevkiyat (ETD/ETA sayfasıyla aynı kural). Müşteriye gitmez.</td>
    <td style="padding-top:14px;padding-left:12px;text-align:right;white-space:nowrap"><a href="${RAPOR_URL}/etd-eta" style="display:inline-block;background:#047857;color:#fff;text-decoration:none;font-size:13px;font-weight:bold;padding:12px 18px;border-radius:6px">ETD/ETA sayfasını aç</a></td>
  </tr></table>
</td></tr></table>
</td></tr></table></body></html>`;
}
