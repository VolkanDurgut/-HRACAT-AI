/**
 * 04.12.2026 FAZ 0 (renk altyapisi): lib/theme.ts sabitleri CSS degiskenlerine baglandi, gorunum degismedi.
 * - Her sabitin CSS degiskeni globals.css :root'ta, eski hex ile birebir ayni kanallarla tanimli.
 * - alfa() eski `${ACCENT}55` ile ayni opakligi verir; kodda hex eklemeli kullanim kalmadi.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { ACCENT, CARD_BG, CARD_BORDER, HAM, PAGE_BG, ROW_HEADER_BG, TEXT_MUTED, alfa } from "@/lib/theme";

const css = readFileSync(join(process.cwd(), "app/globals.css"), "utf8");
const kanal = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(" ");

test("tema sabitleri CSS degiskenine bagli ve degiskenler eski hex ile ayni", () => {
  const ciftler: [string, string][] = [
    [PAGE_BG, HAM.PAGE_BG], [CARD_BG, HAM.CARD_BG], [CARD_BORDER, HAM.CARD_BORDER],
    [ROW_HEADER_BG, HAM.ROW_HEADER_BG], [TEXT_MUTED, HAM.TEXT_MUTED], [ACCENT, HAM.ACCENT],
  ];
  for (const [sabit, hex] of ciftler) {
    const m = /^rgb\(var\((--ua-[a-z-]+)\)\)$/.exec(sabit);
    assert.ok(m, `CSS degiskeni bekleniyordu: ${sabit}`);
    const tanim = new RegExp(`${m![1]}:\\s*([0-9 ]+);`).exec(css);
    assert.ok(tanim, `${m![1]} globals.css'te yok`);
    assert.equal(tanim![1].trim(), kanal(hex), `${m![1]} ${hex} ile ayni olmali`);
  }
  assert.equal(HAM.ACCENT, "#10B981");
});

test("alfa: eski hex ek ile ayni opaklik", () => {
  assert.equal(alfa(ACCENT, "55"), "rgb(var(--ua-vurgu) / 0.3333)");
  assert.equal(alfa(CARD_BG, "E6"), "rgb(var(--ua-kart) / 0.902)");
  assert.equal(alfa(ACCENT, 0.5), "rgb(var(--ua-vurgu) / 0.5)");
  assert.equal(alfa("#10B981", "55"), "#10B98155");
  assert.equal(alfa("#10B981", 1), "#10B981ff");
});

test("kodda tema sabitine hex ekleyen kullanim kalmadi", () => {
  const desen = /\$\{(PAGE_BG|CARD_BG|CARD_BORDER|TEXT_MUTED|ACCENT|ROW_HEADER_BG)\}[0-9A-Fa-f]{2}/;
  const bulunan: string[] = [];
  const gez = (dizin: string) => {
    for (const ad of readdirSync(dizin)) {
      const yol = join(dizin, ad);
      if (statSync(yol).isDirectory()) gez(yol);
      else if (/\.tsx?$/.test(ad) && !yol.endsWith(join("lib", "theme.ts")) && desen.test(readFileSync(yol, "utf8"))) bulunan.push(yol);
    }
  };
  for (const d of ["app", "components", "lib"]) gez(join(process.cwd(), d));
  assert.deepEqual(bulunan, []);
});
