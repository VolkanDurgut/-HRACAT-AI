/**
 * Kontrol Merkezi revizesi (16.12.2026): harita yakinlastirma / kaydirma penceresi, musteri dagilimi aramasi ve
 * 1. sayfadan acilis, tek sayi standardi (kisaltma yok), sayfaya ozel ikincil metin kontrasti. Veriler kurgusaldir.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { yakinlastir, kaydir, HARITA_EN_COK_YAKIN } from "@/components/analiz-harita";
import { aramaAnahtari, dagilimFiltrele } from "@/components/analiz-paneli";

const yakinMi = (a: number, b: number) => Math.abs(a - b) < 1e-9;

test("yakinlastirma: imlec noktasi sabit kalir, sinirlar asilmaz", () => {
  const g1 = yakinlastir({ z: 1, fx: 0, fy: 0 }, 2, 0.25, 0.75);
  assert.equal(g1.z, 2);
  // (0.25, 0.75) noktasinin harita uzerindeki yeri once ve sonra ayni
  assert.ok(yakinMi(g1.fx + 0.25 / 2, 0.25) && yakinMi(g1.fy + 0.75 / 2, 0.75));
  // en cok / en az
  assert.equal(yakinlastir({ z: 6, fx: 0.5, fy: 0.5 }, 4).z, HARITA_EN_COK_YAKIN);
  assert.deepEqual(yakinlastir(g1, 0.1), { z: 1, fx: 0, fy: 0 });
  // kenarda yakinlastirma pencereyi disari tasimaz
  const k = yakinlastir({ z: 1, fx: 0, fy: 0 }, 4, 1, 1);
  assert.ok(k.fx <= 1 - 1 / k.z + 1e-9 && k.fy <= 1 - 1 / k.z + 1e-9 && k.fx >= 0 && k.fy >= 0);
});

test("kaydirma: surukleme yonunun tersine pencere kayar, haritanin disina cikmaz", () => {
  const g = { z: 2, fx: 0.25, fy: 0.25 };
  const s = kaydir(g, 0.1, -0.1); // saga ve yukari surukle
  assert.ok(yakinMi(s.fx, 0.2) && yakinMi(s.fy, 0.3));
  assert.deepEqual(kaydir(g, 5, 5), { z: 2, fx: 0, fy: 0 });
  assert.deepEqual(kaydir(g, -5, -5), { z: 2, fx: 0.5, fy: 0.5 });
  assert.deepEqual(kaydir({ z: 1, fx: 0, fy: 0 }, 0.3, 0.3), { z: 1, fx: 0, fy: 0 });
});

test("musteri aramasi: Turkce harf / aksan farki gozetmez, genel sira korunur", () => {
  const satirlar = [
    { anahtar: "a", ad: "KURGU İHRACAT LTD", alt: "3 dosya" },
    { anahtar: "b", ad: "Örnek Gıda Şirketi", alt: "1 dosya" },
    { anahtar: "c", ad: "ATICI KURGU A.Ş.", alt: "2 dosya" },
  ];
  assert.equal(aramaAnahtari("  İhracat  LTD "), "ihracat ltd");
  assert.deepEqual(dagilimFiltrele(satirlar, "").map((s) => s.sira), [0, 1, 2]);
  assert.deepEqual(dagilimFiltrele(satirlar, "ihracat").map((s) => [s.anahtar, s.sira]), [["a", 0]]);
  assert.deepEqual(dagilimFiltrele(satirlar, "ornek gida").map((s) => [s.anahtar, s.sira]), [["b", 1]]);
  assert.deepEqual(dagilimFiltrele(satirlar, "kurgu").map((s) => s.sira), [0, 2]);
  assert.deepEqual(dagilimFiltrele(satirlar, "2 dosya").map((s) => s.anahtar), ["c"]);
  assert.deepEqual(dagilimFiltrele(satirlar, "yok-boyle"), []);
});

test("musteri dagilimi kendiliginden sayfa degistirmez (her zaman 1. sayfadan acilir)", () => {
  const k = readFileSync("components/analiz-paneli.tsx", "utf8");
  assert.doesNotMatch(k, /OTOMATIK_GECIS_MS|setInterval/);
  assert.match(k, /useEffect\(\(\) => \{ setSayfa\(0\); \}, \[veriImzasi, arama\]\);/);
});

test("tek sayi standardi: Kontrol Merkezi'nde kisaltma ('bin' / 'mn') ve ondalikli MTS yok", () => {
  const dosyalar = ["app/analiz/page.tsx", "components/analiz-paneli.tsx", "components/analiz/liman-performans.tsx"];
  for (const f of dosyalar) {
    const k = readFileSync(f, "utf8");
    assert.doesNotMatch(k, /tutarKisa/, f);
    assert.doesNotMatch(k, /`[^`]*\} (bin|mn)`/, f);
    assert.doesNotMatch(k, /mts\.toLocaleString\("tr-TR", \{ maximumFractionDigits: [12]/i, f);
  }
  assert.match(readFileSync("app/analiz/page.tsx", "utf8"), /toplamMts\.toLocaleString\("tr-TR", \{ maximumFractionDigits: 0 \}\)/);
});

test("kontrast: ikincil metin yalniz Kontrol Merkezi'nde acik ton", () => {
  const css = readFileSync("app/globals.css", "utf8");
  assert.match(css, /\[data-kontrol-merkezi\] \{\s*--ua-soluk: 180 190 204;/);
  assert.match(readFileSync("app/analiz/page.tsx", "utf8"), /<div data-kontrol-merkezi="">/);
});
