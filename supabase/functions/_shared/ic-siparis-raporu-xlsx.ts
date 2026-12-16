/**
 * Satis & Alis Siparis Raporu -> Excel SAYFASI (30.10.2026; 03.12.2026'da uygulama + edge ortak modulu). Lojistigin
 * Excel'iyle AYNI duzen: tek sayfa (adi rapor gunu "27.10.2026"), ustte SATIS, altta ALIS tablosu; tamamlanan satir YESIL.
 * Sona "SİSTEM NO" (IE / AS) eklendi. Ekrandaki "Excel İndir" ve mail eki (edge ic-siparis-rapor) AYNI dosyayi uretir.
 * 16.12.2026 (kullanici): "indir dediginde otomatik olarak %94 acilmali ... yuklemesi devam edenler sari isaretlenmeli":
 *   acilis yakinlastirmasi %94; sevki / teslimi BASLAMIS ama tamamlanmamis satir SARI (tamamlanan yesil kalir).
 */
import { XS, type XlsxHucre, type XlsxSayfa } from "./xlsx-yaz.ts";
import { PARA_SEMBOL, type RaporAlisSatiri, type RaporSatisSatiri } from "./ic-siparis-raporu.ts";

/** Dosya adi ASCII: Chromium Turkce harfli download adini reddedebiliyor (30.10.2026) */
export function raporExcelAdi(gun: string): string {
  const [y, m, d] = gun.split("-");
  return `${d}.${m}.${y}_SIPARIS_ALIM_RAPORU.xlsx`;
}

const SATIS_BASLIK = ["No", "FİŞ TARİHİ", "CARİ HESAP ÜNVANI", "SİPARİŞ NO", "MALZEME AÇIKLAMASI", "BİRİM", "SİPARİŞ MİKTARI (KG)", "SEVK EDİLEN (KG)", "BEKLEYEN (KG)", "BİRİM FİYAT", "VADE", "TOPLAM TUTAR", "TERMİN", "TESLİM / SATIŞ", "SİSTEM NO"];
const ALIS_BASLIK = ["No", "FİŞ TARİHİ", "CARİ HESAP ÜNVANI", "SİPARİŞ NO", "MALZEME AÇIKLAMASI", "BİRİM", "SİPARİŞ MİKTARI (KG)", "TESLİM ALINAN (KG)", "BEKLEYEN (KG)", "BİRİM FİYAT", "VADE", "TERMİN", "TESLİM / ALIM", "TOPLAM TUTAR", "SİSTEM NO"];
const SON_SUTUN = "O";

type Ton = "tamam" | "devam" | "bekliyor";
/** Satir tonu: tamamlanan yesil; sevk / teslim baslamis (gerceklesen > 0) ama bitmemis SARI; digerleri boyasiz. */
export function raporSatirTonu(tamamlandi: boolean, gerceklesenKg: number | null | undefined): Ton {
  if (tamamlandi) return "tamam";
  return (gerceklesenKg ?? 0) > 0 ? "devam" : "bekliyor";
}
const STIL = {
  metin: { tamam: XS.metinYesil, devam: XS.metinSari, bekliyor: XS.metin },
  tamSayi: { tamam: XS.tamSayiYesil, devam: XS.tamSayiSari, bekliyor: XS.tamSayi },
  ondalik: { tamam: XS.ondalikYesil, devam: XS.ondalikSari, bekliyor: XS.ondalik },
  tarih: { tamam: XS.tarihYesil, devam: XS.tarihSari, bekliyor: XS.tarih },
} as const;

export function raporSayfasi(gun: string, satis: RaporSatisSatiri[], alis: RaporAlisSatiri[], alisDahil: boolean): XlsxSayfa {
  const [y, m, d] = gun.split("-");
  const satirlar: (XlsxHucre | null)[][] = [];
  const birlestir: string[] = [];
  const baslikEkle = (metin: string) => {
    satirlar.push([{ v: metin, s: XS.baslik }]);
    birlestir.push(`A${satirlar.length}:${SON_SUTUN}${satirlar.length}`);
  };

  // ---- SATIS ----
  baslikEkle("SATIŞ SİPARİŞ RAPORU (AKTİF BEKLEYEN & TAMAMLANAN)");
  satirlar.push(SATIS_BASLIK.map((b) => ({ v: b, s: XS.tabloBaslik })));
  satis.forEach((s, i) => {
    const t = raporSatirTonu(s.tamamlandi, s.sevkKg);
    satirlar.push([
      { v: i + 1, s: STIL.tamSayi[t] },
      { v: s.fisTarihi ? new Date(`${s.fisTarihi}T12:00:00`) : null, s: STIL.tarih[t] },
      { v: s.cari, s: STIL.metin[t] },
      { v: s.siparisNo, s: STIL.metin[t] },
      { v: s.malzeme, s: STIL.metin[t] },
      { v: s.birim, s: STIL.metin[t] },
      s.siparisKg !== null
        ? { v: s.siparisKg, s: STIL.tamSayi[t] }
        : { v: s.siparisArac ? `${s.siparisArac} ARAÇ` : "", s: STIL.metin[t] },
      { v: s.sevkKg, s: STIL.tamSayi[t] },
      { v: s.bekleyenKg, s: STIL.tamSayi[t] },
      { v: s.birimFiyat, s: STIL.ondalik[t] },
      { v: s.vade, s: STIL.metin[t] },
      { v: s.tutar, s: STIL.ondalik[t] },
      { v: s.termin, s: STIL.metin[t] },
      { v: s.teslim, s: STIL.metin[t] },
      { v: s.kayitNo, s: STIL.metin[t] },
    ]);
  });
  if (!satis.length) satirlar.push([{ v: "Aktif satış siparişi yok.", s: XS.not }]);
  satirlar.push([]);
  satirlar.push([null, { v: "NOT:", s: XS.not }, { v: "Tamamlanan sipariş satırı yeşil, yüklemesi / teslimi devam eden satır sarı boyalıdır.", s: XS.not }]);
  satirlar.push([]);

  // ---- ALIS ----
  if (alisDahil) {
    baslikEkle("ALIŞ SİPARİŞ RAPORU (AKTİF BEKLEYEN & TAMAMLANAN)");
    satirlar.push(ALIS_BASLIK.map((b) => ({ v: b, s: XS.tabloBaslik })));
    alis.forEach((a, i) => {
      const t = raporSatirTonu(a.tamamlandi, a.alinanKg);
      const tl = a.paraBirimi === "TRY";
      satirlar.push([
        { v: i + 1, s: STIL.tamSayi[t] },
        { v: a.fisTarihi ? new Date(`${a.fisTarihi}T12:00:00`) : null, s: STIL.tarih[t] },
        { v: a.cari, s: STIL.metin[t] },
        { v: a.siparisNo, s: STIL.metin[t] },
        { v: a.malzeme, s: STIL.metin[t] },
        { v: a.birim, s: STIL.metin[t] },
        { v: a.siparisKg, s: STIL.tamSayi[t] },
        { v: a.alinanKg, s: STIL.tamSayi[t] },
        { v: a.bekleyenKg, s: STIL.tamSayi[t] },
        tl || a.birimFiyat === null
          ? { v: a.birimFiyat, s: STIL.ondalik[t] }
          : { v: `${a.birimFiyat.toLocaleString("tr-TR", { maximumFractionDigits: 4 })} ${PARA_SEMBOL[a.paraBirimi]}`, s: STIL.metin[t] },
        { v: a.vade, s: STIL.metin[t] },
        { v: a.termin ? new Date(`${a.termin}T12:00:00`) : null, s: STIL.tarih[t] },
        { v: a.teslim, s: STIL.metin[t] },
        tl || a.tutar === null
          ? { v: a.tutar, s: STIL.ondalik[t] }
          : { v: `${a.tutar.toLocaleString("tr-TR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${PARA_SEMBOL[a.paraBirimi]}`, s: STIL.metin[t] },
        { v: a.kayitNo, s: STIL.metin[t] },
      ]);
    });
    if (!alis.length) satirlar.push([{ v: "Aktif alış siparişi yok.", s: XS.not }]);
  }

  return {
    ad: `${d}.${m}.${y}`,
    sutunGenislik: [5, 11, 34, 22, 24, 7, 14, 14, 13, 11, 10, 16, 12, 14, 13],
    satirlar,
    birlestir,
    yakinlastirma: 94,
  };
}
