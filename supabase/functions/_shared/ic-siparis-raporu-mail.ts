/**
 * Ic Piyasa Siparis Raporu MAILI (03.12.2026) - SAF (Deno / Next bagimliligi yok).
 * Kullanici: "'Siparis raporu ve ozet rapor ektedir.' seklinde UNEX AI mail olarak iletmeli ... Volkan Bey'e gonderilen
 * konsimento maili temasinda." -> ortak operasyon kalibi (operasyon-mail.ts; konsimento hatirlatma tasarimi AYNEN):
 * lacivert bant + seftali cizgi, logo, ust etiket, (test seridi), giris, bilgi tablosu, dugmeler, alt not.
 * Ekler edge'de: Excel (Siparis Alim Raporu, ekrandaki "Excel Indir" ile ayni) + ozet PDF (ic-siparis-raporu-ozet.ts).
 */
import { operasyonMailHtml, opKacis } from "./operasyon-mail.ts";
import { tamamlananEtiketi, tonSayi, type OzetVeri } from "./ic-siparis-raporu-ozet.ts";

export const IC_RAPOR_SITE = "https://ihracatasistanim.com";

const gunYazi = (iso: string) => {
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${m[3]}.${m[2]}.${m[1]}` : iso;
};

export function icSiparisRaporKonusu(gun: string, test: boolean): string {
  return `${test ? "[TEST] " : ""}İç Piyasa Sipariş Raporu · ${gunYazi(gun)}`;
}

export type IcRaporMailSecenegi = {
  test: boolean;
  /** Canli alicilar (test seridinde "canlida alici" olarak yazilir) */
  canliAlicilar: string[];
  canliCc: string[];
  excelAdi: string;
  pdfAdi: string;
};

export function icSiparisRaporHtml(v: OzetVeri, s: IcRaporMailSecenegi): string {
  const b = (x: string) => `<b>${opKacis(x)}</b>`;
  const testMetni = s.test
    ? `TEST · Bu e-posta yalnızca test adresine gönderildi. ${s.canliAlicilar.length
      ? `Canlıda alıcı: ${s.canliAlicilar.join(", ")}${s.canliCc.length ? ` · CC: ${s.canliCc.join(", ")}` : ""}`
      : "Canlı alıcı henüz tanımlı değil (Ayarlar > Rapor Alıcıları)."}`
    : null;
  const bilgiler: [string, string][] = [
    ["Açık satış", v.satisAcik.length
      ? `${b(`${v.satisAcik.length} sipariş`)} · ${opKacis(tonSayi(v.satisBekleyenKg))} t bekleyen · ${opKacis(tonSayi(v.satisSevkKg))} t sevk edildi`
      : "Açık satış siparişi yok"],
    ["Açık alış", v.alisAcik.length
      ? `${b(`${v.alisAcik.length} sipariş`)} · ${opKacis(tonSayi(v.alisBekleyenKg))} t teslim alınacak`
      : "Açık alış siparişi yok"],
    [tamamlananEtiketi(v.tamamlananGun), `${v.satisTamam.length} satış · ${v.alisTamam.length} alış`],
    ["Ekler", `${opKacis(s.excelAdi)}<br>${opKacis(s.pdfAdi)}`],
  ];
  return operasyonMailHtml({
    site: IC_RAPOR_SITE,
    ustEtiket: "UNEX GIDA · İÇ PİYASA",
    baslik: "İç Piyasa Sipariş Raporu",
    testMetni,
    girisHtml: `Sipariş raporu ve özet rapor ektedir. <span style="color:#64748B;">(${opKacis(gunYazi(v.gun))} itibarıyla)</span>`,
    bilgiler,
    dugmeler: [
      { metin: "Sipariş Raporunu Aç", href: `${IC_RAPOR_SITE}/ic-piyasa/rapor`, birincil: true },
      { metin: "İş Emirleri", href: `${IC_RAPOR_SITE}/ic-piyasa/is-emirleri` },
    ],
    altNotHtml: "Bu rapor UNEX-AI tarafından sistem kayıtlarından hazırlandı; rakamlar Sipariş Raporu ekranıyla aynıdır. Excel tüm satırları, PDF özet ve sipariş kartlarını içerir.",
  });
}
