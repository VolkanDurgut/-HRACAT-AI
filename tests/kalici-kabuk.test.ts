/**
 * 04.12.2026 FAZ 1 ADIM 2 (kalici kabuk): menu / arka plan / yetki kapisi kok layout'ta bir kez kurulur.
 * KABUKLU_SAYFALAR, app/ altinda <AppShell> kullanan sayfalarla BIREBIR ayni olmali:
 * - listede olup AppShell kullanmayan sayfa -> o sayfaya yanlislikla menu eklenirdi (token sayfasi vb.)
 * - AppShell kullanip listede olmayan sayfa -> bozulmaz ama hizlanmaz; yine de liste guncel tutulur.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { KABUKLU_SAYFALAR, kabukluYol } from "@/lib/kabuk-yollari";

const APP = join(process.cwd(), "app");

function sayfalar(): { yol: string; kabuk: boolean }[] {
  const sonuc: { yol: string; kabuk: boolean }[] = [];
  const gez = (d: string) => {
    for (const ad of readdirSync(d)) {
      const t = join(d, ad);
      if (statSync(t).isDirectory()) gez(t);
      else if (ad === "page.tsx") {
        const rel = relative(APP, d).split(sep).filter(Boolean);
        const yol = "/" + rel.filter((p) => !/^\(.+\)$/.test(p)).join("/");
        sonuc.push({ yol, kabuk: /<AppShell\b/.test(readFileSync(t, "utf8")) });
      }
    }
  };
  gez(APP);
  return sonuc;
}

test("KABUKLU_SAYFALAR = <AppShell> kullanan sayfalar", () => {
  const kabuklu = sayfalar().filter((s) => s.kabuk).map((s) => s.yol).sort();
  assert.deepEqual([...KABUKLU_SAYFALAR].sort(), kabuklu);
});

test("kabuksuz sayfalar kalici kabuga girmez", () => {
  for (const s of sayfalar().filter((x) => !x.kabuk)) {
    const ornek = s.yol.replace(/\[[^\]]+\]/g, "ornek-123");
    assert.equal(kabukluYol(ornek), false, `${s.yol} kabuksuz olmali`);
  }
  for (const y of ["/", "/kantar", "/kilavuz", "/takip/abc", "/proformalar/sablon", "/ayarlar/ihracat", "/rapor/gunluk", "/olmayan-sayfa"]) {
    assert.equal(kabukluYol(y), false, y);
  }
});

test("kabuklu yol eslesmesi: dinamik parca, sondaki egik cizgi, sorgu", () => {
  assert.equal(kabukluYol("/dosya/9f1c2d3e"), true);
  assert.equal(kabukluYol("/dosya/9f1c2d3e/ek"), false);
  assert.equal(kabukluYol("/panel/"), true);
  assert.equal(kabukluYol("/siparisler?sekme=rez_bekleyen"), true);
  assert.equal(kabukluYol("/ic-piyasa/alis"), true);
  assert.equal(kabukluYol(null), false);
});

test("04.12.2026 yuk korumasi: export uyarisi her sayfa gecisinde agir okuma yapmaz", () => {
  const kod = readFileSync(join(process.cwd(), "components/export-form-uyarisi.tsx"), "utf8");
  const m = /const GECIS_ARALIGI_MS = (\d+) \* 60_000;/.exec(kod);
  assert.ok(m && Number(m[1]) >= 1, "sayfa gecisinde okuma araligi tanimli olmali");
  assert.match(kod, /useEffect\(\(\) => \{ yukle\(\); \}, \[yukle, pathname\]\);/);
  assert.match(kod, /if \(suren\) return suren;/, "ayni anda tek istek");
});
