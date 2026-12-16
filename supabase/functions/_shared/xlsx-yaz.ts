/**
 * En kucuk .xlsx yazici - SAF cekirdek (11.11.2026'da lib/xlsx-yaz.ts'den tasindi; web ve edge (siparis-rapor) ORTAK).
 * Bagimlilik yok: Office Open XML parcalarini uretir, zip'leme cagirana kalir.
 */
/** Stil kimlikleri (styles.xml cellXfs sirasi ile AYNI). */
export const XS = {
  varsayilan: 0,
  baslik: 1,
  tabloBaslik: 2,
  metin: 3,
  tamSayi: 4,
  ondalik: 5,
  tarih: 6,
  metinYesil: 7,
  tamSayiYesil: 8,
  ondalikYesil: 9,
  tarihYesil: 10,
  // 16.12.2026 Ic piyasa siparis raporu: yuklemesi / teslimi DEVAM EDEN satir SARI (standart sari FFFF00; tamamlanan yesil gibi).
  // Stil 154..157 = metin / tamSayi / ondalik / tarih Yesil'in aynisi, yalniz dolgu (fill 19) farkli.
  metinSari: 154,
  tamSayiSari: 155,
  ondalikSari: 156,
  tarihSari: 157,
  not: 11,
  toplamMetin: 12,
  toplamTamSayi: 13,
  toplamOndalik: 14,
  // Navlun tablosu (11.11.2026): acente bloklari sirayla A / B dolgu (operasyonun tablosundaki gibi)
  navBlokA: 15,
  navBlokB: 16,
  navAyA: 17,
  navAyB: 18,
  navTutarA: 19,
  navTutarB: 20,
  navOrtaA: 21,
  navOrtaB: 22,
  navGercekA: 23,
  navGercekB: 24,
  navHedef: 25,
  navBaslik: 26,
  sayfaBasligi: 27,
  // 23.11.2026 (operasyon tablosuyla karsilastirma: Evergreen 340 / ZIM 2964 cikis lokali HARIC): "$340 +lokal" turuncu italik
  navLokalHaricA: 28,
  navLokalHaricB: 29,
  // 27.11.2026 Gemi tahliye raporu (kullanici: "her seferinde kendini bu sekilde uretsin"): lacivert baslik, gun bandi,
  // fark bandi (|fark| <= 100 yesil · 101-300 sari · > 300 kirmizi; eksi kirmizi yazi), satis satiri mavi, kalan / % / fire durum renkleri
  gBaslik: 30,
  gMetin: 31,
  gMetinZ: 32,
  gOrta: 33,
  gOrtaZ: 34,
  gTarih: 35,
  gTarihZ: 36,
  gSayi: 37,
  gSayiZ: 38,
  gFarkOk: 39,
  gFarkUyari: 40,
  gFarkHata: 41,
  gSatisMetin: 42,
  gSatisOrta: 43,
  gSatisTarih: 44,
  gSatisSayi: 45,
  gSatisAlici: 46,
  gBekleyen: 47,
  gToplamMetin: 48,
  gToplamSayi: 49,
  gToplamFark: 50,
  gKpiEtiket: 51,
  gKpiSayi: 52,
  gKpiSiparis: 53,
  gKpiGelen: 54,
  gKpiFark: 55,
  gYuzdeOk: 56,
  gYuzdeHata: 57,
  gYuzde: 58,
  gFireOk: 59,
  gFireHata: 60,
  gKalanOk: 61,
  gKalanUyari: 62,
  gKalanHata: 63,
  gAliciAd: 64,
  gUnexAd: 65,
  gLejantOk: 66,
  gLejantUyari: 67,
  gLejantHata: 68,
  gLejantSatis: 69,
  // 02.12.2026 Siparis Listesi / Yukleme Plani (kullanici: "kusursuz, kaymasiz, profesyonel renklendirme"): lacivert
  // baslik, acik mavi bolum bandi; satir tonlari slStil(ton, tur) ile (75..99). Hucreler satir kaydirmaz (sabit yukseklik).
  slBaslik: 70,
  slBolum: 71,
  slHafta: 72,
  slAltBaslik: 73,
  slToplam: 74,
  // 08.12.2026 Navlun tablosu operasyon sablonu (Navlun_Tablosu_23.11.2026.xlsx): Calibri 11, kalin / ince cerceve (ntStil 100..131)
  ntKalin: 132,
  ntDuz: 133,
} as const;

/**
 * 08.12.2026 Siparis listesi para hucresi PARA BIRIMIYLE (kullanici: "Fiyat bilgisinde para birimi neyse gosterilecek;
 * USD veya EURO gibi"): "#,##0.00 USD" / "#,##0.00 EUR". Stil 134 + ton * 4 + para (USD, EUR, TRY, GBP); bilinmeyen para ->
 * slStil(ton, "para"). Dolgu / cerceve / hizalama slStil(ton, "para") ile AYNI.
 */
export const SL_PARALAR = ["USD", "EUR", "TRY", "GBP"] as const;
export function slPara(ton: SlTon, para: string | null | undefined): number {
  const p = (para || "USD").toUpperCase().replace(/^EURO$/, "EUR").replace(/^TL$/, "TRY");
  const i = (SL_PARALAR as readonly string[]).indexOf(p);
  return i < 0 ? slStil(ton, "para") : 134 + SL_TON.indexOf(ton) * SL_PARALAR.length + i;
}
const SL_TON_DOLGU: Record<SlTon, { fill: number; font: number }> = { beyaz: { fill: 0, font: 0 }, yesil: { fill: 17, font: 0 }, mavi: { fill: 18, font: 0 }, sari: { fill: 5, font: 0 }, gri: { fill: 6, font: 19 } };
const SL_PARA_XFS = (["beyaz", "yesil", "mavi", "sari", "gri"] as SlTon[]).map((ton) => SL_PARALAR.map((_, i) => {
  const d = SL_TON_DOLGU[ton];
  return `<xf numFmtId="${173 + i}" fontId="${d.font}" fillId="${d.fill}" borderId="4" xfId="0" applyNumberFormat="1"${d.font ? ` applyFont="1"` : ""}${d.fill ? ` applyFill="1"` : ""} applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>`;
}).join("")).join("");

/**
 * 08.12.2026 Navlun sablonu hucre stili: Calibri 11, cerceve kenarlari kalin (medium) / ince (thin); orta = yatay+dikey ortali.
 * Stil 100 + (orta ? 16 : 0) + sol 1 + sag 2 + ust 4 + alt 8 (kalin olan kenar).
 */
export type NtKenar = { l?: 0 | 1; r?: 0 | 1; t?: 0 | 1; b?: 0 | 1 };
export const ntStil = (k: NtKenar, orta = false): number => 100 + (orta ? 16 : 0) + (k.l ? 1 : 0) + (k.r ? 2 : 0) + (k.t ? 4 : 0) + (k.b ? 8 : 0);
const NT_KENAR = (kalin: boolean) => (kalin ? "medium" : "thin");
const NT_BORDERS = Array.from({ length: 16 }, (_, i) =>
  `<border><left style="${NT_KENAR(!!(i & 1))}"><color auto="1"/></left><right style="${NT_KENAR(!!(i & 2))}"><color auto="1"/></right><top style="${NT_KENAR(!!(i & 4))}"><color auto="1"/></top><bottom style="${NT_KENAR(!!(i & 8))}"><color auto="1"/></bottom><diagonal/></border>`).join("");
const NT_XFS = [false, true].map((orta) => Array.from({ length: 16 }, (_, i) =>
  `<xf numFmtId="0" fontId="21" fillId="0" borderId="${5 + i}" xfId="0" applyFont="1" applyBorder="1"${orta ? ` applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>` : "/>"}`).join("")).join("")
  + `<xf numFmtId="0" fontId="12" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="0" fontId="21" fillId="0" borderId="0" xfId="0" applyFont="1"/>`;

/** Siparis / plan satir tonlari: sevk edildi yesil (ice aktarma bunu "sevk edildi" tanir), rezervasyonlu mavi, on odeme sari, iptal gri */
export type SlTon = "beyaz" | "yesil" | "mavi" | "sari" | "gri";
export type SlTur = "metin" | "orta" | "para" | "tamSayi" | "tarih";
const SL_TON: SlTon[] = ["beyaz", "yesil", "mavi", "sari", "gri"];
const SL_TUR: SlTur[] = ["metin", "orta", "para", "tamSayi", "tarih"];
export const slStil = (ton: SlTon, tur: SlTur): number => 75 + SL_TON.indexOf(ton) * SL_TUR.length + SL_TUR.indexOf(tur);
/** Ton dolgulari (ARGB'siz) - test ve ice aktarma uyumu icin */
export const SL_TON_RENGI: Record<SlTon, string | null> = { beyaz: null, yesil: "C6EFCE", mavi: "DDEBF7", sari: "FFF2CC", gri: "EDEDED" };

/** f (08.12.2026): Excel formulu ("D5*E5"; basinda "=" yok); v onbellek degeri (Excel acilinca yeniden hesaplar). */
export type XlsxHucre = { v: string | number | Date | null | undefined; s?: number; f?: string };
const zoom = (z: number | undefined) => (z && Number.isFinite(z) ? Math.min(400, Math.max(10, Math.round(z))) : 90);
export type XlsxSayfa = {
  ad: string;
  sutunGenislik?: number[];
  satirlar: (XlsxHucre | null)[][];
  /** "A1:N1" gibi */
  birlestir?: string[];
  /** Dondurulan ilk serbest hucre ("D4" -> A:C sutunlari ve 1-3 satirlari sabit) */
  dondur?: string;
  /**
   * 23.11.2026 (kullanici: "Excel tablo halinde; ilk kaldigi yer karsilamali; basliklar gorunmeli"):
   * filtre: Excel filtre dugmeleri ("A1:P200"); baslangic: dosya acildiginda gorunen / secili ilk hucre ("A152");
   * yazdirBaslik: her basili sayfada tekrarlanan satirlar ("1:1").
   */
  filtre?: string;
  baslangic?: string;
  yazdirBaslik?: string;
  /** 27.11.2026: Excel izgara cizgileri gizli (renkli rapor kendi cercevesini cizer). */
  izgaraGizle?: boolean;
  /** 27.11.2026: yazdirirken sayfa genisligine sigdir (pageSetup fitToWidth=1 ancak fitToPage ile etkin olur). */
  genislikSigdir?: boolean;
  /**
   * 02.12.2026: sabit satir yuksekligi (pt). varsayilanYukseklik verilirse her satir bu yukseklikte yazilir (Excel uzun
   * metinde satiri kendiliginden buyutmez); satirYukseklik ile tek tek satirlar (0 tabanli sira) ayrica ayarlanir.
   */
  varsayilanYukseklik?: number;
  satirYukseklik?: Record<number, number>;
  /** 08.12.2026 acilistaki yakinlastirma yuzdesi (10..400; verilmezse 90) */
  yakinlastirma?: number;
  /** 08.12.2026 acilir liste dogrulamasi (sqref "Q1:X1", liste "Forwarders!$A$2:$A$8") */
  dogrulama?: { sqref: string; liste: string }[];
};

/** XML 1.0'da gecersiz kontrol karakterlerini atar (TAB, LF, CR kalir). */
const xmlTemiz = (s: string) => Array.from(s).filter((ch) => { const k = ch.charCodeAt(0); return k >= 32 || k === 9 || k === 10 || k === 13; }).join("");
export const kacis = (s: string) => xmlTemiz(s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"));

export function sutunHarfi(i: number): string {
  let s = "";
  let n = i + 1;
  while (n > 0) {
    const r = (n - 1) % 26;
    s = String.fromCharCode(65 + r) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

/** JS Date (veya "YYYY-MM-DD") -> Excel seri gunu (1900 sistemi, saat dilimi etkisiz). */
export function excelGunu(d: Date | string): number {
  if (typeof d === "string") {
    const [y, m, g] = d.slice(0, 10).split("-").map(Number);
    return (Date.UTC(y, m - 1, g) - Date.UTC(1899, 11, 30)) / 86400000;
  }
  return (Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - Date.UTC(1899, 11, 30)) / 86400000;
}

/** Excel sayfa adi: en fazla 31 karakter, : \ / ? * [ ] yok. */
export function sayfaAdi(ad: string): string {
  return (ad.replace(/[:\\/?*[\]]/g, "-").trim() || "Sayfa").slice(0, 31);
}

export function sayfaXml(s: XlsxSayfa): string {
  const cols = s.sutunGenislik?.length
    ? `<cols>${s.sutunGenislik.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join("")}</cols>`
    : "";
  const rows = s.satirlar.map((satir, r) => {
    const hucreler = satir.map((h, c) => {
      if (!h) return "";
      const ref = `${sutunHarfi(c)}${r + 1}`;
      const st = h.s ?? 0;
      const v = h.v;
      if (h.f) {
        const f = `<f>${kacis(h.f.replace(/^=/, ""))}</f>`;
        if (typeof v === "number" && Number.isFinite(v)) return `<c r="${ref}" s="${st}">${f}<v>${v}</v></c>`;
        if (typeof v === "string" && v !== "") return `<c r="${ref}" s="${st}" t="str">${f}<v>${kacis(v)}</v></c>`;
        return `<c r="${ref}" s="${st}">${f}</c>`;
      }
      if (v === null || v === undefined || v === "") return st ? `<c r="${ref}" s="${st}"/>` : "";
      if (v instanceof Date) return `<c r="${ref}" s="${st}"><v>${excelGunu(v)}</v></c>`;
      if (typeof v === "number") return Number.isFinite(v) ? `<c r="${ref}" s="${st}"><v>${v}</v></c>` : `<c r="${ref}" s="${st}"/>`;
      return `<c r="${ref}" s="${st}" t="inlineStr"><is><t xml:space="preserve">${kacis(String(v))}</t></is></c>`;
    }).join("");
    const ht = s.satirYukseklik?.[r] ?? s.varsayilanYukseklik;
    return ht ? `<row r="${r + 1}" ht="${ht}" customHeight="1">${hucreler}</row>` : `<row r="${r + 1}">${hucreler}</row>`;
  }).join("");
  const dm = s.dondur ? s.dondur.match(/^([A-Z]+)(\d+)$/) : null;
  const xSplit = dm ? dm[1].split("").reduce((t, h) => t * 26 + h.charCodeAt(0) - 64, 0) - 1 : 0;
  const ySplit = dm ? Number(dm[2]) - 1 : 0;
  // Acilis yeri: dondurulmus bolmede alt bolmenin ilk gorunen hucresi; donmamis sayfada sayfanin sol ust hucresi
  const bm = s.baslangic ? s.baslangic.match(/^([A-Z]+)(\d+)$/) : null;
  const basSatir = bm ? Math.max(Number(bm[2]), ySplit + 1) : 0;
  const ustSol = dm ? `${dm[1]}${bm ? basSatir : dm[2]}` : null;
  const aktifBolme = xSplit && ySplit ? "bottomRight" : xSplit ? "topRight" : "bottomLeft";
  const secim = bm ? `<selection${dm && (xSplit > 0 || ySplit > 0) ? ` pane="${aktifBolme}"` : ""} activeCell="${bm[1]}${basSatir}" sqref="${bm[1]}${basSatir}"/>` : "";
  const pane = dm && (xSplit > 0 || ySplit > 0)
    ? `<pane${xSplit ? ` xSplit="${xSplit}"` : ""}${ySplit ? ` ySplit="${ySplit}"` : ""} topLeftCell="${ustSol}" activePane="${aktifBolme}" state="frozen"/>`
    : "";
  const gorunum = `${pane}${secim}`;
  const viewUst = !pane && bm ? ` topLeftCell="${bm[1]}${basSatir}"` : "";
  const filtre = s.filtre && /^[A-Z]+\d+:[A-Z]+\d+$/.test(s.filtre) ? `<autoFilter ref="${s.filtre}"/>` : "";
  const merge = s.birlestir?.length ? `<mergeCells count="${s.birlestir.length}">${s.birlestir.map((m) => `<mergeCell ref="${m}"/>`).join("")}</mergeCells>` : "";
  const dv = s.dogrulama?.length
    ? `<dataValidations count="${s.dogrulama.length}">${s.dogrulama.map((d) => `<dataValidation type="list" allowBlank="1" showInputMessage="1" showErrorMessage="1" sqref="${kacis(d.sqref)}"><formula1>${kacis(d.liste)}</formula1></dataValidation>`).join("")}</dataValidations>`
    : "";
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">${s.genislikSigdir ? `<sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>` : ""}<sheetViews><sheetView workbookViewId="0"${s.izgaraGizle ? ` showGridLines="0"` : ""} zoomScale="${zoom(s.yakinlastirma)}" zoomScaleNormal="${zoom(s.yakinlastirma)}"${viewUst}${gorunum ? `>${gorunum}</sheetView>` : "/>"}</sheetViews><sheetFormatPr defaultRowHeight="${s.varsayilanYukseklik ?? 15}"${s.varsayilanYukseklik ? ` customHeight="1"` : ""}/>${cols}<sheetData>${rows}</sheetData>${filtre}${merge}${dv}<pageMargins left="0.3" right="0.3" top="0.4" bottom="0.4" header="0.2" footer="0.2"/><pageSetup paperSize="9" orientation="landscape" fitToWidth="1" fitToHeight="0"/></worksheet>`;
}

export const STIL_XML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<numFmts count="13"><numFmt numFmtId="164" formatCode="#,##0"/><numFmt numFmtId="165" formatCode="#,##0.00##"/><numFmt numFmtId="166" formatCode="dd\\.mm\\.yyyy"/><numFmt numFmtId="167" formatCode="&quot;$&quot;#,##0"/><numFmt numFmtId="168" formatCode="&quot;$&quot;#,##0&quot; +lokal&quot;"/><numFmt numFmtId="169" formatCode="+#,##0;[Red]\\-#,##0;0"/><numFmt numFmtId="170" formatCode="0.0&quot;%&quot;"/><numFmt numFmtId="171" formatCode="0.000&quot;%&quot;"/><numFmt numFmtId="172" formatCode="#,##0.00"/><numFmt numFmtId="173" formatCode="#,##0.00\\ &quot;USD&quot;"/><numFmt numFmtId="174" formatCode="#,##0.00\\ &quot;EUR&quot;"/><numFmt numFmtId="175" formatCode="#,##0.00\\ &quot;TRY&quot;"/><numFmt numFmtId="176" formatCode="#,##0.00\\ &quot;GBP&quot;"/></numFmts>
<fonts count="22"><font><sz val="10"/><name val="Calibri"/></font><font><b/><sz val="12"/><name val="Calibri"/></font><font><b/><sz val="10"/><name val="Calibri"/></font><font><i/><sz val="9"/><color rgb="FF555555"/><name val="Calibri"/></font><font><b/><sz val="10"/><color rgb="FF047857"/><name val="Calibri"/></font><font><b/><sz val="14"/><color rgb="FF283474"/><name val="Calibri"/></font><font><i/><sz val="10"/><color rgb="FFC2410C"/><name val="Calibri"/></font><font><b/><sz val="10"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font><font><sz val="10"/><color rgb="FF166534"/><name val="Calibri"/></font><font><sz val="10"/><color rgb="FF92400E"/><name val="Calibri"/></font><font><b/><sz val="10"/><color rgb="FFB91C1C"/><name val="Calibri"/></font><font><b/><sz val="10"/><color rgb="FF1D4ED8"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FF047857"/><name val="Calibri"/></font><font><b/><sz val="10"/><color rgb="FF374151"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FF1F2937"/><name val="Calibri"/></font><font><b/><sz val="10"/><color rgb="FF166534"/><name val="Calibri"/></font><font><b/><sz val="10"/><color rgb="FF92400E"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FF1F3864"/><name val="Calibri"/></font><font><sz val="10"/><color rgb="FF7F7F7F"/><name val="Calibri"/></font><font><b/><sz val="10"/><color rgb="FF1F3864"/><name val="Calibri"/></font><font><sz val="11"/><name val="Calibri"/></font></fonts>
<fills count="20"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFD9D9D9"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FF92D050"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFF2F2F2"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFFFF2CC"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFEDEDED"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FF1F2937"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFDCFCE7"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFFEF3C7"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFFEE2E2"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFEFF6FF"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFF8FAFC"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFE5E7EB"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFF3F4F6"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FF1F3864"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFD9E1F2"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFC6EFCE"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFDDEBF7"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFFFFF00"/><bgColor indexed="64"/></patternFill></fill></fills>
<borders count="21"><border><left/><right/><top/><bottom/><diagonal/></border><border><left style="thin"><color rgb="FF808080"/></left><right style="thin"><color rgb="FF808080"/></right><top style="thin"><color rgb="FF808080"/></top><bottom style="thin"><color rgb="FF808080"/></bottom><diagonal/></border><border><left style="thin"><color rgb="FFD1D5DB"/></left><right style="thin"><color rgb="FFD1D5DB"/></right><top style="thin"><color rgb="FFD1D5DB"/></top><bottom style="thin"><color rgb="FFD1D5DB"/></bottom><diagonal/></border><border><left style="thin"><color rgb="FFD1D5DB"/></left><right style="thin"><color rgb="FFD1D5DB"/></right><top style="medium"><color rgb="FF1F2937"/></top><bottom style="medium"><color rgb="FF1F2937"/></bottom><diagonal/></border><border><left style="thin"><color rgb="FFBFBFBF"/></left><right style="thin"><color rgb="FFBFBFBF"/></right><top style="thin"><color rgb="FFBFBFBF"/></top><bottom style="thin"><color rgb="FFBFBFBF"/></bottom><diagonal/></border>${NT_BORDERS}</borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="158">
<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
<xf numFmtId="0" fontId="2" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf>
<xf numFmtId="164" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment vertical="center"/></xf>
<xf numFmtId="165" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment vertical="center"/></xf>
<xf numFmtId="166" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
<xf numFmtId="0" fontId="0" fillId="3" borderId="1" xfId="0" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf>
<xf numFmtId="164" fontId="0" fillId="3" borderId="1" xfId="0" applyNumberFormat="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center"/></xf>
<xf numFmtId="165" fontId="0" fillId="3" borderId="1" xfId="0" applyNumberFormat="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center"/></xf>
<xf numFmtId="166" fontId="0" fillId="3" borderId="1" xfId="0" applyNumberFormat="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
<xf numFmtId="0" fontId="3" fillId="0" borderId="0" xfId="0" applyFont="1"/>
<xf numFmtId="0" fontId="2" fillId="4" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
<xf numFmtId="164" fontId="2" fillId="4" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center"/></xf>
<xf numFmtId="165" fontId="2" fillId="4" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center"/></xf>
<xf numFmtId="0" fontId="1" fillId="5" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
<xf numFmtId="0" fontId="1" fillId="6" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
<xf numFmtId="0" fontId="2" fillId="5" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
<xf numFmtId="0" fontId="2" fillId="6" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
<xf numFmtId="167" fontId="0" fillId="5" borderId="1" xfId="0" applyNumberFormat="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
<xf numFmtId="167" fontId="0" fillId="6" borderId="1" xfId="0" applyNumberFormat="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
<xf numFmtId="0" fontId="0" fillId="5" borderId="1" xfId="0" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
<xf numFmtId="0" fontId="0" fillId="6" borderId="1" xfId="0" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
<xf numFmtId="167" fontId="4" fillId="5" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
<xf numFmtId="167" fontId="4" fillId="6" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
<xf numFmtId="167" fontId="2" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
<xf numFmtId="0" fontId="2" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
<xf numFmtId="0" fontId="5" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment vertical="center"/></xf>
<xf numFmtId="168" fontId="6" fillId="5" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
<xf numFmtId="168" fontId="6" fillId="6" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
<xf numFmtId="0" fontId="7" fillId="7" borderId="2" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
<xf numFmtId="0" fontId="0" fillId="0" borderId="2" xfId="0" applyBorder="1" applyAlignment="1"><alignment vertical="center"/></xf>
<xf numFmtId="0" fontId="0" fillId="12" borderId="2" xfId="0" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center"/></xf>
<xf numFmtId="0" fontId="0" fillId="0" borderId="2" xfId="0" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
<xf numFmtId="0" fontId="0" fillId="12" borderId="2" xfId="0" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
<xf numFmtId="166" fontId="0" fillId="0" borderId="2" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
<xf numFmtId="166" fontId="0" fillId="12" borderId="2" xfId="0" applyNumberFormat="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
<xf numFmtId="164" fontId="0" fillId="0" borderId="2" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment vertical="center"/></xf>
<xf numFmtId="164" fontId="0" fillId="12" borderId="2" xfId="0" applyNumberFormat="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center"/></xf>
<xf numFmtId="169" fontId="8" fillId="8" borderId="2" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center"/></xf>
<xf numFmtId="169" fontId="9" fillId="9" borderId="2" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center"/></xf>
<xf numFmtId="169" fontId="10" fillId="10" borderId="2" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center"/></xf>
<xf numFmtId="0" fontId="0" fillId="11" borderId="2" xfId="0" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center"/></xf>
<xf numFmtId="0" fontId="0" fillId="11" borderId="2" xfId="0" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
<xf numFmtId="166" fontId="0" fillId="11" borderId="2" xfId="0" applyNumberFormat="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
<xf numFmtId="164" fontId="0" fillId="11" borderId="2" xfId="0" applyNumberFormat="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center"/></xf>
<xf numFmtId="0" fontId="11" fillId="11" borderId="2" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center"/></xf>
<xf numFmtId="0" fontId="9" fillId="9" borderId="2" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center"/></xf>
<xf numFmtId="0" fontId="12" fillId="13" borderId="3" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center"/></xf>
<xf numFmtId="164" fontId="12" fillId="13" borderId="3" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center"/></xf>
<xf numFmtId="169" fontId="12" fillId="13" borderId="3" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center"/></xf>
<xf numFmtId="0" fontId="14" fillId="14" borderId="2" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf>
<xf numFmtId="164" fontId="12" fillId="0" borderId="2" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
<xf numFmtId="164" fontId="15" fillId="0" borderId="2" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
<xf numFmtId="164" fontId="13" fillId="0" borderId="2" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
<xf numFmtId="169" fontId="12" fillId="0" borderId="2" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
<xf numFmtId="170" fontId="16" fillId="8" borderId="2" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
<xf numFmtId="170" fontId="10" fillId="10" borderId="2" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
<xf numFmtId="170" fontId="12" fillId="0" borderId="2" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
<xf numFmtId="171" fontId="16" fillId="8" borderId="2" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
<xf numFmtId="171" fontId="10" fillId="10" borderId="2" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
<xf numFmtId="164" fontId="16" fillId="8" borderId="2" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
<xf numFmtId="164" fontId="17" fillId="9" borderId="2" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
<xf numFmtId="164" fontId="10" fillId="10" borderId="2" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
<xf numFmtId="0" fontId="11" fillId="0" borderId="2" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf>
<xf numFmtId="0" fontId="2" fillId="0" borderId="2" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf>
<xf numFmtId="0" fontId="0" fillId="8" borderId="2" xfId="0" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center"/></xf>
<xf numFmtId="0" fontId="0" fillId="9" borderId="2" xfId="0" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center"/></xf>
<xf numFmtId="0" fontId="0" fillId="10" borderId="2" xfId="0" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center"/></xf>
<xf numFmtId="0" fontId="0" fillId="11" borderId="2" xfId="0" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center"/></xf>
<xf numFmtId="0" fontId="7" fillId="15" borderId="4" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
<xf numFmtId="0" fontId="18" fillId="16" borderId="4" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center"/></xf>
<xf numFmtId="0" fontId="7" fillId="15" borderId="4" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center"/></xf>
<xf numFmtId="0" fontId="20" fillId="16" borderId="4" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
<xf numFmtId="164" fontId="20" fillId="16" borderId="4" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
<xf numFmtId="0" fontId="0" fillId="0" borderId="4" xfId="0" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center"/></xf>
<xf numFmtId="0" fontId="0" fillId="0" borderId="4" xfId="0" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
<xf numFmtId="172" fontId="0" fillId="0" borderId="4" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
<xf numFmtId="164" fontId="0" fillId="0" borderId="4" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
<xf numFmtId="166" fontId="0" fillId="0" borderId="4" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
<xf numFmtId="0" fontId="0" fillId="17" borderId="4" xfId="0" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center"/></xf>
<xf numFmtId="0" fontId="0" fillId="17" borderId="4" xfId="0" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
<xf numFmtId="172" fontId="0" fillId="17" borderId="4" xfId="0" applyNumberFormat="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
<xf numFmtId="164" fontId="0" fillId="17" borderId="4" xfId="0" applyNumberFormat="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
<xf numFmtId="166" fontId="0" fillId="17" borderId="4" xfId="0" applyNumberFormat="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
<xf numFmtId="0" fontId="0" fillId="18" borderId="4" xfId="0" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center"/></xf>
<xf numFmtId="0" fontId="0" fillId="18" borderId="4" xfId="0" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
<xf numFmtId="172" fontId="0" fillId="18" borderId="4" xfId="0" applyNumberFormat="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
<xf numFmtId="164" fontId="0" fillId="18" borderId="4" xfId="0" applyNumberFormat="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
<xf numFmtId="166" fontId="0" fillId="18" borderId="4" xfId="0" applyNumberFormat="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
<xf numFmtId="0" fontId="0" fillId="5" borderId="4" xfId="0" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center"/></xf>
<xf numFmtId="0" fontId="0" fillId="5" borderId="4" xfId="0" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
<xf numFmtId="172" fontId="0" fillId="5" borderId="4" xfId="0" applyNumberFormat="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
<xf numFmtId="164" fontId="0" fillId="5" borderId="4" xfId="0" applyNumberFormat="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
<xf numFmtId="166" fontId="0" fillId="5" borderId="4" xfId="0" applyNumberFormat="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
<xf numFmtId="0" fontId="19" fillId="6" borderId="4" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center"/></xf>
<xf numFmtId="0" fontId="19" fillId="6" borderId="4" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
<xf numFmtId="172" fontId="19" fillId="6" borderId="4" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
<xf numFmtId="164" fontId="19" fillId="6" borderId="4" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
<xf numFmtId="166" fontId="19" fillId="6" borderId="4" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
${NT_XFS}${SL_PARA_XFS}<xf numFmtId="0" fontId="0" fillId="19" borderId="1" xfId="0" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf><xf numFmtId="164" fontId="0" fillId="19" borderId="1" xfId="0" applyNumberFormat="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center"/></xf><xf numFmtId="165" fontId="0" fillId="19" borderId="1" xfId="0" applyNumberFormat="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center"/></xf><xf numFmtId="166" fontId="0" fillId="19" borderId="1" xfId="0" applyNumberFormat="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
</cellXfs>
<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>`;


/** Filtre ve yazdirma basligi icin Excel'in gizli tanimli adlari (filtre dugmeleri ve basliklarin her sayfada basilmasi). */
function tanimliAdlar(sayfalar: XlsxSayfa[], adlar: string[]): string {
  const mutlak = (ref: string) => ref.split(":").map((x) => x.replace(/^([A-Z]+)(\d+)$/, "$$$1$$$2")).join(":");
  const tirnak = (ad: string) => `'${ad.replace(/'/g, "''")}'`;
  const liste: string[] = [];
  sayfalar.forEach((s, i) => {
    if (s.filtre && /^[A-Z]+\d+:[A-Z]+\d+$/.test(s.filtre)) liste.push(`<definedName name="_xlnm._FilterDatabase" localSheetId="${i}" hidden="1">${kacis(`${tirnak(adlar[i])}!${mutlak(s.filtre)}`)}</definedName>`);
    const yb = s.yazdirBaslik?.match(/^(\d+):(\d+)$/);
    if (yb) liste.push(`<definedName name="_xlnm.Print_Titles" localSheetId="${i}">${kacis(`${tirnak(adlar[i])}!$${yb[1]}:$${yb[2]}`)}</definedName>`);
  });
  return liste.length ? `<definedNames>${liste.join("")}</definedNames>` : "";
}

/** .xlsx paketinin dosyalari (yol + icerik). Paketleme (zip) cagirana kalir: web'de jszip, edge'de npm:jszip. */
export function xlsxParcalari(sayfalar: XlsxSayfa[]): { yol: string; icerik: string }[] {
  const adlar = sayfalar.map((s) => sayfaAdi(s.ad));
  const p: { yol: string; icerik: string }[] = [];
  const file = (yol: string, icerik: string) => p.push({ yol, icerik });
  file("[Content_Types].xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${adlar.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join("")}</Types>`);
  file("_rels/.rels", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`);
  file("xl/workbook.xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><bookViews><workbookView activeTab="0"/></bookViews><sheets>${adlar.map((a, i) => `<sheet name="${kacis(a)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}</sheets>${tanimliAdlar(sayfalar, adlar)}</workbook>`);
  file("xl/_rels/workbook.xml.rels", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${adlar.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join("")}<Relationship Id="rId${adlar.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`);
  file("xl/styles.xml", STIL_XML);
  sayfalar.forEach((s, i) => file(`xl/worksheets/sheet${i + 1}.xml`, sayfaXml(s)));
  return p;
}
