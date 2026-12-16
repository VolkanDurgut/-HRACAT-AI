/**
 * Proforma asamali gorunum (16.12.2026): asama tanimlari, gorunum tercihi, eksiklerin asamalara bolunmesi ve sayfa
 * baglantilari. Veriler KURGUSALDIR.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ASAMALAR, SON_ASAMA, asamaEksikleri, asamaSinirla, gorunumOku } from "@/lib/proforma/asamalar";
import { bosTaslak, eksikler } from "@/lib/proforma/belge";

test("uc asama: Musteri -> Urunler -> Odeme ve Sevkiyat, her birinin rengi ve hikayesi var", () => {
  assert.deepEqual(ASAMALAR.map((a) => a.id), ["musteri", "urunler", "odeme"]);
  assert.equal(SON_ASAMA, 2);
  for (const a of ASAMALAR) {
    assert.match(a.renk[0], /^#[0-9A-F]{6}$/i);
    assert.ok(a.hikaye.length > 20);
  }
});

test("gorunum tercihi: yalniz acik 'klasik' secimi klasik; bos / bozuk deger asamali (varsayilan)", () => {
  assert.equal(gorunumOku("klasik"), "klasik");
  assert.equal(gorunumOku("asamali"), "asamali");
  assert.equal(gorunumOku(null), "asamali");
  assert.equal(gorunumOku("bozuk"), "asamali");
  assert.equal(asamaSinirla(5), 2);
  assert.equal(asamaSinirla(-1), 0);
  assert.equal(asamaSinirla("x"), 0);
});

test("eksikler asamalara bolunur, hicbiri kaybolmaz; bos taslakta her asamada eksik var", () => {
  const e = eksikler(bosTaslak("2026-12-16"));
  const b = asamaEksikleri(e);
  assert.equal(b.length, 3);
  assert.equal(b.flat().length, e.length);
  assert.ok(b[0].some((x) => x.alan === "musteri"));
  assert.ok(b[1].some((x) => x.alan === "urun"));
  assert.ok(b[2].some((x) => x.alan === "teslim" || x.alan === "banka"));
  // bilinmeyen alan son asamaya
  assert.deepEqual(asamaEksikleri([{ alan: "yeni-alan", mesaj: "KURGU" }]).map((x) => x.length), [0, 0, 1]);
});

test("sayfa: asamali varsayilan, klasik dugmesi, kayit acilinca klasik, ayni bolumler iki gorunumde", () => {
  const s = readFileSync("app/proformalar/page.tsx", "utf8");
  assert.match(s, /useState<Gorunum>\("asamali"\)/);
  assert.match(s, /data-testid="gorunum-degistir"/);
  assert.match(s, /setGorunum\("klasik"\); \/\/ duzenleme/);
  assert.match(s, /bolum=\{\[musteriBolumu, urunBolumu, odemeBolumu\]\[asama\]\}/);
  assert.match(s, /\{musteriBolumu\}\s*\{urunBolumu\}\s*\{odemeBolumu\}\s*\{altCubuk\}/);
  const sahne = readFileSync("components/proforma/asamali-sahne.tsx", "utf8");
  assert.match(sahne, /YildizAlani/);
  assert.match(sahne, /prefers-reduced-motion/);
});
