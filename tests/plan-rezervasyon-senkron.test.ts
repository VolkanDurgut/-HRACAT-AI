/**
 * Yukleme plani -> rezervasyon karti + navlun girisi (08.12.2026): onizleme okuma, gonderilecek satirlar, mesaj, navlun denetimi.
 * Kural veritabaninda (plan_rez_hedefi_ic); burada yalniz istemci tarafi. Veriler kurgusaldir.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  LOKAL_VARSAYILAN, acenteOncelikli, aktarSonucuNormalize, aktarimMesaji, gonderilecekSatirlar, navlunBekleyenNormalize, navlunGirdiHatasi,
  rezDegerGoster, rezIslemleri, rezOnizlemeNormalize,
} from "@/lib/siparis/plan-rezervasyon-senkron";
import type { PlanExcelSatiri, PlanOnizleme } from "@/lib/siparis/plan-excel";

const satir = (booking_no: string): PlanExcelSatiri => ({
  booking_no, yil: 2026, hafta: 50, hafta_baslik: null, sira: 1, satir: 1, musteri: "ORNEK ALICI", cinsi: null, konteyner: 2,
  varis_limani: "ORNEK LIMAN", cuval_markasi: null, ambalaj: null, acente: "ACENTE A", liman: "LIMAN X", ekipman: "DEPO 1",
  bos_ekipman_tarihi: null, ardiyesiz_giris: null, talimat_cutoff: null, beyan_cutoff: null, etd: "2026-12-20", gemi: null, sefer: null, kalemler: [],
});

test("rezOnizlemeNormalize: tur, alanlar, booking'siz satir atilir", () => {
  const l = rezOnizlemeNormalize([
    { booking_no: "BK1", tur: "guncelle", dosya_no: "IHR-1", alanlar: [{ alan: "Boş ekipman alım yeri", kolon: "ekipman_alim_yeri", eski: "DEPO 2", yeni: "DEPO 1" }] },
    { booking_no: "BK2", tur: "olustur", konteyner: 3, alanlar: [] },
    { booking_no: "BK3", tur: "yok", neden: "Dosya yok" },
    { tur: "olustur" },
  ]);
  assert.equal(l.length, 3);
  assert.equal(l[0].alanlar[0].eski, "DEPO 2");
  assert.equal(l[1].konteyner, 3);
  assert.equal(l[2].tur, "yok");
  assert.deepEqual(rezIslemleri(l).map((r) => r.booking_no), ["BK1", "BK2"]);
  assert.deepEqual(rezOnizlemeNormalize(null), []);
});

test("rezDegerGoster: tarih, cut-off saati, tutar, bos", () => {
  assert.equal(rezDegerGoster("ekipman_alim_tarihi", "2026-12-05"), "05.12.2026");
  assert.equal(rezDegerGoster("talimat_cutoff", "2026-12-08 10:00"), "08.12.2026 10:00");
  assert.equal(rezDegerGoster("talimat_cutoff", "2026-12-08 00:00"), "08.12.2026");
  assert.equal(rezDegerGoster("dosya_navlun", "1450"), "1.450");
  assert.equal(rezDegerGoster("acente_ismi", null), "—");
  assert.equal(rezDegerGoster("acente_ismi", "ACENTE A"), "ACENTE A");
});

test("gonderilecekSatirlar: plan degisikligi + kart islemi; kaldirilan kart gonderilmez", () => {
  const excel = [satir("BK1"), satir("BK2"), satir("BK 3"), satir("BK4")];
  const plan = { yeni: [], degisen: [], ayni: 3, gonderilecek: [excel[0]], sistemdeDosyadaYok: 0 } as PlanOnizleme;
  const rez = rezOnizlemeNormalize([
    { booking_no: "BK2", tur: "olustur", alanlar: [] },
    { booking_no: "BK3", tur: "guncelle", alanlar: [] },
    { booking_no: "BK4", tur: "yok", neden: "x" },
  ]);
  assert.deepEqual(gonderilecekSatirlar(excel, plan, rez, new Set()).map((s) => s.booking_no), ["BK1", "BK2", "BK 3"]);
  assert.deepEqual(gonderilecekSatirlar(excel, plan, rez, new Set(["BK3"])).map((s) => s.booking_no), ["BK1", "BK2"]);
});

test("aktarSonucuNormalize + aktarimMesaji", () => {
  const r = aktarSonucuNormalize({ eklenen: 1, guncellenen: 2, ayni: 3, rez_eklenen: 1, rez_guncellenen: 2, rez_dosyalar: ["d1"],
    rez: [{ booking_no: "BK2", tur: "olustur", dosya_no: "IHR-2" }, { booking_no: "BK3", tur: "guncelle", dosya_no: "IHR-3" }] });
  assert.deepEqual(r.rez_dosyalar, ["d1"]);
  const m = aktarimMesaji(r);
  assert.match(m, /1 yeni, 2 güncellendi, 3 aynı/);
  assert.match(m, /1 kart açıldı \[BK2 \(IHR-2\)\], 2 kart güncellendi/);
  assert.doesNotMatch(aktarimMesaji(aktarSonucuNormalize({ eklenen: 0, guncellenen: 0, ayni: 5 })), /Rezervasyon/);
});

test("navlun: lokal varsayilani 400, girdi denetimi, liste okuma", () => {
  assert.equal(LOKAL_VARSAYILAN, 400);
  assert.equal(navlunGirdiHatasi(null, 400), "Navlun tutarını girin.");
  assert.equal(navlunGirdiHatasi(0, 400), "Navlun tutarını girin.");
  assert.equal(navlunGirdiHatasi(1450, null), "Lokal masrafı girin (0 olabilir).");
  assert.equal(navlunGirdiHatasi(1450, 0), null);
  assert.equal(navlunGirdiHatasi(150000, 400), "Navlun tutarı çok yüksek.");
  const l = navlunBekleyenNormalize([{ plan_id: "p1", booking_no: "BK1", konteyner: "6", para: null, lokal: null }, { booking_no: "x" }]);
  assert.equal(l.length, 1);
  assert.equal(l[0].konteyner, 6);
  assert.equal(l[0].para, "USD");
  assert.equal(l[0].lokal, null);
});

test("acenteOncelikli: ayni acentenin teklifi once", () => {
  const t = (acente: string, tutar: number) => ({ acente, tutar, para: "USD", ekipman: null, freeTime: null, transit: null, tarih: "2026-12-01" });
  const l = [t("ACENTE B", 1200), t("ACENTE A", 1500), t("ACENTE C", 1600)];
  assert.deepEqual(acenteOncelikli(l, "DRAFT/ACENTE A").map((x) => x.acente), ["ACENTE A", "ACENTE B", "ACENTE C"]);
  assert.deepEqual(acenteOncelikli(l, null).map((x) => x.acente), ["ACENTE B", "ACENTE A", "ACENTE C"]);
});
