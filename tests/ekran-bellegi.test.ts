/**
 * 04.12.2026 FAZ 1 ADIM 3 (ekran bellegi): geri donuste son veri aninda gorunur, okuma arkada tazeler.
 * - Anahtar kullanici + sirket icerir: baska kullanicinin / sirketin verisi asla gelmez.
 * - Kimlik yoksa bellek kullanilmaz; cikista bellegiTemizle() her seyi siler.
 * KURGU veri.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { bellekAnahtari, bellekOku, bellegeYaz, bellegiTemizle, bellekteVar, useBellekDurumu } from "@/lib/bellek";

function Goster({ anahtar }: { anahtar: string | null }) {
  const [deger, , bellekten] = useBellekDurumu<string[]>(anahtar, ["ilk"]);
  return React.createElement("p", null, `${deger.join(",")}|${bellekten ? "bellek" : "yeni"}`);
}

test("anahtar kullanici + sirket + parca; kimlik eksikse null", () => {
  assert.equal(bellekAnahtari("u-1", "s-1", "panel:dosyalar"), "u-1:s-1:panel:dosyalar");
  assert.equal(bellekAnahtari(null, "s-1", "panel:dosyalar"), null);
  assert.equal(bellekAnahtari("u-1", undefined, "panel:dosyalar"), null);
});

test("bellekte yoksa ilk deger, varsa bellekteki deger aninda gelir", () => {
  bellegiTemizle();
  const a = bellekAnahtari("u-1", "s-1", "deneme")!;
  assert.equal(renderToStaticMarkup(React.createElement(Goster, { anahtar: a })), "<p>ilk|yeni</p>");
  bellegeYaz(a, ["DEMO-1", "DEMO-2"]);
  assert.equal(renderToStaticMarkup(React.createElement(Goster, { anahtar: a })), "<p>DEMO-1,DEMO-2|bellek</p>");
});

test("baska kullanici ya da sirket ayni ekranda bos baslar", () => {
  bellegiTemizle();
  bellegeYaz(bellekAnahtari("u-1", "s-1", "panel:dosyalar"), ["KURGU-A"]);
  assert.equal(renderToStaticMarkup(React.createElement(Goster, { anahtar: bellekAnahtari("u-2", "s-1", "panel:dosyalar") })), "<p>ilk|yeni</p>");
  assert.equal(renderToStaticMarkup(React.createElement(Goster, { anahtar: bellekAnahtari("u-1", "s-2", "panel:dosyalar") })), "<p>ilk|yeni</p>");
  assert.equal(renderToStaticMarkup(React.createElement(Goster, { anahtar: null })), "<p>ilk|yeni</p>");
});

test("cikista bellek tamamen silinir", () => {
  const a = bellekAnahtari("u-1", "s-1", "siparisler:liste");
  bellegeYaz(a, [1, 2]);
  assert.equal(bellekteVar(a), true);
  bellegiTemizle();
  assert.equal(bellekteVar(a), false);
  assert.equal(bellekOku(a), undefined);
});

test("auth-context cikista bellegi temizler", async () => {
  const { readFileSync } = await import("node:fs");
  const kod = readFileSync("lib/auth-context.tsx", "utf8");
  assert.ok((kod.match(/bellegiTemizle\(\)/g) || []).length >= 2, "signOut ve SIGNED_OUT akisinda temizlenmeli");
});

test("adim 4: bellek kullanan ekranlar ve korunan kurallar", async () => {
  const { readFileSync } = await import("node:fs");
  const ekranlar = ["app/panel/page.tsx", "app/siparisler/page.tsx", "app/proformalar/page.tsx", "app/ihracatlar/page.tsx",
    "app/draft-onay/page.tsx", "app/etd-eta/page.tsx", "app/satin-alma/page.tsx", "app/ic-piyasa/page.tsx",
    // Is Emirleri: sayfa yalnizca gorunum secer; bellek yeni gorunumun hook'unda ve klasik gorunumde.
    "app/ic-piyasa/is-emirleri/_bilesenler/use-is-emirleri.ts", "app/ic-piyasa/is-emirleri/_bilesenler/eski-gorunum.tsx"];
  for (const e of ekranlar) {
    const kod = readFileSync(e, "utf8");
    assert.ok(kod.includes("useBellekDurumu"), `${e} ekran bellegi kullanmali`);
    const parcalar = Array.from(kod.matchAll(/bA\("([a-zA-Z]+)"\)/g), (m) => m[1]);
    assert.equal(new Set(parcalar).size, parcalar.length, `${e}: bellek parca adlari tekil olmali`);
  }
  // Duzenlenen veriler bellege ALINMAZ: proforma formu, ic piyasa fiyat tablosu
  assert.match(readFileSync("app/proformalar/page.tsx", "utf8"), /const \[t, setT\] = useState<ProformaTaslak>/);
  assert.match(readFileSync("app/ic-piyasa/page.tsx", "utf8"), /const \[satirlar, setSatirlar\] = useState<Satir\[\]>/);
  // Yalniz bosken okunan durum bellege alinmaz (donuste tazelenmezdi)
  assert.match(readFileSync("app/siparisler/page.tsx", "utf8"), /const \[navlunTeklifleri, setNavlunTeklifleri\] = useState</);
});
