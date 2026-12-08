/**
 * 08.12.2026 SIPARIS TAHSILAT DEFTERI: sonradan gelen odemeler (bakiye / ara odeme) kalan hesabina girer.
 * Sevkiyata bagli odeme o dosyanin satirlarina, proforma geneli odeme proformanin satirlarina tutar oraninda dagilir.
 * Kurgusal veri.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { kalanOdemeleri } from "@/supabase/functions/_shared/siparis-odeme";
import { siparisNormalize, type SiparisSatiri } from "@/supabase/functions/_shared/siparis-liste";
import { siparisSayfasi } from "@/supabase/functions/_shared/siparis-xlsx";
import { aktifTahsilatlar, sevkiyatOdemeleri } from "@/lib/siparis/tahsilat";
import { bakiyeCoz } from "@/lib/siparis/tahsilat";

const s = (k: Record<string, unknown>): SiparisSatiri => siparisNormalize({ kaynak: "excel", para_birimi: "USD", ...k });
// 2 sevkiyatli proforma: 100.000 + 50.000, avans 30.000 (oranla 20.000 + 10.000)
const L = [
  s({ anahtar: "a", proforma_no: "KRGAAA010126", tutar: 100000, durum: "sevk_edildi", on_odeme: true, on_odeme_tutar: 30000, on_odeme_para: "USD", dosya_no: "IHR-K-1" }),
  s({ anahtar: "b", proforma_no: "KRGAAA010126R", tutar: 50000, durum: "sevk_edildi", on_odeme: true, on_odeme_tutar: 30000, on_odeme_para: "USD", dosya_no: "IHR-K-2" }),
];
const bos = { defter: new Map(), dosyaOdendi: new Map() };

test("tahsilat yokken eski hesap aynen (alinan = avans payi)", () => {
  const k = kalanOdemeleri(L, bos);
  assert.deepEqual([k.get("a")!.alinan, k.get("a")!.kalan, k.get("b")!.kalan, k.get("a")!.tahsilat], [20000, 80000, 40000, 0]);
});

test("sevkiyata bagli kismi bakiye kalandan duser; tamami gelince odendi", () => {
  const k = kalanOdemeleri(L, { ...bos, tahsilat: [{ proforma_anahtar: "KRGAAA010126", dosya_no: "IHR-K-1", tutar: 50000, para: "USD" }] });
  assert.deepEqual([k.get("a")!.alinan, k.get("a")!.kalan, k.get("a")!.durum, k.get("b")!.kalan], [70000, 30000, "bekliyor", 40000]);
  const k2 = kalanOdemeleri(L, { ...bos, tahsilat: [{ proforma_anahtar: "KRGAAA010126", dosya_no: "IHR-K-1", tutar: 50000, para: "USD" },
    { proforma_anahtar: "KRGAAA010126", dosya_no: "IHR-K-1", tutar: 30000, para: "USD" }] });
  assert.deepEqual([k2.get("a")!.kalan, k2.get("a")!.durum, k2.get("a")!.alinan], [0, "odendi", 100000]);
});

test("proforma geneli ara odeme satirlara tutar oraninda; farkli para birimi dusulmez", () => {
  const k = kalanOdemeleri(L, { ...bos, tahsilat: [{ proforma_anahtar: "KRGAAA010126", dosya_no: null, tutar: 15000, para: "USD" },
    { proforma_anahtar: "KRGAAA010126", dosya_no: null, tutar: 9999, para: "EUR" }] });
  assert.deepEqual([k.get("a")!.tahsilat, k.get("a")!.kalan, k.get("b")!.tahsilat, k.get("b")!.kalan], [10000, 70000, 5000, 35000]);
});

test("on odeme tutari bilinmeyen satir: tahsilat tutarin tamamini karsilarsa odendi, yoksa bilinmiyor kalir", () => {
  const x = [s({ anahtar: "c", proforma_no: "KRGCCC010126", tutar: 20000, durum: "sevk_edildi", on_odeme: true, dosya_no: "IHR-K-3" })];
  assert.equal(kalanOdemeleri(x, { ...bos, tahsilat: [{ proforma_anahtar: "KRGCCC010126", dosya_no: "IHR-K-3", tutar: 5000, para: "USD" }] }).get("c")!.kalan, null);
  assert.equal(kalanOdemeleri(x, { ...bos, tahsilat: [{ proforma_anahtar: "KRGCCC010126", dosya_no: "IHR-K-3", tutar: 20000, para: "USD" }] }).get("c")!.durum, "odendi");
});

test("Excel: tek Alınan Ödeme sutunu = avans payi + gelen odeme; Kalan formulu", () => {
  const kal = kalanOdemeleri(L, { ...bos, tahsilat: [{ proforma_anahtar: "KRGAAA010126", dosya_no: "IHR-K-2", tutar: 10000, para: "USD" }] });
  const sayfa = siparisSayfasi(L, "Sipariş Listesi", kal);
  const r = sayfa.satirlar.find((x) => (x[0] as { v: unknown } | null)?.v === "KRGAAA010126R")!;
  assert.equal((r[11] as { v: unknown }).v, 20000);
  assert.equal((r[14] as { v: unknown }).v, 30000);
});

test("pencere ozeti: sevkiyat bazinda tutar / alinan / kalan; konsimento uyarisi", () => {
  const o = { proformaAnahtar: "KRGAAA010126", tahsilatlar: [
    { id: "1", dosya_no: "IHR-K-1", tur: "bakiye" as const, tarih: "2026-12-08", tutar: 80000, para: "USD", aciklama: null, giren: null, olusturma: "", iptal: false, iptal_eden: null, iptal_tarihi: null, iptal_nedeni: null },
    { id: "2", dosya_no: "IHR-K-2", tur: "bakiye" as const, tarih: "2026-12-08", tutar: 40000, para: "USD", aciklama: null, giren: null, olusturma: "", iptal: true, iptal_eden: "x", iptal_tarihi: "", iptal_nedeni: "yanlis" },
  ] };
  const t = aktifTahsilatlar(o);
  assert.equal(t.length, 1, "iptal edilen hesaba girmez");
  const k = kalanOdemeleri(L, { ...bos, tahsilat: t });
  const g = sevkiyatOdemeleri(L, k, (d) => d === "IHR-K-2");
  assert.deepEqual(g.map((x) => [x.dosya_no, x.tutar, x.alinan, x.kalan, x.odendi, x.konsimentoSerbest]),
    [["IHR-K-1", 100000, 100000, 0, true, false], ["IHR-K-2", 50000, 10000, 40000, false, true]]);
});

test("bakiyeCoz: siparis_bakiye_durumu cevabindaki tahsilat", () => {
  const b = bakiyeCoz({ defter: [], dosyalar: [{ dosya_no: "IHR-K-1", konsimento: ["telex"] }], tahsilat: [{ proforma_anahtar: "KRGAAA010126", dosya_no: null, tutar: "1500.50", para: "USD" }] });
  assert.equal(b.dosyaOdendi.get("IHR-K-1"), true);
  assert.deepEqual(b.tahsilat, [{ proforma_anahtar: "KRGAAA010126", dosya_no: null, tutar: 1500.5, para: "USD" }]);
});
