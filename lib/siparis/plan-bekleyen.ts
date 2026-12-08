/**
 * YUKLEME PLANI - REZERVASYON BEKLEYEN SIPARISLER paneli (21.11.2026). Saf hesap (veri / ag yok).
 * Test: tests/plan-bekleyen.test.ts.
 *
 * Kullanici: "On odeme alinan musteriler yukleme planinda ust kisimda belirtilmeli ve son alinan navlun fiyatlari ile
 * varis limanlari - transit sure ve free time bilgisi ile gosterilmeli. Ve yaninda ilgili proformaya rezervasyon
 * eklenebilmeli."
 *
 *  - Navlun: navlun_teklifleri (Navlun Bildirimi'nin okudugu acente teklifleri). Liman eslesmesi Kontrol Merkezi /
 *    Navlun haritasiyla ayni kural (limanAnahtari + es adlar + koordinat listesi). Acente basina EN SON teklif
 *    (20'DC onceligi), ucuzdan pahaliya.
 *  - Aksiyon (rezervasyon sistemde ihracat dosyasina eklenir):
 *      rezervasyonsuz acik dosya var  -> "Rezervasyon ekle"  (dosya > Rezervasyon > yeni)
 *      devam eden siparis takibi var  -> "Sevkiyat aç"       (03.12.2026: Siparis Listesi'nde sevkiyat secimi penceresi)
 *      sistem proformasi var          -> "Dosya aç"          (Proforma Yukle ?otomatik=1; sonra rezervasyon)
 *      hicbiri (Excel'den gelen)      -> "Proforma yükle"
 */
import { limanAnahtari } from "@/lib/liman-anahtari";
import { limanKonumu } from "@/lib/liman-koordinat";
import { bookingAdresEki } from "@/lib/siparis-devam";

export type NavlunTeklifi = {
  /** navlun_teklifleri.id (02.12.2026: panelden tutar / free time / transit duzeltmesi icin) */
  id?: string;
  tur: string;
  liman: string | null;
  liman_anahtar: string | null;
  acente: string | null;
  tutar: number | null;
  para_birimi: string | null;
  ekipman: string | null;
  free_time_gun: number | null;
  transit_gun: string | null;
  tarih: string;
};

export type LimanNavlunu = {
  id?: string;
  acente: string;
  tutar: number;
  para: string;
  ekipman: string | null;
  freeTime: number | null;
  transit: string | null;
  tarih: string;
};

/** Navlun teklifinin ve plan varis limaninin ORTAK anahtari (koordinat listesindeki ad; yoksa sade anahtar). */
export function navlunLimanAnahtari(ad: string | null | undefined): string {
  const a = limanAnahtari(ad || "");
  if (!a) return "";
  return limanKonumu(a)?.anahtar || a;
}

/** Limanin son teklifleri: acente basina en son (20'DC once), ucuzdan pahaliya; en fazla `enFazla`. */
export function limanNavlunlari(teklifler: NavlunTeklifi[], varisLimani: string | null | undefined, enFazla = 3): LimanNavlunu[] {
  const hedef = navlunLimanAnahtari(varisLimani);
  if (!hedef) return [];
  const acenteBasina = new Map<string, NavlunTeklifi>();
  for (const t of teklifler) {
    if (t.tutar === null || !(t.tutar > 0) || !t.acente) continue;
    if (t.tur !== "teklif" && t.tur !== "karsi_teklif") continue;
    const k = navlunLimanAnahtari(t.liman_anahtar || t.liman);
    if (k !== hedef) continue;
    const a = t.acente.trim();
    const onceki = acenteBasina.get(a);
    const yirmi = (x: NavlunTeklifi) => ((x.ekipman || "").toUpperCase().startsWith("20") ? 1 : 0);
    if (!onceki || yirmi(t) > yirmi(onceki) || (yirmi(t) === yirmi(onceki) && t.tarih > onceki.tarih)) acenteBasina.set(a, t);
  }
  return Array.from(acenteBasina.entries())
    .map(([acente, t]) => ({ id: t.id, acente, tutar: t.tutar as number, para: t.para_birimi || "USD", ekipman: t.ekipman, freeTime: t.free_time_gun, transit: t.transit_gun, tarih: t.tarih }))
    .sort((x, y) => x.tutar - y.tutar || y.tarih.localeCompare(x.tarih))
    .slice(0, enFazla);
}

export type BekleyenDurum = {
  proforma_no: string;
  proforma_id: string | null;
  dosya: { id: string; dosya_no: string } | null;
  ana_siparis: { id: string; proforma_no: string } | null;
};

export type BekleyenAksiyon = {
  tur: "rezervasyon" | "sevkiyat" | "dosya_ac" | "proforma_yukle"; etiket: string; href: string; aciklama: string;
  /** 03.12.2026 "sevkiyat": siparis takibinin proformasi (Excel satirinin proformasi farkli olabilir; eslestirme) */
  siparisProforma?: string;
};

export function bekleyenAksiyonu(d: BekleyenDurum | undefined, proformaNo: string | null): BekleyenAksiyon {
  if (d?.dosya) {
    return { tur: "rezervasyon", etiket: "Rezervasyon ekle", href: `/dosya/${encodeURIComponent(d.dosya.id)}?tab=rezervasyon&action=new`,
      aciklama: `${d.dosya.dosya_no} açık, rezervasyonu yok` };
  }
  if (d?.ana_siparis) {
    // 03.12.2026: Siparis Listesi'nde acilir (Ihracatlar "Devam Eden Siparisler" kaldirildi; components/siparis/sevkiyat-ac-penceresi.tsx)
    return { tur: "sevkiyat", etiket: "Sevkiyat aç", href: `/siparisler?sevkiyat=${encodeURIComponent(d.ana_siparis.proforma_no)}`,
      aciklama: "Sipariş takibinde; sıradaki sevkiyatın dosyası açılır", siparisProforma: d.ana_siparis.proforma_no };
  }
  if (d?.proforma_id) {
    return { tur: "dosya_ac", etiket: "Dosya aç", href: `/yeni-dosya?proforma=${encodeURIComponent(d.proforma_id)}&otomatik=1`,
      aciklama: "Proforma sistemde; dosya açılınca rezervasyon eklenir" };
  }
  return { tur: "proforma_yukle", etiket: "Proforma yükle", href: "/yeni-dosya",
    aciklama: proformaNo ? `${proformaNo} sistemde yok (Excel'den); PDF'i yükleyip dosya açın` : "Proforma PDF'ini yükleyip dosya açın" };
}

/** Proforma anahtari: bosluk / buyuk-kucuk harf ve revize eki ("R", "R2") yok sayilir (Ihracatlar ?siparis= ile ayni kural). */
export const sevkiyatProformaAnahtari = (x: string | null | undefined) => (x || "").replace(/\s/g, "").toUpperCase().replace(/(\d)R\d?$/, "$1");

/**
 * 03.12.2026 Yukleme plani satiri (Excel booking'i, dosyasi acilmamis): booking'in dosyasi Siparis Listesi'nden acilir.
 * Aksiyon Rezervasyon Bekleyen ile ayni kural; booking no + konteyner adrese eklenir (Ana Panel bookingliAksiyon ile ayni).
 * Sistemde proformasi olmayan (Excel'den) booking'de aksiyon yok (Ana Panel "Proforma yükle" gosterir).
 */
export function planBookingAksiyonu(
  p: { kaynak: string; booking_no: string | null; konteyner: number | null; dosya_no: string | null; proforma_no: string | null },
  d: BekleyenDurum | undefined,
): BekleyenAksiyon | null {
  if (p.kaynak !== "excel" || !(p.booking_no || "").trim() || p.dosya_no || !p.proforma_no || !d) return null;
  const a = bekleyenAksiyonu(d, p.proforma_no);
  if (a.tur === "proforma_yukle") return null;
  return bookingEkliAksiyon(a, p.booking_no, p.konteyner);
}

/**
 * Aksiyona booking no + konteyner eklenir (?booking=&fcl=). 08.12.2026 (kullanici: "Rezervasyonu girilen ana panelde is emri
 * otomatik aktif hale gelmeli; hazir sevkiyat acilabilir halde olmali"): acik dosyanin "Rezervasyon ekle"si de booking'le
 * gider -> dosya sayfasi rezervasyonu yukleme planindan karta yazar (plan_rezervasyonu_karta_yaz); dugme "Karta yaz".
 */
export function bookingEkliAksiyon(a: BekleyenAksiyon, bookingNo: string | null, konteyner: number | null): BekleyenAksiyon {
  if (a.tur === "proforma_yukle") return a;
  const ek = bookingAdresEki(bookingNo, konteyner);
  if (!ek) return a;
  if (a.tur === "rezervasyon") {
    const dosyaNo = a.aciklama.split(" açık")[0];
    return { ...a, etiket: "Karta yaz", href: a.href + ek, aciklama: `${dosyaNo} açık; booking yükleme planından karta yazılır` };
  }
  return { ...a, href: a.href + ek };
}

const trTarih = (iso: string) => `${iso.slice(8, 10)}.${iso.slice(5, 7)}`;
/** Kisa navlun metni (Excel / ipucu): "Horoz 2.450 USD 20DC · FT 14 · 45 gün · 20.11" */
export function navlunMetni(n: LimanNavlunu): string {
  return [`${n.acente} ${n.tutar.toLocaleString("tr-TR")} ${n.para}${n.ekipman ? ` ${n.ekipman}` : ""}`,
    n.freeTime !== null ? `FT ${n.freeTime}` : null, n.transit ? `${n.transit} gün` : null, n.tarih ? trTarih(n.tarih) : null].filter(Boolean).join(" · ");
}

/**
 * 08.12.2026 "Rezervasyon gir" (dosyasi acilmamis siparis) kaydedilince SIRADAKI ADIM (kullanici karari "Kaydet + dosyayi ac":
 * "Rezervasyon gir karti her dosyada ekledigimiz rezervasyon karti gibi olmali"). Booking plana yazildiktan sonra dosya
 * hemen ACILIR; dosya sayfasi booking'i yukleme planindan rezervasyon kartina yazar (plan_rezervasyonu_karta_yaz):
 *   siparis takibi var       -> Siparis Listesi'nde "Sevkiyat aç" penceresi (booking'li)
 *   sistem proformasi var    -> Proforma Yukle ?proforma=&otomatik=1&booking=&fcl=
 *   proforma sistemde yok    -> Proforma Yukle ?booking=&fcl= (PDF yuklenince dosya booking'le acilir)
 *   dosya zaten acik         -> null (rezervasyon zaten dosya kartina yazildi)
 */
export type RezSonrasiAdim =
  | { tur: "sevkiyat"; proformaNo: string; booking: string; konteyner: number | null }
  | { tur: "git"; href: string; aciklama: string };

export function rezSonrasiAdim(d: BekleyenDurum | undefined, proformaNo: string | null, booking: string, konteyner: number | null): RezSonrasiAdim | null {
  const a = bekleyenAksiyonu(d, proformaNo);
  if (a.tur === "rezervasyon") return null;
  if (a.tur === "sevkiyat") return { tur: "sevkiyat", proformaNo: a.siparisProforma || proformaNo || "", booking, konteyner };
  const ek = bookingAdresEki(booking, konteyner);
  if (a.tur === "dosya_ac") return { tur: "git", href: a.href + ek, aciklama: "Dosya açılıyor; rezervasyon kartı bu booking ile doldurulacak." };
  return { tur: "git", href: `/yeni-dosya${ek ? "?" + ek.slice(1) : ""}`,
    aciklama: `${proformaNo || "Proforma"} sistemde yok: proforma PDF'ini yükleyin, dosya bu booking ile açılır.` };
}
