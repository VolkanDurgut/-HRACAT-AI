/**
 * 12.12.2026 ODEME HATIRLATMA LISTESI (ic liste maili; edge odeme-hatirlatma-listesi). Kurgusal veri.
 * Kural ETD/ETA sayfasiyla ayni: gemi kalkmis + konsimento odeme alindi degil + defterde tamami odenmemis.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { odemeListeHtml, odemeListeKonusu, odemeListeOzeti, odemeListesi, type OdemeRezervasyonu } from "@/supabase/functions/_shared/odeme-liste-mail";
import { odemeBekliyorDefterli as ortakKural } from "@/supabase/functions/_shared/siparis-odeme";
import { odemeBekliyorDefterli as sayfaKurali } from "@/lib/odeme-takibi";

const r = (id: string, dosya: string, etd: string, eta: string | null, kons: string | null): OdemeRezervasyonu =>
  ({ id, dosya_id: dosya, booking_no: `BKG-${id}`, konteyner_adedi: 2, gemi_kalkis_tarihi: etd, eta, konsimento_durumu: kons, acente_ismi: "ACENTE" });

test("odemeListesi: sayfayla ayni kural; varmis olanlar ustte; hatirlatma sayisi ve son tarih", () => {
  const rez = [
    r("1", "d1", "2026-11-20", "2026-12-20", "x"),        // bekliyor, yolda
    r("2", "d2", "2026-11-10", "2026-12-05", "alindi"),   // bekliyor, varmis
    r("3", "d3", "2026-11-10", "2026-12-01", "telex"),    // odeme alindi -> yok
    r("4", "d4", "2026-12-20", null, null),               // gemi kalkmamis -> yok
    r("5", "d5", "2026-11-15", "2026-12-08", "x"),        // defterde odenmis -> yok
  ];
  const dosyalar = ["1", "2", "3", "4", "5"].map((i) => ({ id: `d${i}`, dosya_no: `IHR-K-${i}`, alici_firma: `KURGU FIRMA ${i}`, varis_limani: "ORNEKPORT" }));
  const hat = [{ rezervasyon_id: "2", gonderim_zamani: "2026-12-05T10:00:00Z" }, { rezervasyon_id: "2", gonderim_zamani: "2026-12-11T10:00:00Z" }];
  const defter = { "IHR-K-5": { odendi: true, kalan: [], bilinmeyen: 0 }, "IHR-K-1": { odendi: false, kalan: [{ para: "USD", tutar: 15000 }], bilinmeyen: 0 } };
  const l = odemeListesi(rez, dosyalar, hat, defter, "2026-12-12");
  assert.deepEqual(l.map((x) => [x.booking, x.vardi, x.hatirlatma]), [["BKG-2", true, 2], ["BKG-1", false, 0]]);
  assert.equal(l[0].sonHatirlatma, "2026-12-11T10:00:00Z");
  assert.deepEqual(l[1].kalan, [{ para: "USD", tutar: 15000 }]);
  assert.deepEqual(odemeListeOzeti(l), { sevkiyat: 2, musteri: 2, vardi: 1, hic: 1 });
  // Sayfa (lib) ve mail (_shared) ayni kurali kullanir
  for (const x of rez) {
    const s = { etd: x.gemi_kalkis_tarihi, konsimento_durumu: x.konsimento_durumu };
    assert.equal(sayfaKurali(s, null, "2026-12-12"), ortakKural(s, null, "2026-12-12"));
  }
});

test("odemeListeHtml / konu: Unex AI basligi, test seridi, vardi ve hic hatirlatilmamis isaretleri", () => {
  const l = odemeListesi([r("1", "d1", "2026-11-20", "2026-12-05", "x")], [{ id: "d1", dosya_no: "IHR-K-1", alici_firma: "KURGU FIRMA", varis_limani: "ORNEKPORT" }], [], {}, "2026-12-12");
  const html = odemeListeHtml(l, "2026-12-12", { test: true, canliAlicilar: ["ekip@example.com"], dosyaAdi: "ETD-ETA KURGU.xlsm" });
  for (const p of ["Unex AI - Ödeme Hatırlatma Listesi", "TEST MAİLİ", "ekip@example.com", "vardı", "hiç yok", "KURGU FIRMA", "IHR-K-1", "/etd-eta", "Merhaba İhracat Ekibi,<br>Ödemesi beklenen sevkiyatlar ektedir.", "Müşteriye gitmez"]) {
    assert.ok(html.includes(p), p);
  }
  for (const yok of ["ETD/ETA raporu yüklendi", "hatırlatmaları ETD/ETA sayfasından", "ETD-ETA KURGU.xlsm"]) assert.ok(!html.includes(yok), yok);
  assert.equal(odemeListeKonusu(l, "2026-12-12", true), "[TEST] Unex AI - Ödeme Hatırlatma Listesi · 12.12.2026 · 1 sevkiyat · 1 müşteri");
  assert.ok(odemeListeHtml([], "2026-12-12").includes("Ödemesi beklenen sevkiyat yok"));
});

test("edge ve ekran baglantisi: yukleme sonrasi cagri, test adresi koda yazili degil, Ayarlar'da tanimli", () => {
  const edge = readFileSync("supabase/functions/odeme-hatirlatma-listesi/index.ts", "utf8");
  assert.match(edge, /ODEME_LISTE_TEST_ALICISI/);
  assert.ok(!/@gmail\.com/.test(edge), "test adresi koda yazilmaz");
  assert.match(edge, /"odeme_listesi"/);
  const sayfa = readFileSync("app/etd-eta/page.tsx", "utf8");
  assert.match(sayfa, /odemeListesiGonder\(kayit\.id\)/);
  assert.match(readFileSync("lib/rapor-alicilari.ts", "utf8"), /rapor: "odeme_listesi"/);
  assert.match(readFileSync("app/api/rapor-edge/route.ts", "utf8"), /"odeme-hatirlatma-listesi"/);
});
