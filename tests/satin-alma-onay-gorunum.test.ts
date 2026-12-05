// Satin alma onay ekrani - sade gorunum (05.12.2026): saf yardimcilar. Kurgusal veri.
// Calistirma: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { departmanlarYazi, ozetSatirlari, satirTutari } from "../lib/satin-alma/onay-gorunum";
import { tedarikciUrunHaritasi, tutarOzeti, type TedarikciUrunu } from "../supabase/functions/_shared/satin-alma";

const urun = (ad: string, fiyat: number | null, birim = "paket", ici: number | null = null, tedarikci = "Örnek Kırtasiye"): TedarikciUrunu => ({
  ad_norm: ad, tedarikci, tedarikci_kodu: "K-1", tedarikci_urun_adi: null, tedarikci_url: null,
  tedarikci_birim: birim, tedarikci_paket_ici: ici, tedarikci_fiyat: fiyat, tedarikci_fiyat_tarihi: null,
});

test("satirTutari: fiyatli, paket donusumlu, fiyatsiz ve kodsuz kalem", () => {
  const kodlar = tedarikciUrunHaritasi([urun("silgi", 12.5), urun("dosya", 100, "paket", 50), urun("bant", null)]);
  assert.equal(satirTutari(kodlar, "Silgi", null, 3, "paket"), 37.5);
  assert.equal(satirTutari(kodlar, "dosya", null, 60, "adet"), 200); // 60 adet -> 2 paket
  assert.equal(satirTutari(kodlar, "bant", null, 1, "paket"), null); // fiyat girilmemis
  assert.equal(satirTutari(kodlar, "makas", null, 1, "adet"), null); // kodlu urun yok
  assert.equal(satirTutari(kodlar, "silgi", "Baska Tedarikci", 1, "paket"), null); // tedarikci uyusmuyor
});

test("departmanlarYazi: kisa ad, tekrar yok, sira korunur", () => {
  assert.equal(departmanlarYazi(["UNEX GIDA - MUHASEBE", "UNEX LİDAŞ - İNSAN KAYNAKLARI", "UNEX GIDA - MUHASEBE"]).split(", ").length, 2);
  assert.equal(departmanlarYazi(["Lojistik", "Lojistik"]), "Lojistik");
  assert.equal(departmanlarYazi([null, ""]), "-");
});

test("ozetSatirlari: fiyat yoksa blok yok", () => {
  assert.deepEqual(ozetSatirlari(tutarOzeti({ toplam: 0, hesaplanan: 0, eksik: 3 }, 0)), []);
});

test("ozetSatirlari: yalniz liste -> tek 'Tahmini toplam'", () => {
  const s = ozetSatirlari(tutarOzeti({ toplam: 250, hesaplanan: 2, eksik: 1 }, 0));
  assert.deepEqual(s, [{ etiket: "Tahmini toplam", tutar: 250, tur: "toplam" }]);
});

test("ozetSatirlari: onceden onayli + indirim -> odenecek (kurgusal 1000 + 200 - 100)", () => {
  const s = ozetSatirlari(tutarOzeti({ toplam: 1000, hesaplanan: 4, eksik: 0 }, 100, { toplam: 200, hesaplanan: 2, eksik: 0 }));
  assert.deepEqual(s.map((x) => [x.tur, x.tutar]), [["ara", 1000], ["ek", 200], ["indirim", 100], ["toplam", 1100]]);
  assert.equal(s[s.length - 1].etiket, "Ödenecek");
});

test("ozetSatirlari: indirimsiz onceden onayli -> 'Toplam'", () => {
  const s = ozetSatirlari(tutarOzeti({ toplam: 300, hesaplanan: 1, eksik: 0 }, 0, { toplam: 50, hesaplanan: 1, eksik: 0 }));
  assert.equal(s[s.length - 1].etiket, "Toplam");
  assert.equal(s[s.length - 1].tutar, 350);
});
