/**
 * Satin alma 01.12.2026: SEPET MUTABAKATI. Tedarikci sepetinde olan, onceden onaylanmis ve henuz alinmamis
 * kalemler toplu listede "onceden onayli" bilgi satiri olarak gorunur ve sepet toplamina girer; tedarikci
 * teklifi girildiyse indirimli toplamla karsilastirilir; Burak Bey'e not mailde gorunur.
 * Veriler KURGUSALDIR (tedarikci, kodlar, fiyatlar, kisiler ornek).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  koddanUrun, sepetBul, sepetEkKaynagi, sepetEkSatirlari, sepetEkToplami, tedarikciKatalogu, teklifKarsilastir, teklifYazi,
  topluOnayMaili, tutarlariTopla, tutarOzeti, type SaKalem, type SaListe, type SaToplu, type SepetEki, type TedarikciUrunu,
} from "@/supabase/functions/_shared/satin-alma";
import { sepetEkTedarikciSatirlari } from "@/lib/satin-alma/tedarikci-liste";

const U = (ad_norm: string, kod: string, birim: string, fiyat: number | null, tedarikci = "DENEME KIRTASIYE"): TedarikciUrunu => ({
  ad_norm, tedarikci, tedarikci_kodu: kod, tedarikci_urun_adi: `Ürün ${kod}`, tedarikci_url: null,
  tedarikci_birim: birim, tedarikci_paket_ici: null, tedarikci_fiyat: fiyat === null ? null : String(fiyat), tedarikci_fiyat_tarihi: "2026-12-01",
});
const fiyatlar = [
  U("a4 fotokopi kagidi", "1002", "koli", 500),
  U("a5 fotokopi kagidi", "2001", "paket", 250.5),
  U("permanent marker", "2002", "paket", 120.25),
  U("ikinci ad", "2001", "paket", 250.5),
  U("fiyatsiz urun", "2003", "adet", null),
  U("baska urun", "9001", "adet", 10, "BASKA TEDARIKCI"),
];
const ek = (kalem_id: string, kod: string, miktar: number): SepetEki => ({
  kalem_id, tedarikci_kodu: kod, miktar, urun: `Kalem ${kalem_id}`, kalem_miktar: 2, kalem_birim: "top", liste_no: "SA-2026-0901", departman: "UNEX GIDA- DENEME",
});

test("sepet: tedarikçi adı büyük/küçük harf ve Türkçe harf farkı önemsiz", () => {
  const sepet = { "Deneme Kırtasiye": { teklif: 100, ekler: [] } };
  assert.equal(sepetBul(sepet, "DENEME KIRTASIYE")?.teklif, 100);
  assert.equal(sepetBul(sepet, "BASKA"), null);
  assert.equal(sepetBul(null, "DENEME KIRTASIYE"), null);
});

test("katalog: kod tekil, yalnız o tedarikçi; koddan ürün", () => {
  const k = tedarikciKatalogu(fiyatlar, "deneme kirtasiye");
  assert.deepEqual(k.map((x) => x.tedarikci_kodu).sort(), ["1002", "2001", "2002", "2003"]);
  assert.equal(koddanUrun(fiyatlar, "DENEME KIRTASIYE", "9001"), null);
  assert.equal(koddanUrun(fiyatlar, "BASKA TEDARIKCI", "9001")?.ad_norm, "baska urun");
  assert.equal(koddanUrun(fiyatlar, "DENEME KIRTASIYE", ""), null);
});

test("sepet ekleri: miktar x site fiyatı; fiyatsız / bilinmeyen kod tutarsız ve eksik sayılır", () => {
  const s = sepetEkSatirlari([ek("a", "2001", 1), ek("b", "2002", 2), ek("c", "2003", 1), ek("d", "XXXX", 1)], fiyatlar, "DENEME KIRTASIYE");
  assert.deepEqual(s.map((x) => x.tutar), [250.5, 240.5, null, null]);
  assert.equal(s[0].birim, "paket");
  assert.deepEqual(sepetEkToplami(s), { toplam: 491, hesaplanan: 2, eksik: 2 });
  assert.equal(sepetEkKaynagi(s[0].ek), "SA-2026-0901 · Deneme · onaylanan: 2 top");
});

test("tutar özeti: önceden onaylı ekler genel toplama girer, indirim sonra düşer", () => {
  const ekler = sepetEkSatirlari([ek("a", "2001", 1), ek("b", "2002", 1)], fiyatlar, "DENEME KIRTASIYE");
  const o = tutarOzeti({ toplam: 1000, hesaplanan: 3, eksik: 0 }, 100, sepetEkToplami(ekler));
  assert.deepEqual(o, { brut: 1370.75, hesaplanan: 5, eksik: 0, indirim: 100, net: 1270.75, ek: 370.75 });
  assert.deepEqual(tutarlariTopla([o, tutarOzeti({ toplam: 50, hesaplanan: 1, eksik: 0 }, 0)]), { brut: 1420.75, hesaplanan: 6, eksik: 0, indirim: 100, net: 1320.75, ek: 370.75 });
});

test("teklif karşılaştırma: kuruş hassasiyetinde tutuyor / fark", () => {
  assert.deepEqual(teklifKarsilastir(1270.75, 1270.75), { teklif: 1270.75, fark: 0, tutuyor: true });
  assert.deepEqual(teklifKarsilastir(1270.75, "1258.75"), { teklif: 1258.75, fark: 12, tutuyor: false });
  assert.equal(teklifKarsilastir(1270.75, null), null);
  assert.equal(teklifKarsilastir(1270.75, 0), null);
  assert.match(teklifYazi(teklifKarsilastir(100, 100)!), /^Teklifle tutuyor \(100,00 TL\)$/);
  assert.match(teklifYazi(teklifKarsilastir(100, 112.5)!), /fark −12,50 TL \(hesap teklifin altında\)/);
});

test("tedarikçi PDF satırı: önceden onaylı açıklaması ve tutar", () => {
  const [s] = sepetEkTedarikciSatirlari(sepetEkSatirlari([ek("a", "2001", 1)], fiyatlar, "DENEME KIRTASIYE"));
  assert.equal(s.kod, "2001");
  assert.equal(s.tutar, 250.5);
  assert.equal(s.birimFiyat, 250.5);
  assert.match(s.aciklama, /^Önceden onaylı · SA-2026-0901/);
});

// ---- Onay maili ----
const K = (id: string, urun: string, miktar: number, birim: SaKalem["birim"]): SaKalem => ({
  id, kategori: "kirtasiye", urun, miktar, birim, aciliyet: "normal", aciklama: null, talep_eden: "Ayşe Deneme", karar: "bekliyor", red_nedeni: null, olusturma: "2026-12-01T08:00:00Z", tedarikci: "DENEME KIRTASIYE",
});
const L = (id: string, kalemler: SaKalem[]): SaListe => ({
  id, liste_no: `SA-2026-${id}`, durum: "bekliyor", departman: "UNEX GIDA- MUHASEBE", sirket: null, gonderen_ad: "Ayşe Deneme", gonderim_zamani: "2026-12-01T08:00:00Z",
  karar_veren_email: null, karar_zamani: null, karar_notu: null, gonderim_maili: null, sonuc_maili: null, kalemler,
});
const toplu = (sepet: SaToplu["sepet"], not: string | null = null): SaToplu => ({
  id: "00000000-0000-0000-0000-000000000002", toplu_no: "TSA-2026-0098", olusturma: "2026-12-01T09:00:00Z", olusturan_email: null,
  indirimler: { "DENEME KIRTASIYE": 100 }, fiyatlar, sepet, sunum_notu: not,
  listeler: [L("0903", [K("k1", "A4 fotokopi kağıdı", 2, "koli")])],
});

test("onay maili: önceden onaylı tablo, sepet toplamı, teklif tutuyor, not", () => {
  // Liste 2 x 500 = 1.000; ekler 250,50 + 120,25 = 370,75; sepet 1.370,75 − 100 = 1.270,75
  const { html } = topluOnayMaili(toplu({ "DENEME KIRTASIYE": { teklif: 1270.75, ekler: [ek("a", "2001", 1), ek("b", "2002", 1)] } }, "Piller ayrı sipariş edilecek."));
  assert.match(html, /Sepette · önceden onaylı \(2\)/);
  assert.match(html, /karar gerekmez, sipariş tutarına dahil/);
  assert.match(html, /önceden onayladığınız 2 kalem/);
  assert.match(html, /Onaylı<\/span> · SA-2026-0901 · Deneme · onaylanan: 2 top/);
  assert.match(html, /Bu liste \(karar bekleyen\)<\/td><td[^>]*>1\.000,00 TL/);
  assert.match(html, /Önceden onaylı \(sepette\)<\/td><td[^>]*>\+ 370,75 TL/);
  assert.match(html, /Sepet toplamı \(KDV dahil\)/);
  assert.match(html, /1\.370,75 TL/);
  assert.match(html, /1\.270,75 TL ✓ tutuyor/);
  assert.match(html, /Tedarikçi teklifiyle tutuyor/);
  assert.match(html, /<b style="color:#5B6275;">Not:<\/b> Piller ayrı sipariş edilecek\./);
});

test("onay maili: teklif farkı kırmızı ve özet uyarısı; sepet yoksa eski görünüm", () => {
  const farkli = topluOnayMaili(toplu({ "DENEME KIRTASIYE": { teklif: 1200, ekler: [] } })).html;
  assert.match(farkli, /1\.200,00 TL · fark −300,00 TL/);
  assert.match(farkli, /Tedarikçi teklifiyle FARK var/);
  const sade = topluOnayMaili(toplu({})).html;
  assert.doesNotMatch(sade, /önceden onaylı/i);
  assert.doesNotMatch(sade, /Tedarikçi teklifi/);
  assert.doesNotMatch(sade, /Not:/);
  assert.match(sade, /Genel toplam \(KDV dahil\)/);
});

test("onay maili: not HTML kaçışlı", () => {
  const { html } = topluOnayMaili(toplu({}, "<script>x</script>"));
  assert.doesNotMatch(html, /<script>x/);
  assert.match(html, /&lt;script&gt;/);
});
