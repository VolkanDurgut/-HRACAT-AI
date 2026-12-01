/**
 * Satin alma 01.12.2026: toplu listede tedarikci indirimi, genel toplam / indirim / indirimli toplam,
 * fiyatli onay maili. Veriler KURGUSALDIR (kod/fiyatlar/kisiler ornek).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  birimFiyatYazi, indirimBul, indirimleriTopla, indirimMetniOku, tahminiToplam, tedarikciUrunHaritasi, tutarlariTopla, tutarOzeti,
  topluOnayMaili, type SaKalem, type SaListe, type SaToplu, type TedarikciUrunu,
} from "@/supabase/functions/_shared/satin-alma";

test("indirim metni: Türkçe yazım, boş = 0, geçersiz = null", () => {
  assert.equal(indirimMetniOku("500"), 500);
  assert.equal(indirimMetniOku(" 500 TL "), 500);
  assert.equal(indirimMetniOku("500,5"), 500.5);
  assert.equal(indirimMetniOku("1.250"), 1250);
  assert.equal(indirimMetniOku("1.250,75"), 1250.75);
  assert.equal(indirimMetniOku("1250.75"), 1250.75);
  assert.equal(indirimMetniOku(""), 0);
  assert.equal(indirimMetniOku(null), 0);
  assert.equal(indirimMetniOku("-5"), null);
  assert.equal(indirimMetniOku("abc"), null);
  assert.equal(indirimMetniOku("1,2,3"), null);
  assert.equal(indirimMetniOku("12,345"), null);
  assert.equal(indirimMetniOku("2000000"), null);
});

test("indirimleri topla: 0 olan atılır, geçersiz ad bildirilir", () => {
  assert.deepEqual(indirimleriTopla({ "DENEME KIRTASIYE": "500", "BASKA": "", "UCUNCU": "0" }), { indirimler: { "DENEME KIRTASIYE": 500 }, hatali: [] });
  assert.deepEqual(indirimleriTopla({ "DENEME KIRTASIYE": "beş yüz" }), { indirimler: {}, hatali: ["DENEME KIRTASIYE"] });
});

test("indirim bul: büyük/küçük harf ve Türkçe harf farkı önemsiz; yoksa 0", () => {
  const ind = { "Deneme Kırtasiye": 500 };
  assert.equal(indirimBul(ind, "DENEME KIRTASIYE"), 500);
  assert.equal(indirimBul(ind, "deneme  kırtasiye"), 500);
  assert.equal(indirimBul(ind, "BASKA"), 0);
  assert.equal(indirimBul(ind, null), 0);
  assert.equal(indirimBul(null, "DENEME KIRTASIYE"), 0);
});

test("tutar özeti: genel toplam - indirim = indirimli; indirim toplamı aşarsa 0; toplam", () => {
  const a = tutarOzeti({ toplam: 4617.6, hesaplanan: 8, eksik: 2 }, 500);
  assert.deepEqual(a, { brut: 4617.6, hesaplanan: 8, eksik: 2, indirim: 500, net: 4117.6, ek: 0 });
  assert.equal(tutarOzeti({ toplam: 100, hesaplanan: 1, eksik: 0 }, 250).net, 0);
  assert.equal(tutarOzeti({ toplam: 100, hesaplanan: 1, eksik: 0 }, 0).indirim, 0);
  const b = tutarOzeti({ toplam: 200.1, hesaplanan: 1, eksik: 0 }, 0);
  assert.deepEqual(tutarlariTopla([a, b]), { brut: 4817.7, hesaplanan: 9, eksik: 2, indirim: 500, net: 4317.7, ek: 0 });
});

// ---- Onay maili ----
const U = (ad_norm: string, kod: string, birim: string, ici: number | null, fiyat: number): TedarikciUrunu => ({
  ad_norm, tedarikci: "DENEME KIRTASIYE", tedarikci_kodu: kod, tedarikci_urun_adi: `Ürün ${kod}`, tedarikci_url: null,
  tedarikci_birim: birim, tedarikci_paket_ici: ici === null ? null : String(ici), tedarikci_fiyat: String(fiyat), tedarikci_fiyat_tarihi: "2026-12-01",
});
const fiyatlar = [U("a4 fotokopi kagidi", "1002", "koli", null, 500), U("ince pil", "1004", "paket", 10, 300)];
const K = (id: string, urun: string, miktar: number, birim: SaKalem["birim"], tedarikci: string | null = "DENEME KIRTASIYE"): SaKalem => ({
  id, kategori: "kirtasiye", urun, miktar, birim, aciliyet: "normal", aciklama: null, talep_eden: "Ayşe Deneme", karar: "bekliyor", red_nedeni: null, olusturma: "2026-12-01T08:00:00Z", tedarikci,
});
const L = (id: string, departman: string, kalemler: SaKalem[]): SaListe => ({
  id, liste_no: `SA-2026-${id}`, durum: "bekliyor", departman, sirket: null, gonderen_ad: "Ayşe Deneme", gonderim_zamani: "2026-12-01T08:00:00Z",
  karar_veren_email: null, karar_zamani: null, karar_notu: null, gonderim_maili: null, sonuc_maili: null, kalemler,
});
const toplu = (indirimler: Record<string, number>): SaToplu => ({
  id: "00000000-0000-0000-0000-000000000001", toplu_no: "TSA-2026-0099", olusturma: "2026-12-01T09:00:00Z", olusturan_email: null, indirimler, fiyatlar,
  listeler: [
    L("0901", "UNEX GIDA- MUHASEBE", [K("k1", "A4 fotokopi kağıdı", 3, "koli"), K("k2", "07 uç", 3, "adet")]),
    L("0902", "UNEXLİDAS- İDARİ BİNA", [K("k3", "A4 fotokopi kağıdı", 1, "koli"), K("k4", "İnce pil", 2, "adet")]),
  ],
});

test("onay maili: kalem tutarı, genel toplam, indirim ve indirimli toplam yazar", () => {
  const { html } = topluOnayMaili(toplu({ "DENEME KIRTASIYE": 500 }));
  // A4: 4 koli x 500 = 2.000; ince pil 2 adet -> 1 paket = 300; 07 uç fiyatsız
  assert.match(html, /Tahmini tutar/);
  assert.match(html, /2\.000,00 TL/);
  assert.match(html, /300,00 TL/);
  assert.match(html, /2 adet → 1 paket \(10'li\)/);
  assert.match(html, /<th class="r">Birim fiyat<\/th>/);
  assert.match(html, /500,00 TL \/ koli/);
  assert.match(html, /300,00 TL \/ paket/);
  assert.match(html, /Genel toplam \(KDV dahil\)/);
  assert.match(html, /2\.300,00 TL/);
  assert.match(html, /− 500,00 TL/);
  assert.match(html, /İndirimli toplam/);
  assert.match(html, /1\.800,00 TL/);
  assert.match(html, /1 satırın fiyatı yok; toplama dahil değil\./);
  assert.match(html, /2\.300,00 TL − 500,00 TL indirim = 1\.800,00 TL/);
});

test("onay maili: indirim yoksa indirim satırı yok; fiyat listesi yoksa tutar sütunu yok", () => {
  const indirimsiz = topluOnayMaili(toplu({})).html;
  assert.match(indirimsiz, /Genel toplam \(KDV dahil\)/);
  assert.doesNotMatch(indirimsiz, /İndirimli toplam/);
  const fiyatsiz = topluOnayMaili({ ...toplu({ "DENEME KIRTASIYE": 500 }), fiyatlar: [] }).html;
  assert.doesNotMatch(fiyatsiz, /Tahmini tutar/);
  assert.doesNotMatch(fiyatsiz, /Birim fiyat/);
  assert.doesNotMatch(fiyatsiz, /Genel toplam/);
});

test("tahmini toplam (ortak hesap) uygulama ekranıyla aynı", () => {
  const h = tedarikciUrunHaritasi(fiyatlar);
  assert.deepEqual(tahminiToplam([{ urun: "A4 fotokopi kağıdı", miktar: 4, birim: "koli" }, { urun: "İnce pil", miktar: 2, birim: "adet" }, { urun: "07 uç", miktar: 5, birim: "adet" }], h), { toplam: 2300, hesaplanan: 2, eksik: 1 });
});

test("birim fiyat yazısı: tedarikçinin satış birimiyle; fiyat yoksa null", () => {
  assert.equal(birimFiyatYazi(fiyatlar[0]), "500,00 TL / koli");
  assert.equal(birimFiyatYazi({ ...fiyatlar[1], tedarikci_fiyat: null }), null);
  assert.equal(birimFiyatYazi({ ...fiyatlar[1], tedarikci_birim: null }), "300,00 TL / adet");
});
