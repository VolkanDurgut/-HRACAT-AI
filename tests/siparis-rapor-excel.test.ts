/**
 * 12.12.2026 (kullanici: "Siparis raporu mailinde Siparis listesindeki rapor gelmiyor"): siparis-rapor mailinin eki ile
 * Siparis Listesi "Excel indir" ayni hesaptan (siparisExcelSayfalari) ve ayni dosya adiyla uretilir. Kurgusal veri.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { siparisNormalize, planNormalize, fiyatKalemleriCoz, type SiparisSatiri } from "@/supabase/functions/_shared/siparis-liste";
import { bakiyeCoz } from "@/supabase/functions/_shared/siparis-odeme";
import { KALAN_BASLIK, siparisExcelDosyaAdi, siparisExcelSayfalari } from "@/supabase/functions/_shared/siparis-xlsx";
import { bakiyeCoz as sayfaBakiyeCoz } from "@/lib/siparis/tahsilat";
import { odemeAlindiMi } from "@/lib/odeme-takibi";

const s = (k: Record<string, unknown>): SiparisSatiri => siparisNormalize({ kaynak: "excel", para_birimi: "USD", ...k });

test("siparisExcelSayfalari: Kalan Odeme sutunu, fiyat kalemine bolme ve iki sayfa", () => {
  const siparisler = [
    s({ anahtar: "excel:1", proforma_no: "UNEXKRG010126", firma: "KURGU FIRMA", miktar_mt: 50, tutar: 20000, konteyner: 2, durum: "on_odeme_alindi", on_odeme: true, on_odeme_tutar: 5000, on_odeme_para: "USD" }),
    s({ anahtar: "proforma:2", kaynak: "sistem", proforma_no: "UNEXDMO020126", firma: "DEMO LTD", miktar_mt: 50, tutar: 21000, durum: "onay_bekliyor" }),
  ];
  const fiyat = fiyatKalemleriCoz([
    { proforma_anahtar: "UNEXDMO020126", urun: "Un A", fiyat: "400", mts: "25" },
    { proforma_anahtar: "UNEXDMO020126", urun: "Un B", fiyat: "440", mts: "25" },
    { proforma_anahtar: "", urun: "x", fiyat: "1", mts: "1" },
  ]);
  assert.equal(fiyat.length, 2);
  const plan = [planNormalize({ anahtar: "excel:p1", kaynak: "excel", etd: "2026-12-20", booking_no: "KURGU123", musteri: "KURGU FIRMA", konteyner: 2 })];
  const sayfalar = siparisExcelSayfalari(siparisler, plan, "2026-12-12", { fiyatKalemleri: fiyat, yuklemede: new Set(), bakiye: bakiyeCoz({}) });
  assert.deepEqual(sayfalar.map((x) => x.ad), ["Sipariş Listesi", "Yükleme Planı"]);
  const baslik = (sayfalar[0].satirlar[0] || []).map((h) => (h ? String(h.v) : ""));
  assert.ok(baslik.includes(KALAN_BASLIK), "Kalan Odeme sutunu var");
  const metin = JSON.stringify(sayfalar[0].satirlar);
  assert.ok(metin.includes("Un A") && metin.includes("Un B"), "cok fiyatli proforma fiyat kalemlerine bolundu");
});

test("siparisExcelDosyaAdi: sayfadaki indirmeyle ayni ad", () => {
  assert.equal(siparisExcelDosyaAdi("2026-12-12"), "Siparis_Listesi_ve_Yukleme_Plani_12.12.2026.xlsx");
});

test("bakiyeCoz / odemeAlindiMi tek yerde: sayfa ve mail ayni fonksiyon", () => {
  assert.equal(sayfaBakiyeCoz, bakiyeCoz);
  assert.equal(odemeAlindiMi("telex"), true);
  assert.equal(odemeAlindiMi("x"), false);
  const b = bakiyeCoz({ dosyalar: [{ dosya_no: "IHR-K-1", konsimento: ["telex", "vesaik"] }, { dosya_no: "IHR-K-2", konsimento: ["telex", "x"] }] });
  assert.equal(b.dosyaOdendi.get("IHR-K-1"), true);
  assert.equal(b.dosyaOdendi.get("IHR-K-2"), false);
});

test("siparis-rapor edge: ek ortak hesapla ve sayfanin dosya adiyla uretilir", () => {
  const kod = readFileSync("supabase/functions/siparis-rapor/index.ts", "utf8");
  assert.match(kod, /siparisExcelSayfalari\(/);
  assert.match(kod, /filename: siparisExcelDosyaAdi\(tarih\)/);
  for (const rpc of ["siparis_fiyat_kalemleri_veri", "siparis_yuklemedeki_dosyalar_veri", "siparis_bakiye_durumu_veri"]) assert.ok(kod.includes(rpc), rpc);
  const sayfa = readFileSync("app/siparisler/page.tsx", "utf8");
  assert.match(sayfa, /siparisExcelSayfalari\(s, p, bugun/);
  assert.match(sayfa, /a\.download = siparisExcelDosyaAdi\(bugun\)/);
});
