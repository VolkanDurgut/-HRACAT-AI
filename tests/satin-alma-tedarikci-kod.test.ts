/**
 * Satin alma 29.11.2026: tedarikci urun kodu, siparis birimi donusumu, tahmini tutar.
 * Veriler KURGUSALDIR (kod/fiyatlar ornek).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { tahminiToplam, tedarikciSiparisHesabi, tedarikciUrunHaritasi, tedarikciUrunuBul, tlYaz, type TedarikciUrunu } from "@/lib/satin-alma/tedarikci-kod";
import { tedarikciListeleri } from "@/lib/satin-alma/tedarikci-liste";
import type { SaKalem } from "@/supabase/functions/_shared/satin-alma";

const U = (ad_norm: string, kod: string, birim: string, ici: number | null, fiyat: number | null, tedarikci: string | null = "DENEME KIRTASIYE"): TedarikciUrunu => ({
  ad_norm, tedarikci, tedarikci_kodu: kod, tedarikci_urun_adi: `Ürün ${kod}`, tedarikci_url: null,
  tedarikci_birim: birim, tedarikci_paket_ici: ici === null ? null : String(ici), tedarikci_fiyat: fiyat === null ? null : String(fiyat), tedarikci_fiyat_tarihi: "2026-11-29",
});
const harita = tedarikciUrunHaritasi([
  U("kapakli dosya pembe", "1001", "paket", 50, 600),
  U("a4 fotokopi kagidi", "1002", "koli", null, 500),
  U("cop kutusu", "1003", "adet", null, 200),
  U("ince pil", "1004", "paket", 10, 300),
]);

test("eşleşme: ad (Türkçe katlama) + tedarikçi; başka tedarikçi yazılmışsa eşleşmez", () => {
  assert.equal(tedarikciUrunuBul(harita, "Kapaklı Dosya (PEMBE)", "deneme kirtasiye")?.tedarikci_kodu, "1001");
  assert.equal(tedarikciUrunuBul(harita, "Kapaklı Dosya (PEMBE)", null)?.tedarikci_kodu, "1001");
  assert.equal(tedarikciUrunuBul(harita, "Kapaklı Dosya (PEMBE)", "BASKA MARKET"), null);
  assert.equal(tedarikciUrunuBul(harita, "Zımba teli"), null);
});

test("sipariş hesabı: aynı birim, adet→paket yukarı yuvarlama, farklı birimde uyarı", () => {
  assert.deepEqual(tedarikciSiparisHesabi(4, "koli", harita.get("a4 fotokopi kagidi")!), { miktar: 4, birim: "koli", tutar: 2000, donusum: null, uyari: null });
  const d = tedarikciSiparisHesabi(50, "adet", harita.get("kapakli dosya pembe")!);
  assert.equal(d.miktar, 1); assert.equal(d.birim, "paket"); assert.equal(d.tutar, 600);
  assert.equal(d.donusum, "50 adet → 1 paket (50'li)");
  assert.equal(tedarikciSiparisHesabi(51, "adet", harita.get("kapakli dosya pembe")!).miktar, 2);
  assert.equal(tedarikciSiparisHesabi(2, "adet", harita.get("ince pil")!).tutar, 300);
  const u = tedarikciSiparisHesabi(1, "paket", harita.get("cop kutusu")!);
  assert.equal(u.tutar, null);
  assert.match(u.uyari || "", /Birim farklı: talep paket, DENEME KIRTASIYE adet satıyor/);
});

test("tahmini toplam: hesaplanamayan satırlar ayrı sayılır", () => {
  const t = tahminiToplam([
    { urun: "A4 fotokopi kağıdı", miktar: 4, birim: "koli" },
    { urun: "kapaklı dosya (PEMBE)", miktar: 50, birim: "adet" },
    { urun: "ÇÖP KUTUSU", miktar: 1, birim: "paket" },
    { urun: "Tükenmez kalem", miktar: 4, birim: "adet" },
  ], harita);
  assert.deepEqual(t, { toplam: 2600, hesaplanan: 2, eksik: 2 });
  assert.equal(tlYaz(2600), "2.600,00 TL");
});

test("tedarikçi listesi: kod, tedarikçi ürün adı ve tedarikçi birimine çevrilmiş miktar", () => {
  const k = (id: string, urun: string, miktar: number, birim: SaKalem["birim"]): SaKalem => ({
    id, kategori: "kirtasiye", urun, miktar, birim, aciliyet: "normal", aciklama: null, talep_eden: "x",
    karar: "bekliyor", red_nedeni: null, olusturma: "", tedarikci: "DENEME KIRTASIYE",
  });
  const l = tedarikciListeleri([k("a", "kapaklı dosya (PEMBE)", 50, "adet"), k("b", "Tükenmez kalem", 4, "adet")], "onizleme", harita)[0];
  assert.deepEqual(l.satirlar[0], { urun: "kapaklı dosya (PEMBE)", aciklama: "Talep: 50 adet", miktar: 1, birim: "paket", kod: "1001", tedarikciUrunAdi: "Ürün 1001", birimFiyat: 600, tutar: 600 });
  assert.equal(l.satirlar[1].kod, undefined);
  assert.equal(l.satirlar[1].miktar, 4);
});
