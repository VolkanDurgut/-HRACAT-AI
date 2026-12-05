/**
 * e-Irsaliye GORUNTUSUNDEN (OCR) okunan metni ayristirma (05.12.2026).
 *
 * Logo'nun tarayici surumu (GoWings) e-Irsaliye PDF'ini METINSIZ, tek resim olarak uretiyor; 01.12.2026'dan beri
 * kantarda dosyali sevk girilemedi. Tarayicida Tesseract (ucretsiz, sunucuya gitmez) ile okunan metin burada
 * ayristirilir. OCR tipik hatalari duzeltilir: "1RS" -> "IRS", plakada O <-> 0, 4 <-> A. ETTN BILEREK alinmaz.
 * Okunamayan alan bos doner; kantarci ekranda kontrol eder / elle yazar.
 *
 * KVKK: sofor TC kimlik numarasi (TCKN) BILEREK okunmaz / saklanmaz.
 * Saf fonksiyon; testler kurgusal metinle: tests/irsaliye-ocr.test.ts
 */
import { plakaBicimle, trSayiOku, type IrsaliyeKalemi, type IrsaliyeOkuma } from "./irsaliye-oku";

const TR_ASCII: Record<string, string> = { ı: "I", i: "I", İ: "I", ç: "C", Ç: "C", ğ: "G", Ğ: "G", ö: "O", Ö: "O", ş: "S", Ş: "S", ü: "U", Ü: "U", é: "E", É: "E" };

/** OCR metni: Turkce harf -> Latin, BUYUK HARF; satirlar korunur. */
export function ocrKatla(metin: string): string {
  return metin
    .replace(/[ıiİçÇğĞöÖşŞüÜéÉ]/g, (h) => TR_ASCII[h] || h)
    .toUpperCase()
    .replace(/[ \t]+/g, " ");
}

const RAKAMA: Record<string, string> = { O: "0", Q: "0", D: "0", I: "1", L: "1", "|": "1", Z: "2", S: "5", G: "6", B: "8" };
const HARFE: Record<string, string> = { "0": "O", "1": "I", "2": "Z", "4": "A", "5": "S", "6": "G", "8": "B" };

/** "1RS2026000001234" / "IRS2O26000001234" -> "IRS2026000001234" (3 harf seri + 13 rakam). */
export function irsaliyeNoDuzelt(ham: string): string | null {
  const s = ham.replace(/[^A-Z0-9|]/g, "");
  if (s.length !== 16) return null;
  const seri = s.slice(0, 3).split("").map((h) => HARFE[h] || h).join("");
  const sayi = s.slice(3).split("").map((h) => RAKAMA[h] || h).join("");
  if (!/^[A-Z]{3}$/.test(seri) || !/^\d{13}$/.test(sayi)) return null;
  if (!/^20\d{2}/.test(sayi)) return null; // seri + yil (2026...) + 9 hane sira
  return seri + sayi;
}

/**
 * Plaka: TR bicimi (2 rakam il + 1-3 harf + 2-5 rakam) icin OCR karisikliklari konumuna gore duzeltilir.
 * TR bicimine oturmuyorsa (yabanci plaka) yalniz bicimlenir.
 */
export function ocrPlakaDuzelt(ham: string): string | null {
  const s = ham.replace(/[^A-Z0-9|]/g, "");
  if (s.length < 5 || s.length > 10) return null;
  // Oldugu gibi gecerli TR plakasi ise DOKUNULMAZ (ör. "34AB0123"daki 0 harfe cevrilmez)
  if (/^\d{2}[A-Z]{1,3}\d{2,5}$/.test(s)) return plakaBicimle(s);
  const il = s.slice(0, 2).split("").map((h) => RAKAMA[h] || h).join("");
  const kalan = s.slice(2);
  if (/^\d{2}$/.test(il)) {
    // harf grubu: ilk 1-3 karakter (rakam gorunen harf duzeltilir), gerisi rakam; en uzun harf grubu once
    for (const hu of [3, 2, 1]) {
      const harf = kalan.slice(0, hu).split("").map((h) => HARFE[h] || h).join("");
      const sayi = kalan.slice(hu).split("").map((h) => RAKAMA[h] || h).join("");
      if (/^[A-Z]+$/.test(harf) && /^\d{2,5}$/.test(sayi)) return plakaBicimle(il + harf + sayi);
    }
  }
  return /\d/.test(s) && /[A-Z]/.test(s) ? plakaBicimle(s) : null;
}

const AGIRLIK: Record<string, number> = { KG: 1, KGM: 1, TON: 1000, TN: 1000, TNE: 1000 };

export function irsaliyeOcrMetniniAyristir(hamMetin: string): IrsaliyeOkuma {
  const m = ocrKatla(hamMetin);
  const tek = m.replace(/\s+/g, " ");

  // Irsaliye no: once etiketli, yoksa metindeki ilk "XXX20YY........." kalibi
  let irsaliyeNo: string | null = null;
  const etiketli = tek.match(/RSAL[I1L]YE N[O0]\s*[:;.]?\s*([A-Z0-9|]{3}\s?[0-9OQDILZSGB|]{13})/);
  if (etiketli) irsaliyeNo = irsaliyeNoDuzelt(etiketli[1]);
  if (!irsaliyeNo) {
    for (const x of Array.from(tek.matchAll(/(?:^|[^A-Z0-9])([A-Z1|]{3}20[0-9O]{11})(?![A-Z0-9])/g))) {
      irsaliyeNo = irsaliyeNoDuzelt(x[1]);
      if (irsaliyeNo) break;
    }
  }

  // Tarih + saat: "Irsaliye Tarihi: 04-12-2026", "Irsaliye Zamani: [17:23:11" (OCR "Zamami", "[" vb.)
  let tarih: string | null = null;
  const t = tek.match(/RSAL[I1L]YE TAR[I1L]H[I1L]\W{0,4}(\d{2})[-./](\d{2})[-./](\d{4})/) || tek.match(/SEVK TAR[I1L]H[I1L]\W{0,4}(\d{2})[-./](\d{2})[-./](\d{4})/);
  if (t) {
    const z = tek.match(/RSAL[I1L]YE ZAMA\w{0,3}\W{0,6}(\d{2}):(\d{2})(?::(\d{2}))?/) || tek.match(/SEVK ZAMA\w{0,3}\W{0,6}(\d{2}):(\d{2})(?::(\d{2}))?/);
    const saat = z && Number(z[1]) < 24 && Number(z[2]) < 60 ? `${z[1]}:${z[2]}:${z[3] && Number(z[3]) < 60 ? z[3] : "00"}` : "12:00:00";
    const ay = Number(t[2]), gun = Number(t[1]);
    if (ay >= 1 && ay <= 12 && gun >= 1 && gun <= 31) {
      tarih = `${t[3]}-${t[2]}-${t[1]}T${saat}+03:00`;
      if (Number.isNaN(Date.parse(tarih))) tarih = null;
    }
  }

  // ETTN BILEREK alinmaz: OCR'da 9/S/5 karisir ve duzeltme GECERLI GORUNEN YANLIS bir ETTN uretebilir (denendi);
  // ETTN tekil indeksli resmi kimliktir, dogrulanmamis deger yazilmaz. Mukerreri irsaliye no da engeller.
  const ettn: string | null = null;

  const plakaAl = (re: RegExp) => { const r = tek.match(re); return r ? ocrPlakaDuzelt(r[1]) : null; };
  const plaka = plakaAl(/ARA[CG] PLAKA NUMARAS\w{0,2}\W{0,4}([A-Z0-9|]{2}\s?[A-Z0-9|]{1,3}\s?[A-Z0-9|]{2,5})(?![A-Z0-9])/);
  const dorsePlaka = plakaAl(/DORSE PLAKA NUMARAS\w{0,2}\W{0,4}([A-Z0-9|]{2}\s?[A-Z0-9|]{1,3}\s?[A-Z0-9|]{2,5})(?![A-Z0-9])/);

  // Sofor: yalniz ad soyad (TCKN alinmaz)
  let soforAd: string | null = tek.match(/S[O0]F\wR\W{0,3}([A-Z][A-Z .]{2,60}?)\s*,?\s*TCKN/)?.[1]?.trim() || null;
  if (soforAd && (/\d/.test(soforAd) || soforAd.length < 3)) soforAd = null;

  // Kalemler (satir satir): "1 150000001 BUGDAY 27.440 kg" (OCR "|", "[" gurultusu atlanir)
  const kalemler: IrsaliyeKalemi[] = [];
  for (const satir of m.split(/\n/)) {
    const s = satir.replace(/[|[\]{}_]/g, " ").replace(/\s+/g, " ").trim();
    const r = s.match(/^\W*(\d{1,3})\W+([0-9OIL]{6,})\W*\s+([A-Z][A-Z0-9 .,/()-]*?)\s+(\d{1,3}(?:\.\d{3})+(?:,\d+)?|\d+(?:,\d+)?)\s*(KGM|KG|TON|TNE|TN|ADET|AD)\b/);
    if (!r) continue;
    const miktar = trSayiOku(r[4]);
    if (miktar === null || miktar <= 0) continue;
    const birim = r[5];
    const carpan = AGIRLIK[birim];
    const ad = r[3].replace(/[.,\s]+$/, "").trim();
    if (!ad) continue;
    kalemler.push({ malKodu: r[2].replace(/O/g, "0").replace(/[IL]/g, "1"), ad, miktar, birim: birim === "KGM" ? "KG" : birim, kg: carpan ? Math.round(miktar * carpan * 100) / 100 : null });
  }
  const netKg = kalemler.length && kalemler.every((k) => k.kg !== null) ? Math.round(kalemler.reduce((a, k) => a + (k.kg as number), 0) * 100) / 100 : null;
  const urun = kalemler.length ? kalemler.map((k) => k.ad).join(", ") : null;

  return { irsaliyeNo, tarih, ettn, plaka, dorsePlaka, soforAd, aliciVkn: null, aliciUnvan: null, kalemler, netKg, urun };
}
