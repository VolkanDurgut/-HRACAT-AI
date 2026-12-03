/**
 * 03.12.2026 SIPARIS LISTESINDEN YONETIM: "Sevkiyat aç" Siparis Listesi'nde (Ihracatlar "Devam Eden Siparisler" kaldirildi),
 * yukleme planindaki dosyasiz Excel booking'inin aksiyonu, proforma anahtari. KURGU veri.
 * Veritabani kurallari (kismi booking, siparis_tamamla): supabase/tests/siparis_tamamla_senaryo.sql.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { kismiBooking } from "@/lib/siparis/gorunum";
import { bekleyenAksiyonu, planBookingAksiyonu, sevkiyatProformaAnahtari, type BekleyenDurum } from "@/lib/siparis/plan-bekleyen";

const takipli: BekleyenDurum = { proforma_no: "DEMOSIM061126", proforma_id: "p-1", dosya: null, ana_siparis: { id: "a-1", proforma_no: "DEMOBSC061126" } };
const planSatiri = (x: Partial<Parameters<typeof planBookingAksiyonu>[0]> = {}) => ({
  kaynak: "excel", booking_no: "DEMOBK0001", konteyner: 2, dosya_no: null, proforma_no: "DEMOSIM061126", ...x,
});

test("Sevkiyat aç: Siparis Listesi'nde, siparis takibinin proformasiyla (Excel satirinin proformasi farkli olabilir)", () => {
  const a = bekleyenAksiyonu(takipli, "DEMOSIM061126");
  assert.equal(a.tur, "sevkiyat");
  assert.equal(a.href, "/siparisler?sevkiyat=DEMOBSC061126");
  assert.equal(a.siparisProforma, "DEMOBSC061126");
  // diger aksiyonlarda siparis takibi proformasi yok
  assert.equal(bekleyenAksiyonu({ ...takipli, ana_siparis: null }, "DEMOSIM061126").siparisProforma, undefined);
});

test("Yukleme plani: dosyasiz Excel booking'i -> aksiyon + booking no / konteyner adreste", () => {
  const a = planBookingAksiyonu(planSatiri(), takipli);
  assert.ok(a);
  assert.equal(a.tur, "sevkiyat");
  assert.equal(a.href, "/siparisler?sevkiyat=DEMOBSC061126&booking=DEMOBK0001&fcl=2");
  assert.equal(a.siparisProforma, "DEMOBSC061126");
  // proforma sistemde, dosya / takip yok -> Dosya aç (booking'le)
  const d = planBookingAksiyonu(planSatiri(), { ...takipli, ana_siparis: null });
  assert.equal(d?.tur, "dosya_ac");
  assert.equal(d?.href, "/yeni-dosya?proforma=p-1&otomatik=1&booking=DEMOBK0001&fcl=2");
  // rezervasyonsuz acik dosya -> Rezervasyon ekle (booking dosyada hazir)
  const r = planBookingAksiyonu(planSatiri(), { ...takipli, dosya: { id: "d-1", dosya_no: "IHR-DEMO-1" } });
  assert.equal(r?.tur, "rezervasyon");
  assert.equal(r?.href, "/dosya/d-1?tab=rezervasyon&action=new&booking=DEMOBK0001&fcl=2");
});

test("Yukleme plani: aksiyon gosterilmeyen satirlar", () => {
  assert.equal(planBookingAksiyonu(planSatiri({ dosya_no: "IHR-DEMO-2" }), takipli), null, "dosyasi acilmis");
  assert.equal(planBookingAksiyonu(planSatiri({ booking_no: " " }), takipli), null, "booking yok");
  assert.equal(planBookingAksiyonu(planSatiri({ kaynak: "siparis" }), takipli), null, "rezervasyon bekleyen satiri (kendi paneli var)");
  assert.equal(planBookingAksiyonu(planSatiri({ proforma_no: null }), takipli), null, "proforma bilinmiyor");
  assert.equal(planBookingAksiyonu(planSatiri(), undefined), null, "durum okunmadi");
  assert.equal(planBookingAksiyonu(planSatiri(), { proforma_no: "DEMOSIM061126", proforma_id: null, dosya: null, ana_siparis: null }), null, "sistemde proforma yok");
  // konteyner bilinmiyorsa booking eki yok, aksiyon kalir
  assert.equal(planBookingAksiyonu(planSatiri({ konteyner: null }), takipli)?.href, "/siparisler?sevkiyat=DEMOBSC061126");
});

test("Sevkiyat aç proforma eslesmesi: bosluk / harf / revize eki yok sayilir", () => {
  assert.equal(sevkiyatProformaAnahtari(" demobsc061126 "), "DEMOBSC061126");
  assert.equal(sevkiyatProformaAnahtari("DEMOAQI051126R"), "DEMOAQI051126");
  assert.equal(sevkiyatProformaAnahtari("DEMOAQI051126R2"), "DEMOAQI051126");
  assert.equal(sevkiyatProformaAnahtari("DEMOCMP031126-1"), "DEMOCMP031126-1");
});

test("Kismi booking gosterimi: 3 kont. siparis, 2 kont. booking -> 1 bekliyor", () => {
  const s = { durum: "on_odeme_alindi" as const, booking_no: "DEMOBK0001", konteyner: 3, bekleyen_konteyner: 1 };
  assert.equal(kismiBooking(s), true);
  assert.equal(kismiBooking({ ...s, booking_no: null }), false, "booking yok -> Rezervasyon alinmadi");
  assert.equal(kismiBooking({ ...s, bekleyen_konteyner: 3 }), false, "tamami bekliyor");
  assert.equal(kismiBooking({ ...s, durum: "rezervasyonlu" as const }), false);
});
