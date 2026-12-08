/** 08.12.2026 "Rezervasyon gir" -> "Kaydet + dosyayi ac": siradaki adim (kurgusal veri). */
import { test } from "node:test";
import assert from "node:assert/strict";
import { rezSonrasiAdim } from "@/lib/siparis/plan-bekleyen";

const bos = { proforma_no: "KURGU1", proforma_id: null, dosya: null, ana_siparis: null };

test("siparis takibi -> Sevkiyat aç penceresi (booking'li)", () => {
  const a = rezSonrasiAdim({ ...bos, ana_siparis: { id: "a1", proforma_no: "KURGU1R" } }, "KURGU1", "TSTBK9", 3);
  assert.deepEqual(a, { tur: "sevkiyat", proformaNo: "KURGU1R", booking: "TSTBK9", konteyner: 3 });
});

test("sistem proformasi -> Proforma Yukle ?proforma=&otomatik=1&booking=&fcl=", () => {
  const a = rezSonrasiAdim({ ...bos, proforma_id: "00000000-0000-0000-0000-000000000001" }, "KURGU1", "TSTBK9", 3);
  assert.equal(a?.tur, "git");
  assert.equal(a?.tur === "git" && a.href, "/yeni-dosya?proforma=00000000-0000-0000-0000-000000000001&otomatik=1&booking=TSTBK9&fcl=3");
});

test("proforma sistemde yok -> Proforma Yukle ?booking=&fcl=", () => {
  const a = rezSonrasiAdim(undefined, "KURGU1", "TSTBK9", 2);
  assert.equal(a?.tur === "git" && a.href, "/yeni-dosya?booking=TSTBK9&fcl=2");
  assert.match(a?.tur === "git" ? a.aciklama : "", /PDF/);
});

test("dosya zaten acik -> adim yok (kart zaten yazildi)", () => {
  assert.equal(rezSonrasiAdim({ ...bos, dosya: { id: "d1", dosya_no: "IHR-K-1" } }, "KURGU1", "TSTBK9", 2), null);
});
