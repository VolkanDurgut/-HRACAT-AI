// Is Emirleri yeni gorunum (Faz 2 pilotu, 05.12.2026): saf hesaplar + acik tema kurali. KURGUSAL veri.
// Calistirma: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  aramayaUyar, durumAdimlari, durumRozeti, emirHesabi, farkVar, kapanisCikisUyarisi, sekmeSayilari, sekmeyeUyar,
} from "../lib/ic-piyasa/is-emri-gorunum";
import { acikTemaIzinli, yeniGorunumMu } from "../lib/tema/acik-tema-kural";
import type { KantarBekleyenIs } from "../lib/kantar-canli";

type E = Parameters<typeof emirHesabi>[0] & { is_emri_no: string; urun: string; ic_musteriler: { unvan: string; kisa_ad: string | null } | null; siparis_formu_yolu: string | null };
const emir = (o: Partial<E> = {}): E => ({
  id: "e1", durum: "acik", hedef_tur: "kg", hedef_kg: 50000, hedef_arac: null, devir_kg: 0, birim_fiyat: 10,
  is_emri_no: "IE-0001", urun: "Buğday", ic_musteriler: { unvan: "Örnek Un A.Ş.", kisa_ad: "Örnek Un" }, siparis_formu_yolu: null, ...o,
});
const sevk = (kg: number, cikis: "bekliyor" | "planlandi" | "cikti" | "bugun_degil" = "bekliyor", uyarilar: string[] = []) =>
  ({ net_kg: kg, cikis_durumu: cikis, uyarilar, plaka: "06 ABC 123", irsaliye_no: "IRS2026000000001" });

test("emirHesabi: yuklenen, kapatmaya hazir (%98), fazla, tutar, cikis sayilari", () => {
  const h = emirHesabi(emir(), [sevk(25000, "cikti"), sevk(24100)]);
  assert.equal(h.kg, 49100);
  assert.equal(h.tamamIrs, true); // 49.100 >= 49.000
  assert.equal(h.fazlaKg, -900);
  assert.equal(h.tutar, 491000);
  assert.equal(h.cikan, 1);
  assert.equal(h.bekleyenCikis, 1);
  assert.equal(emirHesabi(emir(), [sevk(40000)]).tamamIrs, false);
});

test("emirHesabi: kantar tartimi yalniz acik is emrinde ilerlemeye eklenir", () => {
  const b: KantarBekleyenIs = { id: "ie-1", kg: 10000, arac: 1, son_cikis: null, plakalar: ["06 XYZ 45"] };
  assert.equal(emirHesabi(emir(), [sevk(40000)], b).kd.kg, 50000);
  assert.equal(emirHesabi(emir(), [sevk(40000)], b).tamamIrs, false); // kapatma onerisi yalniz irsaliyeyle
  assert.equal(emirHesabi(emir({ durum: "tamamlandi" }), [sevk(40000)], b).kd.kg, 40000);
});

test("farkVar ve sekmeler: +-%1 disi kapanan Eksik / Fazla sekmesinde", () => {
  const tam = emir({ id: "a", durum: "tamamlandi" });
  const eksik = emir({ id: "b", durum: "tamamlandi" });
  const acik = emir({ id: "c" });
  const hazir = emir({ id: "d" });
  const m = new Map([["a", [sevk(50300)]], ["b", [sevk(45000)]], ["c", [sevk(1000)]], ["d", [sevk(49500)]]]);
  assert.equal(farkVar(tam, m.get("a")!), false);
  assert.equal(farkVar(eksik, m.get("b")!), true);
  assert.deepEqual(sekmeSayilari([tam, eksik, acik, hazir], m), { acik: 2, hazir: 1, fark: 1, tamamlandi: 2, iptal: 0, tumu: 4 });
  assert.equal(sekmeyeUyar("hazir", hazir, m.get("d")!), true);
  assert.equal(sekmeyeUyar("hazir", acik, m.get("c")!), false);
});

test("durumRozeti", () => {
  const ss = [sevk(45000)];
  const kapali = emir({ durum: "tamamlandi" });
  assert.deepEqual(durumRozeti(kapali, emirHesabi(kapali, ss), farkVar(kapali, ss), ss), { etiket: "Eksik kapandı", ton: "uyari" });
  const fazla = [sevk(53000)];
  assert.equal(durumRozeti(kapali, emirHesabi(kapali, fazla), farkVar(kapali, fazla), fazla).etiket, "Fazla kapandı");
  assert.equal(durumRozeti(emir(), emirHesabi(emir(), [sevk(49500)]), false, []).etiket, "Kapatmaya hazır");
  assert.equal(durumRozeti(emir(), emirHesabi(emir(), []), false, []).etiket, "Açık");
  assert.equal(durumRozeti(emir({ durum: "iptal" }), emirHesabi(emir(), []), false, []).etiket, "İptal");
});

test("kapanisCikisUyarisi: kapanmis is emrinde cikisi islenmemis arac (05.12.2026 onayi)", () => {
  assert.equal(kapanisCikisUyarisi({ durum: "acik" }, [sevk(1)]), null);
  assert.equal(kapanisCikisUyarisi({ durum: "tamamlandi" }, [sevk(1, "cikti")]), null);
  const u = kapanisCikisUyarisi({ durum: "tamamlandi" }, [sevk(1, "cikti"), sevk(1), sevk(1, "planlandi")]);
  assert.equal(u?.sayi, 2);
  assert.match(u!.metin, /kapandı ama 2 araç/);
  assert.match(kapanisCikisUyarisi({ durum: "iptal" }, [sevk(1)])!.metin, /iptal edildi/);
});

test("durumAdimlari", () => {
  const e = emir({ siparis_formu_yolu: "x.pdf" });
  const ss = [sevk(25000, "cikti"), sevk(24100)];
  const a = durumAdimlari(e, emirHesabi(e, ss), ss.length, "bekliyor");
  assert.deepEqual(a.map((x) => x.etiket), ["Sipariş formu", "Bildirim bekliyor", "Yükleme %98", "Yola çıktı 1/2", "Tamamlandı"]);
  assert.equal(a[0].tamam, true);
  assert.equal(a[1].uyari, true);
});

test("aramayaUyar: no, urun, musteri, plaka, irsaliye; Turkce buyuk/kucuk harf", () => {
  const e = emir();
  const ss = [sevk(1)];
  for (const q of ["ie-0001", "BUĞDAY", "örnek un", "06 abc", "irs2026000000001", ""]) assert.equal(aramayaUyar(e, ss, q), true, q);
  assert.equal(aramayaUyar(e, ss, "IE-0001"), true);
  assert.equal(aramayaUyar(e, ss, "mısır"), false);
});

test("acik tema kurali: yalniz execution@ ve lojistik@, klasik tercihi geri dondurur", () => {
  assert.equal(acikTemaIzinli("execution@unex.com.tr"), true);
  assert.equal(acikTemaIzinli("  Lojistik@Unex.com.tr "), true);
  assert.equal(acikTemaIzinli("bbt@unex.com.tr"), false);
  assert.equal(acikTemaIzinli(null), false);
  assert.equal(yeniGorunumMu(true, null), true);
  assert.equal(yeniGorunumMu(true, "klasik"), false);
  assert.equal(yeniGorunumMu(false, "yeni"), false);
});
