// ============================================================================
// TALIMAT PDF'LERI - EDGE PAKETLERI (16.12.2026): fatura talimati + konsimento talimati
// ============================================================================
// Fatura talimati mailine PDF eki (kullanici onayi 16.12.2026). PDF uygulamadaki AYNI ureticiyle
// (lib/fatura-talimati-ek.ts -> lib/fatura-talimati-pdf-builder.ts / lib/birlesik-fatura/pdf.ts) uretilsin diye
// bu kaynaklar esbuild ile TEK dosyaya paketlenir; edge fatura-onay bu dosyayi kullanir.
// Ayni yontem konsimento talimati icin (kullanici: "Fatura talimatinda yaptigimiz gibi Konsimento talimati maillerinde
// de konsimento talimati ekli olarak mailde gonderilmeli"): lib/konsimento/talimat-ek.ts -> konsimento-talimati-pdf.paket.js
// (edge konsimento-hatirlatma). supabase/functions/_shared altindaki moduller pakete GIRMEZ; edge'de oldugu gibi
// ice alinir (or. Inter yazi tipi), boylece tek kopya kalir. Ayrica bayraklarin
// PNG'leri (tarayicida canvas ile ciziliyordu) rsvg-convert ile onceden uretilir.
// Calistirma (kaynak degisince):  node --import tsx scripts/fatura-talimati-paketi.mjs
// Cikti:
//   supabase/functions/_shared/fatura-talimati-pdf.paket.js  (uretilmis; elle DUZENLENMEZ)
//   supabase/functions/_shared/konsimento-talimati-pdf.paket.js (uretilmis; elle DUZENLENMEZ)
//   supabase/functions/_shared/bayrak-png-base64.ts          (uretilmis; elle DUZENLENMEZ)
// tests/fatura-talimati-eki.test.ts paketlerin kaynaklarla guncel oldugunu (ozet) denetler.
// ============================================================================
import { build } from "esbuild";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const KOK = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1")), "..");
const PAYLASILAN = path.join(KOK, "supabase/functions/_shared");
export const PAKETLER = [
  { giris: "lib/fatura-talimati-ek.ts", cikti: "supabase/functions/_shared/fatura-talimati-pdf.paket.js" },
  { giris: "lib/konsimento/talimat-ek.ts", cikti: "supabase/functions/_shared/konsimento-talimati-pdf.paket.js" },
];
const BAYRAK = path.join(KOK, "supabase/functions/_shared/bayrak-png-base64.ts");
const JSPDF = "npm:jspdf@4.2.1";
const AUTOTABLE = "npm:jspdf-autotable@5.0.8";

/** Paketin girdileri + icerik ozeti (CRLF/LF farki ozeti degistirmez). */
export function kaynakOzeti(girdiler) {
  const h = createHash("sha256");
  for (const g of [...girdiler].sort()) {
    h.update(g + "\n");
    h.update(readFileSync(path.join(KOK, g), "utf8").replace(/\r\n/g, "\n"));
  }
  return h.digest("hex").slice(0, 16);
}

async function paketle({ giris, cikti }) {
  const sonuc = await build({
    absWorkingDir: KOK,
    entryPoints: [giris],
    bundle: true, format: "esm", platform: "neutral", target: "es2022", write: false, metafile: true,
    legalComments: "none", charset: "utf8", treeShaking: true,
    plugins: [{
      name: "unex",
      setup(b) {
        // "@/..." -> depo koku; jspdf / autotable -> Deno npm: (vgm-rapor ile ayni surumler)
        b.onResolve({ filter: /^jspdf$/ }, () => ({ path: "jspdf-shim", namespace: "shim" }));
        b.onResolve({ filter: /^jspdf-autotable$/ }, () => ({ path: "autotable-shim", namespace: "shim" }));
        b.onResolve({ filter: /^npm:/ }, (a) => ({ path: a.path, external: true }));
        b.onLoad({ filter: /.*/, namespace: "shim" }, (a) => ({
          contents: a.path === "jspdf-shim"
            ? `import { jsPDF } from "${JSPDF}"; export default jsPDF; export { jsPDF };`
            : `import { autoTable } from "${AUTOTABLE}"; export default autoTable; export { autoTable };`,
          loader: "js",
        }));
        // _shared modulu -> pakete girmez, edge'de goreli ice alinir ("./ad.ts")
        b.onResolve({ filter: /^@\/supabase\/functions\/_shared\// }, (a) => ({ path: "./" + path.basename(a.path).replace(/\.ts$/, "") + ".ts", external: true }));
        b.onResolve({ filter: /^@\// }, async (a) => b.resolve("./" + a.path.slice(2), { resolveDir: KOK, kind: a.kind }));
        b.onResolve({ filter: /^\./ }, (a) => {
          const tam = path.resolve(a.resolveDir, a.path);
          return tam.startsWith(PAYLASILAN + path.sep) ? { path: "./" + path.basename(tam).replace(/\.ts$/, "") + ".ts", external: true } : undefined;
        });
      },
    }],
  });
  const girdiler = Object.keys(sonuc.metafile.inputs).filter((g) => !g.startsWith("shim:"));
  if (girdiler.some((g) => g.startsWith("supabase/"))) throw new Error("_shared modulu pakete girdi: " + girdiler.join(", "));
  if (girdiler.some((g) => /node_modules|supabase-js/.test(g))) throw new Error("Pakete beklenmeyen bagimlilik girdi: " + girdiler.join(", "));
  const kod = sonuc.outputFiles[0].text;
  const baslik = [
    "// @ts-nocheck",
    "// URETILMIS DOSYA - ELLE DUZENLEMEYIN. Uretici: scripts/fatura-talimati-paketi.mjs",
    `// kaynak-ozeti: ${kaynakOzeti(girdiler)}`,
    `// girdiler: ${girdiler.sort().join(" ")}`,
  ].join("\n");
  writeFileSync(path.join(KOK, cikti), `${baslik}\n${kod}`);
  return girdiler.length;
}

async function bayraklar() {
  const { BAYRAK_SVG } = await import(path.join(KOK, "lib/bayraklar.ts"));
  const satirlar = Object.keys(BAYRAK_SVG).sort().map((k) => {
    // Tarayicidaki bayrakPng ile ayni olcu: 120 x 80 px, SVG tuvale gerilir
    const png = execFileSync("rsvg-convert", ["-w", "120", "-h", "80", "-f", "png"], { input: BAYRAK_SVG[k] });
    return `  ${k}: "${png.toString("base64")}",`;
  });
  writeFileSync(BAYRAK, [
    "// URETILMIS DOSYA - ELLE DUZENLEMEYIN. Uretici: scripts/fatura-talimati-paketi.mjs",
    "// lib/bayraklar.ts BAYRAK_SVG -> 120x80 PNG (base64). Edge'de canvas olmadigi icin onceden uretilir.",
    "export const BAYRAK_PNG_BASE64: Record<string, string> = {",
    ...satirlar,
    "};",
    "",
  ].join("\n"));
  return satirlar.length;
}

if (process.argv[1] && import.meta.url.endsWith(path.basename(process.argv[1]))) {
  // Ust duzey await YOK: test bu dosyadan kaynakOzeti'ni (CommonJS derlemesiyle) iceri alir
  Promise.all([...PAKETLER.map(paketle), bayraklar()]).then((s) => console.log(`paketler: ${s.slice(0, -1).join(" + ")} kaynak dosya; bayrak: ${s.at(-1)} PNG`))
    .catch((e) => { console.error(e); process.exit(1); });
}
