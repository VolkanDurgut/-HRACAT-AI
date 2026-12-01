import { sepetEkKaynagi, tedarikciSiparisHesabi, tedarikciUrunuBul, type SepetEkSatiri, type TedarikciUrunu } from "@/lib/satin-alma/tedarikci-kod";
import {
  birlesikSatirlar, miktarYaz, BIRIMLER, onayliMiktar, tedarikciDuzelt, type Birim, type SaKalem,
} from "@/supabase/functions/_shared/satin-alma";

/**
 * Tedarikci siparis listesi (28.11.2026). Kullanici: "avansas ... bize musteri temsilcisi atadi
 * kirtasiye malzemeleri icin ona unex logolu bir liste ekleyebilmeliyiz."
 * Tedarikciye giden listede departman bilgisi YOK (ic bilgi); ayni urun tek satir, toplam miktar.
 *  - onizleme: talep edilen miktarlar (karar oncesi, PDF'te ONIZLEME filigrani)
 *  - onayli  : yalniz onaylanan kalemler, onaylanan miktar (degistirerek onaylandiysa yeni miktar)
 * SAF: Node testinde calisir (tests/satin-alma-tedarikci-liste.test.ts).
 */
export type TedarikciSatiri = {
  urun: string; aciklama: string; miktar: number; birim: Birim;
  /** 29.11.2026: tedarikci urun kodu ve tedarikcinin urun adi (katalogda varsa) */
  kod?: string | null; tedarikciUrunAdi?: string | null;
  /** 01.12.2026: tedarikci satis biriminde birim fiyat ve tutar (site fiyati, KDV dahil); hesaplanamazsa null */
  birimFiyat?: number | null; tutar?: number | null;
};
export type TedarikciListesi = { tedarikci: string; satirlar: TedarikciSatiri[] };

export function tedarikciListeleri(kalemler: SaKalem[], tur: "onizleme" | "onayli", kodlar?: Map<string, TedarikciUrunu>): TedarikciListesi[] {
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
    satirlar: birlesikSatirlar(ks.map((k) => ({ k, departman: "" }))).map((b) => {
      const aciklama = Array.from(new Set(b.paylar.map((p) => (p.k.aciklama || "").trim()).filter(Boolean)));
      const u = kodlar ? tedarikciUrunuBul(kodlar, b.k.urun, tedarikci) : null;
      if (!u) return { urun: b.k.urun, aciklama: aciklama.join(" · "), miktar: b.toplam, birim: b.k.birim };
      // Tedarikcinin satis birimine cevrilir (50 adet -> 1 paket 50'li); talep notta kalir
      const h = tedarikciSiparisHesabi(b.toplam, b.k.birim, u);
      if (h.donusum) aciklama.unshift(`Talep: ${miktarYaz(b.toplam)} ${(BIRIMLER[b.k.birim] ?? b.k.birim).toLocaleLowerCase("tr-TR")}`);
      const fiyat = u.tedarikci_fiyat === null || u.tedarikci_fiyat === "" ? null : Number(u.tedarikci_fiyat);
      return {
        urun: b.k.urun, aciklama: aciklama.join(" · "), miktar: h.miktar, birim: h.birim as Birim, kod: u.tedarikci_kodu, tedarikciUrunAdi: u.tedarikci_urun_adi,
        birimFiyat: h.tutar !== null && fiyat !== null && Number.isFinite(fiyat) ? fiyat : null, tutar: h.tutar,
      };
    }),
  }));
}

/** 01.12.2026 sepet mutabakati: sepetteki ONCEDEN ONAYLI kalemler tedarikci listesine eklenir
 * (tedarikci sepetiyle birebir ayni liste; aciklamada onay fisi). */
export function sepetEkTedarikciSatirlari(ekler: SepetEkSatiri[]): TedarikciSatiri[] {
  return ekler.map((s) => ({
    urun: s.ek.urun || s.u?.tedarikci_urun_adi || s.ek.tedarikci_kodu,
    aciklama: `Önceden onaylı · ${sepetEkKaynagi(s.ek)}`,
    miktar: s.miktar, birim: s.birim as Birim, kod: s.ek.tedarikci_kodu, tedarikciUrunAdi: s.u?.tedarikci_urun_adi ?? null,
    birimFiyat: s.tutar !== null ? s.birimFiyat : null, tutar: s.tutar,
  }));
}

/** "Unex_Siparis_Listesi_AVANSAS_28.11.2026.pdf" (dosya adinda guvenli karakterler) */
export function tedarikciDosyaAdi(tedarikci: string, tarih: Date = new Date()): string {
  const gun = tarih.toLocaleDateString("tr-TR", { timeZone: "Europe/Istanbul", day: "2-digit", month: "2-digit", year: "numeric" });
  const ad = tedarikci.replace(/[^A-Za-z0-9ÇĞİÖŞÜçğıöşü]+/g, "_").replace(/^_+|_+$/g, "") || "Tedarikci";
  return `Unex_Siparis_Listesi_${ad}_${gun}.pdf`;
}
