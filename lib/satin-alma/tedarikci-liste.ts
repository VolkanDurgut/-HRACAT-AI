import {
  birlesikSatirlar, onayliMiktar, tedarikciDuzelt, type Birim, type SaKalem,
} from "@/supabase/functions/_shared/satin-alma";

/**
 * Tedarikci siparis listesi (28.11.2026). Kullanici: "avansas ... bize musteri temsilcisi atadi
 * kirtasiye malzemeleri icin ona unex logolu bir liste ekleyebilmeliyiz."
 * Tedarikciye giden listede departman bilgisi YOK (ic bilgi); ayni urun tek satir, toplam miktar.
 *  - onizleme: talep edilen miktarlar (karar oncesi, PDF'te ONIZLEME filigrani)
 *  - onayli  : yalniz onaylanan kalemler, onaylanan miktar (degistirerek onaylandiysa yeni miktar)
 * SAF: Node testinde calisir (tests/satin-alma-tedarikci-liste.test.ts).
 */
export type TedarikciSatiri = { urun: string; aciklama: string; miktar: number; birim: Birim };
export type TedarikciListesi = { tedarikci: string; satirlar: TedarikciSatiri[] };

export function tedarikciListeleri(kalemler: SaKalem[], tur: "onizleme" | "onayli"): TedarikciListesi[] {
  const gruplar = new Map<string, SaKalem[]>();
  for (const k of kalemler) {
    if (tur === "onayli" && k.karar !== "onaylandi") continue;
    const t = tedarikciDuzelt(k.tedarikci);
    if (!t) continue;
    const miktar = tur === "onayli" ? onayliMiktar(k) : k.miktar;
    if (!gruplar.has(t)) gruplar.set(t, []);
    gruplar.get(t)!.push({ ...k, miktar });
  }
  return Array.from(gruplar.entries()).map(([tedarikci, ks]) => ({
    tedarikci,
    satirlar: birlesikSatirlar(ks.map((k) => ({ k, departman: "" }))).map((b) => ({
      urun: b.k.urun,
      aciklama: Array.from(new Set(b.paylar.map((p) => (p.k.aciklama || "").trim()).filter(Boolean))).join(" · "),
      miktar: b.toplam,
      birim: b.k.birim,
    })),
  }));
}

/** "Unex_Siparis_Listesi_AVANSAS_28.11.2026.pdf" (dosya adinda guvenli karakterler) */
export function tedarikciDosyaAdi(tedarikci: string, tarih: Date = new Date()): string {
  const gun = tarih.toLocaleDateString("tr-TR", { timeZone: "Europe/Istanbul", day: "2-digit", month: "2-digit", year: "numeric" });
  const ad = tedarikci.replace(/[^A-Za-z0-9ÇĞİÖŞÜçğıöşü]+/g, "_").replace(/^_+|_+$/g, "") || "Tedarikci";
  return `Unex_Siparis_Listesi_${ad}_${gun}.pdf`;
}
