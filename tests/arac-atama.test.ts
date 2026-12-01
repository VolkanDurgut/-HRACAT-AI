/**
 * 02.12.2026 Arac Atama + ekipman okuma kurallari. Veriler kurgusaldir (gercek booking / konteyner degil).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { atanabilir, ekipmanLinki, grupMesaji, soforMesaji, urunFarkli, whatsappAdresi } from "@/lib/arac-atama/kurallar";

const yukle = (ad: string) => import(new URL(`../supabase/functions/_shared/${ad}.ts`, import.meta.url).href);

test("atanabilir: kalan - acik arac kapasitesi; fotograf gonderen aracin doldurdugu kisim dusulmez", () => {
  const e = { anahtar: "BK1000001", kalan: 5 };
  assert.equal(atanabilir(e, []), 5);
  assert.equal(atanabilir(e, [{ anahtar: "BK1000001", kapasite: 2, bildirim: 0 }, { anahtar: "BK1000001", kapasite: 1, bildirim: 0 }]), 2);
  // 2x arac bir konteyneri gonderdi: kalan zaten 1 azaldi, aracin acik kapasitesi 1
  assert.equal(atanabilir({ anahtar: "BK1000001", kalan: 4 }, [{ anahtar: "BK1000001", kapasite: 2, bildirim: 1 }]), 3);
  assert.equal(atanabilir(e, [{ anahtar: "BASKA00001", kapasite: 2, bildirim: 0 }]), 5);
  assert.equal(atanabilir({ anahtar: "BK1000001", kalan: 1 }, [{ anahtar: "BK1000001", kapasite: 2, bildirim: 0 }]), 0);
});

test("grup mesaji: depo depo, booking ve arac; link ve musteri yok; 2x gorunur", () => {
  const m = grupMesaji("2026-12-03", [
    { anahtar: "BK1000001", booking_no: "BK1000001", arac_no: 2, kapasite: 2, depo: "ORNEK DEPO A" },
    { anahtar: "BK1000001", booking_no: "BK1000001", arac_no: 1, kapasite: 1, depo: "ORNEK DEPO A" },
    { anahtar: "BK2000002", booking_no: "BK2000002", arac_no: 3, kapasite: 1, depo: null },
  ], [{ anahtar: "BK2000002", depo_elle: null, depo_plan: "ORNEK DEPO B" }]);
  assert.match(m, /03\.12\.2026 EKİPMAN ALIMI/);
  assert.match(m, /3 araç · 4 konteyner/);
  assert.match(m, /\*ORNEK DEPO A\*\n• Booking BK1000001: 3 × 20' → Araç 1, Araç 2 \(2x\)/);
  assert.match(m, /\*ORNEK DEPO B\*\n• Booking BK2000002: 1 × 20' → Araç 3/);
  assert.doesNotMatch(m, /https?:\/\//);
  assert.equal(grupMesaji("2026-12-03", [], []), "");
});

test("sofor mesaji ve WhatsApp adresi: numara yoksa kisi secici", () => {
  const link = ekipmanLinki("https://ornek.example/", "0123456789abcdef0123456789abcdef");
  assert.equal(link, "https://ornek.example/ekipman/0123456789abcdef0123456789abcdef");
  const m = soforMesaji({ tarih: "2026-12-03", booking_no: "BK1000001", arac_no: 2, kapasite: 2, depo: "ORNEK DEPO A" }, link);
  assert.match(m, /Ekipman: 2 × 20' \(İKİ KONTEYNER\)/);
  assert.ok(m.endsWith(link));
  assert.ok(whatsappAdresi("a b").startsWith("https://wa.me/?text=a%20b"));
  assert.ok(whatsappAdresi("x", "+90 555 000 00 00").startsWith("https://wa.me/905550000000?text="));
});

test("urun farki: proforma urunu plandakinden farkliysa isaretlenir", () => {
  assert.equal(urunFarkli({ urun: "PREMIUM FLOUR", urun_kaynak: "proforma", plan_cinsi: "Baker Plus" }), true);
  assert.equal(urunFarkli({ urun: "Baker  plus", urun_kaynak: "proforma", plan_cinsi: "BAKER PLUS" }), false);
  assert.equal(urunFarkli({ urun: "Baker Plus", urun_kaynak: "plan", plan_cinsi: "Baker Plus" }), false);
});

test("okuma: kontrol hanesi tutan tek aday + muhur + yuksek guven = kesin; aksi halde uyari", async () => {
  const { okumaSonucu, konteynerTemizle, konteynerGecerli } = await yukle("ekipman-okuma");
  // TSTU 100000 3: uydurma ama kontrol hanesi gecerli bir numara
  assert.equal(konteynerGecerli("TSTU1000003"), true);
  assert.equal(konteynerTemizle("tstu 1oooo0 3"), "TSTU1000003");
  const kesin = okumaSonucu({ konteyner_no: "TSTU 100000 3", muhur_no: "A 12345", guven: "yuksek", tip_kodu: "22g1", dara_kg: "2.100" });
  assert.equal(kesin.konteyner, "TSTU1000003");
  assert.equal(kesin.kesin, true);
  assert.equal(kesin.muhur, "A12345");
  assert.equal(kesin.tip, "22G1");
  assert.equal(kesin.daraKg, 2100);
  const yanlis = okumaSonucu({ konteyner_no: "TSTU1000004", muhur_no: "12345", guven: "yuksek" });
  assert.equal(yanlis.konteynerGecerli, false);
  assert.equal(yanlis.kesin, false);
  assert.ok(yanlis.uyarilar.some((u: string) => /Kontrol hanesi/.test(u)));
  // Yanlis ilk aday, dogru ikinci aday: gecerli olan secilir
  const aday = okumaSonucu({ konteyner_no: "TSTU1000004", konteyner_adaylari: ["TSTU1000003"], muhur_no: "12345", guven: "yuksek" });
  assert.equal(aday.konteyner, "TSTU1000003");
  assert.equal(aday.kesin, true);
  const dusuk = okumaSonucu({ konteyner_no: "TSTU1000003", muhur_no: "12345", guven: "orta" });
  assert.equal(dusuk.kesin, false);
  const bos = okumaSonucu(null);
  assert.equal(bos.konteyner, null);
  assert.equal(bos.kesin, false);
});

test("okuma ve lib/konteyner-no ayni kontrol hanesini hesaplar", async () => {
  const { kontrolHanesi } = await yukle("ekipman-okuma");
  const lib = await import("@/lib/konteyner-no");
  for (const no of ["TSTU100000", "ABCU123456", "ZZZU999999", "MSKU000001"]) assert.equal(kontrolHanesi(no), lib.kontrolHanesi(no));
});
