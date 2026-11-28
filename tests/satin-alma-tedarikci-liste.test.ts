/**
 * Satin alma 28.11.2026: tedarikci siparis listesi (Unex logolu PDF'in verisi). Veriler KURGUSALDIR.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { tedarikciDosyaAdi, tedarikciListeleri } from "@/lib/satin-alma/tedarikci-liste";
import type { SaKalem } from "@/supabase/functions/_shared/satin-alma";

const kalem = (id: string, urun: string, miktar: number, ek: Partial<SaKalem> = {}): SaKalem => ({
  id, kategori: "kirtasiye", urun, miktar, birim: "koli", aciliyet: "normal", aciklama: null, talep_eden: "Deneme Kişi",
  karar: "bekliyor", red_nedeni: null, olusturma: "2026-11-18T08:00:00Z", tedarikci: "DENEME KIRTASIYE", ...ek,
});

test("önizleme: talep miktarları, aynı ürün tek satır, tedarikçisiz kalem yok, açıklamalar tekil", () => {
  const l = tedarikciListeleri([
    kalem("a", "A4 kağıt", 3, { aciklama: "Arşiv" }),
    kalem("b", "a4 KAĞIT", 1, { aciklama: "Arşiv" }),
    kalem("c", "Pil", 2, { birim: "adet", aciklama: "Mouse için" }),
    kalem("d", "Patates", 15, { birim: "kg", tedarikci: "deneme market" }),
    kalem("e", "Kalem", 4, { tedarikci: null }),
  ], "onizleme");
  assert.deepEqual(l.map((t) => t.tedarikci), ["DENEME KIRTASIYE", "DENEME MARKET"]);
  assert.deepEqual(l[0].satirlar, [
    { urun: "A4 kağıt", aciklama: "Arşiv", miktar: 4, birim: "koli" },
    { urun: "Pil", aciklama: "Mouse için", miktar: 2, birim: "adet" },
  ]);
});

test("onaylı: yalnız onaylananlar, değiştirerek onaylanan miktar kullanılır", () => {
  const l = tedarikciListeleri([
    kalem("a", "A4 kağıt", 3, { karar: "onaylandi", onay_miktar: 1 }),
    kalem("b", "A4 kağıt", 1, { karar: "onaylandi" }),
    kalem("c", "Föy", 1, { karar: "reddedildi" }),
    kalem("d", "Klasör", 5, { karar: "bekliyor", birim: "adet" }),
  ], "onayli");
  assert.deepEqual(l[0].satirlar.map((s) => [s.urun, s.miktar]), [["A4 kağıt", 2]]);
});

test("dosya adı güvenli karakterlerle", () => {
  assert.equal(tedarikciDosyaAdi("AVANSAS", new Date("2026-11-28T10:00:00Z")), "Unex_Siparis_Listesi_AVANSAS_28.11.2026.pdf");
  assert.equal(tedarikciDosyaAdi("CEM / MARKET", new Date("2026-11-28T10:00:00Z")), "Unex_Siparis_Listesi_CEM_MARKET_28.11.2026.pdf");
});
