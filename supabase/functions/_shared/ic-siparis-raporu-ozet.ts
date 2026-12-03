/**
 * Ic Piyasa SIPARIS RAPORU - OZET PDF (03.12.2026). Kullanici: "Ic piyasa siparis raporu exceli ekteki Maersk ozet raporu
 * gibi Claude Design seklinde PDF olarak da iletilmeli. Yani hem Excel hem PDF."
 * Tasarim "UNEX - MAERSK 2026 OZET RAPOR" ile ayni dil: acik gri-mavi zemin, beyaz yuvarlak kartlar, ilk KPI kartı lacivert
 * dolu, ince yatay cubuklar (deger saga yasli: kalin sayi + gri yuzde), 2. sayfada siparis kartlari (bolum etiketi solda).
 *  - Sayfa 1 (1080 x 675 pt): baslik + 4 KPI + urun dagilimi / musteri bazinda bekleyen + acik siparislerde sevk ilerlemesi
 *    / alista teslim alinacak.
 *  - Sayfa 2 (1080 x icerige gore): satis ve alis siparis kartlari (acik + son 7 gunde tamamlanan, yesil).
 * SAF: hesap + cizim. jsPDF sinifi DISARIDAN verilir (uygulama npm "jspdf", edge "npm:jspdf@4.2.1"); fontlar (Inter, OFL)
 * ve logo bu klasorden. Veri ekran / Excel ile AYNI satirlar (ic-siparis-raporu.ts) -> rakamlar birebir.
 */
import { INTER_BOLD_BASE64, INTER_REGULAR_BASE64, INTER_SEMIBOLD_BASE64 } from "./inter-tr-base64.ts";
import { UNEX_LOGO_VGM_BASE64, UNEX_LOGO_VGM_BOY, UNEX_LOGO_VGM_EN } from "./unex-logo-vgm-base64.ts";
import { PARA_SEMBOL, type RaporAlisSatiri, type RaporSatisSatiri } from "./ic-siparis-raporu.ts";

// ---------------------------------------------------------------------------
// Hesap
// ---------------------------------------------------------------------------
export type OzetDilim = { ad: string; kg: number; oran: number };
export type OzetIlerleme = { no: string; cari: string; hedef: string; oran: number | null; deger: string };
export type OzetVeri = {
  gun: string; // YYYY-MM-DD
  satisAcik: RaporSatisSatiri[];
  satisTamam: RaporSatisSatiri[];
  alisAcik: RaporAlisSatiri[];
  alisTamam: RaporAlisSatiri[];
  /** Acik satis: siparis / sevk / bekleyen (kg; arac hedefli siparisin siparis kg'i yok) */
  satisSiparisKg: number;
  satisSevkKg: number;
  /** Ilerleme orani: yalniz KG hedefli acik siparislerde sevk / siparis (arac hedefli paya da paydaya da girmez) */
  satisIlerleme: number | null;
  satisBekleyenKg: number;
  alisBekleyenKg: number;
  alisAlinanKg: number;
  /** Acik satis siparis miktari urun bazinda (en buyuk 3 + Diger) */
  urunler: OzetDilim[];
  /** Acik satista bekleyen musteri bazinda (en buyuk 5 + Diger) */
  musteriler: OzetDilim[];
  /** Acik alista teslim alinacak tedarikci bazinda */
  tedarikciler: OzetDilim[];
  ilerleme: OzetIlerleme[];
  tamamlananGun: number;
};

export const tonSayi = (kg: number, hane = 1) => (kg / 1000).toLocaleString("tr-TR", { minimumFractionDigits: 0, maximumFractionDigits: hane });
export const yuzde = (o: number) => `%${(o * 100).toLocaleString("tr-TR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}`;
const gunYazi = (iso: string | null | undefined) => {
  const m = (iso || "").match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${m[3]}.${m[2]}.${m[1]}` : "";
};

/** En buyuk `n` + kalanlar "Diğer (k)"; oranlar toplama gore */
/** Urun adi tek yazim: "KEPEK" / "Kepek" / "kepek" -> "Kepek" (Turkce buyuk-kucuk harf) */
export function urunGorunur(u: string): string {
  return u.trim().replace(/\s+/g, " ").toLocaleLowerCase("tr-TR").replace(/(^|[\s(./-])(\S)/g, (_, a: string, b: string) => a + b.toLocaleUpperCase("tr-TR"));
}

export function dilimle(harita: Map<string, number>, n: number): OzetDilim[] {
  const l = Array.from(harita.entries()).filter(([, kg]) => kg > 0).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "tr"));
  const toplam = l.reduce((t, [, kg]) => t + kg, 0);
  if (!toplam) return [];
  const ust = l.slice(0, n).map(([ad, kg]) => ({ ad, kg, oran: kg / toplam }));
  const kalan = l.slice(n);
  if (kalan.length) {
    const kg = kalan.reduce((t, [, x]) => t + x, 0);
    ust.push({ ad: `Diğer (${kalan.length})`, kg, oran: kg / toplam });
  }
  return ust;
}

export function ozetHesapla(gun: string, satis: RaporSatisSatiri[], alis: RaporAlisSatiri[], tamamlananGun = 7): OzetVeri {
  const satisAcik = satis.filter((s) => !s.tamamlandi);
  const satisTamam = satis.filter((s) => s.tamamlandi);
  const alisAcik = alis.filter((a) => !a.tamamlandi);
  const alisTamam = alis.filter((a) => a.tamamlandi);
  const topla = <T>(l: T[], f: (x: T) => number) => l.reduce((t, x) => t + (f(x) || 0), 0);
  const urun = new Map<string, number>();
  const musteri = new Map<string, number>();
  for (const s of satisAcik) {
    const u = urunGorunur(s.urun);
    urun.set(u, (urun.get(u) || 0) + (s.siparisKg ?? s.sevkKg));
    musteri.set(s.cari, (musteri.get(s.cari) || 0) + (s.bekleyenKg ?? 0));
  }
  const tedarikci = new Map<string, number>();
  for (const a of alisAcik) tedarikci.set(a.cari, (tedarikci.get(a.cari) || 0) + a.bekleyenKg);
  const ilerleme: OzetIlerleme[] = satisAcik
    .map((s) => ({
      no: s.kayitNo,
      cari: s.cari,
      hedef: s.siparisKg !== null ? `${tonSayi(s.siparisKg)} t` : s.siparisArac ? `${s.siparisArac} araç` : "",
      oran: s.siparisKg ? Math.min(1, s.sevkKg / s.siparisKg) : s.siparisArac ? Math.min(1, s.sevkArac / s.siparisArac) : null,
      deger: s.siparisKg !== null ? `${tonSayi(s.sevkKg)} / ${tonSayi(s.siparisKg)} t` : `${s.sevkArac} / ${s.siparisArac || "?"} araç`,
    }))
    .sort((a, b) => (b.oran ?? -1) - (a.oran ?? -1) || a.no.localeCompare(b.no));
  return {
    gun,
    satisAcik, satisTamam, alisAcik, alisTamam,
    satisSiparisKg: topla(satisAcik, (s) => s.siparisKg ?? 0),
    satisSevkKg: topla(satisAcik, (s) => s.sevkKg),
    satisIlerleme: (() => {
      const kgli = satisAcik.filter((s) => s.siparisKg);
      const sip = topla(kgli, (s) => s.siparisKg ?? 0);
      return sip ? Math.min(1, topla(kgli, (s) => s.sevkKg) / sip) : null;
    })(),
    satisBekleyenKg: topla(satisAcik, (s) => s.bekleyenKg ?? 0),
    alisBekleyenKg: topla(alisAcik, (a) => a.bekleyenKg),
    alisAlinanKg: topla(alisAcik, (a) => a.alinanKg),
    urunler: dilimle(urun, 3),
    musteriler: dilimle(musteri, 5),
    tedarikciler: dilimle(tedarikci, 4),
    ilerleme,
    tamamlananGun,
  };
}

/** "Son 7 günde tamamlanan" / "Bugün tamamlanan" / "Tamamlanan (tümü)" */
export function tamamlananEtiketi(gun: number): string {
  if (gun < 0) return "Tamamlanan (tümü)";
  if (gun === 0) return "Bugün tamamlanan";
  return `Son ${gun} günde tamamlanan`;
}

export function ozetPdfAdi(gun: string): string {
  return `${gunYazi(gun)}_IC_PIYASA_OZET_RAPOR.pdf`;
}

// ---------------------------------------------------------------------------
// Cizim
// ---------------------------------------------------------------------------
type RGB = [number, number, number];
const ZEMIN: RGB = [243, 245, 250];
const KART: RGB = [255, 255, 255];
const KENAR: RGB = [226, 231, 239];
const MUREKKEP: RGB = [20, 27, 52];
const GOVDE: RGB = [52, 61, 82];
const SOLUK: RGB = [104, 113, 134];
const LACIVERT: RGB = [29, 78, 137];
const PETROL: RGB = [46, 127, 156];
const ACIK_MAVI: RGB = [124, 164, 201];
const GRI_DILIM: RGB = [176, 184, 197];
const IZ: RGB = [230, 234, 241];
const YESIL: RGB = [15, 118, 92];
const YESIL_ZEMIN: RGB = [236, 248, 242];
const YESIL_KENAR: RGB = [160, 212, 190];
const BEYAZ: RGB = [255, 255, 255];
const LACIVERT_ETIKET: RGB = [203, 216, 236];
/** Urun dilimleri: sabit sira (renk dilime gore degil siraya gore; "Diğer" her zaman gri) */
const DILIM_RENK: RGB[] = [LACIVERT, PETROL, ACIK_MAVI];

const EN = 1080;
const BOY1 = 675;
const SOL = 48;
const SAG = EN - SOL;

// deno-lint-ignore no-explicit-any
type Belge = any;
// deno-lint-ignore no-explicit-any
export type JsPdfSinifi = new (ayar: any) => Belge;
type Yazi = "r" | "s" | "b";

function font(doc: Belge, t: Yazi, boy: number) {
  doc.setFont(t === "b" ? "OzetInterB" : t === "s" ? "OzetInterS" : "OzetInter", "normal");
  doc.setFontSize(boy);
}
function yaz(doc: Belge, m: string, x: number, y: number, t: Yazi, boy: number, renk: RGB, ek: { hiza?: "left" | "right" | "center"; aralik?: number } = {}) {
  if (!m) return;
  font(doc, t, boy);
  doc.setTextColor(...renk);
  const o: Record<string, unknown> = {};
  if (ek.hiza && ek.hiza !== "left") o.align = ek.hiza;
  if (ek.aralik) o.charSpace = ek.aralik;
  doc.text(m, x, y, Object.keys(o).length ? o : undefined);
}
function gen(doc: Belge, m: string, t: Yazi, boy: number): number {
  font(doc, t, boy);
  return doc.getTextWidth(m);
}
function kisalt(doc: Belge, m: string, en: number, t: Yazi, boy: number): string {
  if (gen(doc, m, t, boy) <= en) return m;
  let s = m;
  while (s.length > 1 && gen(doc, `${s}…`, t, boy) > en) s = s.slice(0, -1);
  return `${s.trimEnd()}…`;
}
function kutu(doc: Belge, x: number, y: number, w: number, h: number, r: number, dolgu: RGB, kenar: RGB | null) {
  doc.setFillColor(...dolgu);
  if (kenar) {
    doc.setDrawColor(...kenar);
    doc.setLineWidth(0.8);
    doc.roundedRect(x, y, w, h, r, r, "FD");
  } else doc.roundedRect(x, y, w, h, r, r, "F");
}
/** Ince cubuk: iz + dolgu (en az 3 pt gorunur), uclar yuvarlak */
function cubuk(doc: Belge, x: number, y: number, w: number, h: number, oran: number | null, renk: RGB) {
  kutu(doc, x, y, w, h, h / 2, IZ, null);
  if (oran === null || oran <= 0) return;
  kutu(doc, x, y, Math.max(h, w * Math.min(1, oran)), h, h / 2, renk, null);
}
function zemin(doc: Belge, boy: number) {
  doc.setFillColor(...ZEMIN);
  doc.rect(0, 0, EN, boy, "F");
}
function logo(doc: Belge) {
  const w = 62;
  doc.addImage(UNEX_LOGO_VGM_BASE64, "PNG", SAG - w, 42, w, (w * UNEX_LOGO_VGM_BOY) / UNEX_LOGO_VGM_EN, "ozet-logo", "FAST");
}
/** Sag hizali "kalin sayi · gri ek" */
function degerYaz(doc: Belge, kalin: string, ek: string, xSag: number, y: number) {
  const ekMetin = ek ? ` · ${ek}` : "";
  const ew = ekMetin ? gen(doc, ekMetin, "r", 10.5) : 0;
  if (ekMetin) yaz(doc, ekMetin, xSag, y, "r", 10.5, SOLUK, { hiza: "right" });
  yaz(doc, kalin, xSag - ew, y, "b", 10.5, MUREKKEP, { hiza: "right" });
}

function cubukListesi(doc: Belge, x: number, y: number, w: number, satirlar: { ad: string; oran: number | null; kalin: string; ek: string }[], renk: RGB, enCok: number): number {
  const etiketEn = 150;
  const degerEn = 112;
  const cx = x + etiketEn + 12;
  const cw = w - etiketEn - 12 - degerEn - 10;
  satirlar.slice(0, enCok).forEach((s, i) => {
    const yy = y + i * 22;
    yaz(doc, kisalt(doc, s.ad, etiketEn, "r", 10.5), x, yy, "r", 10.5, GOVDE);
    cubuk(doc, cx, yy - 7, cw, 8, s.oran, renk);
    degerYaz(doc, s.kalin, s.ek, x + w, yy);
  });
  return y + Math.min(satirlar.length, enCok) * 22;
}

function sayfa1(doc: Belge, v: OzetVeri) {
  zemin(doc, BOY1);
  logo(doc);
  yaz(doc, `SİPARİŞ RAPORU · ${gunYazi(v.gun)}`, SOL, 62, "s", 9.5, SOLUK, { aralik: 1.2 });
  yaz(doc, "UNEX İÇ PİYASA", SOL, 102, "b", 34, MUREKKEP);

  // KPI kartlari
  const kw = (SAG - SOL - 3 * 17) / 4;
  const ky = 132;
  const kh = 124;
  const kartlar: { etiket: string; deger: string; alt: string; renk?: RGB; dolu?: boolean }[] = [
    { etiket: "Bekleyen sevkiyat (ton)", deger: tonSayi(v.satisBekleyenKg), alt: `${v.satisAcik.length} açık satış siparişi`, dolu: true },
    { etiket: "Sevk edilen (ton)", deger: tonSayi(v.satisSevkKg), alt: v.satisIlerleme === null ? "Açık siparişlerde" : `Açık siparişlerde ilerleme ${yuzde(v.satisIlerleme)}` },
    { etiket: "Alış · teslim alınacak (ton)", deger: tonSayi(v.alisBekleyenKg), alt: `${v.alisAcik.length} açık alış siparişi` },
    { etiket: tamamlananEtiketi(v.tamamlananGun), deger: String(v.satisTamam.length + v.alisTamam.length), alt: `${v.satisTamam.length} satış · ${v.alisTamam.length} alış`, renk: YESIL },
  ];
  kartlar.forEach((k, i) => {
    const x = SOL + i * (kw + 17);
    kutu(doc, x, ky, kw, kh, 10, k.dolu ? LACIVERT : KART, k.dolu ? null : KENAR);
    yaz(doc, k.etiket, x + 22, ky + 30, "r", 11, k.dolu ? LACIVERT_ETIKET : SOLUK);
    yaz(doc, k.deger, x + 22, ky + 80, "b", 42, k.dolu ? BEYAZ : k.renk || MUREKKEP);
    yaz(doc, k.alt, x + 22, ky + 104, "r", 11.5, k.dolu ? LACIVERT_ETIKET : SOLUK);
  });

  // Alt kartlar
  const ay = 282;
  const ah = 576 - ay;
  const aw = (SAG - SOL - 17) / 2;
  const solX = SOL;
  const sagX = SOL + aw + 17;
  kutu(doc, solX, ay, aw, ah, 10, KART, KENAR);
  kutu(doc, sagX, ay, aw, ah, 10, KART, KENAR);
  const ic = 22;

  // Sol: urun dagilimi (yigili cubuk) + musteri bazinda bekleyen
  yaz(doc, "Ürün dağılımı · açık satış", solX + ic, ay + 34, "s", 15, MUREKKEP);
  const bx = solX + ic;
  const bw = aw - 2 * ic;
  if (v.urunler.length) {
    let x = bx;
    const n = v.urunler.length;
    const r = 6;
    const by = ay + 48;
    const bh = 34;
    v.urunler.forEach((d, i) => {
      const w = i === n - 1 ? bx + bw - x : bw * d.oran;
      const gw = Math.max(w - (i < n - 1 ? 2 : 0), 1); // dilimler arasi 2 pt beyaz bosluk
      const renk = d.ad.startsWith("Diğer") ? GRI_DILIM : DILIM_RENK[i] || GRI_DILIM;
      doc.setFillColor(...renk);
      if (n === 1) doc.roundedRect(x, by, gw, bh, r, r, "F");
      else if (i === 0) { doc.roundedRect(x, by, gw, bh, r, r, "F"); doc.rect(x + gw - r, by, r, bh, "F"); }
      else if (i === n - 1) { doc.roundedRect(x, by, gw, bh, r, r, "F"); doc.rect(x, by, Math.min(r, gw), bh, "F"); }
      else doc.rect(x, by, gw, bh, "F");
      const etiket = `${d.ad} · ${yuzde(d.oran)}`;
      if (gen(doc, etiket, "b", 11) + 20 < gw) yaz(doc, etiket, x + 10, by + 21, "b", 11, BEYAZ);
      x += w;
    });
    // Ikincil kodlama: adlar + tonlar yaziyla (renk tek basina anlam tasimaz)
    const alt = v.urunler.map((d) => `${d.ad} ${tonSayi(d.kg)} t`).join(" · ");
    yaz(doc, kisalt(doc, alt, bw, "r", 10), bx, ay + 100, "r", 10, SOLUK);
  } else {
    yaz(doc, "Açık satış siparişi yok.", bx, ay + 70, "r", 11, SOLUK);
  }
  yaz(doc, "Müşteri bazında bekleyen", solX + ic, ay + 140, "s", 15, MUREKKEP);
  if (v.musteriler.length) {
    cubukListesi(doc, bx, ay + 166, bw, v.musteriler.map((d) => ({ ad: d.ad, oran: d.oran, kalin: `${tonSayi(d.kg)} t`, ek: yuzde(d.oran) })), LACIVERT, 5);
  } else yaz(doc, "Bekleyen sevkiyat yok.", bx, ay + 166, "r", 11, SOLUK);

  // Sag: sevk ilerlemesi + alis teslim alinacak
  const sx = sagX + ic;
  const sw = aw - 2 * ic;
  yaz(doc, "Açık siparişlerde sevk ilerlemesi", sx, ay + 34, "s", 15, MUREKKEP);
  const alisVar = v.tedarikciler.length > 0;
  const ilerlemeEnCok = alisVar ? 5 : 10;
  let y = ay + 60;
  if (v.ilerleme.length) {
    y = cubukListesi(doc, sx, y, sw, v.ilerleme.map((s) => ({ ad: `${s.no.replace(/^IE-\d{4}-/, "IE-")} · ${s.cari}`, oran: s.oran, kalin: s.deger, ek: "" })), LACIVERT, ilerlemeEnCok);
    if (v.ilerleme.length > ilerlemeEnCok) {
      yaz(doc, `+${v.ilerleme.length - ilerlemeEnCok} sipariş daha · tamamı 2. sayfada ve Excel'de`, sx, y + 2, "r", 10, SOLUK);
      y += 18;
    }
  } else {
    yaz(doc, "Açık satış siparişi yok.", sx, y + 6, "r", 11, SOLUK);
    y += 24;
  }
  if (alisVar) {
    const hy = Math.max(y + 26, ay + 140);
    yaz(doc, "Alış · teslim alınacak", sx, hy, "s", 15, MUREKKEP);
    cubukListesi(doc, sx, hy + 26, sw, v.tedarikciler.map((d) => ({ ad: d.ad, oran: d.oran, kalin: `${tonSayi(d.kg)} t`, ek: yuzde(d.oran) })), PETROL, Math.max(1, Math.floor((ay + ah - 16 - (hy + 26)) / 22) + 1));
  }
}

// ---- Sayfa 2: siparis kartlari ------------------------------------------------
type Kart = { ust: string; cari: string; satir: string; oran: number | null; kalin: string; ek: string; alt: string; tamam: boolean };
const KART_W = (SAG - 228 - 3 * 14) / 4;
const KART_H = 108;

function satisKarti(s: RaporSatisSatiri): Kart {
  const hedef = s.siparisKg !== null ? `${tonSayi(s.siparisKg)} TON` : s.siparisArac ? `${s.siparisArac} ARAÇ` : "";
  const oran = s.siparisKg ? s.sevkKg / s.siparisKg : s.siparisArac ? s.sevkArac / s.siparisArac : null;
  const fiyat = s.birimFiyat !== null ? `${s.birimFiyat.toLocaleString("tr-TR", { minimumFractionDigits: 2, maximumFractionDigits: 4 })} TL/kg` : "";
  return {
    ust: `${s.kayitNo} · ${gunYazi(s.fisTarihi)}`,
    cari: s.cari,
    satir: [s.malzeme, hedef].filter(Boolean).join(" · "),
    oran,
    kalin: `Sevk ${tonSayi(s.sevkKg)} t`,
    ek: s.bekleyenKg !== null ? `Kalan ${tonSayi(s.bekleyenKg)} t` : `${s.sevkArac} araç`,
    alt: [fiyat, s.vade, s.teslim].filter(Boolean).join(" · "),
    tamam: s.tamamlandi,
  };
}
function alisKarti(a: RaporAlisSatiri): Kart {
  const fiyat = a.birimFiyat !== null
    ? `${a.birimFiyat.toLocaleString("tr-TR", { minimumFractionDigits: 2, maximumFractionDigits: 4 })} ${PARA_SEMBOL[a.paraBirimi]}/kg`
    : "";
  return {
    ust: `${a.kayitNo} · ${gunYazi(a.fisTarihi)}`,
    cari: a.cari,
    satir: `${a.malzeme} · ${tonSayi(a.siparisKg)} TON`,
    oran: a.siparisKg ? a.alinanKg / a.siparisKg : null,
    kalin: `Alınan ${tonSayi(a.alinanKg)} t`,
    ek: `Kalan ${tonSayi(a.bekleyenKg)} t`,
    alt: [fiyat, a.vade, a.teslim].filter(Boolean).join(" · "),
    tamam: a.tamamlandi,
  };
}

function kartCiz(doc: Belge, k: Kart, x: number, y: number, renk: RGB) {
  kutu(doc, x, y, KART_W, KART_H, 8, k.tamam ? YESIL_ZEMIN : KART, k.tamam ? YESIL_KENAR : KENAR);
  const ic = 12;
  const w = KART_W - 2 * ic;
  const etiketW = k.tamam ? gen(doc, "TAMAMLANDI", "s", 7) + 10 * 0.3 + 6 : 0;
  yaz(doc, kisalt(doc, k.ust, w - etiketW, "r", 8.4), x + ic, y + 18, "r", 8.4, SOLUK);
  if (k.tamam) yaz(doc, "TAMAMLANDI", x + KART_W - ic, y + 18, "s", 7, YESIL, { hiza: "right", aralik: 0.3 });
  yaz(doc, kisalt(doc, k.cari, w, "s", 11.5), x + ic, y + 36, "s", 11.5, MUREKKEP);
  yaz(doc, kisalt(doc, k.satir, w, "r", 9.5), x + ic, y + 51, "r", 9.5, GOVDE);
  cubuk(doc, x + ic, y + 59, w, 5, k.oran, k.tamam ? YESIL : renk);
  const ekMetin = k.ek ? ` · ${k.ek}` : "";
  const kalinW = gen(doc, k.kalin, "b", 9.5);
  yaz(doc, k.kalin, x + ic, y + 80, "b", 9.5, MUREKKEP);
  yaz(doc, kisalt(doc, ekMetin, w - kalinW, "r", 9.5), x + ic + kalinW, y + 80, "r", 9.5, GOVDE);
  yaz(doc, kisalt(doc, k.alt, w, "r", 8.8), x + ic, y + 96, "r", 8.8, SOLUK);
}

type Bolum = { baslik: string; alt: string; kartlar: Kart[]; renk: RGB };

function bolumler(v: OzetVeri): Bolum[] {
  const l: Bolum[] = [];
  const satis = [...v.satisAcik, ...v.satisTamam];
  if (satis.length) {
    l.push({
      baslik: "Satış",
      alt: `${v.satisAcik.length} açık · ${v.satisTamam.length} tamamlandı\n${tonSayi(v.satisBekleyenKg)} t bekleyen`,
      kartlar: satis.map(satisKarti), renk: LACIVERT,
    });
  }
  const alis = [...v.alisAcik, ...v.alisTamam];
  if (alis.length) {
    l.push({
      baslik: "Alış",
      alt: `${v.alisAcik.length} açık · ${v.alisTamam.length} tamamlandı\n${tonSayi(v.alisBekleyenKg)} t teslim alınacak`,
      kartlar: alis.map(alisKarti), renk: PETROL,
    });
  }
  return l;
}

/** 2. sayfanin yuksekligi (kartlar 4 sutun) */
export function sayfa2Boyu(v: OzetVeri): number {
  let y = 128;
  const b = bolumler(v);
  if (!b.length) return BOY1;
  for (const x of b) y += Math.ceil(x.kartlar.length / 4) * (KART_H + 14) - 14 + 30;
  return Math.max(BOY1, y + 44);
}

function sayfa2(doc: Belge, v: OzetVeri) {
  const boy = sayfa2Boyu(v);
  zemin(doc, boy);
  logo(doc);
  yaz(doc, "SİPARİŞ KARTLARI", SOL, 62, "s", 9.5, SOLUK, { aralik: 1.2 });
  const baslik = `${v.satisAcik.length} açık satış · ${v.alisAcik.length} açık alış · ${tonSayi(v.satisBekleyenKg)} t bekleyen`;
  yaz(doc, kisalt(doc, baslik, 760, "b", 26), SOL, 96, "b", 26, MUREKKEP);
  // Lejant (sag ust, logonun solu)
  const lx = SAG - 62 - 24 - 250;
  kutu(doc, lx, 55, 10, 10, 2, KART, KENAR);
  yaz(doc, "Açık", lx + 15, 64, "r", 9.5, SOLUK);
  kutu(doc, lx + 52, 55, 10, 10, 2, YESIL_ZEMIN, YESIL_KENAR);
  yaz(doc, tamamlananEtiketi(v.tamamlananGun), lx + 67, 64, "r", 9.5, SOLUK);

  const b = bolumler(v);
  let y = 128;
  if (!b.length) {
    yaz(doc, `Açık sipariş yok · ${tamamlananEtiketi(v.tamamlananGun).toLocaleLowerCase("tr-TR")} sipariş yok.`, SOL, y + 20, "r", 12, SOLUK);
    return;
  }
  for (const x of b) {
    yaz(doc, x.baslik, SOL, y + 22, "b", 20, MUREKKEP);
    x.alt.split("\n").forEach((s, i) => yaz(doc, s, SOL, y + 40 + i * 14, "r", 10, SOLUK));
    x.kartlar.forEach((k, i) => {
      const kx = 228 + (i % 4) * (KART_W + 14);
      const kyy = y + Math.floor(i / 4) * (KART_H + 14);
      kartCiz(doc, k, kx, kyy, x.renk);
    });
    y += Math.ceil(x.kartlar.length / 4) * (KART_H + 14) - 14 + 30;
  }
  yaz(doc, `Tüm satırlar ekteki Excel'de (SİPARİŞ ALIM RAPORU). Rapor UNEX-AI tarafından sistem kayıtlarından üretildi · ${gunYazi(v.gun)}`, SOL, boy - 24, "r", 9, SOLUK);
}

/** Ozet PDF'i olusturur (2 sayfa). JsPDF: jsPDF sinifi (uygulama / edge kendi paketini verir). */
export function ozetPdfOlustur(JsPDF: JsPdfSinifi, v: OzetVeri): Belge {
  const doc = new JsPDF({ unit: "pt", format: [EN, BOY1], orientation: "landscape", compress: true });
  doc.addFileToVFS("OzetInter-Regular.ttf", INTER_REGULAR_BASE64);
  doc.addFont("OzetInter-Regular.ttf", "OzetInter", "normal");
  doc.addFileToVFS("OzetInter-SemiBold.ttf", INTER_SEMIBOLD_BASE64);
  doc.addFont("OzetInter-SemiBold.ttf", "OzetInterS", "normal");
  doc.addFileToVFS("OzetInter-Bold.ttf", INTER_BOLD_BASE64);
  doc.addFont("OzetInter-Bold.ttf", "OzetInterB", "normal");
  doc.setProperties({ title: `İç Piyasa Sipariş Raporu · ${gunYazi(v.gun)}`, subject: "Unex iç piyasa özet raporu", creator: "UNEX-AI" });
  sayfa1(doc, v);
  const boy = sayfa2Boyu(v);
  doc.addPage([EN, boy], boy >= EN ? "portrait" : "landscape");
  sayfa2(doc, v);
  return doc;
}
