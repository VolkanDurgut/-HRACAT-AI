/**
 * 02.12.2026 Yukleme Plani "Rezervasyon gir / Duzenle" saf kurallari. Veriler KURGU (gercek booking / musteri degil).
 * Sunucu tarafi: supabase/tests/plan_rezervasyon_senaryo.sql (canlida geri alinan islem).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  BOS_PLAN_REZ_FORMU, cutoffSaati, dosyaYolu, kartFormu, okumayiFormaUygula, ortakHatalar, planFormHatalari, plandanForm, planVerisi,
  rezervasyonHedefi, teklifHatasi, teklifiUygula, tutarCoz, type PlanRezForm,
} from "@/lib/siparis/plan-rezervasyon";
import { rezervasyonOkumaSonucu, tarihSaatCoz, okunanAlanSayisi } from "@/supabase/functions/_shared/rezervasyon-okuma";
import { planSirala, haftaNo, planNormalize, type PlanSatiri } from "@/lib/siparis/liste";

const U1 = "11111111-1111-4111-8111-111111111111";
const U2 = "22222222-2222-4222-8222-222222222222";
const satir = (k: Partial<PlanSatiri>): PlanSatiri => ({
  anahtar: `excel:${U1}`, kaynak: "excel", hafta: 49, yil: 2026, etd: null, booking_no: "TSTBK0001", musteri: "KURGU GIDA", cinsi: "UN",
  konteyner: 2, varis_limani: "KURGU PORT", cuval_markasi: null, ambalaj: null, acente: null, liman: null, ekipman: null, bos_ekipman_tarihi: null,
  ekipman_alim_yeri: null, ardiyesiz_giris: null, talimat_cutoff: null, beyan_cutoff: null, gemi: null, sefer: null, navlun: null, lokal: null,
  navlun_para: "USD", dosya_no: null, proforma_no: null, kalemler: null, hafta_baslik: null, sira: null, ...k,
});
const form = (k: Partial<PlanRezForm>): PlanRezForm => ({ ...BOS_PLAN_REZ_FORMU, ...k });

test("hedef: bekleyen dosyasiz -> plan, dosyali -> kart; plan satiri -> duzenle; rezervasyonlu -> kart", () => {
  assert.deepEqual(rezervasyonHedefi(satir({ kaynak: "siparis", anahtar: `siparis:excel:${U1}` })), { tur: "plan_yeni", hedef: `siparis:excel:${U1}` });
  assert.deepEqual(rezervasyonHedefi(satir({ kaynak: "siparis", anahtar: `siparis:proforma:${U1}` })), { tur: "plan_yeni", hedef: `siparis:proforma:${U1}` });
  assert.deepEqual(rezervasyonHedefi(satir({ kaynak: "siparis", anahtar: `siparis:dosya:${U1}`, dosya_id: U2 })), { tur: "dosya_yeni", dosyaId: U2 });
  // Excel siparisi ama proformanin acik dosyasi var (panel aksiyonu) -> dosyaya
  assert.deepEqual(rezervasyonHedefi(satir({ kaynak: "siparis", anahtar: `siparis:excel:${U1}`, proforma_no: "PF1" }),
    { proforma_no: "PF1", proforma_id: null, dosya: { id: U2, dosya_no: "D-1" }, ana_siparis: null }), { tur: "dosya_yeni", dosyaId: U2 });
  assert.equal(rezervasyonHedefi(satir({ kaynak: "siparis", anahtar: `siparis:dosya:${U1}` })).tur, "yok");
  assert.deepEqual(rezervasyonHedefi(satir({})), { tur: "plan_duzenle", hedef: `excel:${U1}` });
  assert.deepEqual(rezervasyonHedefi(satir({ rezervasyon_id: U2 })), { tur: "rez_duzenle", rezervasyonId: U2, planHedef: `excel:${U1}` });
  assert.deepEqual(rezervasyonHedefi(satir({ kaynak: "sistem", anahtar: `rez:${U2}` })), { tur: "rez_duzenle", rezervasyonId: U2, planHedef: `rez:${U2}` });
  assert.equal(dosyaYolu({ tur: "plan_yeni", hedef: "x" }), false);
  assert.equal(dosyaYolu({ tur: "rez_duzenle", rezervasyonId: U2, planHedef: "x" }), true);
});

test("tutar: Turk yazimi '1.780' bin yedi yuz seksen; gecersiz NaN; bos null", () => {
  assert.equal(tutarCoz("1.780"), 1780);
  assert.equal(tutarCoz("12.500"), 12500);
  assert.equal(tutarCoz("1.780,50"), 1780.5);
  assert.equal(tutarCoz("1780,5"), 1780.5);
  assert.equal(tutarCoz("75"), 75);
  assert.equal(tutarCoz("75.5"), 75.5);
  assert.equal(tutarCoz(" "), null);
  assert.ok(Number.isNaN(tutarCoz("12a") as number));
  assert.ok(Number.isNaN(tutarCoz("-5") as number));
  // kartin sayi okuyucusu "1.780"i 1,78 okur -> kart yoluna sade yazi gider
  assert.equal(kartFormu(form({ navlun_tutari: "1.780", lokal_masraf_tutari: "" })).navlun_tutari, "1780");
});

test("plan yolu zorunlulari: booking, adet (bekleyeni asmaz), acente, ardiyesiz ya da ETD", () => {
  const e = planFormHatalari(form({}), 2);
  assert.deepEqual(Object.keys(e).sort(), ["acente_ismi", "ardiyesiz_giris", "booking_no", "konteyner_adedi"]);
  const tamam = form({ booking_no: "TSTBK0002", konteyner_adedi: 2, acente_ismi: "KURGU HAT", gemi_kalkis_tarihi: "2026-12-12" });
  assert.deepEqual(planFormHatalari(tamam, 2), {});
  assert.equal(planFormHatalari({ ...tamam, konteyner_adedi: 3 }, 2).konteyner_adedi, "Bekleyen 2 konteyner");
  assert.deepEqual(planFormHatalari({ ...tamam, konteyner_adedi: 3 }, null), {}, "duzenlemede ust sinir yok");
});

test("bicim: saat SS:DD, saatin tarihi, tutar, free time 0-90, transit 0-120", () => {
  const e = ortakHatalar(form({ talimat_cutoff_saat: "25:00", beyanname_cutoff_saat: "10:00", navlun_tutari: "abc", free_time_gun: "91", transit_gun: "121" }));
  assert.equal(e.talimat_cutoff_saat, "SS:DD");
  assert.equal(e.beyanname_cutoff, "Saatin tarihi yok");
  assert.equal(e.navlun_tutari, "Geçersiz tutar");
  assert.equal(e.free_time_gun, "0-90 gün");
  assert.equal(e.transit_gun, "0-120 gün");
  assert.deepEqual(ortakHatalar(form({ free_time_gun: "14", transit_gun: "28", navlun_tutari: "1.780" })), {});
});

test("veri: cut-off yerel saat (etiketsiz), bos alan null, tutar sayi", () => {
  const v = planVerisi(form({
    booking_no: " TSTBK0003 ", konteyner_adedi: 2, acente_ismi: "KURGU HAT", talimat_cutoff: "2026-12-08", talimat_cutoff_saat: "10:00",
    beyanname_cutoff: "2026-12-09", navlun_tutari: "1.780", free_time_gun: "14", transit_gun: "",
  }));
  assert.equal(v.booking_no, "TSTBK0003");
  assert.equal(v.talimat_cutoff, "2026-12-08T10:00");
  assert.equal(v.beyan_cutoff, "2026-12-09T00:00");
  assert.equal(v.navlun, 1780);
  assert.equal(v.lokal, null);
  assert.equal(v.free_time_gun, 14);
  assert.equal(v.transit_gun, null);
  assert.equal(v.gemi, null);
});

test("plandan form: cut-off saati, bekleyende booking bos, free time / transit", () => {
  const f = plandanForm(satir({ talimat_cutoff: "2026-12-08T10:00:00+00:00", beyan_cutoff: "2026-12-09T00:00:00+00:00", navlun: 75, free_time_gun: 14, transit_gun: 28, ekipman: "KURGU DEPO" }));
  assert.equal(f.talimat_cutoff, "2026-12-08"); assert.equal(f.talimat_cutoff_saat, "10:00");
  assert.equal(f.beyanname_cutoff_saat, "", "00:00 bos gosterilir");
  assert.equal(f.navlun_tutari, "75"); assert.equal(f.free_time_gun, "14"); assert.equal(f.transit_gun, "28");
  assert.equal(f.ekipman_alim_yeri, "KURGU DEPO");
  assert.equal(plandanForm(satir({ kaynak: "siparis", booking_no: null })).booking_no, "");
  assert.equal(cutoffSaati(null), "");
});

test("teklif uygula: acente / navlun / para / free time / transit (aralikta ilk sayi)", () => {
  const f = teklifiUygula(form({ acente_ismi: "ESKI" }), { acente: "KURGU HAT", tutar: 1780, para: "USD", ekipman: "20DC", freeTime: 14, transit: "28-32", tarih: "2026-12-01" });
  assert.equal(f.acente_ismi, "KURGU HAT"); assert.equal(f.navlun_tutari, "1780"); assert.equal(f.free_time_gun, "14"); assert.equal(f.transit_gun, "28");
});

test("teklif duzeltme denetimi", () => {
  assert.equal(teklifHatasi("1.780", "14", "28-32"), null);
  assert.equal(teklifHatasi("0", "", ""), "Tutar geçersiz.");
  assert.equal(teklifHatasi("100", "91", ""), "Free time 0-90 gün olmalı.");
  assert.equal(teklifHatasi("100", "", "yirmi"), "Transit: 28 ya da 28-32 gibi yazın.");
});

test("plan sirasi: hafta icinde ardiyesiz giris (eski -> yeni), tarihsiz sonda, sonra Excel sirasi", () => {
  const l = planSirala([
    satir({ booking_no: "A", sira: 1, ardiyesiz_giris: "2026-12-09" }),
    satir({ booking_no: "B", sira: 2, ardiyesiz_giris: null }),
    satir({ booking_no: "C", sira: 3, ardiyesiz_giris: "2026-12-07" }),
    satir({ booking_no: "D", sira: 0, ardiyesiz_giris: "2026-12-09" }),
  ]);
  assert.deepEqual(l.map((x) => x.booking_no), ["C", "D", "A", "B"]);
});

test("normalize: free time / transit sayi; SQL plan_haftasi ile ayni hafta kurali", () => {
  const p = planNormalize({ ...satir({}), free_time_gun: "14", transit_gun: null } as unknown as Record<string, unknown>);
  assert.equal(p.free_time_gun, 14); assert.equal(p.transit_gun, null);
  // supabase/tests/plan_rezervasyon_senaryo.sql 12. adim ile ayni degerler
  assert.equal(haftaNo("2026-11-08")?.hafta, 46);
  assert.equal(haftaNo("2026-11-14")?.hafta, 46);
  assert.equal(haftaNo("2026-11-15")?.hafta, 47);
  assert.equal(haftaNo("2027-01-01")?.hafta, 1);
});

// ---------------------------------------------------------------- 02.12.2026 booking onayindan doldurma

test("okuma: tarih / saat bicimleri, gecersiz alan bos, metin buyuk harf", () => {
  assert.deepEqual(tarihSaatCoz("08.12.2026 10:00"), { gun: "2026-12-08", saat: "10:00" });
  assert.deepEqual(tarihSaatCoz("2026-12-09T16:00"), { gun: "2026-12-09", saat: "16:00" });
  assert.deepEqual(tarihSaatCoz("12-Dec-2026"), { gun: "2026-12-12", saat: null });
  assert.deepEqual(tarihSaatCoz("12 ARALIK 2026"), { gun: "2026-12-12", saat: null });
  assert.deepEqual(tarihSaatCoz("31.02.2026"), { gun: null, saat: null }, "olmayan gun");
  assert.deepEqual(tarihSaatCoz("yok"), { gun: null, saat: null });
  const o = rezervasyonOkumaSonucu({
    booking_no: "Booking No: tstbk3001", gemi: "kurgu vessel", sefer: "078e", acente: "Kurgu Line", yukleme_limani: "kumport",
    varis_limani: "Kurgu Port", konteyner_adedi: "2 x 20DC", ekipman_tipi: "20'DV", etd: "14.12.2026", ardiyesiz_giris: "2026-12-09",
    bos_ekipman_tarihi: "09/12/2026", ekipman_alim_yeri: "kurgu depo", talimat_cutoff: "09.12.2026 12:00", beyan_cutoff: "10.12.2026 10:00",
    free_time_gun: "14 days", transit_gun: null,
  });
  assert.equal(o.booking_no, "TSTBK3001");
  assert.equal(o.gemi, "KURGU VESSEL");
  assert.equal(o.sefer, "078E");
  assert.equal(o.konteyner_adedi, 2);
  assert.equal(o.ekipman_tipi, "20DC");
  assert.equal(o.etd, "2026-12-14");
  assert.equal(o.bos_ekipman_tarihi, "2026-12-09");
  assert.equal(o.talimat_cutoff, "2026-12-09T12:00");
  assert.equal(o.free_time_gun, 14);
  assert.equal(o.transit_gun, null);
  assert.equal(okunanAlanSayisi(rezervasyonOkumaSonucu(null)), 0);
  assert.equal(rezervasyonOkumaSonucu({ konteyner_adedi: "5000", free_time_gun: 200 }).konteyner_adedi, null);
});

test("okumayi forma uygula: okunan yazilir ve isaretlenir; dolu varis limani korunur", () => {
  const f = form({ varis_limani: "KURGU PORT (siparis)", konteyner_adedi: 3, acente_ismi: "ESKI" });
  const o = rezervasyonOkumaSonucu({ booking_no: "TSTBK3002", acente: "Kurgu Line", varis_limani: "Baska Yazim", konteyner_adedi: 2,
    talimat_cutoff: "09.12.2026 12:00", beyan_cutoff: "10.12.2026", etd: "2026-12-14", free_time_gun: 14 });
  const r = okumayiFormaUygula(f, o);
  assert.equal(r.form.booking_no, "TSTBK3002");
  assert.equal(r.form.acente_ismi, "KURGU LINE");
  assert.equal(r.form.varis_limani, "KURGU PORT (siparis)");
  assert.equal(r.form.konteyner_adedi, 2);
  assert.equal(r.form.talimat_cutoff, "2026-12-09"); assert.equal(r.form.talimat_cutoff_saat, "12:00");
  assert.equal(r.form.beyanname_cutoff, "2026-12-10"); assert.equal(r.form.beyanname_cutoff_saat, "");
  assert.equal(r.form.free_time_gun, "14");
  assert.deepEqual(r.dolan.sort(), ["acente_ismi", "beyanname_cutoff", "booking_no", "free_time_gun", "gemi_kalkis_tarihi", "konteyner_adedi", "talimat_cutoff", "talimat_cutoff_saat"].sort());
  // okunan form plan yolunun denetiminden gecer
  assert.deepEqual(planFormHatalari(r.form, 3), {});
});
