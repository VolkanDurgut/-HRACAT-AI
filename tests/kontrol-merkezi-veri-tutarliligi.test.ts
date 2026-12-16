/**
 * Kontrol Merkezi veri tutarliligi (16.12.2026): kur cevrimi (TCMB, islem tarihi), musteri yazimlarinin birlesmesi,
 * harita basliginin kartla ayni konteyner sayisini gostermesi. Veriler kurgusaldir.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { islemGunu, kurBul, paraKodu, usdKarsiligi, type DovizKuru } from "@/lib/analiz-kur";
import { adrestenAyikla, musteriAnahtari, musteriGrupla } from "@/lib/analiz-musteri";

const kurlar: DovizKuru[] = [
  { tarih: "2026-11-24", eur_usd: 1.05, try_usd: 0.025, kaynak: "TCMB 24.11.2026" },
  { tarih: "2026-11-27", eur_usd: 1.06, try_usd: 0.024, kaynak: "TCMB 27.11.2026" },
  { tarih: "2026-12-16", eur_usd: 1.0722, try_usd: 0.023, kaynak: "TCMB 16.12.2026" },
];

test("kur secimi: islem gunu ya da onceki en yakin TCMB kuru; ilk kurdan eskiyse ilk kur (yaklasik)", () => {
  assert.equal(kurBul(kurlar, "2026-11-27").kur?.eur_usd, 1.06);
  assert.equal(kurBul(kurlar, "2026-12-01").kur?.eur_usd, 1.06);
  assert.equal(kurBul(kurlar, "2027-01-05").kur?.eur_usd, 1.0722);
  assert.deepEqual(kurBul(kurlar, "2026-10-01"), { kur: kurlar[0], yaklasik: true });
  assert.deepEqual(kurBul([], "2026-12-01"), { kur: null, yaklasik: false });
});

test("USD karsiligi: USD aynen, EUR / TRY kurla, tanimsiz para ya da kur yoksa null (toplama girmez)", () => {
  assert.deepEqual(usdKarsiligi(1000, "USD", "2026-12-01", kurlar), { usd: 1000, kur: null, cevrildi: false, yaklasik: false });
  assert.equal(usdKarsiligi(1000, null, "2026-12-01", kurlar).usd, 1000);
  const e = usdKarsiligi(78750, "EUR", "2026-11-28", kurlar);
  assert.equal(e.usd, 83475); assert.equal(e.cevrildi, true); assert.equal(e.kur?.tarih, "2026-11-27");
  assert.equal(usdKarsiligi(100000, "TL", "2026-12-16", kurlar).usd, 2300);
  assert.equal(usdKarsiligi(500, "GBP", "2026-12-16", kurlar).usd, null);
  assert.equal(usdKarsiligi(500, "EUR", "2026-12-16", []).usd, null);
  assert.equal(paraKodu(" eur "), "EUR");
  assert.equal(islemGunu({ proforma_tarihi: "2026-11-20", olusturma_tarihi: "2026-11-25T10:00:00Z" }), "2026-11-20");
  assert.equal(islemGunu({ proforma_tarihi: null, olusturma_tarihi: "2026-11-25T10:00:00Z" }), "2026-11-25");
});

test("musteri anahtari: B.P. / LTD / SARL / STE ekleri ve ada yapismis adres basi yok sayilir; farkli firmalar ayri", () => {
  assert.equal(musteriAnahtari("KURGU FIRIN"), musteriAnahtari("KURGU FIRIN B.P."));
  assert.equal(musteriAnahtari("STE KURGU SARL"), musteriAnahtari("Kurgu"));
  assert.equal(adrestenAyikla("KURGU DENIZCILIK LTDST JAMES COURT", "ST JAMES COURT SUITE 3, KURGU CADDESI"), "KURGU DENIZCILIK LTD");
  assert.equal(musteriAnahtari("KURGU DENIZCILIK LTDST JAMES COURT", "ST JAMES COURT SUITE 3"), musteriAnahtari("KURGU DENIZCILIK LTD", "ST JAMES COURT SUITE 3"));
  assert.notEqual(musteriAnahtari("KURGU FIRIN ALI"), musteriAnahtari("KURGU FIRIN ALI VELI"));
  assert.notEqual(musteriAnahtari("KURGU GIDA GHANA LTD"), musteriAnahtari("KURGU GIDA NIGER LTD"));
  // adres yalniz ADIN SONUNDAYSA ve en az 2 kelimeyse silinir
  assert.equal(adrestenAyikla("TEMA KURGU", "TEMA HARBOUR ROAD"), "TEMA KURGU");
});

test("musteri gruplama: en cok kullanilan (esitse en son) yazim gosterilir, butun yazimlar tutulur", () => {
  const d = [
    { ad: "KURGU FIRIN B.P.", gun: "2026-10-01", adres: "1860 KURGU" },
    { ad: "KURGU FIRIN", gun: "2026-11-20", adres: "B.P.1860 KURGU" },
    { ad: "BASKA KURGU LTD", gun: "2026-11-01", adres: null },
  ];
  const g = musteriGrupla(d, (x) => x.ad, (x) => x.gun, (x) => x.adres);
  assert.equal(g.length, 2);
  const f = g.find((x) => x.dosyalar.length === 2)!;
  assert.equal(f.ad, "KURGU FIRIN");
  assert.deepEqual(f.yazimlar.sort(), ["KURGU FIRIN", "KURGU FIRIN B.P."]);
});

test("sayfa: toplamlar USD (kur cevrimiyle), harita basligi kartla ayni konteyner sayisi", () => {
  const s = readFileSync("app/analiz/page.tsx", "utf8");
  assert.doesNotMatch(s, /kur çevrimi yapılmadan toplanır/);
  assert.doesNotMatch(s, /\+= d\.toplam_tutar/);
  assert.match(s, /dosyaKonteyneri=\{toplamKonteyner\}/);
  assert.match(s, /musteriGrupla\(filtrelenmis/);
  const h = readFileSync("components/analiz-harita.tsx", "utf8");
  assert.match(h, /ust\(dosyaKonteyneri \?\? haritadakiDosyaK\)/);
});

test("doviz gostergesi: son TCMB kuru ve onceki gune gore degisim", async () => {
  const { kurGostergeleri } = await import("@/lib/analiz-kur");
  const g = kurGostergeleri([
    { tarih: "2026-12-15", eur_usd: 1.07, try_usd: 0.02, kaynak: "TCMB 15.12.2026" },
    { tarih: "2026-12-16", eur_usd: 1.0722, try_usd: 0.019608, kaynak: "TCMB 16.12.2026" },
  ]);
  assert.equal(g.tarih, "2026-12-16");
  const usd = g.gostergeler.find((x) => x.ad === "USD/TRY")!;
  assert.ok(Math.abs(usd.deger - 51.0) < 0.01);
  assert.ok(usd.degisim! > 1.9 && usd.degisim! < 2.1); // 50 -> 51
  assert.ok(g.gostergeler.find((x) => x.ad === "EUR/USD")!.degisim! > 0);
  assert.deepEqual(kurGostergeleri([]).gostergeler, []);
  const tek = kurGostergeleri([{ tarih: "2026-12-16", eur_usd: 1.07, try_usd: 0.02, kaynak: "TCMB" }]);
  assert.equal(tek.gostergeler[0].degisim, null);
});
