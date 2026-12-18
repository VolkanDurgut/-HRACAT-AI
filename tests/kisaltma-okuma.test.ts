import { test } from "node:test";
import assert from "node:assert/strict";
import { kisaltmaBul, kisaltmaAdaylari } from "@/lib/kisaltma";
import { faturaMetniOku } from "@/lib/fatura-oku";
import { beyannameMetniOku, beyannameKarsilastir, type BeyannameBeklenen } from "@/lib/beyanname-kontrol";

// Kurgusal veri (repo herkese acik). 18.12.2026 belge okuma duzeltmeleri.

test("kisaltma: son parca kelime basi, sondaki kelimeler yazilmamis, bir fazla harf, yapisik on ek", () => {
  assert.equal(kisaltmaBul("ORNEK AYDIN SARL", "SAYIN O.A.SAR C/12 ORNEK SOK"), "O.A.SAR");
  assert.equal(kisaltmaBul("KURGU UNITED FOODS INDUSTRIES GHANA LIMITED", "SULEYMANPASA V.D.K.U.F.I GANA"), "K.U.F.I");
  assert.equal(kisaltmaBul("KURGU DENIZ UNITED FOODS LIMITED", "V.D.K.D.U.F.L"), "K.D.U.F.L");
  assert.equal(kisaltmaBul("BETA ALI SALIH YUSUF", "B.A.A.S.Y BULVAR 5"), "B.A.A.S.Y");
});

test("kisaltma: yanlis eslesme yok (ilk kelime tutmali, en az 3 parca, en fazla 1 atlama)", () => {
  assert.equal(kisaltmaBul("ORNEK AYDIN SARL", "UNEX GIDA SAN.VE TIC.LTD.STI."), null);
  assert.equal(kisaltmaBul("ORNEK AYDIN SARL", "O.A ORNEK"), null);
  assert.equal(kisaltmaBul("BETA ALI SALIH YUSUF", "B.X.Y.S.Y"), null);
  assert.equal(kisaltmaBul("TEK", "T.E.K"), null);
  assert.deepEqual(kisaltmaAdaylari("V.D.O.A.SAR ve TIC.LTD.STI"), ["V.D.O.A.SAR", "TIC.LTD.STI"]);
});

const fatura = (kap: string) => `SAYIN O.A.SAR C/12 ORNEK SOK Bina No: Fatura No: ORN2026000000901 Fatura Tarihi: 17- 12- 2026
KAP ADEDI :${kap} BRUT KG : 75.150 KG TESLIM SEKLI :CIF`;

test("fatura kap adedi: iki kalemli ambalaj toplanir; tek kalem aynen", () => {
  assert.equal(faturaMetniOku(fatura("500 PIECES OF 50 KG+2.000 PIECES OF 25 KG PP BAGS"))!.kap, 2500);
  assert.equal(faturaMetniOku(fatura("2.500 PIECES OF 50 KG PP BAGS"))!.kap, 2500);
  assert.equal(faturaMetniOku(fatura("1.200"))!.kap, 1200);
});

const bos: BeyannameBeklenen = {
  faturaNolari: [], faturaTarihi: null, toplamTutar: null, paraBirimi: null, teslimSekli: null, varisLimani: null, aliciFirma: null,
  gemiler: [], konteynerler: [], netKg: null, diibler: [],
};
const durum = (metin: string, b: Partial<BeyannameBeklenen>) =>
  Object.fromEntries(beyannameKarsilastir(beyannameMetniOku([metin]), { ...bos, ...b }).kontroller.map((k) => [k.alan, k.durum]));

test("beyanname: M/V on ekli gemi, rakama yapisik liman, yapisik kisaltma okunur", () => {
  const metin = "V.D.O.A.SAR GANA KURGULIMAN008 1 CIFGemi M/V ORNEK YILDIZ 51.1883453 USD 36,375.00";
  assert.equal(beyannameMetniOku([metin]).gemi, "ORNEK YILDIZ");
  const d = durum(metin, { gemiler: ["M/V ORNEK YILDIZ"], varisLimani: "KURGULIMAN PORT", aliciFirma: "ORNEK AYDIN SARL" });
  assert.equal(d["Gemi"], "uyumlu");
  assert.equal(d["Varış / teslim yeri"], "uyumlu");
  assert.equal(d["Alıcı"], "uyumlu");
});

test("beyanname: liman ve alici gercekten yoksa 'bilgi' kalir (elle bakin)", () => {
  const d = durum("GANA BASKALIMAN 1 CIFGemi BASKA YILDIZ 51", { varisLimani: "KURGULIMAN PORT", aliciFirma: "ORNEK AYDIN SARL" });
  assert.equal(d["Varış / teslim yeri"], "bilgi");
  assert.equal(d["Alıcı"], "bilgi");
});
