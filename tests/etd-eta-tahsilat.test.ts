/**
 * 08.12.2026 ETD/ETA odeme hatirlatmasi tahsilat defterine bagli: defterde tamami odenen sevkiyat "Hatirlat" listesinden
 * duser; kismi odemede kalan gosterilir; defter yoksa eski kural (konsimento). Kurgusal veri.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { kalanOdemeleri } from "@/supabase/functions/_shared/siparis-odeme";
import { siparisNormalize, type SiparisSatiri } from "@/supabase/functions/_shared/siparis-liste";
import { dosyaOdemeDurumlari } from "@/lib/siparis/tahsilat";
import { odemeBekliyorDefterli, odemeBekliyorMu } from "@/lib/odeme-takibi";

const s = (k: Record<string, unknown>): SiparisSatiri => siparisNormalize({ kaynak: "excel", para_birimi: "USD", durum: "sevk_edildi", ...k });
const bos = { defter: new Map(), dosyaOdendi: new Map() };
// Iki sevkiyatli proforma (avans 30.000 -> 20.000 + 10.000) ve tek sevkiyatli ikinci proforma
const L = [
  s({ anahtar: "a", proforma_no: "KRGAAA010126", tutar: 100000, on_odeme: true, on_odeme_tutar: 30000, on_odeme_para: "USD", dosya_no: "IHR-K-1" }),
  s({ anahtar: "b", proforma_no: "KRGAAA010126", tutar: 50000, on_odeme: true, on_odeme_tutar: 30000, on_odeme_para: "USD", dosya_no: "IHR-K-2" }),
  s({ anahtar: "c", proforma_no: "KRGBBB020226", tutar: 20000, on_odeme: true, on_odeme_tutar: 5000, on_odeme_para: "USD", dosya_no: "IHR-K-3" }),
  s({ anahtar: "d", proforma_no: "KRGCCC030326", tutar: 9000, on_odeme: true, dosya_no: "IHR-K-4" }),
  s({ anahtar: "e", proforma_no: "KRGDDD040426", tutar: 9000, durum: "iptal", dosya_no: "IHR-K-5" }),
];

test("tahsilat yokken: kalanlar dosya bazinda, hicbiri odenmedi", () => {
  const d = dosyaOdemeDurumlari(L, kalanOdemeleri(L, bos));
  assert.deepEqual(d["IHR-K-1"], { odendi: false, kalan: [{ para: "USD", tutar: 80000 }], bilinmeyen: 0 });
  assert.deepEqual(d["IHR-K-3"].kalan, [{ para: "USD", tutar: 15000 }]);
  // avans tutari girilmemis: kalan bilinmiyor, odendi sayilmaz
  assert.deepEqual(d["IHR-K-4"], { odendi: false, kalan: [], bilinmeyen: 1 });
  // iptal satir sayilmaz
  assert.equal(d["IHR-K-5"], undefined);
});

test("sevkiyata girilen bakiye tamami karsiliyorsa dosya odendi; digeri etkilenmez", () => {
  const k = kalanOdemeleri(L, { ...bos, tahsilat: [{ proforma_anahtar: "KRGAAA010126", dosya_no: "IHR-K-1", tutar: 80000, para: "USD" }] });
  const d = dosyaOdemeDurumlari(L, k);
  assert.deepEqual(d["IHR-K-1"], { odendi: true, kalan: [], bilinmeyen: 0 });
  assert.equal(d["IHR-K-2"].odendi, false);
});

test("banka masrafi kadar eksik odeme: kalan gorunur, hatirlatma surer", () => {
  const k = kalanOdemeleri(L, { ...bos, tahsilat: [{ proforma_anahtar: "KRGBBB020226", dosya_no: "IHR-K-3", tutar: 14929.8, para: "USD" }] });
  const d = dosyaOdemeDurumlari(L, k);
  assert.deepEqual(d["IHR-K-3"], { odendi: false, kalan: [{ para: "USD", tutar: 70.2 }], bilinmeyen: 0 });
  const sevk = { etd: "2026-11-01", konsimento_durumu: "orijinal" };
  assert.equal(odemeBekliyorDefterli(sevk, d["IHR-K-3"], "2026-12-08"), true);
});

test("odemeBekliyorDefterli: defterde odendi -> hatirlatma yok; defter yoksa eski kural", () => {
  const sevk = { etd: "2026-11-01", konsimento_durumu: null };
  assert.equal(odemeBekliyorDefterli(sevk, { odendi: true }, "2026-12-08"), false);
  assert.equal(odemeBekliyorDefterli(sevk, { odendi: false }, "2026-12-08"), true);
  assert.equal(odemeBekliyorDefterli(sevk, undefined, "2026-12-08"), odemeBekliyorMu(sevk, "2026-12-08"));
  // gemi kalkmamis: defterden bagimsiz hatirlatma yok
  assert.equal(odemeBekliyorDefterli({ etd: "2026-12-20", konsimento_durumu: null }, { odendi: false }, "2026-12-08"), false);
  // konsimento serbest: zaten odeme alindi
  assert.equal(odemeBekliyorDefterli({ etd: "2026-11-01", konsimento_durumu: "telex" }, { odendi: false }, "2026-12-08"), false);
});
