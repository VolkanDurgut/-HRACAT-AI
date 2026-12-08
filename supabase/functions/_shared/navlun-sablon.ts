/**
 * NAVLUN TABLOSU - OPERASYON SABLONU (08.12.2026). SAF: veri yok, ag yok.
 * Kullanici: "Navlun bildirimi sayfasinda Excel olarak ekteki sablonun kullanilmasini istiyoruz; Excel indir dediğimizde
 * ekte ilettigim sablon ile gelmeli" (Navlun_Tablosu_23.11.2026.xlsx).
 *
 * Sablon: bolge basina bir sayfa (1. ASIA & OCEANIA ... 6. MIDDLE EAST) + "Forwarders" sayfasi.
 *   A1:A2 PORT; hat bloklari MSC / HAPAG / MAERSK / CMA CGM / ARKAS (FREIGHT · TRANSIT · FREE TIME);
 *   forwarder bloklari (FREIGHT · LINE · TRANSIT · FREE TIME; baslik Forwarders listesinden secilir). Calibri 11,
 *   bloklar kalin (medium) cerceveli, ic cizgiler ince. FREIGHT "3175 USD" metni; TRANSIT / FREE TIME gun.
 * Kararlar (kullanici, 08.12.2026):
 *   - her forwarder ayri blok (DRAFT, ESNA, sonra Forwarders listesinin geri kalani, sonra listede olmayan forwarder'lar);
 *   - sablonda olmayan hatlarin dogrudan teklifleri ARKAS'tan sonra ayri blok (ONE, COSCO, EVERGREEN ...);
 *   - sablonda olmayan liman bolge sayfasinin sonuna (bolgesi bilinmeyen -> "7. OTHER");
 *   - son 120 gun, en guncel teklif (Navlun Bildirimi sayfasiyla ayni pencere).
 * Hucre: o firmanin o limana son teklifi (20'DC onceligi). Forwarder ayni limana birden fazla hatla teklif verdiyse her hattin
 * son teklifi alinir, EN UCUZU yazilir (LINE = o hat). "Hedefiniz uygundur" (hedef_kabul) hedefimiz fiyatiyla teklif sayilir.
 * Test: tests/navlun-sablon.test.ts
 */
import { limanAnahtari } from "./liman-anahtari.ts";
import { navlunLimanKey, sirketAdi, type NavlunOlayi } from "./navlun-tablosu.ts";
import { ntStil, XS, sutunHarfi, type XlsxHucre, type XlsxSayfa } from "./xlsx-yaz.ts";

export const NAVLUN_SABLON_GUN = 120;

/** Sablonun bolgeleri ve limanlari (sira ve yazim sablonla AYNI) */
export const SABLON_BOLGELERI: { ad: string; limanlar: string[] }[] = [
  { ad: "1. ASIA & OCEANIA", limanlar: ["JAKARTA", "LAEM CHABANG", "BANGKOK", "KLANG", "SINGAPORE", "COLOMBO", "BUSAN", "MALE", "MORESBY", "APIA"] },
  { ad: "2. EAST AFRICA", limanlar: ["DJIBOUTI", "MOGADISHU", "BERBERA", "MOMBASA", "DAR ES SALAAM", "ZANZIBAR", "TAMATAVE", "MORONI", "MUTSAMUDU", "PORT VICTORIA", "PORT SUDAN"] },
  { ad: "3. WEST & CENTRAL AFRICA", limanlar: ["TEMA", "COTONOU", "FREETOWN", "BISSAU", "MONROVIA", "LOME", "BANJUL", "CONAKRY", "DAKAR", "LAGOS (APAPA)", "MINDELO", "DOUALA", "BATA", "MALABO", "OWENDO", "SAO TOME PORT", "LUANDA"] },
  { ad: "4. NORTH & SOUTH AFRICA", limanlar: ["ORAN (DZORN)", "BENGHAZI", "CAPE TOWN", "DURBAN"] },
  { ad: "5. AMERICAS & CARIBBEAN", limanlar: ["LA GUAIRA", "PUERTO CABELLO", "CARTAGENA", "PARAMARIBO", "CALLAO", "ARICA", "IQUIQUE", "MARIEL", "SANTIAGO DE CUBA", "CAUCEDO", "PORT OF SPAIN", "SAN JUAN", "PUERTO LIMON / MOI", "MANZANILLO", "VERACRUZ", "BOSTON"] },
  { ad: "6. MIDDLE EAST", limanlar: ["ASHDOD", "BEIRUT", "HAMAD", "AQABA", "JEBEL ALI", "KHORFAKKAN", "ADEN", "SALALAH", "SHUWAIKH", "KHALIFA BIN SALMAN"] },
];
export const DIGER_BOLGE = "7. OTHER";

/** Sablon limanlarinin diger yazimlari (mail / plan / Turkce) */
const SABLON_ESLER: Record<string, string[]> = {
  MOGADISHU: ["MOGADISU", "MOGADISCIO"],
  "LAGOS (APAPA)": ["LAGOS", "APAPA"],
  "ORAN (DZORN)": ["ORAN"],
  BENGHAZI: ["BINGAZI", "BENGAZI"],
  BEIRUT: ["BEYRUT"],
  HAMAD: ["DOHA", "HAMAD PORT"],
  SHUWAIKH: ["KUWAIT", "KUVEYT"],
  "KHALIFA BIN SALMAN": ["BAHREYN", "BAHRAIN", "KHALIFA"],
  "PUERTO LIMON / MOI": ["PUERTO LIMON", "LIMON", "MOIN"],
  MORESBY: ["PORT MORESBY"],
  KLANG: ["PORT KLANG"],
  "SAO TOME PORT": ["SAO TOME"],
  "DAR ES SALAAM": ["DAR ES SELAM", "DAR SALAAM"],
  TAMATAVE: ["TOAMASINA"],
  MALE: ["MALDIVES"],
  "PORT VICTORIA": ["VICTORIA", "MAHE"],
  JAKARTA: ["TANJUNG PRIOK"],
};

/** Sablonda olmayan bilinen limanlarin bolgesi (anahtar -> bolge sirasi 0..5) */
const EK_LIMAN_BOLGESI: Record<string, number> = {
  BELAWAN: 0, SURABAYA: 0, SEMARANG: 0, "HO CHI MINH": 0, HAIPHONG: 0, MANILA: 0, CHITTAGONG: 0, KARACHI: 0, "NHAVA SHEVA": 0, PENANG: 0, YANGON: 0,
  "DIEGO SUAREZ": 1, MAJUNGA: 1, MAHAJANGA: 1, NACALA: 1, BEIRA: 1, MAPUTO: 1, "PORT LOUIS": 1, "ASSAB": 1, MASSAWA: 1, KISMAYO: 1,
  ABIDJAN: 2, "SAN PEDRO": 2, LIBREVILLE: 2, MATADI: 2, ONNE: 2, "POINTE NOIRE": 2, NOUAKCHOTT: 2, KRIBI: 2, TAKORADI: 2, PRAIA: 2, BOMA: 2, LOBITO: 2,
  ALGIERS: 3, ALGER: 3, TRIPOLI: 3, MISURATA: 3, CASABLANCA: 3, TANGER: 3, ALEXANDRIA: 3, "PORT ELIZABETH": 3, WALVIS: 3, "WALVIS BAY": 3, "EAST LONDON": 3,
  "SAN ANTONIO": 4, VALPARAISO: 4, BUENAVENTURA: 4, GUAYAQUIL: 4, "PUERTO QUETZAL": 4, "SANTO TOMAS": 4, KINGSTON: 4, "PORT AU PRINCE": 4, HAVANA: 4, "RIO HAINA": 4,
  JEDDAH: 5, DAMMAM: 5, "UMM QASR": 5, MERSIN: 5, HAIFA: 5, SOHAR: 5, "HAMAD PORT": 5, BANDAR: 5, LATAKIA: 5, TARTUS: 5,
};

export const SABLON_HATLAR = ["MSC", "HAPAG", "MAERSK", "CMA CGM", "ARKAS"];
/** Sablonun Forwarders sayfasi (sira AYNI) */
export const SABLON_FORWARDERLAR = ["AKKON", "DRAFT", "ESNA", "KUEHNE", "EVOLOG", "HOROZ", "LINK"];
/**
 * Bilinen hatlar (armatorsuz teklifte acente bunlardan biriyse dogrudan hat teklifi sayilir; degilse forwarder, LINE bos).
 * Ornek: "Marti" / "Logisturkint" armatorsuz teklif -> forwarder blogu.
 */
const BILINEN_HATLAR = new Set([...SABLON_HATLAR, "ONE", "COSCO", "EVERGREEN", "ZIM", "OOCL", "CULINES", "ADMIRAL", "YANG MING", "HMM", "PIL", "TURKON",
  "MESSINA", "MARGUISA", "WAN HAI", "SEALAND", "HAMBURG SUD", "GOLD STAR", "KMTC", "SINOKOR", "ATAKO", "CK LINE", "UNIFEEDER", "X-PRESS FEEDERS", "ECONSHIP"]);
/** Sablonda gorunen ilk iki forwarder blogu */
const ILK_FORWARDERLAR = ["DRAFT", "ESNA"];

/** Firma adi sablon yazimina: KUEHNE+NAGEL -> KUEHNE, CMA-CGM -> CMA CGM, HLAG / HAPAG-LLOYD -> HAPAG */
export function sablonFirmaAdi(ham: string | null | undefined): string {
  if (!ham || !ham.trim()) return "";
  const u = ham.trim().replace(/\s+/g, " ").toUpperCase();
  if (/^(HLAG|HAPAG)/.test(u)) return "HAPAG";
  if (/^ARKAS/.test(u)) return "ARKAS";
  const s = sirketAdi(u);
  if (s === "KUEHNE+NAGEL") return "KUEHNE";
  if (s === "CMA-CGM") return "CMA CGM";
  return s;
}
/** LINE hucresi (sablondaki gibi kisa: "CMA", "MAERSK") */
export const hatKisaAdi = (ad: string) => (ad === "CMA CGM" ? "CMA" : ad);

type Secim = { tutar: number; para: string; ekipman: string; tarih: string; transit: string | null; freeTime: number | null; hat: string | null };
export type SablonHucresi = { freight: string; line: string | null; transit: string | number | null; freeTime: number | null; tarih: string };
export type SablonBlogu = { ad: string; tur: "hat" | "forwarder" };
export type NavlunSablonu = {
  tarih: string;
  bloklar: SablonBlogu[];
  /** bolge adi -> liman satirlari (gorunen ad + anahtar) */
  bolgeler: { ad: string; limanlar: { ad: string; anahtar: string }[] }[];
  /** `${blok}|${liman anahtari}` -> hucre */
  hucreler: Map<string, SablonHucresi>;
  forwarderlar: string[];
};

const portAnahtari = (ad: string) => navlunLimanKey(ad) || limanAnahtari(ad) || ad.toUpperCase();

/** Sablon limani anahtarlari: kendi adi + esleri (limanKey sonrasi) */
function sablonAnahtarHaritasi(): Map<string, { bolge: number; ad: string }> {
  const m = new Map<string, { bolge: number; ad: string }>();
  SABLON_BOLGELERI.forEach((b, i) => {
    for (const ad of b.limanlar) {
      const hedef = { bolge: i, ad };
      for (const a of [ad, ...(SABLON_ESLER[ad] || [])]) {
        const k = portAnahtari(a);
        if (k && !m.has(k)) m.set(k, hedef);
      }
    }
  });
  return m;
}

const gunCikar = (iso: string, gun: number) => new Date(Date.parse(`${iso.slice(0, 10)}T00:00:00Z`) - gun * 86400000).toISOString().slice(0, 10);
const yirmi = (e: string) => e === "20DC";

/** Transit "20" -> 20 (sayi; sablondaki gibi), "46-48" metin kalir */
function transitDegeri(t: string | null): string | number | null {
  if (!t || !String(t).trim()) return null;
  const s = String(t).trim();
  return /^\d+$/.test(s) ? Number(s) : s;
}

export function navlunSablonuHesapla(olaylar: NavlunOlayi[], bugun: string, gun = NAVLUN_SABLON_GUN): NavlunSablonu {
  const baslangic = gunCikar(bugun, gun);
  const sablon = sablonAnahtarHaritasi();
  const sirali = [...olaylar].sort((a, b) => a.tarih.localeCompare(b.tarih));
  const hedef = new Map<string, { tutar: number; para: string }>();
  // blok|liman|hat -> secim (hattin son teklifi, 20'DC onceligi)
  const hatSecim = new Map<string, Secim>();
  // blok|liman -> son bilinen transit / free time (teklifte yoksa)
  const sonTransit = new Map<string, string>();
  const sonFree = new Map<string, number>();
  const bloklar = new Map<string, SablonBlogu>();
  const ekLimanlar = new Map<string, { ad: string; tarih: string }>();

  // ACENTE HAFIZASI (aylik tabloyla ayni kural): forwarder'in armatorsuz teklifi, ayni limana pencerede TEK hatla teklif
  // verdiyse o hatta sayilir (DRAFT Bata: CMA CGM teklifi + armatorsuz teklif -> LINE CMA)
  const fwHatlari = new Map<string, Set<string>>();
  for (const o of sirali) {
    const k = navlunLimanKey(o.liman, o.liman_anahtar);
    const a = sablonFirmaAdi(o.acente), h = sablonFirmaAdi(o.armator);
    if (!k || !a || !h || h === a || o.tarih.slice(0, 10) < baslangic || (o.tur !== "teklif" && o.tur !== "karsi_teklif")) continue;
    const key = `${a}|${k}`;
    if (!fwHatlari.has(key)) fwHatlari.set(key, new Set());
    fwHatlari.get(key)!.add(h);
  }
  const tekHat = (a: string, k: string) => { const s = fwHatlari.get(`${a}|${k}`); return s && s.size === 1 ? Array.from(s)[0] : null; };

  for (const o of sirali) {
    const k = navlunLimanKey(o.liman, o.liman_anahtar);
    if (!k) continue;
    if (o.tur === "hedef" && o.tutar) { hedef.set(k, { tutar: o.tutar, para: o.para_birimi || "USD" }); continue; }
    if (!o.acente || o.tarih.slice(0, 10) < baslangic) continue;
    let tutar = o.tutar, para = o.para_birimi || "USD";
    if (o.tur === "hedef_kabul") { const h = hedef.get(k); if (!h) continue; tutar = h.tutar; para = h.para; }
    else if (o.tur !== "teklif" && o.tur !== "karsi_teklif") continue;
    if (!tutar || tutar <= 0) continue;

    const acente = sablonFirmaAdi(o.acente);
    const armator = sablonFirmaAdi(o.armator);
    if (!acente) continue;
    let blok: SablonBlogu; let hat: string | null;
    if (SABLON_FORWARDERLAR.includes(acente)) { blok = { ad: acente, tur: "forwarder" }; hat = armator && armator !== acente ? armator : tekHat(acente, k); }
    else if (armator === acente || (!armator && BILINEN_HATLAR.has(acente))) { blok = { ad: acente, tur: "hat" }; hat = acente; }
    else { blok = { ad: acente, tur: "forwarder" }; hat = armator || tekHat(acente, k); }
    bloklar.set(blok.ad, blok);
    if (!sablon.has(k)) { const e = ekLimanlar.get(k); if (!e || o.tarih >= e.tarih) ekLimanlar.set(k, { ad: (o.liman || k).trim().toUpperCase(), tarih: o.tarih }); }

    const ekipman = (o.ekipman || "20DC").toUpperCase();
    const anahtar = `${blok.ad}|${k}|${hat || ""}`;
    const onceki = hatSecim.get(anahtar);
    const yeni: Secim = { tutar, para, ekipman, tarih: o.tarih, transit: o.transit_gun || null, freeTime: o.free_time_gun ?? null, hat };
    if (!onceki || (yirmi(ekipman) && !yirmi(onceki.ekipman)) || (yirmi(ekipman) === yirmi(onceki.ekipman) && o.tarih >= onceki.tarih)) hatSecim.set(anahtar, yeni);
    if (o.transit_gun) sonTransit.set(`${blok.ad}|${k}`, o.transit_gun);
    if (o.free_time_gun != null) sonFree.set(`${blok.ad}|${k}`, o.free_time_gun);
  }

  // blok|liman: hatlarin secimlerinden en ucuz (ayni para); para farkliysa en yeni
  const hucreler = new Map<string, SablonHucresi>();
  const adaylar = new Map<string, Secim[]>();
  hatSecim.forEach((s, a) => {
    const [b, l] = a.split("|");
    const key = `${b}|${l}`;
    adaylar.set(key, [...(adaylar.get(key) || []), s]);
  });
  adaylar.forEach((liste, key) => {
    const s = liste.reduce((en, x) => {
      if (yirmi(x.ekipman) !== yirmi(en.ekipman)) return yirmi(x.ekipman) ? x : en;
      if (x.para === en.para) return x.tutar < en.tutar || (x.tutar === en.tutar && x.tarih > en.tarih) ? x : en;
      return x.tarih > en.tarih ? x : en;
    });
    const tutarMetni = `${Number.isInteger(s.tutar) ? s.tutar : Math.round(s.tutar * 100) / 100} ${s.para}${yirmi(s.ekipman) ? "" : ` (${s.ekipman.replace(/^40HC$/, "40HC")})`}`;
    hucreler.set(key, {
      freight: tutarMetni, line: s.hat ? hatKisaAdi(s.hat) : null,
      transit: transitDegeri(s.transit ?? sonTransit.get(key) ?? null), freeTime: s.freeTime ?? sonFree.get(key) ?? null, tarih: s.tarih,
    });
  });

  // Blok sirasi: sablon hatlari, diger hatlar (teklif sayisi / ad), DRAFT, ESNA, Forwarders listesinin kalani, diger forwarder'lar
  const sayi = (ad: string) => Array.from(hucreler.keys()).filter((k) => k.startsWith(`${ad}|`)).length;
  const ekHatlar = Array.from(bloklar.values()).filter((b) => b.tur === "hat" && !SABLON_HATLAR.includes(b.ad) && !SABLON_FORWARDERLAR.includes(b.ad) && sayi(b.ad))
    .map((b) => b.ad).sort((a, b) => sayi(b) - sayi(a) || a.localeCompare(b));
  const ekFw = Array.from(bloklar.values()).filter((b) => b.tur === "forwarder" && !SABLON_FORWARDERLAR.includes(b.ad) && sayi(b.ad))
    .map((b) => b.ad).sort((a, b) => sayi(b) - sayi(a) || a.localeCompare(b));
  const fwSira = [...ILK_FORWARDERLAR, ...SABLON_FORWARDERLAR.filter((f) => !ILK_FORWARDERLAR.includes(f)), ...ekFw];
  const sonBloklar: SablonBlogu[] = [
    ...SABLON_HATLAR.map((ad) => ({ ad, tur: "hat" as const })),
    ...ekHatlar.map((ad) => ({ ad, tur: "hat" as const })),
    ...fwSira.map((ad) => ({ ad, tur: "forwarder" as const })),
  ];

  // Bolgeler: sablon limanlari + bolgesi bilinen ek limanlar (sonda, A-Z); bilinmeyenler "7. OTHER"
  const bolgeler = SABLON_BOLGELERI.map((b) => ({ ad: b.ad, limanlar: b.limanlar.map((ad) => ({ ad, anahtar: portAnahtari(ad) })) }));
  const diger: { ad: string; anahtar: string }[] = [];
  Array.from(ekLimanlar.entries()).sort((a, b) => a[1].ad.localeCompare(b[1].ad)).forEach(([k, v]) => {
    const i = EK_LIMAN_BOLGESI[k];
    (i === undefined ? diger : bolgeler[i].limanlar).push({ ad: v.ad, anahtar: k });
  });
  if (diger.length) bolgeler.push({ ad: DIGER_BOLGE, limanlar: diger });
  // Sablon limaninin anahtarini esleriyle hucrelere bagla: hucre anahtari offer anahtariyla yazildi; sablon satiri farkli
  // anahtar uretiyorsa (or. MOGADISHU <-> MOGADISU) ayni sablon satirina tasinir
  sablon.forEach((hedefLiman, k) => {
    const satirAnahtari = portAnahtari(hedefLiman.ad);
    if (k === satirAnahtari) return;
    for (const b of sonBloklar) {
      const kaynak = hucreler.get(`${b.ad}|${k}`);
      if (!kaynak) continue;
      const var_ = hucreler.get(`${b.ad}|${satirAnahtari}`);
      if (!var_ || kaynak.tarih > var_.tarih) hucreler.set(`${b.ad}|${satirAnahtari}`, kaynak);
    }
  });
  return { tarih: bugun, bloklar: sonBloklar, bolgeler, hucreler, forwarderlar: [...SABLON_FORWARDERLAR, ...ekFw] };
}

/** Sablonun cerceve kurali: blogun ilk sutunu sol kalin, son sutunu sag kalin; ust satir ust kalin; son satir alt kalin. */
export function navlunSablonuSayfalari(t: NavlunSablonu): XlsxSayfa[] {
  const fwAralik = `Forwarders!$A$2:$A$${t.forwarderlar.length + 1}`;
  const sayfalar: XlsxSayfa[] = t.bolgeler.map((b) => {
    const s1: (XlsxHucre | null)[] = [{ v: "PORT", s: ntStil({ l: 1, r: 1, t: 1 }, true) }];
    const s2: (XlsxHucre | null)[] = [{ v: null, s: ntStil({ l: 1, r: 1 }, true) }];
    const birlestir = ["A1:A2"];
    const genislik = [Math.max(15, ...b.limanlar.map((l) => Math.min(28, l.ad.length + 3)))];
    const dogrulama: string[] = [];
    const sutunlar: { blok: SablonBlogu; alan: "freight" | "line" | "transit" | "free"; ilk: boolean; son: boolean }[] = [];
    let c = 1;
    for (const blok of t.bloklar) {
      const alanlar = blok.tur === "hat" ? (["freight", "transit", "free"] as const) : (["freight", "line", "transit", "free"] as const);
      const bas = c;
      alanlar.forEach((alan, j) => {
        const ilk = j === 0, son = j === alanlar.length - 1;
        s1.push({ v: ilk ? blok.ad : null, s: ntStil({ l: ilk ? 1 : 0, r: son ? 1 : 0, t: 1 }, true) });
        s2.push({ v: alan === "freight" ? "FREIGHT" : alan === "line" ? "LINE" : alan === "transit" ? "TRANSIT" : "FREE TIME", s: ntStil({ l: ilk ? 1 : 0, r: son ? 1 : 0 }, true) });
        genislik.push(alan === "freight" ? 12 : alan === "free" ? 9.7 : alan === "line" ? 10 : 8.43);
        sutunlar.push({ blok, alan, ilk, son });
        c++;
      });
      birlestir.push(`${sutunHarfi(bas)}1:${sutunHarfi(c - 1)}1`);
      if (blok.tur === "forwarder") dogrulama.push(`${sutunHarfi(bas)}1:${sutunHarfi(c - 1)}1`);
    }
    const satirlar: (XlsxHucre | null)[][] = [s1, s2];
    b.limanlar.forEach((l, i) => {
      const son = i === b.limanlar.length - 1;
      const r: (XlsxHucre | null)[] = [{ v: l.ad, s: ntStil({ l: 1, r: 1, b: son ? 1 : 0 }) }];
      for (const sc of sutunlar) {
        const h = t.hucreler.get(`${sc.blok.ad}|${l.anahtar}`);
        const v = !h ? null : sc.alan === "freight" ? h.freight : sc.alan === "line" ? h.line : sc.alan === "transit" ? h.transit : h.freeTime;
        r.push({ v: v ?? null, s: ntStil({ l: sc.ilk ? 1 : 0, r: sc.son ? 1 : 0, b: son ? 1 : 0 }) });
      }
      satirlar.push(r);
    });
    return { ad: b.ad, satirlar, birlestir, sutunGenislik: genislik, dogrulama: dogrulama.map((sqref) => ({ sqref, liste: fwAralik })) };
  });
  sayfalar.push({
    ad: "Forwarders",
    sutunGenislik: [12.6],
    satirlar: [[{ v: "FORWARDERS", s: XS.ntKalin }], ...t.forwarderlar.map((f) => [{ v: f, s: XS.ntDuz }])],
  });
  return sayfalar;
}
