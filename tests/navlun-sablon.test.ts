/** 08.12.2026 Navlun Bildirimi Excel = operasyon sablonu (kurgusal veri). */
import { test } from "node:test";
import assert from "node:assert/strict";
import { navlunSablonuHesapla, navlunSablonuSayfalari, SABLON_BOLGELERI, DIGER_BOLGE } from "@/supabase/functions/_shared/navlun-sablon";
import { ntStil, sayfaXml, STIL_XML, XS } from "@/supabase/functions/_shared/xlsx-yaz";
import type { NavlunOlayi } from "@/supabase/functions/_shared/navlun-tablosu";

const o = (x: Partial<NavlunOlayi>): NavlunOlayi => ({ tur: "teklif", liman: "FREETOWN", liman_anahtar: null, acente: "MSC", armator: "MSC", tutar: 1000,
  para_birimi: "USD", ekipman: "20DC", free_time_gun: 21, transit_gun: null, tarih: "2026-11-20T10:00:00+00:00", ...x });

const VERI: NavlunOlayi[] = [
  o({ tutar: 3000, tarih: "2026-11-01T10:00:00Z" }),
  o({ tutar: 3175, transit_gun: "65-70" }),                                                // MSC son teklif
  o({ acente: "Draft", armator: "Maersk", tutar: 2500, transit_gun: "20", free_time_gun: 10 }),
  o({ acente: "Draft", armator: "CMA CGM", tutar: 2700, tarih: "2026-11-22T10:00:00Z" }),  // Draft: en ucuz hat MAERSK
  o({ acente: "Kuehne+Nagel", armator: "Maersk", tutar: 2600 }),
  o({ liman: "BATA", acente: "Horoz", armator: "CMA CGM", tutar: 2450, transit_gun: "45", free_time_gun: 14 }),
  o({ liman: "BATA", acente: "Horoz", armator: null, tutar: 2400, tarih: "2026-11-25T10:00:00Z" }),  // armatorsuz -> CMA (hafiza)
  o({ liman: "MOGADİŞU", acente: "MSC", armator: "MSC", tutar: 2545 }),                    // es ad -> MOGADISHU satiri
  o({ liman: "ABIDJAN", acente: "MSC", armator: "MSC", tutar: 2100 }),                     // sablonda yok -> W&C Africa sonu
  o({ liman: "ATLANTIS", acente: "MSC", armator: "MSC", tutar: 9999 }),                    // bolgesi bilinmiyor -> 7. OTHER
  o({ liman: "SINGAPORE", acente: "COSCO", armator: "COSCO", tutar: 95 }),                 // sablon disi hat
  o({ liman: "ASHDOD", acente: "Marti", armator: null, tutar: 800 }),                      // bilinmeyen, armatorsuz -> forwarder
  o({ liman: "TEMA", acente: "HLAG", armator: "Hapag-Lloyd", tutar: 1490 }),               // HLAG -> HAPAG hat blogu
  o({ liman: "TEMA", acente: "MSC", tutar: 1, tarih: "2026-07-01T10:00:00Z" }),            // 120 gunden eski: alinmaz
  o({ liman: "LOME", tur: "hedef", acente: null, armator: null, tutar: 1800 }),
  o({ liman: "LOME", tur: "hedef_kabul", acente: "Esna", armator: "Maersk", tutar: null, tarih: "2026-11-21T10:00:00Z" }),
];

const t = navlunSablonuHesapla(VERI, "2026-12-08");
const h = (blok: string, liman: string) => t.hucreler.get(`${blok}|${liman}`);

test("hat / forwarder bloklari ve sira (sablon hatlari, diger hatlar, DRAFT, ESNA, Forwarders, diger forwarder)", () => {
  const ad = t.bloklar.map((b) => `${b.ad}:${b.tur}`);
  assert.deepEqual(ad.slice(0, 5), ["MSC:hat", "HAPAG:hat", "MAERSK:hat", "CMA CGM:hat", "ARKAS:hat"]);
  assert.ok(ad.includes("COSCO:hat"));
  assert.ok(ad.indexOf("COSCO:hat") < ad.indexOf("DRAFT:forwarder"));
  assert.deepEqual(ad.filter((x) => x.endsWith("forwarder")).slice(0, 7), ["DRAFT", "ESNA", "AKKON", "KUEHNE", "EVOLOG", "HOROZ", "LINK"].map((x) => `${x}:forwarder`));
  assert.equal(ad.at(-1), "MARTI:forwarder");
  assert.deepEqual(t.forwarderlar.slice(0, 7), ["AKKON", "DRAFT", "ESNA", "KUEHNE", "EVOLOG", "HOROZ", "LINK"]);
});

test("hucre: son teklif, en ucuz hat, hafiza, es ad, hedef kabul, 120 gun", () => {
  assert.deepEqual({ ...h("MSC", "FREETOWN"), tarih: undefined }, { freight: "3175 USD", line: "MSC", transit: "65-70", freeTime: 21, tarih: undefined });
  assert.equal(h("DRAFT", "FREETOWN")?.freight, "2500 USD");
  assert.equal(h("DRAFT", "FREETOWN")?.line, "MAERSK");
  assert.equal(h("DRAFT", "FREETOWN")?.transit, 20);
  assert.equal(h("KUEHNE", "FREETOWN")?.line, "MAERSK");
  assert.equal(h("HOROZ", "BATA")?.freight, "2400 USD");
  assert.equal(h("HOROZ", "BATA")?.line, "CMA");
  assert.equal(h("HOROZ", "BATA")?.transit, 45);
  assert.equal(h("MSC", "MOGADISHU")?.freight, "2545 USD");
  assert.equal(h("HAPAG", "TEMA")?.freight, "1490 USD");
  assert.equal(h("MSC", "TEMA"), undefined);
  assert.equal(h("ESNA", "LOME")?.freight, "1800 USD");
  assert.equal(h("MARTI", "ASHDOD")?.line, null);
});

test("bolgeler: sablon limanlari aynen; ek liman bolge sonuna; bilinmeyen 7. OTHER", () => {
  assert.deepEqual(t.bolgeler.slice(0, 6).map((b) => b.ad), SABLON_BOLGELERI.map((b) => b.ad));
  const wca = t.bolgeler[2].limanlar.map((l) => l.ad);
  assert.deepEqual(wca.slice(0, 17), SABLON_BOLGELERI[2].limanlar);
  assert.equal(wca[17], "ABIDJAN");
  assert.equal(t.bolgeler.at(-1)?.ad, DIGER_BOLGE);
  assert.deepEqual(t.bolgeler.at(-1)?.limanlar.map((l) => l.ad), ["ATLANTIS"]);
});

test("sayfa duzeni: PORT A1:A2, blok basliklari birlesik, forwarder basliginda liste, cerceve, Forwarders sayfasi", () => {
  const s = navlunSablonuSayfalari(t);
  assert.equal(s.at(-1)?.ad, "Forwarders");
  assert.equal(s.at(-1)?.satirlar[0][0]?.v, "FORWARDERS");
  assert.equal(s.at(-1)?.satirlar[0][0]?.s, XS.ntKalin);
  const w = s[2];
  assert.equal(w.ad, "3. WEST & CENTRAL AFRICA");
  assert.equal(w.satirlar[0][0]?.v, "PORT");
  assert.ok(w.birlestir?.includes("A1:A2"));
  assert.ok(w.birlestir?.includes("B1:D1"));
  assert.equal(w.satirlar[0][1]?.v, "MSC");
  assert.deepEqual(w.satirlar[1].slice(1, 4).map((x) => x?.v), ["FREIGHT", "TRANSIT", "FREE TIME"]);
  const dIdx = w.satirlar[0].findIndex((x) => x?.v === "DRAFT");
  assert.deepEqual(w.satirlar[1].slice(dIdx, dIdx + 4).map((x) => x?.v), ["FREIGHT", "LINE", "TRANSIT", "FREE TIME"]);
  assert.ok(w.dogrulama?.some((d) => d.liste === `Forwarders!$A$2:$A$${t.forwarderlar.length + 1}`));
  // FREETOWN satiri: MSC freight; blok ilk sutunu sol kalin
  const fr = w.satirlar.find((r) => r[0]?.v === "FREETOWN")!;
  assert.equal(fr[1]?.v, "3175 USD");
  assert.equal(fr[1]?.s, ntStil({ l: 1 }));
  assert.equal(w.satirlar.at(-1)?.[0]?.s, ntStil({ l: 1, r: 1, b: 1 }));
  assert.match(sayfaXml(w), /<dataValidations count="\d+"><dataValidation type="list"[^>]*sqref="[A-Z]+1:[A-Z]+1"><formula1>Forwarders!\$A\$2:\$A\$\d+<\/formula1>/);
});

test("stil tablosu: 158 xf, 21 border, 22 font; navlun sablonu stilleri sonda (eski kimlikler degismedi)", () => {
  assert.match(STIL_XML, /<cellXfs count="158">/);
  assert.equal((STIL_XML.match(/<xf /g) || []).length, 158 + 1); // + cellStyleXfs (08.12.2026 +20 para birimli siparis stili; 16.12.2026 +4 sari)
  assert.match(STIL_XML, /<borders count="21">/);
  assert.equal((STIL_XML.split("<borders")[1].split("</borders>")[0].match(/<border>/g) || []).length, 21);
  assert.equal((STIL_XML.split("<fonts")[1].split("</fonts>")[0].match(/<font>/g) || []).length, 22);
  assert.equal(ntStil({ l: 1, r: 1, t: 1 }, true), 123);
});
