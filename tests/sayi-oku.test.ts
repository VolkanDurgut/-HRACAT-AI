/**
 * sayiOku / kalemMiktari (lib/sayi-oku.ts). Ders (03.10.2026): parseFloat("252,45") === 252; virgulden sonrasi sessizce
 * kayboluyordu ve bir siparisin kalani yanlis cikti.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { kalemMiktari, sayiOku, tutarOku } from "@/lib/sayi-oku";

test("virgul ondalik ayirici", () => {
  assert.equal(sayiOku("252,45"), 252.45);
  assert.equal(sayiOku(" 2,9 "), 2.9);
});

test("nokta binlik + virgul ondalik", () => {
  assert.equal(sayiOku("1.250,5"), 1250.5);
  assert.equal(sayiOku("7.178.000,25"), 7178000.25);
});

test("yalniz nokta: eski davranis (ondalik)", () => {
  assert.equal(sayiOku("252.45"), 252.45);
  assert.equal(sayiOku("0.475"), 0.475);
});

test("sayi, bos ve gecersiz", () => {
  assert.equal(sayiOku(12.5), 12.5);
  assert.equal(sayiOku(Number.NaN), 0);
  assert.equal(sayiOku(Number.POSITIVE_INFINITY), 0);
  assert.equal(sayiOku(null), 0);
  assert.equal(sayiOku(undefined), 0);
  assert.equal(sayiOku(""), 0);
  assert.equal(sayiOku("abc"), 0);
});

test("kalem miktari: miktar_mts, yoksa eski quantity", () => {
  assert.equal(kalemMiktari({ miktar_mts: "252,45" }), 252.45);
  assert.equal(kalemMiktari({ quantity: "100" }), 100);
  assert.equal(kalemMiktari({ miktar_mts: 0, quantity: 5 }), 5);
  assert.equal(kalemMiktari(null), 0);
});

// 02.12.2026 para tutari: "Onay geldi"de "22370.50" 2.237.050, Odeme kartinda "22.370" 22,37 kaydediliyordu
test("tutarOku: Turk ve Ingiliz yazimi; binlik nokta yalniz tam 3 hane gruplarinda", () => {
  assert.equal(tutarOku("22.370"), 22370);
  assert.equal(tutarOku("1.250.000"), 1250000);
  assert.equal(tutarOku("22.370,50"), 22370.5);
  assert.equal(tutarOku("22370,5"), 22370.5);
  assert.equal(tutarOku("22370.50"), 22370.5);
  assert.equal(tutarOku("22,370.50"), 22370.5);
  assert.equal(tutarOku("1,250,000"), 1250000);
  assert.equal(tutarOku("5.244 USD"), 5244);
  assert.equal(tutarOku(" 75 "), 75);
  assert.equal(tutarOku(""), null);
  assert.equal(tutarOku(null), null);
  assert.ok(Number.isNaN(tutarOku("12a") as number));
  assert.ok(Number.isNaN(tutarOku("-5") as number));
  assert.ok(Number.isNaN(tutarOku("1.2.3") as number));
  assert.equal(tutarOku(22358), 22358);
});
