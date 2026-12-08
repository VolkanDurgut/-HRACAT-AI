/**
 * Ic Piyasa - Siparis Formu yeni gorunum (Faz 2 adim 2, 08.12.2026): sekmeler, arama, rozet ve sonraki adim.
 * Kurgusal veri.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { aramayaUyar, durumRozeti, onayliFormEksik, sekmeSayilari, sekmeyeUyar, sonrakiAdim, tonYazi } from "@/lib/ic-piyasa/siparis-formu-gorunum";
import type { SiparisFormuDurum } from "@/lib/ic-piyasa/siparis-formu-olustur";

const f = (durum: SiparisFormuDurum, is_emri_id: string | null = null, imzali_form_yolu: string | null = null) => ({ durum, is_emri_id, imzali_form_yolu });
const L = [
  f("taslak"), f("taslak"), f("gonderildi"),
  f("onaylandi", "ie1", "yol/onayli.pdf"), f("onaylandi", "ie2"), f("onaylandi"),
  f("iptal"),
];

test("sekme sayilari: acik = taslak + gonderildi; onayli form eksik yalniz is emri acilmis olanda", () => {
  assert.deepEqual(sekmeSayilari(L), { acik: 3, gonderildi: 1, onaylandi: 3, onayli_eksik: 1, iptal: 1, tumu: 7 });
  assert.equal(onayliFormEksik(f("onaylandi")), false); // is emri silinmis: "yeniden ac" adimi, onayli form degil
  assert.equal(sekmeyeUyar("acik", f("iptal")), false);
});

test("arama: form no, alici, urun, is emri no; Turkce I/i farki yok sayilir", () => {
  const k = { form_no: "SF-2026-0007", alici_unvan: "KURGU IRMAK GIDA", urun: "Kırık Buğday" };
  assert.equal(aramayaUyar(k, null, "sf-2026-0007"), true);
  assert.equal(aramayaUyar(k, null, "ırmak"), true);
  assert.equal(aramayaUyar(k, null, "kirik"), true);
  assert.equal(aramayaUyar(k, "IE-2026-0031", "ie-2026-0031"), true);
  assert.equal(aramayaUyar(k, null, "razmol"), false);
  assert.equal(aramayaUyar(k, null, "  "), true);
});

test("rozet ve sonraki adim zinciri: Gonderildi -> Onay -> onayli form -> is emri", () => {
  assert.deepEqual(durumRozeti(f("gonderildi")), { etiket: "Onay bekliyor", ton: "uyari" });
  assert.deepEqual(durumRozeti(f("onaylandi")), { etiket: "Onaylandı · iş emri yok", ton: "uyari" });
  assert.equal(durumRozeti(f("onaylandi", "ie1")).ton, "basari");
  assert.deepEqual(
    [f("taslak"), f("gonderildi"), f("onaylandi", "ie1"), f("onaylandi", "ie1", "y"), f("onaylandi"), f("iptal")].map(sonrakiAdim),
    ["gonderildi", "onay", "onayli_ekle", "is_emri", "is_emri_yeniden", "yeniden_ac"],
  );
});

test("ton yazisi", () => {
  assert.equal(tonYazi(25000), "25 ton");
  assert.equal(tonYazi("25500"), "25,5 ton");
  assert.equal(tonYazi(null), "—");
});
