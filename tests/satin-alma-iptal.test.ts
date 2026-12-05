// Satin alma: onayli kalemi iptal etme (05.12.2026) - saf yardimcilar.
// Calistirma: npm test (tsx --test tests/*.test.ts)
import { test } from "node:test";
import assert from "node:assert/strict";
import { iptalMi, iptalNedeniDuzelt, teslimBekliyor, teslimDurumuHesapla, teslimOzeti, IPTAL_NEDENLERI } from "../lib/satin-alma/iptal";

const k = (karar: "bekliyor" | "onaylandi" | "reddedildi", alindi = false, iptal: string | null = null) =>
  ({ karar, alindi, iptal_zamani: iptal, iptal_nedeni: iptal ? "Gerek kalmadı" : null });

test("iptal edilen kalem teslim beklemez", () => {
  assert.equal(teslimBekliyor(k("onaylandi")), true);
  assert.equal(teslimBekliyor(k("onaylandi", true)), false);
  assert.equal(teslimBekliyor(k("onaylandi", false, "2026-12-05T12:00:00Z")), false);
  assert.equal(teslimBekliyor(k("reddedildi")), false);
  assert.equal(iptalMi(k("onaylandi", false, "2026-12-05T12:00:00Z")), true);
  assert.equal(iptalMi(k("onaylandi")), false);
});

test("SA-0006 senaryosu: 1 teslim + 1 iptal -> tamamlandi", () => {
  const kalemler = [k("onaylandi", true), k("onaylandi", false, "2026-12-05T12:00:00Z")];
  assert.deepEqual(teslimOzeti(kalemler), { onay: 2, alinan: 1, iptal: 1, kapanan: 2, bekleyen: 0 });
  assert.equal(teslimDurumuHesapla(kalemler), "tamamlandi");
});

test("iptal geri alininca yeniden bekliyor; red ve bos fis", () => {
  assert.equal(teslimDurumuHesapla([k("onaylandi", true), k("onaylandi")]), "bekliyor");
  assert.equal(teslimDurumuHesapla([k("reddedildi")]), "red");
  assert.equal(teslimDurumuHesapla([]), "red");
  // reddedilen kalem ozete girmez
  assert.deepEqual(teslimOzeti([k("reddedildi"), k("onaylandi")]), { onay: 1, alinan: 0, iptal: 0, kapanan: 0, bekleyen: 1 });
});

test("tumu iptal edilen fis tamamlandi sayilir", () => {
  assert.equal(teslimDurumuHesapla([k("onaylandi", false, "x"), k("onaylandi", false, "y")]), "tamamlandi");
});

test("iptal nedeni sunucuyla ayni kural (2-300 karakter, bosluk sadelesir)", () => {
  assert.equal(iptalNedeniDuzelt("  Gerek   kalmadı "), "Gerek kalmadı");
  assert.equal(iptalNedeniDuzelt(" "), null);
  assert.equal(iptalNedeniDuzelt("a"), null);
  assert.equal(iptalNedeniDuzelt("x".repeat(400))?.length, 300);
  assert.ok(IPTAL_NEDENLERI.every((n) => iptalNedeniDuzelt(n) === n));
});
