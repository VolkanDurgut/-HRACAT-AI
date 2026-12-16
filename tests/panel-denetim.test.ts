/**
 * Ana Panel denetimi (16.12.2026): grup rozetleri = sekme sayilari, cut-off karti is sayar, eksik bilgi kurallari,
 * yukleniyor durumu ve sik gorunum. Veriler KURGUSALDIR.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { isListesiKur, listeGruplari, listeSayilari, type ListeDosyasi } from "@/lib/panel/is-listesi";
import { cutoffIsSayisi, dbaBekleyenKonteynerler } from "@/lib/panel-gorunum";
import { eksikBilgiler, type EksikBilgiDosyasi } from "@/lib/panel/eksik-bilgi";

const gun = (n: number) => { const d = new Date(); d.setDate(d.getDate() + n); d.setHours(12, 0, 0, 0); return d.toISOString(); };

const dosya = (id: string, ek: Partial<ListeDosyasi> = {}): ListeDosyasi => ({
  id, dosya_no: `IHR-DEMO-${id}`, proforma_no: `DEMO${id.toUpperCase()}`, alici_firma: `MUSTERI ${id}`, olusturma_tarihi: gun(-5),
  konsimento_dosya_url: null, draft_bl_dosya_url: null, beyanname_dosya_url: null, rezervasyonlar: [], ...ek,
});
const rez = (talimat: string | null, beyan: string | null, ek: Record<string, unknown> = {}) =>
  ({ booking_no: "DEMOBK1234", talimat_cutoff: talimat, beyanname_cutoff: beyan, gemi_kalkis_tarihi: gun(10).slice(0, 10), konteyner_adedi: 4, ...ek });

test("grup rozetleri sekmelerle ayni sayi: Cut-off yaklasan = kirmizi + cut-off'u yakin sari", () => {
  const liste = isListesiKur([
    dosya("kirmizi", { rezervasyonlar: [rez(gun(1), gun(2))] }),
    // yuklemesi suren (1/4 dolu) ve cut-off'u yakin -> sari ama Cut-off sekmesinde de
    dosya("sari", { rezervasyonlar: [rez(gun(1), gun(2))], konteynerler: [{ dba_dosya_url: "x" }, { dba_dosya_url: null }] }),
    dosya("yesil", { rezervasyonlar: [rez(gun(9), gun(10))] }),
    dosya("rezervasyonsuz"),
  ], null, null);
  const sekme = listeSayilari(liste);
  const [sevkiyat] = listeGruplari(liste);
  assert.equal(sevkiyat.grup, "sevkiyat");
  assert.equal(sevkiyat.sekmeSayilari.cutoff, sekme.cutoff);
  assert.equal(sevkiyat.sekmeSayilari.cutoff, 2);
  assert.equal(sevkiyat.sekmeSayilari.basladi, sekme.basladi);
  assert.equal(sevkiyat.ogeler.length, sekme.acik, "baslik 'N is' = Acik sevkiyat sekmesi");
  assert.equal(sevkiyat.dagilim.cutoff, 1, "dagilim (renk) degismedi");
});

test("cut-off karti is sayar: ayni isin talimat + beyanname uyarisi tek is", () => {
  assert.equal(cutoffIsSayisi([{ is: "dosya:a" }, { is: "dosya:a" }, { is: "dosya:b" }, { is: "is:R1" }, { is: "is:R1" }]), 3);
  assert.equal(cutoffIsSayisi([]), 0);
});

const ebDosya = (id: string, r: Partial<EksikBilgiDosyasi["rezervasyonlar"][number]>[], ek: Partial<EksikBilgiDosyasi> = {}): EksikBilgiDosyasi => ({
  id, dosya_no: `IHR-DEMO-${id}`, alici_firma: `MUSTERI ${id}`,
  rezervasyonlar: r.map((x) => ({ booking_no: "DEMOBK1234", gemi_adi: "DEMO VESSEL", talimat_cutoff: gun(5), beyanname_cutoff: gun(6), gemi_kalkis_tarihi: gun(9), ...x })),
  ...ek,
});

test("eksik bilgi: gecersiz booking / gemi, bos cut-off ve ETD; tamam olan adimin cut-off'u aranmaz", () => {
  const l = eksikBilgiler([
    ebDosya("tamam", [{}]),
    ebDosya("bozuk", [{ booking_no: "1", gemi_adi: "1" }]),
    ebDosya("cutoffsuz", [{ talimat_cutoff: null, beyanname_cutoff: null }]),
    ebDosya("talimatverildi", [{ talimat_cutoff: null }], { konsimento_dosya_url: "x" }),
    ebDosya("beyansiz", [{ beyanname_cutoff: null, gemi_kalkis_tarihi: null, booking_no: "  " }]),
    ebDosya("rezervasyonsuz", []),
  ]);
  assert.deepEqual(l.map((x) => [x.dosyaNo, x.sorunlar]), [
    ["IHR-DEMO-beyansiz", ["Booking no girilmedi", "Beyanname cut-off'u girilmedi", "ETD girilmedi"]],
    ["IHR-DEMO-bozuk", ['Booking no geçersiz ("1")', 'Gemi adı geçersiz ("1")']],
    ["IHR-DEMO-cutoffsuz", ["Cut-off tarihleri girilmedi"]],
  ]);
});

test("eksik bilgi: kisa ama gecerli booking (8 hane) ve iki rezervasyonda ayni sorun bir kez", () => {
  assert.equal(eksikBilgiler([ebDosya("sekiz", [{ booking_no: "36278214" }])]).length, 0);
  const l = eksikBilgiler([ebDosya("iki", [{ gemi_adi: null }, { gemi_adi: "" }])]);
  assert.deepEqual(l[0].sorunlar, ["Gemi adı girilmedi"]);
});

test("ekran: yukleniyor iskeleti, kart dili, seritler ve sik gorunum yerinde", () => {
  const kart = readFileSync("components/panel-ozet-kartlari.tsx", "utf8");
  assert.match(kart, /dosyada rezervasyon girilmedi/);
  assert.doesNotMatch(kart, /\} dosya rezervasyon bekliyor/);
  assert.match(kart, /data-cutoff-is-sayisi/);
  assert.match(kart, /24 saat içinde ya da geçmiş/);
  assert.doesNotMatch(kart, /bugunYuklenen \?\? "—"/);
  const sayfa = readFileSync("app/panel/page.tsx", "utf8");
  assert.match(sayfa, /<EksikBilgiSeridi liste=\{eksikler\} \/>/);
  assert.match(sayfa, /sayi: isVerisiHazir \? sayilar\[f\.key\] : null/);
  assert.match(sayfa, /data-sikisik=\{sikisik \? "" : undefined\}/);
  assert.match(readFileSync("app/globals.css", "utf8"), /\[data-sikisik\] tbody td/);
  const cerceve = readFileSync("components/panel/liste-grup-cercevesi.tsx", "utf8");
  assert.match(cerceve, /sekmeSayilari\[d\]/);
});

test("DBA bekleyen konteynerler: yalniz DBA'siz olanlar, dosya bazinda, en cok bekleyen once", () => {
  const r = dbaBekleyenKonteynerler([
    { dosya_no: "IHR-DEMO-1", konteynerler: [{ dba_dosya_url: "x" }, { dba_dosya_url: null }] },
    { dosya_no: "IHR-DEMO-2", konteynerler: [{}, { dba_dosya_url: null }, { dba_dosya_url: "y" }] },
    { dosya_no: "IHR-DEMO-3", konteynerler: [{ dba_dosya_url: "z" }] },
    { dosya_no: null, konteynerler: [] },
  ]);
  assert.equal(r.toplam, 3);
  assert.deepEqual(r.dosyalar, [{ dosyaNo: "IHR-DEMO-2", sayi: 2 }, { dosyaNo: "IHR-DEMO-1", sayi: 1 }]);
  assert.match(readFileSync("components/panel-ozet-kartlari.tsx", "utf8"), /data-dba-bekleyen/);
});

test("16.12.2026 kullanici: iki aciklama metni kaldirildi", () => {
  assert.doesNotMatch(readFileSync("components/panel-ozet-kartlari.tsx", "utf8"), />DBA tartım tarihine göre</);
  assert.doesNotMatch(readFileSync("components/panel/eksik-bilgi-seridi.tsx", "utf8"), /Cut-off tarihi boş olan iş/);
});
