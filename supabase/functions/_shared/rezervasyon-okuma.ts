/**
 * REZERVASYON (BOOKING ONAYI) OKUMA - saf kurallar (02.12.2026). Web (pencere) ve edge (rezervasyon-oku) ORTAK.
 * Kullanici: "Bu kisimlari hizli doldurmak icin ... ekran goruntusu veya mail metni eklenirse dogru bir sekilde
 * eslestirme saglayabilir miyiz?"
 *
 * Okuyucu (yapay zeka) acentenin booking onayindan (mail metni, ekran goruntusu, PDF) alanlari cikarir; bu modul cevabi
 * DOGRULAR ve bicimler: tarih YYYY-MM-DD, cut-off "YYYY-MM-DDTHH:MM" (yerel saat), metin buyuk harf / kirpilmis, adet
 * 1-1000. Gecersiz alan bos birakilir (tahmin yazilmaz). Sonuc yalniz FORMA ONERIDIR; kullanici kontrol edip kaydeder.
 */

export type RezervasyonOkumaHam = Record<string, unknown>;

export type RezervasyonOkuma = {
  booking_no: string | null;
  gemi: string | null;
  sefer: string | null;
  acente: string | null;
  yukleme_limani: string | null;
  varis_limani: string | null;
  konteyner_adedi: number | null;
  ekipman_tipi: string | null;
  etd: string | null;
  ardiyesiz_giris: string | null;
  bos_ekipman_tarihi: string | null;
  ekipman_alim_yeri: string | null;
  talimat_cutoff: string | null;
  beyan_cutoff: string | null;
  free_time_gun: number | null;
  transit_gun: number | null;
};

export const REZERVASYON_OKUMA_TALIMATI = `Sen bir Türk un ihracatçısının operasyon asistanısın. Ekteki içerik bir armatör / acente BOOKING ONAYIDIR
(booking confirmation, mail metni, ekran görüntüsü ya da PDF). Yalnızca belgede AÇIKÇA yazan bilgileri çıkar; yazmayan alanı null bırak, TAHMİN ETME.

Yalnız şu JSON'u döndür (başka metin yok):
{
  "booking_no": "booking / booking number / booking ref / reservation no (örn. ABC1234567, 123456789012)",
  "gemi": "gemi adı (vessel / mother vessel; feeder değil ana gemi), sefer numarası HARİÇ",
  "sefer": "sefer / voyage no (örn. 078E, 650W)",
  "acente": "armatör ya da acente adı (carrier / shipping line, örn. CMA CGM, MAERSK, MSC, COSCO, EVERGREEN, HAPAG-LLOYD, OOCL, ZIM)",
  "yukleme_limani": "yükleme limanı / port of loading / POL (Türkiye'de terminal adı varsa terminal, örn. KUMPORT, MARPORT, AMBARLI)",
  "varis_limani": "varış / boşaltma limanı (port of discharge, POD ya da final destination)",
  "konteyner_adedi": "konteyner adedi (sayı, örn. 2 x 20DC -> 2)",
  "ekipman_tipi": "konteyner tipi (20DC, 40DC, 40HC)",
  "etd": "gemi kalkış tarihi (ETD / sailing date / departure) YYYY-MM-DD",
  "ardiyesiz_giris": "ardiyesiz giriş: dolu konteynerin terminale girebileceği ilk gün (free gate-in / CY open / receiving date / earliest return) YYYY-MM-DD",
  "bos_ekipman_tarihi": "boş konteyner alım tarihi (empty pick-up date / empty release) YYYY-MM-DD",
  "ekipman_alim_yeri": "boş konteyner alım yeri / depo (empty pick-up depot)",
  "talimat_cutoff": "talimat (SI / shipping instruction / documentation) cut-off: tarih ve saat YYYY-MM-DDTHH:MM",
  "beyan_cutoff": "beyanname / gümrük (customs, CY, port, VGM değil) cut-off: tarih ve saat YYYY-MM-DDTHH:MM",
  "free_time_gun": "free time (gün, sayı)",
  "transit_gun": "transit süre (gün, sayı)"
}

Kurallar:
- Tarihler belgede gün.ay.yıl ya da "12-Dec-2026" gibi yazılabilir; YYYY-MM-DD'ye çevir. Yıl yazmıyorsa ve ay geçmiş değilse içinde bulunduğumuz yılı kullan.
- Saat yazmıyorsa cut-off'u yalnız tarih olarak yaz (YYYY-MM-DD). Saati yerel (Türkiye) saatiyle aynen yaz, saat dilimi ekleme.
- Birden çok booking varsa ilkini yaz. Belgedeki fiyatları alma.`;

const temiz = (v: unknown, en = 80): string | null => {
  if (v === null || v === undefined) return null;
  const s = String(v).replace(/\s+/g, " ").trim();
  if (!s || /^(null|none|n\/a|-|yok|bilinmiyor|unknown)$/i.test(s)) return null;
  return s.slice(0, en);
};

const AYLAR: Record<string, number> = {
  JAN: 1, FEB: 2, MAR: 3, APR: 4, MAY: 5, JUN: 6, JUL: 7, AUG: 8, SEP: 9, OCT: 10, NOV: 11, DEC: 12,
  OCA: 1, SUB: 2, NIS: 4, HAZ: 6, TEM: 7, AGU: 8, EYL: 9, EKI: 10, KAS: 11, ARA: 12,
};

const iki = (n: number) => String(n).padStart(2, "0");
function gecerliGun(y: number, m: number, d: number): string | null {
  if (!(y >= 2020 && y <= 2100 && m >= 1 && m <= 12 && d >= 1 && d <= 31)) return null;
  const t = new Date(Date.UTC(y, m - 1, d));
  if (t.getUTCMonth() !== m - 1) return null;
  return `${y}-${iki(m)}-${iki(d)}`;
}

/** "2026-12-08" | "08.12.2026" | "08/12/2026" | "8-Dec-2026" | "08 DEC 2026" (+ istege bagli saat) -> { gun, saat } */
export function tarihSaatCoz(v: unknown): { gun: string | null; saat: string | null } {
  const s = temiz(v, 40);
  if (!s) return { gun: null, saat: null };
  const u = s.toUpperCase().replace(/Ş/g, "S").replace(/Ğ/g, "G").replace(/İ/g, "I").replace(/Ü/g, "U").replace(/Ö/g, "O").replace(/Ç/g, "C");
  let gun: string | null = null;
  let m: RegExpMatchArray | null;
  if ((m = u.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/))) gun = gecerliGun(+m[1], +m[2], +m[3]);
  else if ((m = u.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})/))) gun = gecerliGun(+m[3], +m[2], +m[1]);
  else if ((m = u.match(/^(\d{1,2})[\s.-]*([A-Z]{3})[A-Z]*[\s.,-]*(\d{4})/)) && AYLAR[m[2]]) gun = gecerliGun(+m[3], AYLAR[m[2]], +m[1]);
  const sm = u.match(/(?:T|\s)(\d{1,2})[:.](\d{2})(?![\d])/);
  const saat = sm && +sm[1] <= 23 && +sm[2] <= 59 ? `${iki(+sm[1])}:${sm[2]}` : null;
  return { gun, saat: gun ? saat : null };
}

const tarihAl = (v: unknown) => tarihSaatCoz(v).gun;
const cutoffAl = (v: unknown): string | null => {
  const { gun, saat } = tarihSaatCoz(v);
  return gun ? (saat ? `${gun}T${saat}` : gun) : null;
};
const sayiAl = (v: unknown, en: number, ek: number): number | null => {
  const s = temiz(v, 20);
  const m = s ? s.match(/\d{1,4}/) : null;
  if (!m) return null;
  const n = Number(m[0]);
  return n >= en && n <= ek ? n : null;
};

/** Okuyucu cevabini dogrular / bicimler. Gecersiz alan null. */
export function rezervasyonOkumaSonucu(ham: RezervasyonOkumaHam | null | undefined): RezervasyonOkuma {
  const h = ham && typeof ham === "object" ? ham : {};
  const bk = temiz(h.booking_no, 60);
  const booking = bk ? bk.toUpperCase().replace(/^(BOOKING|BKG)\s*(NO|NUMBER|REF)?[:.\s]*/i, "").trim() : null;
  const tip = temiz(h.ekipman_tipi, 10)?.toUpperCase().replace(/[^0-9A-Z]/g, "") || null;
  const ekipman = tip && /^(20|40|45)(DC|DV|GP|HC|HQ|RF|OT)?$/.test(tip) ? tip.replace(/DV|GP/, "DC").replace("HQ", "HC") : null;
  return {
    booking_no: booking && /[A-Z0-9]{3,}/.test(booking) && booking.length <= 60 ? booking : null,
    gemi: temiz(h.gemi)?.toUpperCase() ?? null,
    sefer: temiz(h.sefer, 30)?.toUpperCase() ?? null,
    acente: temiz(h.acente)?.toUpperCase() ?? null,
    yukleme_limani: temiz(h.yukleme_limani)?.toUpperCase() ?? null,
    varis_limani: temiz(h.varis_limani),
    konteyner_adedi: sayiAl(h.konteyner_adedi, 1, 1000),
    ekipman_tipi: ekipman,
    etd: tarihAl(h.etd),
    ardiyesiz_giris: tarihAl(h.ardiyesiz_giris),
    bos_ekipman_tarihi: tarihAl(h.bos_ekipman_tarihi),
    ekipman_alim_yeri: temiz(h.ekipman_alim_yeri)?.toUpperCase() ?? null,
    talimat_cutoff: cutoffAl(h.talimat_cutoff),
    beyan_cutoff: cutoffAl(h.beyan_cutoff),
    free_time_gun: sayiAl(h.free_time_gun, 0, 90),
    transit_gun: sayiAl(h.transit_gun, 0, 120),
  };
}

/** Okunan alan sayisi (bos cevap = okunamadi) */
export const okunanAlanSayisi = (o: RezervasyonOkuma) => Object.values(o).filter((v) => v !== null).length;
