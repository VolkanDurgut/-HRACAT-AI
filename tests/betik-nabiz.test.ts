/**
 * Arsiv betigi 30.11.2026: nabiz durumu, uyari maili kurali ve sablonu. Veriler KURGUSALDIR.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { mesaiIcinde, nabizDurumu, sureYaz, uyariGerekli, type Nabiz } from "@/supabase/functions/_shared/betik-nabiz";
import { uyariMaili } from "@/supabase/functions/_shared/betik-uyari-maili";

const SIMDI = Date.parse("2026-11-30T09:00:00Z"); // TR 12:00
const once = (dk: number) => new Date(SIMDI - dk * 60000).toISOString();
const N = (ek: Partial<Nabiz>): Nabiz => ({ betik: "navlun", son_calisma: once(5), son_basari: once(5), son_durum: "tamam", son_hata: null, ardisik_hata: 0, uyari_zamani: null, ...ek });

test("durum: iyi / uyari / kritik", () => {
  assert.equal(nabizDurumu(N({}), SIMDI).seviye, "iyi");
  assert.equal(nabizDurumu(N({}), SIMDI).baslik, "5 dk önce çalıştı");
  assert.equal(nabizDurumu(N({ son_calisma: once(40), son_basari: once(40) }), SIMDI).seviye, "uyari", "15 dk aralik, 40 dk sessiz");
  assert.equal(nabizDurumu(N({ betik: "etiket", son_calisma: once(40), son_basari: once(40) }), SIMDI).seviye, "iyi", "etiket 30 dk aralik");
  assert.equal(nabizDurumu(N({ son_durum: "hata", son_hata: "x", son_basari: once(30) }), SIMDI).seviye, "uyari");
  assert.equal(nabizDurumu(N({ son_durum: "hata", son_hata: "x", son_basari: once(130) }), SIMDI).seviye, "kritik");
  assert.equal(nabizDurumu(N({ son_durum: "kota", son_hata: "Gmail" }), SIMDI).baslik, "Gmail günlük kotası doldu");
  const k = nabizDurumu(N({ son_calisma: once(3 * 24 * 60 + 70), son_basari: once(3 * 24 * 60 + 70) }), SIMDI);
  assert.equal(k.seviye, "kritik");
  assert.equal(k.baslik, "3 gün sessiz");
  assert.equal(sureYaz(190), "3 sa 10 dk");
});

test("uyari maili kurali: 3 saat, olay basina bir kez, duzelip bozulursa yeniden, 24 saatte hatirlatma", () => {
  assert.equal(uyariGerekli(N({ son_calisma: once(170), son_basari: once(170) }), SIMDI), false);
  assert.equal(uyariGerekli(N({ son_calisma: once(190), son_basari: once(190) }), SIMDI), true);
  assert.equal(uyariGerekli(N({ son_calisma: once(400), son_basari: once(400), uyari_zamani: once(100) }), SIMDI), false, "zaten gonderildi");
  assert.equal(uyariGerekli(N({ son_calisma: once(200), son_basari: once(200), uyari_zamani: once(900) }), SIMDI), true, "arada duzeldi");
  assert.equal(uyariGerekli(N({ son_calisma: once(2000), son_basari: once(2000), uyari_zamani: once(25 * 60) }), SIMDI), true, "24 saat hatirlatma");
  assert.equal(uyariGerekli(N({ son_durum: "hata", son_hata: "x", son_calisma: once(5), son_basari: once(200) }), SIMDI), true, "calisiyor ama 3 saattir basarisiz");
  assert.equal(uyariGerekli(N({ son_durum: "hata", son_hata: "x", son_calisma: once(5), son_basari: once(60) }), SIMDI), false);
});

test("mesai: TR 07-21", () => {
  assert.equal(mesaiIcinde(Date.parse("2026-11-30T04:30:00Z")), true, "07:30");
  assert.equal(mesaiIcinde(Date.parse("2026-11-30T03:59:00Z")), false, "06:59");
  assert.equal(mesaiIcinde(Date.parse("2026-11-30T18:00:00Z")), false, "21:00");
});

test("uyari maili: test on eki, Onemli etiketi, betik adi, kacis, adimlar", () => {
  const m = uyariMaili([N({ son_calisma: once(240), son_basari: once(240), son_durum: "kota", son_hata: "Hizmet <çok> fazla" }), N({ betik: "pazar", son_calisma: once(200), son_basari: once(300) })], SIMDI, true);
  assert.equal(m.konu, "[TEST] [Önemli] Arşiv betiği çalışmıyor: Navlun okuma, Pazar cevapları");
  assert.match(m.html, /Gmail günlük kotası doldu/);
  assert.match(m.html, /Hizmet &lt;çok&gt; fazla/);
  assert.match(m.html, /navlunKur/);
  assert.match(m.html, /ihracatasistanim\.com\/navlun/);
  assert.equal(uyariMaili([N({ son_calisma: once(240) })], SIMDI, false).konu.startsWith("[Önemli]"), true);
});

import { betikSatirlari, saatYaz, sorunluBetikler } from "@/lib/betik/gorunum";

test("gorunum: uc betik sirayla; nabzi olmayan 'kurulum'; serit yalniz sorunlulari gosterir", () => {
  const s = betikSatirlari([N({}), N({ betik: "pazar", son_calisma: once(300), son_basari: once(300) })], SIMDI);
  assert.deepEqual(s.map((x) => [x.betik, x.seviye]), [["navlun", "iyi"], ["pazar", "kritik"], ["etiket", "kurulum"]]);
  assert.deepEqual(sorunluBetikler(s).map((x) => x.betik), ["pazar", "etiket"]);
  assert.equal(saatYaz("2026-11-30T06:42:00Z"), "30.11 09:42");
  assert.equal(saatYaz(null), "—");
});
