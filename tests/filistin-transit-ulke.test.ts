/**
 * 11.12.2026: Filistinli aliciya Israil limanindan (ASHDOD) giden yukte fatura talimatinin gidecegi ulkesi FILISTIN.
 * Veriler KURGUSALDIR.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { gidecegiUlke, varisLimaniUlkeli, dosyaTicaretUlkesi } from "@/lib/ulke-bul";

test("Israil limani + Filistin alicisi -> gidecegi ulke FILISTIN, varis limani 'ASHDOD PORT, FILISTIN'", () => {
  const t = dosyaTicaretUlkesi(null, "DEMO STREET-DEMO CITY-PALESTINE VAT:000");
  assert.equal(t, "FİLİSTİN");
  assert.equal(gidecegiUlke("ASHDOD PORT", t), "FİLİSTİN");
  assert.equal(varisLimaniUlkeli("ASHDOD PORT", t), "ASHDOD PORT, FİLİSTİN");
  assert.equal(gidecegiUlke("HAIFA PORT", "Palestine"), "FİLİSTİN", "elle ingilizce yazim");
});

test("degismeyenler: ticaret ulkesi verilmez / baska ulke / limanda ulke acik yaziyor", () => {
  assert.equal(gidecegiUlke("ASHDOD PORT"), "İSRAİL");
  assert.equal(varisLimaniUlkeli("ASHDOD PORT"), "ASHDOD PORT, İSRAİL");
  assert.equal(gidecegiUlke("ASHDOD PORT", "ÜRDÜN"), "İSRAİL");
  assert.equal(gidecegiUlke("TEMA PORT", "FİLİSTİN"), "GANA");
  assert.equal(varisLimaniUlkeli("ASHDOD PORT, ISRAEL", "FİLİSTİN"), "ASHDOD PORT, ISRAEL");
});
