/**
 * Satin alma onay ekrani - sade gorunum (05.12.2026).
 * Kullanici: "URUN ISMI, DEPARTMAN BIRLESIMI, MIKTAR, FIYAT GIBI SADECE VE OZ, KOLAY OKUNABILIR VE ONAYLANABILIR OLMALI."
 * "Her durumda fiyat girilmiyor": fiyati olmayan kalemde tutar null ("—"), grup toplami yalniz fiyatli kalemlerden.
 * Saf yardimcilar; DB sorgusu yok.
 */
import {
  departmanKisaAd, tedarikciSiparisHesabi, tedarikciUrunuBul, type TedarikciUrunu, type TutarOzeti,
} from "@/supabase/functions/_shared/satin-alma";

/** Satirin tahmini tutari (site fiyati, KDV dahil). Kodlu urun ya da fiyat yoksa null. */
export function satirTutari(kodlar: Map<string, TedarikciUrunu>, urun: string, tedarikci: string | null | undefined, miktar: number, birim: string): number | null {
  const u = tedarikciUrunuBul(kodlar, urun, tedarikci);
  if (!u) return null;
  return tedarikciSiparisHesabi(miktar, birim, u).tutar;
}

/** "Lojistik, Muhasebe, Unex Lidaş" - tekrar etmeyen kisa departman adlari, ilk gorulme sirasiyla. */
export function departmanlarYazi(departmanlar: (string | null | undefined)[]): string {
  const goruldu: string[] = [];
  for (const d of departmanlar) {
    const ad = departmanKisaAd(d);
    if (ad !== "-" && !goruldu.includes(ad)) goruldu.push(ad);
  }
  return goruldu.join(", ") || "-";
}

export type OzetSatiri = { etiket: string; tutar: number; tur: "ara" | "ek" | "indirim" | "toplam" };

/**
 * Grup altindaki tutar blogu. Fiyatli kalem yoksa bos (blok gosterilmez).
 * Tek satir kalirsa (ek ve indirim yok) yalniz "Tahmini toplam".
 */
export function ozetSatirlari(o: TutarOzeti): OzetSatiri[] {
  if (!o.hesaplanan) return [];
  const liste = Math.round((o.brut - o.ek) * 100) / 100;
  if (o.ek <= 0 && o.indirim <= 0) return [{ etiket: "Tahmini toplam", tutar: o.net, tur: "toplam" }];
  const satirlar: OzetSatiri[] = [{ etiket: "Bu listedeki kalemler", tutar: liste, tur: "ara" }];
  if (o.ek > 0) satirlar.push({ etiket: "Sepette, önceden onaylı", tutar: o.ek, tur: "ek" });
  if (o.indirim > 0) satirlar.push({ etiket: "İndirim", tutar: o.indirim, tur: "indirim" });
  satirlar.push({ etiket: o.indirim > 0 ? "Ödenecek" : "Toplam", tutar: o.net, tur: "toplam" });
  return satirlar;
}
