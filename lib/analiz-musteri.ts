/**
 * Kontrol Merkezi musteri birlestirme (16.12.2026). Kullanici: "Musteri Dagilimi listesinde 'BOULANGERIE FARID' ve
 * 'BOULANGERIE FARID B.P.' ayri satirlarda gorunuyor ... (veri temizligi / deduplication)".
 * Ayni firmanin farkli yazimlari tek satirda toplanir: buyuk harf, noktalama yok, sirket turu / posta kutusu ekleri
 * (B.P., LTD, SARL, LLC, STE ...) ve ada yapismis adres basi yok sayilir. Veri DEGISMEZ; yalniz gosterimde birlesir (hangi yazimlarin birlestigi
 * satir ipucunda yazar). Gosterilen ad: en cok dosyada gecen yazim (esitse en son kullanilan).
 */

/** Ad karsilastirmasinda yok sayilan ekler (tek basina kelime olarak). */
const EKLER = new Set(["BP", "PO", "BOX", "LTD", "LIMITED", "SARL", "SARLU", "SAS", "SA", "SPA", "SRL", "LLC", "LLP", "PLC", "INC", "CO", "CORP", "COMPANY", "STE", "ETS", "GMBH", "AS", "FZE", "FZCO"]);

/**
 * Adin sonuna yapismis adres basini atar (IHR-2026-0130: "EASTBOURNE MARITIME TRADING LTDST JAMES COURT", adres
 * "ST JAMES COURT SUITE 308 ..."): adresin ilk 3 / 2 kelimesi, bosluklu ya da bosluksuz, adin SONUNDAYSA silinir.
 */
export function adrestenAyikla(ad: string, adres: string | null | undefined): string {
  const kelimeler = String(adres || "").toLocaleUpperCase("en-US").replace(/[^A-Z0-9]+/g, " ").trim().split(" ").filter(Boolean);
  for (const n of [3, 2]) {
    if (kelimeler.length < n) continue;
    const desen = new RegExp(`[\\s,.-]*${kelimeler.slice(0, n).join("[\\s,.-]*")}[\\s,.-]*$`, "i");
    const kalan = ad.replace(desen, "").trim();
    if (kalan !== ad.trim() && kalan.length >= 3) return kalan;
  }
  return ad;
}

export function musteriAnahtari(ad: string | null | undefined, adres?: string | null): string {
  const t = adrestenAyikla(String(ad || ""), adres)
    .toLocaleUpperCase("en-US").replace(/İ/g, "I").normalize("NFD").replace(/[̀-ͯ]/g, "")
    .replace(/\bB\.\s*P\.?/g, " BP ").replace(/\bP\.\s*O\.?/g, " PO ")
    .replace(/[^A-Z0-9]+/g, " ").trim();
  const kelimeler = t.split(" ").filter(Boolean);
  const ozu = kelimeler.filter((k) => !EKLER.has(k));
  return (ozu.length ? ozu : kelimeler).join(" ");
}

export type MusteriGrubu<T> = { anahtar: string; ad: string; yazimlar: string[]; dosyalar: T[] };

/** Dosyalari musteri anahtarina gore gruplar; adi bos olanlar atlanir. siralamaGunu: ayni sayida yazimda sonuncuyu secmek icin. */
export function musteriGrupla<T>(dosyalar: T[], adi: (d: T) => string | null | undefined, gunu: (d: T) => string, adresi: (d: T) => string | null | undefined = () => null): MusteriGrubu<T>[] {
  const g = new Map<string, { dosyalar: T[]; yazim: Map<string, { n: number; son: string }> }>();
  for (const d of dosyalar) {
    const ad = String(adi(d) || "").trim().replace(/\s+/g, " ");
    if (!ad) continue;
    const k = musteriAnahtari(ad, adresi(d));
    let x = g.get(k);
    if (!x) { x = { dosyalar: [], yazim: new Map() }; g.set(k, x); }
    x.dosyalar.push(d);
    const y = x.yazim.get(ad) || { n: 0, son: "" };
    y.n += 1; if (gunu(d) > y.son) y.son = gunu(d);
    x.yazim.set(ad, y);
  }
  return Array.from(g.entries()).map(([anahtar, x]) => {
    const sirali = Array.from(x.yazim.entries()).sort((a, b) => b[1].n - a[1].n || b[1].son.localeCompare(a[1].son) || a[0].length - b[0].length);
    return { anahtar, ad: sirali[0][0], yazimlar: sirali.map(([a]) => a), dosyalar: x.dosyalar };
  });
}
