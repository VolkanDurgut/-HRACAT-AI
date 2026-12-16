/**
 * Fatura talimati mail eki (16.12.2026). Kullanici: "FATURA TALIMATI GONDERILEN MAILDE EKTE PDF OLARAK GONDERILMELI."
 * PDF, sayfadaki AYNI ureticiyle sunucuda (edge) uretilir: lib/fatura-talimati-ek.ts (saf) + uretilmis edge paketi.
 * Veriler kurgusaldir.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { faturaTalimatiEki, talimatPdfAdi } from "@/lib/fatura-talimati-ek";
import { BAYRAK_SVG } from "@/lib/bayraklar";
import type { GrupUyesi } from "@/lib/birlesik-fatura/model";
import { talimatMailiHtml, type OnayOzeti } from "../supabase/functions/_shared/fatura-onay.ts";
import { BAYRAK_PNG_BASE64 } from "../supabase/functions/_shared/bayrak-png-base64.ts";
import { kaynakOzeti } from "../scripts/fatura-talimati-paketi.mjs";

const dosya = (no: string, ek: Record<string, unknown> = {}) => ({
  id: `id-${no}`, dosya_no: `IHR-TEST-${no}`, proforma_no: `PF-KRG-${no}`, lot_no: `PF-KRG-${no}`, alici_firma: "KURGU TRADING LTD",
  alici_adresi: "KURGU SOKAK 1, NIAMEY, NIGER", satici_firma: "KURGU GIDA", marka: `MARKA${no}`, para_birimi: "USD", teslim_sekli: "CFR",
  banka: "KURGU BANK", olusturma_tarihi: "2026-11-10T08:00:00Z", varis_limani: "Tema Port", navlun_tutari: 4900, lokal_masraf_tutari: 400,
  diib_no: "2026-D1-00001", diib_tarihi: null, detayli_ambalaj: "25 KG PP BAGS", ambalaj: null, gumruk_odeme_sekli: "PESIN",
  urun_detaylari: [{ description: "WHEAT FLOUR (KURGU)", quantity: 50, unit_price: 615, total_amount: 50 * 615, packaging_size: "25 KG" }],
  ...ek,
});
const uye = (no: string): GrupUyesi => ({
  dosya: dosya(no) as never,
  rezervasyonlar: [{ id: `r-${no}`, dosya_id: `id-${no}`, booking_no: `BK${no}`, konteyner_adedi: 2, gemi_adi: "KURGU GEMI", sefer_no: "V1", acente_ismi: "HAT", beyanname_cutoff: "2026-11-21T10:00:00+00:00" }] as never,
  konteynerler: Array.from({ length: 2 }, (_, i) => ({ id: `k-${no}-${i}`, dosya_id: `id-${no}`, konteyner_no: `KRGU${no}${i}`, tip: "20DC", net_agirlik_kg: 25000, brut_agirlik_kg: 25150, pieces: 1000 })) as never,
});
const pdfMi = (b64: string) => Buffer.from(b64, "base64").subarray(0, 5).toString("latin1") === "%PDF-";

test("tek dosya: ek PDF, adi sayfadaki indirmeyle ayni; bayrak ulke kodundan istenir", () => {
  const u = uye("1");
  const istenen: string[] = [];
  const e = faturaTalimatiEki({ dosya: u.dosya, rezervasyonlar: u.rezervasyonlar, konteynerler: u.konteynerler, bolunme: [], grup: null },
    (kod) => { istenen.push(kod); return BAYRAK_PNG_BASE64[kod] ? `data:image/png;base64,${BAYRAK_PNG_BASE64[kod]}` : null; });
  assert.equal(e.ad, "Fatura_Talimati_IHR-TEST-1.pdf");
  assert.equal(e.ad, talimatPdfAdi("IHR-TEST-1"));
  assert.ok(pdfMi(e.base64));
  assert.deepEqual(istenen, ["NE"]);
});

test("birlesik fatura grubu: grubun TEK talimati ekte", () => {
  const u1 = uye("1"), u2 = uye("2");
  const e = faturaTalimatiEki({ dosya: u1.dosya, rezervasyonlar: u1.rezervasyonlar, konteynerler: u1.konteynerler, bolunme: [], grup: { uyeler: [u1, u2], bolunmeliDosyalar: [] } }, () => null);
  assert.match(e.ad, /^Fatura_Talimati_Birlesik_IHR-TEST-1_2_dosya\.pdf$/);
  assert.ok(pdfMi(e.base64));
});

test("mail metni: ekli / uretilemedi / eski (parametresiz)", () => {
  const o: OnayOzeti = { dosya: { id: "d1", dosya_no: "IHR-TEST-1", alici_firma: "KURGU", varis_limani: "Tema Port", para_birimi: "USD", urun_detaylari: [] } as never, rezervasyonlar: [], konteynerler: [{ tip: "20DC" }] };
  const ekli = talimatMailiHtml(o, "k1", "Kurgu", "ekli").html;
  assert.match(ekli, /PDF olarak eklenmiştir/);
  assert.doesNotMatch(ekli, /PDF eki oluşturulamadı/);
  const yok = talimatMailiHtml(o, "k1", "Kurgu", "uretilemedi").html;
  assert.match(yok, /PDF eki oluşturulamadı/);
  assert.doesNotMatch(yok, /eklenmiştir/);
  const eski = talimatMailiHtml(o, "k1", "Kurgu").html;
  assert.match(eski, /Aşağıdaki düğmeden PDF olarak indirebilirsiniz/);
  for (const h of [ekli, yok, eski]) assert.match(h, /fatura-onay\?id=k1&amp;indir=1|fatura-onay\?id=k1&indir=1/);
});

test("edge paketi kaynaklarla guncel (degisiklikten sonra: node --import tsx scripts/fatura-talimati-paketi.mjs)", () => {
  const p = readFileSync("supabase/functions/_shared/fatura-talimati-pdf.paket.js", "utf8");
  const ozet = p.match(/^\/\/ kaynak-ozeti: (\w+)$/m)?.[1];
  const girdiler = p.match(/^\/\/ girdiler: (.+)$/m)?.[1].split(" ") || [];
  assert.ok(girdiler.includes("lib/fatura-talimati-pdf-builder.ts") && girdiler.includes("lib/birlesik-fatura/pdf.ts"));
  assert.equal(ozet, kaynakOzeti(girdiler));
  // Deno'da yalniz npm: jspdf / autotable (vgm-rapor ile ayni surumler); tarayici / supabase bagimliligi yok
  assert.deepEqual(Array.from(p.matchAll(/from "(npm:[^"]+)"/g), (m) => m[1]).sort(), ["npm:jspdf-autotable@5.0.8", "npm:jspdf@4.2.1"]);
  assert.doesNotMatch(p, /supabase-js|document\.|window\./);
});

test("bayrak PNG'leri: her bayrak SVG'si icin PNG var", () => {
  assert.deepEqual(Object.keys(BAYRAK_PNG_BASE64).sort(), Object.keys(BAYRAK_SVG).sort());
  for (const b of Object.values(BAYRAK_PNG_BASE64)) assert.equal(Buffer.from(b, "base64").subarray(1, 4).toString("latin1"), "PNG");
});
