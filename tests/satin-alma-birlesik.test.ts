/**
 * Satin alma 28.11.2026: birlesik toplu liste (ayni urun tek satir + departman paylari),
 * "Degistirerek onayla" esit dagitim, son siparis bilgisi, departman kisa adi.
 * Veriler KURGUSALDIR.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  birlesikSatirlar, departmanKisaAd, esitDagit, sonSiparisAnahtari, sonSiparisHaritasi, sonSiparisYazi, topluOnayMaili,
  type SaKalem, type SaListe, type SaToplu,
} from "@/supabase/functions/_shared/satin-alma";

const kalem = (id: string, urun: string, miktar: number, ek: Partial<SaKalem> = {}): SaKalem => ({
  id, kategori: "kirtasiye", urun, miktar, birim: "koli", aciliyet: "normal", aciklama: null, talep_eden: "Deneme Kişi",
  karar: "bekliyor", red_nedeni: null, olusturma: "2026-11-18T08:00:00Z", tedarikci: "DENEME KIRTASIYE", ...ek,
});
const liste = (id: string, departman: string, kalemler: SaKalem[], ek: Partial<SaListe> = {}): SaListe => ({
  id, liste_no: `SA-2026-90${id.slice(-2)}`, durum: "bekliyor", departman, sirket: null, test: false,
  gonderen_ad: "Deneme Kişi", gonderim_zamani: "2026-11-25T08:00:00Z", karar_veren_email: null, karar_zamani: null,
  karar_notu: null, gonderim_maili: null, sonuc_maili: null, kalemler, toplu_id: null, ...ek,
});

test("departman kısa adı: Unex Gıda öneki atılır, İdari Bina = Unex Lidaş", () => {
  assert.equal(departmanKisaAd("UNEX GIDA- LOJİSTİK"), "Lojistik");
  assert.equal(departmanKisaAd("UNEX GIDA- İHRACAT"), "İhracat");
  assert.equal(departmanKisaAd("UNEXLİDAS- İDARİ BİNA"), "Unex Lidaş");
  assert.equal(departmanKisaAd("UNEX LİDAŞ - ÜRETİM"), "Unex Lidaş · Üretim");
  assert.equal(departmanKisaAd("ASİSTAN"), "Asistan");
  assert.equal(departmanKisaAd(""), "-");
});

test("birleşik satırlar: aynı tedarikçi + ürün + birim tek satır; birimi farklı ayrı", () => {
  const s = birlesikSatirlar([
    { k: kalem("a", "A4 fotokopi kağıdı", 3), departman: "Muhasebe" },
    { k: kalem("b", "föy-şeffaf dosya", 1, { birim: "paket" }), departman: "Lojistik" },
    { k: kalem("c", "A4 FOTOKOPİ KAĞIDI", 1, { aciliyet: "acil" }), departman: "Lidaş" },
    { k: kalem("d", "A4 fotokopi kağıdı", 500, { birim: "adet" }), departman: "Lidaş" },
    { k: kalem("e", "A4 fotokopi kağıdı", 2, { tedarikci: "BASKA" }), departman: "Lidaş" },
  ]);
  assert.deepEqual(s.map((x) => [x.k.urun, x.k.birim, x.toplam, x.paylar.map((p) => p.departman), x.acil]), [
    ["A4 fotokopi kağıdı", "koli", 4, ["Muhasebe", "Lidaş"], true],
    ["föy-şeffaf dosya", "paket", 1, ["Lojistik"], false],
    ["A4 fotokopi kağıdı", "adet", 500, ["Lidaş"], false],
    ["A4 fotokopi kağıdı", "koli", 2, ["Lidaş"], false],
  ]);
});

test("eşit dağıtım: azaltmada kimse istediğinden fazla almaz, tam sayı, kalan en çok isteyene", () => {
  assert.deepEqual(esitDagit(2, [3, 1]), [1, 1], "A4: 4 koli -> 2 koli");
  assert.deepEqual(esitDagit(3, [3, 1]), [2, 1], "Lidaş 1.5 alamaz, artan Muhasebe'ye");
  assert.deepEqual(esitDagit(2, [1, 1, 1]), [1, 1, 0], "föy: 3 departman, 2 paket");
  assert.deepEqual(esitDagit(4, [3, 2]), [2, 2]);
  assert.deepEqual(esitDagit(3, [1, 3]), [1, 2], "kalan birim en çok isteyene (sıra korunur)");
  assert.deepEqual(esitDagit(5, [3, 2]), [3, 2], "toplam değişmediyse talep aynen");
  assert.deepEqual(esitDagit(0, [3, 2]), [0, 0]);
});

test("eşit dağıtım: artırmada fark eşit eklenir; ondalıklı talepte 2 hane ve toplam korunur", () => {
  assert.deepEqual(esitDagit(7, [3, 2]), [4, 3]);
  assert.deepEqual(esitDagit(8, [3, 2]), [5, 3], "kalan birim en çok isteyene");
  const d = esitDagit(2, [1.5, 1.5, 1]);
  assert.equal(Math.round(d.reduce((a, b) => a + b, 0) * 100) / 100, 2);
  assert.ok(d.every((x, i) => x <= [1.5, 1.5, 1][i]));
  for (const [t, ts] of [[1, [5, 5, 5]], [9, [2, 4, 6]], [10, [1, 2, 3, 4]], [13, [5, 5]]] as [number, number[]][]) {
    const r = esitDagit(t, ts);
    assert.equal(r.reduce((a, b) => a + b, 0), t, `toplam ${t} / ${ts}`);
    if (t <= ts.reduce((a, b) => a + b, 0)) assert.ok(r.every((x, i) => x <= ts[i] && x >= 0), `fazla pay yok ${ts}`);
  }
});

test("son sipariş: tüm departmanlarda en son onaylanan; reddedilen ve test ayrı", () => {
  const gecmis: SaListe[] = [
    liste("s1", "UNEX GIDA- MUHASEBE", [kalem("x1", "A4 fotokopi kağıdı", 3, { karar: "onaylandi", onay_miktar: 2 })], { durum: "sonuclandi", karar_zamani: "2026-11-14T09:00:00Z" }),
    liste("s2", "UNEXLİDAS- İDARİ BİNA", [kalem("x2", "a4 Fotokopi Kağıdı", 1, { karar: "onaylandi" })], { durum: "sonuclandi", karar_zamani: "2026-11-07T09:00:00Z" }),
    liste("s3", "UNEX GIDA- LOJİSTİK", [kalem("x3", "A4 fotokopi kağıdı", 9, { karar: "reddedildi" })], { durum: "sonuclandi", karar_zamani: "2026-11-21T09:00:00Z" }),
    liste("s4", "TEST", [kalem("x4", "A4 fotokopi kağıdı", 7, { karar: "onaylandi" })], { durum: "sonuclandi", karar_zamani: "2026-11-22T09:00:00Z", test: true }),
    liste("s5", "UNEX GIDA- İHRACAT", [kalem("x5", "A4 fotokopi kağıdı", 6, { karar: "onaylandi" })], { durum: "bekliyor", karar_zamani: null }),
  ];
  const m = sonSiparisHaritasi(gecmis);
  const s = m.get(sonSiparisAnahtari("A4 FOTOKOPİ KAĞIDI"));
  assert.ok(s);
  assert.equal(sonSiparisYazi(s!), "14.11.2026 · 2 Koli · Muhasebe");
  assert.equal(m.get(sonSiparisAnahtari("A4 fotokopi kağıdı", true))?.miktar, 7);
  assert.equal(m.get(sonSiparisAnahtari("Zımba teli")), undefined);
});

test("toplu onay maili: aynı ürün tek satır, departman payları kısa adla", () => {
  const t: SaToplu = {
    id: "00000000-0000-4000-8000-000000000002", toplu_no: "TSA-2026-0099", olusturma: "2026-11-28T07:00:00Z", olusturan_email: "deneme@ornek.com",
    listeler: [
      liste("l1", "UNEX GIDA- MUHASEBE", [kalem("k1", "A4 fotokopi kağıdı", 3), kalem("k2", "07 uç", 3, { birim: "adet" })]),
      liste("l2", "UNEXLİDAS- İDARİ BİNA", [kalem("k3", "A4 fotokopi kağıdı", 1, { aciklama: "Arşiv <kat 2>" })]),
    ],
  };
  const m = topluOnayMaili(t);
  assert.match(m.html, /3 kalem · 2 satır/);
  assert.match(m.html, /<b>4 Koli<\/b>/);
  assert.match(m.html, /<b>Muhasebe<\/b>: 3 Koli/);
  assert.match(m.html, /<b>Unex Lidaş<\/b>: 1 Koli/);
  assert.match(m.html, /2 departman birleşik/);
  assert.match(m.html, /Arşiv &lt;kat 2&gt;/);
  assert.match(m.html, /Departman payı/);
  assert.doesNotMatch(m.html, /undefined|UNEXLİDAS/);
});
