/**
 * 08.12.2026 siparis listesi Excel revizesi: Dosya No / BL NO sutunlari yok; para birimli fiyat / tutar / on odeme / kalan;
 * Tutar = Fiyat x Miktar ve Kalan = Tutar - On Odeme FORMUL; tek On Odeme sutunu; ayni proforma + musteri + urun + fiyat
 * satirlari tek satir (birlesik); faturali (sevk) satirlar rezervasyon bolumunde yesillerin sonunda. Kurgusal veri.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { excelBirlestir, planSayfasi, siparisSayfasi, SIPARIS_BASLIK } from "@/supabase/functions/_shared/siparis-xlsx";
import { SL_TON_RENGI, slPara, slStil, xlsxParcalari, type XlsxHucre } from "@/supabase/functions/_shared/xlsx-yaz";
import { BIRLESIK_ISARET, FIYAT_KALEMI_ISARETI, fiyatKalemlerineBol, siparisAnahtari, planNormalize, planTamamlandiMi, sevkOnce, siparisNormalize, tamamlananSevkiyatlar, type SiparisSatiri } from "@/supabase/functions/_shared/siparis-liste";
import { kalanOdemeleri } from "@/supabase/functions/_shared/siparis-odeme";
import { siparisOnizleme, siparisSayfasiniCoz, type SiparisMevcut } from "@/lib/siparis/siparis-excel";
import type { HamSayfa, HucreDegeri } from "@/lib/siparis/xlsx-oku";

const s = (k: Record<string, unknown>): SiparisSatiri => siparisNormalize({ kaynak: "excel", ...k });
const H = (r: (XlsxHucre | null)[] | undefined, i: number) => r?.[i] as XlsxHucre;

test("basliklar: Dosya No ve BL NO yok, tek Alınan Ödeme, Booking var", () => {
  assert.deepEqual(SIPARIS_BASLIK, ["Proforma", "Firma Adı", "Ürün", "Fiyat", "Miktar", "Tutar", "Konteyner", "Liman", "Marka", "Paketleme",
    "Durum", "Alınan Ödeme", "Booking", "ETD"]);
});

test("para birimli stil: USD / EUR / TRY ayri bicim; bilinmeyen para eski para stili", () => {
  assert.notEqual(slPara("beyaz", "USD"), slPara("beyaz", "EUR"));
  assert.equal(slPara("beyaz", "EURO"), slPara("beyaz", "EUR"));
  assert.equal(slPara("mavi", "XYZ"), slStil("mavi", "para"));
  const sayfa = siparisSayfasi([s({ anahtar: "a", proforma_no: "KRGEUR010126", firma: "KURGU", birim_fiyat: 300, miktar_mt: 25, tutar: 7500, para_birimi: "EUR", konteyner: 1, durum: "on_odeme_alindi", on_odeme: true })]);
  const stil = xlsxParcalari([sayfa]).find((x) => x.yol === "xl/styles.xml")!.icerik;
  assert.match(stil, /formatCode="#,##0\.00\\ &quot;EUR&quot;"/);
  const r = sayfa.satirlar.find((x) => H(x, 0)?.v === "KRGEUR010126")!;
  // 134 + ton * 4 + para (USD 0, EUR 1, TRY 2, GBP 3)
  assert.equal(((H(r, 3).s as number) - 134) % 4, 1);
  assert.equal(H(r, 5).s, H(r, 3).s);
});

test("formuller: Tutar = D*E (tutarliysa), Kalan = F-L; tutarsiz tutar sabit kalir; XML'de <f> + onbellek <v>", () => {
  const liste = [
    s({ anahtar: "a", proforma_no: "KRGAAA010126", firma: "KURGU A", birim_fiyat: 400, miktar_mt: 50, tutar: 20000, konteyner: 2, durum: "on_odeme_alindi", on_odeme: true, on_odeme_tutar: 6000, on_odeme_para: "USD" }),
    s({ anahtar: "b", proforma_no: "KRGBBB020226", firma: "KURGU B", birim_fiyat: 400, miktar_mt: 50, tutar: 21000, konteyner: 2, durum: "onay_bekliyor" }),
    s({ anahtar: "c", proforma_no: "KRGCCC030326", firma: "KURGU C", birim_fiyat: 400, miktar_mt: 25, tutar: 10000, konteyner: 1, durum: "on_odeme_alindi", on_odeme: true }),
  ];
  const sayfa = siparisSayfasi(liste, "Sipariş Listesi", kalanOdemeleri(liste));
  const i = (p: string) => sayfa.satirlar.findIndex((x) => H(x, 0)?.v === p);
  const a = i("KRGAAA010126"), b = i("KRGBBB020226"), c = i("KRGCCC030326");
  assert.equal(H(sayfa.satirlar[a], 5).f, `D${a + 1}*E${a + 1}`);
  assert.equal(H(sayfa.satirlar[a], 11).v, 6000);
  assert.equal(H(sayfa.satirlar[a], 14).v, 14000);
  assert.equal(H(sayfa.satirlar[b], 5).f, undefined, "21000 != 400 x 50 -> sistemdeki tutar aynen");
  assert.equal(H(sayfa.satirlar[b], 11).v, 0, "onay bekleyen: on odeme 0, kalan = tutarin tamami");
  assert.equal(H(sayfa.satirlar[b], 14).v, 21000);
  // on odeme tutari girilmemis: L bos, kalan formulu metin dondurur
  assert.equal(H(sayfa.satirlar[c], 11).v, null);
  assert.equal(H(sayfa.satirlar[c], 14).v, "Ön ödeme tutarı girilmemiş");
  const xml = xlsxParcalari([sayfa]).find((x) => x.yol === "xl/worksheets/sheet1.xml")!.icerik;
  assert.match(xml, new RegExp(`<c r="F${a + 1}" s="\\d+"><f>D${a + 1}\\*E${a + 1}</f><v>20000</v></c>`), "tutar formulu");
  assert.match(xml, new RegExp(`<c r="O${c + 1}" s="\\d+" t="str"><f>IF\\(AND\\(ISNUMBER\\(F${c + 1}\\),ISNUMBER\\(L${c + 1}\\)\\),F${c + 1}-L${c + 1},&quot;Ön ödeme tutarı girilmemiş&quot;\\)</f><v>Ön ödeme tutarı girilmemiş</v></c>`));
});

test("birlestirme: ayni proforma + musteri + urun + fiyat tek satir; farkli proforma ya da fiyat ayri; booking'li ayri", () => {
  const ortak = { firma: "KURGU RAIN", urun: "UN TIP 1", birim_fiyat: 300, durum: "on_odeme_alindi", on_odeme: true, on_odeme_tutar: 7000, on_odeme_para: "USD" };
  const liste = [
    s({ anahtar: "r1", proforma_no: "KRGRTP261026", miktar_mt: 25, tutar: 7500, konteyner: 1, ...ortak }),
    s({ anahtar: "r2", proforma_no: "KRGRTP261026", miktar_mt: 25, tutar: 7500, konteyner: 1, ...ortak }),
    s({ anahtar: "r3", proforma_no: "KRGRTP271026", miktar_mt: 25, tutar: 7500, konteyner: 1, ...ortak }),
    s({ anahtar: "r4", proforma_no: "KRGRTP261026", miktar_mt: 25, tutar: 7750, konteyner: 1, ...ortak, birim_fiyat: 310 }),
  ];
  const k = kalanOdemeleri(liste);
  const b = excelBirlestir(liste, k);
  assert.equal(b.length, 3);
  const r = b.find((x) => x.s.anahtar === "r1")!;
  assert.equal(r.birlesik, 2);
  assert.equal(r.s.miktar_mt, 50);
  assert.equal(r.s.tutar, 15000);
  assert.equal(r.s.konteyner, 2);
  const pay = (k.get("r1")!.onOdemePayi ?? 0) + (k.get("r2")!.onOdemePayi ?? 0);
  assert.equal(r.k!.onOdemePayi, Math.round(pay * 100) / 100);
  assert.equal(r.k!.kalan, Math.round((15000 - pay) * 100) / 100);
  const sayfa = siparisSayfasi(liste, "Sipariş Listesi", k);
  const satir = sayfa.satirlar.find((x) => H(x, 0)?.v === "KRGRTP261026" && H(x, 3)?.v === 300)!;
  assert.match(String(H(satir, 10).v), new RegExp(`${BIRLESIK_ISARET} \\(2 satır\\)`));
  // booking'li satirlar (rezervasyon bolumu) birlesmez
  const rez = excelBirlestir([
    s({ anahtar: "z1", proforma_no: "KRGZZZ010126", ...ortak, durum: "rezervasyonlu", booking_no: "TSTBK1", konteyner: 1 }),
    s({ anahtar: "z2", proforma_no: "KRGZZZ010126", ...ortak, durum: "rezervasyonlu", booking_no: "TSTBK2", konteyner: 1 }),
  ]);
  assert.equal(rez.length, 2);
  // pay bilinmeyen satir birlesirse toplam pay da bilinmez
  const bilinmez = excelBirlestir([
    s({ anahtar: "u1", proforma_no: "KRGUUU010126", ...ortak, tutar: 7500, on_odeme_tutar: null }),
    s({ anahtar: "u2", proforma_no: "KRGUUU010126", ...ortak, tutar: 7500, on_odeme_tutar: null }),
  ], kalanOdemeleri([s({ anahtar: "u1", proforma_no: "KRGUUU010126", ...ortak, tutar: 7500, on_odeme_tutar: null }), s({ anahtar: "u2", proforma_no: "KRGUUU010126", ...ortak, tutar: 7500, on_odeme_tutar: null })]));
  assert.equal(bilinmez[0].k!.onOdemePayi, null);
});

test("sevkOnce: rezervasyon bolumunde sevk edilmis (faturali) satirlar yesillerin sonunda, rezervasyonlular altta", () => {
  const l = [
    s({ anahtar: "1", durum: "rezervasyonlu", etd: "2026-12-01" }),
    s({ anahtar: "2", durum: "sevk_edildi", etd: "2026-12-13" }),
    s({ anahtar: "3", durum: "bl_eksik", etd: "2026-12-05" }),
  ];
  assert.deepEqual(sevkOnce(l).map((x) => x.anahtar), ["2", "3", "1"]);
});

// ------------------------------------------------------------------ geri aktarim
const B = ["Proforma", "Firma Adı", "Ürün", "Fiyat", "Miktar", "Tutar", "Konteyner", "Liman", "Marka", "Paketleme", "Durum", "Ön Ödeme", "Booking", "ETD", "Kalan Ödeme"];
const satir = (p: string, booking: string | null, durum = "", miktar = 50, kont = 2): HucreDegeri[] =>
  [p, "KURGU", "UN", 400, miktar, 400 * miktar, kont, "LIMAN", "M", "25 KG PP", durum, 6000, booking, null, 14000];

test("parser: BL NO sutunu yoksa Booking yalniz durum + eslestirme icin; bl_no yazilmaz", () => {
  const sayfa: HamSayfa = { ad: "Sipariş Listesi", satirlar: [[1, B, null], [2, satir("KRGAAA010126", "TSTBK1"), SL_TON_RENGI.yesil], [3, satir("KRGBBB020226", "TSTBK2"), null],
    [4, ["ÖN ÖDEMESİ ALINMIŞ- ONAYLI REZERVASYON ALINMAMIŞ SİPARİŞLER"], "D9E1F2"], [5, satir("KRGCCC030326", null), null]] as HamSayfa["satirlar"] };
  const s2 = siparisSayfasiniCoz([sayfa]);
  assert.deepEqual(s2.satirlar.map((x) => [x.proforma_no, x.durum, x.bl_no]), [
    ["KRGAAA010126", "sevk_edildi", null], ["KRGBBB020226", "rezervasyonlu", null], ["KRGCCC030326", "on_odeme_alindi", null]]);
  // eslestirme: ayni proformada iki sistem satiri; Booking hucresi dogru olana baglar, BL degisikligi onerilmez
  const m = (id: string, bl: string | null): SiparisMevcut => ({ id, sira: 2, proforma_no: "KRGBBB020226", proforma_tarihi: null, firma: "KURGU", urun: "UN", birim_fiyat: 400,
    miktar_mt: 50, tutar: 20000, konteyner: 2, liman: "LIMAN", bl_no: bl, marka: "M", paketleme: "25 KG PP", durum: "rezervasyonlu" });
  const o = siparisOnizleme([s2.satirlar[1]], [m("x", "TSTBK9"), m("y", "TSTBK2")]);
  assert.equal(o.ayni, 1);
  assert.equal(o.dosyadaYok[0].id, "x");
  for (const g of o.gonderilecek) assert.ok(!("booking_hucre" in g));
});

test("parser: birlesik satir adet yazmaz; ayni gruptaki diger sistem satirlari 'dosyada yok' sayilmaz", () => {
  const sayfa: HamSayfa = { ad: "Sipariş Listesi", satirlar: [[1, B, null], [2, ["ÖN ÖDEMESİ ALINMIŞ- ONAYLI REZERVASYON ALINMAMIŞ SİPARİŞLER"], "D9E1F2"],
    [3, satir("KRGRTP261026", null, `Ön ödeme alındı · ${BIRLESIK_ISARET} (2 satır)`, 50, 2), null]] as HamSayfa["satirlar"] };
  const s2 = siparisSayfasiniCoz([sayfa]);
  assert.equal(s2.satirlar[0].birlesik, true);
  assert.equal(s2.satirlar[0].miktar_mt, null);
  assert.equal(s2.satirlar[0].konteyner, null);
  const m = (id: string): SiparisMevcut => ({ id, sira: 1, proforma_no: "KRGRTP261026", proforma_tarihi: null, firma: "KURGU", urun: "UN", birim_fiyat: 400,
    miktar_mt: 25, tutar: 10000, konteyner: 1, liman: "LIMAN", bl_no: null, marka: "M", paketleme: "25 KG PP", durum: "on_odeme_alindi" });
  const o = siparisOnizleme(s2.satirlar, [m("p1"), m("p2")]);
  assert.equal(o.dosyadaYok.length, 0);
  assert.equal(o.degisen.length, 0);
  for (const g of o.gonderilecek) assert.ok(!("birlesik" in g));
});

test("eski Excel (BL NO sutunlu) hala okunur", () => {
  const E = ["Proforma", "Firma Adı", "Ürün", "Fiyat", "Miktar", "Tutar", "Konteyner", "Liman", "BL NO", "Marka", "Paketleme"];
  const sayfa: HamSayfa = { ad: "S", satirlar: [[1, E, null], [2, ["KRGAAA010126", "KURGU", "UN", 400, 50, 20000, 2, "L", "BLX1", "M", "P"], "00B050"]] as HamSayfa["satirlar"] };
  const r = siparisSayfasiniCoz([sayfa]).satirlar[0];
  assert.deepEqual([r.durum, r.bl_no], ["sevk_edildi", "BLX1"]);
});

test("yukleme plani: faturasi yuklenmis (siparis listesinde sevk edildi) sevkiyat ETD'si gelmeden yesil", () => {
  const sip = [
    s({ anahtar: "a", proforma_no: "KRGAAA", durum: "sevk_edildi", dosya_no: "IHR-K-1", booking_no: "TSTBK1", etd: "2026-12-13" }),
    s({ anahtar: "b", proforma_no: "KRGBBB", durum: "bl_eksik", dosya_no: null, booking_no: "TSTBK2, TSTBK3", etd: "2026-12-14" }),
    s({ anahtar: "c", proforma_no: "KRGCCC", durum: "rezervasyonlu", dosya_no: "IHR-K-4", booking_no: "TSTBK4", etd: "2026-12-17" }),
  ];
  const t = tamamlananSevkiyatlar(sip);
  const p = (k: Record<string, unknown>) => planNormalize({ kaynak: "excel", konteyner: 1, musteri: "KURGU", ...k });
  const bugun = "2026-12-08";
  assert.equal(planTamamlandiMi(p({ anahtar: "1", dosya_no: "IHR-K-1", booking_no: "X", etd: "2026-12-13" }), t, bugun), true);
  assert.equal(planTamamlandiMi(p({ anahtar: "2", booking_no: "tstbk3", etd: "2026-12-14" }), t, bugun), true);
  assert.equal(planTamamlandiMi(p({ anahtar: "3", dosya_no: "IHR-K-4", booking_no: "TSTBK4", etd: "2026-12-17" }), t, bugun), false);
  assert.equal(planTamamlandiMi(p({ anahtar: "4", booking_no: "TSTBK9", etd: "2026-12-01" }), t, bugun), true, "ETD gecti");
  assert.equal(planTamamlandiMi(p({ anahtar: "5", kaynak: "siparis", dosya_no: "IHR-K-1" }), t, bugun), false);
  const plan = [p({ anahtar: "1", dosya_no: "IHR-K-1", booking_no: "TSTBK1", etd: "2026-12-13" }), p({ anahtar: "3", dosya_no: "IHR-K-4", booking_no: "TSTBK4", etd: "2026-12-17" })];
  const sayfa = planSayfasi(plan, "Yükleme Planı", bugun, t);
  const ton = (bk: string) => (sayfa.satirlar.find((r) => H(r, 9)?.v === bk)![0] as XlsxHucre).s;
  assert.equal(ton("TSTBK1"), slStil("yesil", "metin"));
  assert.equal(ton("TSTBK4"), slStil("beyaz", "metin"));
  // tamamlanan verilmezse (siparis-rapor maili) eski kural: yalniz ETD
  assert.equal((planSayfasi(plan, "Yükleme Planı", bugun).satirlar.find((r) => H(r, 9)?.v === "TSTBK1")![0] as XlsxHucre).s, slStil("beyaz", "metin"));
});

test("fiyat kalemleri: birden cok fiyatli proformanin rezervasyonsuz sistem satiri fiyata gore bolunur", () => {
  const k = [
    { proforma_anahtar: "KRGRIG231126", urun: "HARD FLOUR", fiyat: 475, mts: 475 },
    { proforma_anahtar: "KRGRIG231126", urun: "SOFT FLOUR", fiyat: 445, mts: 275 },
  ];
  assert.equal(siparisAnahtari(" krgrig231126R1"), "KRGRIG231126");
  const ana = s({ anahtar: "dosya:x", kaynak: "sistem", proforma_no: "KRGRIG231126", firma: "KURGU", urun: "HARD + SOFT", birim_fiyat: 464, miktar_mt: 750,
    tutar: 348000, konteyner: 30, durum: "on_odeme_alindi", on_odeme: true, dosya_no: "IHR-K-9", on_odeme_tutar: 104400, on_odeme_para: "USD" });
  const l = fiyatKalemlerineBol([ana], k);
  assert.deepEqual(l.map((x) => [x.anahtar, x.urun, x.birim_fiyat, x.miktar_mt, x.tutar, x.konteyner, x.fiyat_kalemi]), [
    ["dosya:x#fiyat1", "HARD FLOUR", 475, 475, 225625, 19, true], ["dosya:x#fiyat2", "SOFT FLOUR", 445, 275, 122375, 11, true]]);
  // booking'li, Excel kaynakli ya da proformanin bir kismi olan satir bolunmez
  assert.equal(fiyatKalemlerineBol([{ ...ana, booking_no: "TSTBK1" }], k).length, 1);
  assert.equal(fiyatKalemlerineBol([{ ...ana, kaynak: "excel" }], k).length, 1);
  assert.equal(fiyatKalemlerineBol([{ ...ana, miktar_mt: 375, tutar: 174000 }], k).length, 1);
  // Excel: iki satir, her biri kendi fiyatiyla formul; on odeme tutara oranla; Durum isareti; geri aktarimda atlanir
  const sayfa = siparisSayfasi(l, "Sipariş Listesi", kalanOdemeleri(l));
  const r = sayfa.satirlar.filter((x) => H(x, 0)?.v === "KRGRIG231126");
  assert.equal(r.length, 2);
  assert.deepEqual(r.map((x) => [H(x, 3).v, H(x, 4).v, H(x, 5).v]), [[475, 475, 225625], [445, 275, 122375]]);
  assert.equal((H(r[0], 11).v as number) + (H(r[1], 11).v as number), 104400);
  assert.match(String(H(r[0], 10).v), new RegExp(FIYAT_KALEMI_ISARETI));
  const ham: HamSayfa = { ad: "S", satirlar: [[1, B, null], [2, ["ÖN ÖDEMESİ ALINMIŞ- ONAYLI REZERVASYON ALINMAMIŞ SİPARİŞLER"], "D9E1F2"],
    [3, satir("KRGRIG231126", null, `Ön ödeme alındı · ${FIYAT_KALEMI_ISARETI}`), null], [4, satir("KRGAAA010126", null), null]] as HamSayfa["satirlar"] };
  assert.deepEqual(siparisSayfasiniCoz([ham]).satirlar.map((x) => x.proforma_no), ["KRGAAA010126"]);
});

test("acilis yakinlastirmasi: siparis listesi %69, yukleme plani %74", () => {
  const xml = xlsxParcalari([siparisSayfasi([s({ anahtar: "a", proforma_no: "KRGAAA010126", firma: "K", durum: "onay_bekliyor" })]),
    planSayfasi([planNormalize({ anahtar: "p", kaynak: "excel", musteri: "K", booking_no: "B1", etd: "2026-12-20" })], "Yükleme Planı", "2026-12-08")]);
  assert.match(xml.find((x) => x.yol === "xl/worksheets/sheet1.xml")!.icerik, /zoomScale="69" zoomScaleNormal="69"/);
  assert.match(xml.find((x) => x.yol === "xl/worksheets/sheet2.xml")!.icerik, /zoomScale="74" zoomScaleNormal="74"/);
});
