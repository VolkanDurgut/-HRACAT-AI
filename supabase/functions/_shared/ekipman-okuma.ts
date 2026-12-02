/**
 * EKIPMAN FOTOGRAFI OKUMA - saf kurallar (02.12.2026). Deno ve Node (test) ortak; ag / Deno API yok.
 *
 * Kullanici: "Konteyner numarasi yanlis yazildiginda cok buyuk sikinti, bize masraf cikiyor. Kesin dogru okuyabiliyorsak
 * bu ise girmeliyiz." Bu yuzden okuma YALNIZ ONERIDIR: sonuc ofis onayina gider (ekipman_bildirim_onayla), konteyner
 * listesine dogrudan yazilmaz. Burada:
 *  - yapay zekanin JSON cevabi temizlenir (bosluk / tire / O-0 karisikligi yalniz rakam bolumunde),
 *  - konteyner no ISO 6346 kontrol hanesiyle denetlenir (lib/konteyner-no.ts ile ayni kural),
 *  - tek ve gecerli aday yoksa "kesin degil" isaretlenir (panel turuncu gosterir, onaylayan fotografa bakar).
 */

export type OkumaHam = {
  konteyner_no?: unknown;
  konteyner_adaylari?: unknown;
  muhur_no?: unknown;
  tip_kodu?: unknown;
  dara_kg?: unknown;
  guven?: unknown;
  not?: unknown;
};

export type OkumaSonucu = {
  konteyner: string | null;
  konteynerGecerli: boolean;
  adaylar: string[];
  muhur: string | null;
  tip: string | null;
  daraKg: number | null;
  guven: "yuksek" | "orta" | "dusuk";
  kesin: boolean;
  uyarilar: string[];
};

/** ISO 6346 kontrol hanesi; bicim uygun degilse null. */
export function kontrolHanesi(no: string): number | null {
  const s = no.replace(/\s+/g, "").toUpperCase();
  if (!/^[A-Z]{4}\d{6,7}$/.test(s)) return null;
  const deger = (c: string) => {
    if (/\d/.test(c)) return Number(c);
    let v = 10;
    for (let k = 65; k < c.charCodeAt(0); k++) { v++; if (v % 11 === 0) v++; }
    return v;
  };
  let toplam = 0;
  for (let i = 0; i < 10; i++) toplam += deger(s[i]) * 2 ** i;
  return (toplam % 11) % 10;
}

export function konteynerGecerli(no: string): boolean {
  const s = no.replace(/\s+/g, "").toUpperCase();
  return /^[A-Z]{4}\d{7}$/.test(s) && kontrolHanesi(s) === Number(s[10]);
}

/** "tstu 100000 3" / "TSTU-1000003" -> "TSTU1000003". Rakam bolumundeki O -> 0, I/L -> 1 (yalniz rakam bolumu). */
export function konteynerTemizle(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const ham = v.toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (ham.length !== 11) return null;
  const harf = ham.slice(0, 4);
  const rakam = ham.slice(4).replace(/O/g, "0").replace(/[IL]/g, "1");
  const s = harf + rakam;
  return /^[A-Z]{3}[UJZ][0-9]{7}$/.test(s) ? s : null;
}

export function muhurTemizle(v: unknown): string | null {
  if (typeof v !== "string" && typeof v !== "number") return null;
  const s = String(v).toUpperCase().replace(/[^A-Z0-9]/g, "");
  return s.length >= 3 && s.length <= 30 ? s : null;
}

/** Yapay zeka cevabini tek bir sonuca indirger. Kesin = tek gecerli konteyner + muhur + guven yuksek. */
export function okumaSonucu(ham: OkumaHam | null | undefined): OkumaSonucu {
  const uyarilar: string[] = [];
  const adaylarHam = [ham?.konteyner_no, ...(Array.isArray(ham?.konteyner_adaylari) ? ham!.konteyner_adaylari as unknown[] : [])];
  const adaylar = Array.from(new Set(adaylarHam.map(konteynerTemizle).filter((x): x is string => !!x)));
  const gecerliler = adaylar.filter(konteynerGecerli);
  let konteyner: string | null = null;
  if (gecerliler.length === 1) konteyner = gecerliler[0];
  else if (gecerliler.length > 1) { konteyner = gecerliler[0]; uyarilar.push("Birden fazla geçerli konteyner numarası okundu."); }
  else if (adaylar.length) { konteyner = adaylar[0]; uyarilar.push("Kontrol hanesi tutmuyor: fotoğrafa bakın."); }
  else uyarilar.push("Konteyner numarası okunamadı.");
  const muhur = muhurTemizle(ham?.muhur_no);
  if (!muhur) uyarilar.push("Mühür numarası okunamadı.");
  const tipHam = typeof ham?.tip_kodu === "string" ? ham.tip_kodu.toUpperCase().replace(/\s/g, "") : "";
  const tip = /^[0-9A-Z]{4}$/.test(tipHam) ? tipHam : null;
  const daraSayi = typeof ham?.dara_kg === "number" ? ham.dara_kg : typeof ham?.dara_kg === "string" ? Number(ham.dara_kg.replace(/[.\s]/g, "").replace(",", ".")) : NaN;
  const daraKg = Number.isFinite(daraSayi) && daraSayi > 1000 && daraSayi < 6000 ? Math.round(daraSayi) : null;
  const guven = ham?.guven === "yuksek" || ham?.guven === "orta" ? ham.guven : "dusuk";
  if (guven !== "yuksek") uyarilar.push("Okuma güveni düşük: fotoğrafa bakın.");
  const konteynerGecerliMi = !!konteyner && konteynerGecerli(konteyner);
  const kesin = konteynerGecerliMi && gecerliler.length === 1 && !!muhur && guven === "yuksek";
  return { konteyner, konteynerGecerli: konteynerGecerliMi, adaylar, muhur, tip, daraKg, guven, kesin, uyarilar };
}

/**
 * Sofor ekranindaki fotograf sayisi (02.12.2026, kullanici: "3 gorsele gerek yok. Sadece konteyner ve muhur gorselleri").
 * Edge 'yukle_url' bu sinirla izin verir, sofor ekrani (lib/arac-atama/kurallar.ts FOTO_ADIMLARI) ayni sayida adim
 * gosterir, veritabani 'ekipman_token_bitir' en az bu kadar ister (migration 20261202140000). Test uc yerin esitligini denetler.
 */
export const EKIPMAN_FOTO_SAYISI = 2;

export const OKUMA_TALIMATI = `Bu fotoğraflar bir kamyon şoförünün aldığı BOŞ bir 20'lik konteynere aittir: biri konteynerin kapı tarafıdır
(konteyner numarası, tip kodu ve dara yazar), diğeri konteynere takılacak plastik mühürdür (barkod ve numara yazar).
Fotoğrafların sırası değişebilir. Görevin:
1) Konteyner numarası: 4 harf (4. harf genellikle U) + 6 rakam + kutu içindeki 1 kontrol rakamı. Kapıda yazdığı gibi, eksiksiz.
   Okuyamadığın ya da emin olmadığın karakteri TAHMİN ETME; emin değilsen guven "dusuk" ver.
   Başka bir okuma ihtimali varsa "konteyner_adaylari" listesine ekle.
2) Mühür numarası: mühür üzerindeki barkodun altındaki / gövdesindeki numara (yalnız numara).
3) Tip kodu (ör. 22G1) ve TARE / dara kg (ör. 2100) görünüyorsa yaz.
Yalnız şu JSON'u döndür:
{"konteyner_no": "ABCU1234567", "konteyner_adaylari": [], "muhur_no": "123456", "tip_kodu": "22G1", "dara_kg": 2100,
 "guven": "yuksek" | "orta" | "dusuk", "not": "kısa açıklama"}`;
