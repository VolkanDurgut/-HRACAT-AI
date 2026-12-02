/**
 * 02.12.2026 Arac Atama + ekipman okuma kurallari. Veriler kurgusaldir (gercek booking / konteyner degil).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { aracDurumu, aracEtiketi, atanabilir, ekipmanLinki, grupMesaji, icSoforMesaji, ilerleme, soforMesaji, tonMetni, urunFarkli, whatsappAdresi } from "@/lib/arac-atama/kurallar";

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

test("grup mesaji: plakayla; depo depo booking, ic piyasa ayri; link ve ihracat musterisi yok; 2x gorunur", () => {
  const ihr = (o: { anahtar: string; arac_no: number; kapasite: 1 | 2; depo: string | null; plaka: string | null }) =>
    ({ ...o, booking_no: o.anahtar, tur: "ihracat" as const, ic_kaynak: null, ic_kaynak_id: null });
  const m = grupMesaji("2026-12-03", [
    ihr({ anahtar: "BK1000001", arac_no: 2, kapasite: 2, depo: "ORNEK DEPO A", plaka: "34TST002" }),
    ihr({ anahtar: "BK1000001", arac_no: 1, kapasite: 1, depo: "ORNEK DEPO A", plaka: "34TST001" }),
    ihr({ anahtar: "BK2000002", arac_no: 3, kapasite: 1, depo: null, plaka: null }),
    { anahtar: "AS-2099-0001", booking_no: "AS-2099-0001", arac_no: 4, kapasite: 1, depo: null, plaka: "34TST004", tur: "ic_piyasa", ic_kaynak: "alis", ic_kaynak_id: "i1" },
    { anahtar: "AS-2099-0001", booking_no: "AS-2099-0001", arac_no: 5, kapasite: 1, depo: null, plaka: "34TST005", tur: "ic_piyasa", ic_kaynak: "alis", ic_kaynak_id: "i1" },
    { anahtar: "IE-2099-0002", booking_no: "IE-2099-0002", arac_no: 6, kapasite: 1, depo: null, plaka: "34TST006", tur: "ic_piyasa", ic_kaynak: "satis", ic_kaynak_id: "i2" },
  ], [{ anahtar: "BK2000002", depo_elle: null, depo_plan: "ORNEK DEPO B" }], [
    { kaynak: "alis", id: "i1", no: "AS-2099-0001", urun: "Buğday", yer: "KURGU DEPO", karsi: "KURGU AJANS" },
    { kaynak: "satis", id: "i2", no: "IE-2099-0002", urun: "Kepek", yer: "Fabrika Teslim", karsi: "KURGU MUSTERI A.S." },
  ]);
  assert.match(m, /03\.12\.2026 ARAÇ PLANI/);
  assert.match(m, /EKİPMAN ALIMI\* · 4 konteyner/);
  assert.match(m, /_ORNEK DEPO A_\n• Booking BK1000001: 3 × 20' → 34 TST 001, 34 TST 002 \(2x\)/);
  assert.match(m, /_ORNEK DEPO B_\n• Booking BK2000002: 1 × 20' → Araç 3/);
  assert.match(m, /\*İÇ PİYASA\*\n• Alış AS-2099-0001 · Buğday · KURGU AJANS · KURGU DEPO → 34 TST 004, 34 TST 005/);
  assert.match(m, /• Satış IE-2099-0002 · Kepek · Fabrika Teslim → 34 TST 006/);
  assert.doesNotMatch(m, /KURGU MUSTERI/);
  assert.doesNotMatch(m, /https?:\/\//);
  assert.equal(grupMesaji("2026-12-03", [], []), "");
});

test("yalniz ic piyasa: fotograf notu yok", () => {
  const m = grupMesaji("2026-12-03", [{ anahtar: "GEMI_TEST", booking_no: "MV KURGU", arac_no: 1, kapasite: 1, depo: null, plaka: "34TST001", tur: "ic_piyasa", ic_kaynak: "gemi", ic_kaynak_id: "g1" }], [],
    [{ kaynak: "gemi", id: "g1", no: "MV KURGU", urun: "Buğday", yer: "KURGU LIMAN", karsi: null }]);
  assert.match(m, /• Gemi sevkiyatı MV KURGU · Buğday · KURGU LIMAN → 34 TST 001/);
  assert.doesNotMatch(m, /Fotoğraf/);
});

test("arac etiketi, atanabilirlik, ilerleme ve ton metni", () => {
  assert.equal(aracEtiketi({ plaka: "34TST123", arac_no: 7 }), "34 TST 123");
  assert.equal(aracEtiketi({ plaka: null, arac_no: 7 }), "Araç 7");
  assert.deepEqual(aracDurumu({ aktif: true, sofor_ad: "KURGU SOFOR" }), { atanabilir: true, neden: null });
  assert.equal(aracDurumu({ aktif: true, sofor_ad: null }).atanabilir, false);
  assert.equal(aracDurumu({ aktif: true, sofor_ad: "  " }).neden, "Şoför adı soyadı eksik");
  assert.equal(aracDurumu({ aktif: false, sofor_ad: "KURGU SOFOR" }).neden, "Pasif");
  assert.equal(ilerleme({ hedef_kg: 200000, gerceklesen_kg: 50000 }), 25);
  assert.equal(ilerleme({ hedef_kg: 1000, gerceklesen_kg: 5000 }), 100);
  assert.equal(ilerleme({ hedef_kg: null, gerceklesen_kg: 5 }), null);
  assert.equal(tonMetni(950), "950 kg");
  assert.equal(tonMetni(162220), "162,2 t");
  assert.equal(tonMetni(null), "—");
});

test("ic piyasa sofor mesaji: link yok; satista karsi taraf yazilmaz", () => {
  const a = { tarih: "2026-12-03", booking_no: "IE-2099-0002", arac_no: 1, plaka: "34TST001", ic_kaynak: "satis" as const };
  const m = icSoforMesaji(a, { urun: "Kepek", yer: "Fabrika Teslim", karsi: "KURGU MUSTERI A.S." });
  assert.match(m, /^34 TST 001 · 03\.12\.2026\nSatış: IE-2099-0002/);
  assert.doesNotMatch(m, /KURGU MUSTERI|https?:/);
  const b = icSoforMesaji({ ...a, ic_kaynak: "alis", booking_no: "AS-2099-0001" }, { urun: "Buğday", yer: "KURGU DEPO", karsi: "KURGU AJANS" });
  assert.match(b, /Yükleme: KURGU AJANS/);
});

test("sofor mesaji ve WhatsApp adresi: plaka basta; numara yoksa kisi secici", () => {
  const link = ekipmanLinki("https://ornek.example/", "0123456789abcdef0123456789abcdef");
  assert.equal(link, "https://ornek.example/ekipman/0123456789abcdef0123456789abcdef");
  const m = soforMesaji({ tarih: "2026-12-03", booking_no: "BK1000001", arac_no: 2, kapasite: 2, depo: "ORNEK DEPO A", plaka: "34TST002" }, link);
  assert.match(m, /^34 TST 002 · 03\.12\.2026/);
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
