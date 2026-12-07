/**
 * Draft Evrak Seti maili (24.11.2026): ek adlari Taslak Onay Paketi ile birebir, ek dogrulama, mail icerigi,
 * vektor PDF motorunun saf yardimcilari. Veriler kurgusaldir.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  draftEkleriDogrula, draftMail, base64Boyut, DRAFT_EK_ADI, ekleriDogrula, evrakHazirMail, eklenmeyenleriTemizle, ORIJINAL_EK_ADI,
} from "../supabase/functions/_shared/draft-evrak-mail.ts";
import { draftEkAdi, baytBase64 } from "@/lib/draft-evrak-adi";
import { buildEvrakPdfDosyaAdi, EVRAK_KISA_KODLARI } from "@/lib/evrak-dosya-adi";
import { renkCoz, fontTuru, metinDonustur, sayfaKesimleri } from "@/lib/html-vektor-pdf";

const PDF = baytBase64(new TextEncoder().encode("%PDF-1.7\nkurgu"));

test("ek adlari Taslak Onay Paketi / Draft butonu adlariyla ayni", () => {
  const dosya = { proforma_no: "KRGPRO01 / KRGPRO02" };
  const rez = [{ booking_no: "KRGBK0001" }];
  assert.equal(draftEkAdi(1, "INVOICE", dosya, rez), "DRAFT- 1- INVOICE- KRGBK0001- KRGPRO01-KRGPRO02.pdf");
  assert.equal(draftEkAdi(1, EVRAK_KISA_KODLARI.ci, dosya, rez), buildEvrakPdfDosyaAdi("taslak", 1, EVRAK_KISA_KODLARI.ci, dosya, rez));
  assert.equal(draftEkAdi(7, EVRAK_KISA_KODLARI.qc, dosya, rez), buildEvrakPdfDosyaAdi("taslak", 7, EVRAK_KISA_KODLARI.qc, dosya, rez));
  assert.equal(draftEkAdi(3, "BL", { proforma_no: null }, []), "DRAFT- 3- BL- BOOKING- PROFORMA.pdf");
  for (const kod of ["INVOICE", "PACKING", "BL", "COO", "PHYTO", "HEALTH"]) assert.ok(DRAFT_EK_ADI.test(draftEkAdi(1, kod, dosya, rez)), kod);
  // 7 Quality / 8 Fumigation bu maile girmez
  assert.equal(DRAFT_EK_ADI.test(draftEkAdi(7, "QUALITY", dosya, rez)), false);
  assert.equal(DRAFT_EK_ADI.test(draftEkAdi(8, "FUMIGATION", dosya, rez)), false);
});

test("ek dogrulama: ad, PDF imzasi, tekrar, sira", () => {
  const ad = (n: number, k: string) => `DRAFT- ${n}- ${k}- KRGBK0001- KRGPRO01.pdf`;
  const iyi = draftEkleriDogrula([{ ad: ad(2, "PACKING"), icerik: PDF }, { ad: ad(1, "INVOICE"), icerik: PDF }]);
  assert.equal(iyi.hata, null);
  assert.deepEqual(iyi.ekler.map((e) => e.ad), [ad(1, "INVOICE"), ad(2, "PACKING")]);
  assert.match(draftEkleriDogrula([]).hata!, /Ek bulunamadı/);
  assert.match(draftEkleriDogrula([{ ad: "fatura.pdf", icerik: PDF }]).hata!, /Geçersiz belge adı/);
  assert.match(draftEkleriDogrula([{ ad: ad(1, "INVOICE"), icerik: btoa("<html>") }]).hata!, /PDF değil/);
  assert.match(draftEkleriDogrula([{ ad: ad(1, "INVOICE"), icerik: PDF }, { ad: ad(1, "INVOICE"), icerik: PDF }]).hata!, /iki kez/);
  assert.match(draftEkleriDogrula([{ ad: "DRAFT- 1- INVOICE- ../x- y.pdf", icerik: PDF }]).hata!, /Geçersiz/);
  assert.equal(base64Boyut(btoa("abcd")), 4);
  assert.equal(base64Boyut(btoa("abcde")), 5);
});

test("mail: musteri adi / e-posta / telefon, ekler, test seridi; kacis", () => {
  const { konu, html } = draftMail({
    dosya_id: "00000000-0000-0000-0000-000000000001", dosya_no: "IHR-2026-9999", proforma_no: "KRGPRO01", alici_firma: "ORNEK <TRADING> LTD",
    alici_email: "ornek@example.com", alici_tel: "+256 000 000 000", alici_adresi: null, booking_no: "KRGBK0001", gemi_adi: "ORNEK VESSEL",
    sefer_no: "KR001E", yuklenme_limani: "ASYAPORT", varis_limani: "Mombasa Port, Kenya", gemi_kalkis_tarihi: "2026-10-28", konteyner_adedi: 10,
  }, ["DRAFT- 1- INVOICE- KRGBK0001- KRGPRO01.pdf"], { site: "https://ornek.test", test: true, gonderen: "kurgu@example.com" });
  assert.equal(konu, "[TEST] Draft Evrak Seti · KRGPRO01 · KRGBK0001 · ORNEK <TRADING> LTD");
  assert.match(html, /Draft Evrak Seti ektedir/);
  assert.match(html, /ORNEK &lt;TRADING&gt; LTD/);
  assert.doesNotMatch(html, /<TRADING>/);
  assert.match(html, /mailto:ornek@example\.com/);
  assert.match(html, /tel:\+256000000000/);
  assert.match(html, /ORNEK VESSEL \/ KR001E/);
  assert.match(html, /28\.10\.2026/);
  assert.match(html, /DRAFT- 1- INVOICE- KRGBK0001- KRGPRO01\.pdf/);
  assert.match(html, /TEST · Bu e-posta yalnızca test adresine/);
  // 07.12.2026: bant Unex AI
  assert.ok(html.includes("UNEX AI · İHRACAT EVRAKLARI") && !html.includes("UNEX GIDA"));
  const eksik = draftMail({ dosya_id: "x", dosya_no: null, proforma_no: null, alici_firma: null, alici_email: null, alici_tel: null, alici_adresi: null,
    booking_no: null, gemi_adi: null, sefer_no: null, yuklenme_limani: null, varis_limani: null, gemi_kalkis_tarihi: null, konteyner_adedi: 0 }, [], { site: "https://ornek.test", test: false });
  assert.equal(eksik.konu, "Draft Evrak Seti · -");
  assert.match(eksik.html, /Dosyada kayıtlı değil/);
});

test("vektor PDF motoru yardimcilari", () => {
  assert.deepEqual(renkCoz("rgb(255, 0, 0)"), { r: 1, g: 0, b: 0, a: 1 });
  assert.equal(renkCoz("rgba(190, 30, 30, 0.13)")!.a, 0.13);
  assert.equal(renkCoz("rgb(0 0 0 / 50%)")!.a, 0.5);
  assert.equal(renkCoz("transparent")!.a, 0);
  assert.equal(renkCoz("color(srgb 1 0 0)"), null);
  assert.equal(fontTuru('"Times New Roman", Times, serif'), "serif");
  assert.equal(fontTuru("Arial, Helvetica, sans-serif"), "sans");
  assert.equal(fontTuru("serif"), "serif");
  assert.equal(metinDonustur("total amount", "uppercase"), "TOTAL AMOUNT");
  assert.equal(metinDonustur("ornek liman", "capitalize"), "Ornek Liman");
  // satir ortasindan bolunmez
  assert.deepEqual(sayfaKesimleri(500, 1000, []), [0, 500]);
  const k = sayfaKesimleri(2500, 1000, [{ ust: 990, alt: 1010 }]);
  assert.equal(k[1], 990);
  assert.equal(k[k.length - 1], 2500);
});

// ---------------------------------------------------------------------------
// 07.12.2026 "İhracat Evrakları Hazır" (orijinal set, musteri draft onayindan sonra)
// ---------------------------------------------------------------------------
const VERI = {
  dosya_id: "00000000-0000-0000-0000-000000000002", dosya_no: "IHR-2026-9998", proforma_no: "KRGPRO02", alici_firma: "KURGU <GIDA> CO",
  alici_email: "kurgu@example.com", alici_tel: null, alici_adresi: null, booking_no: "KRGBK0002", gemi_adi: "KURGU SHIP", sefer_no: "K02",
  yuklenme_limani: "KURGUPORT", varis_limani: "Ornek Port", gemi_kalkis_tarihi: "2026-12-13", konteyner_adedi: 2,
  onay_tarihi: "2026-12-07T12:30:00Z", onaylayan: "kurgu@example.com",
};

test("orijinal ek adi: buildEvrakPdfDosyaAdi ile ayni, BL yok, sira-kod eslesmeli", () => {
  const dosya = { proforma_no: "KRGPRO02" };
  const rez = [{ booking_no: "KRGBK0002" }];
  const K = EVRAK_KISA_KODLARI;
  const siralar: [number, string][] = [[1, K.ci], [2, K.pl], [4, K.coo], [5, K.phyto], [6, K.health], [7, K.qc], [8, K.fc]];
  for (const [n, kod] of siralar) assert.ok(ORIJINAL_EK_ADI.test(buildEvrakPdfDosyaAdi("orijinal", n, kod, dosya, rez)), kod);
  const ad = (n: number, k: string) => `ORIJINAL- ${n}- ${k}- KRGBK0002- KRGPRO02.pdf`;
  const iyi = ekleriDogrula(siralar.map(([n, k]) => ({ ad: ad(n, k), icerik: PDF })).reverse(), "orijinal");
  assert.equal(iyi.hata, null);
  assert.equal(iyi.ekler[0].ad, ad(1, "INVOICE"));
  assert.equal(iyi.ekler[6].ad, ad(8, "FUMIGATION"));
  assert.match(ekleriDogrula([{ ad: "ORIJINAL- 3- BL- KRGBK0002- KRGPRO02.pdf", icerik: PDF }], "orijinal").hata!, /Geçersiz belge adı/);
  assert.match(ekleriDogrula([{ ad: ad(1, "PACKING"), icerik: PDF }], "orijinal").hata!, /Geçersiz belge adı/);
  // draft adi orijinal modda, orijinal adi draft modda gecmez
  assert.match(ekleriDogrula([{ ad: `DRAFT- 1- INVOICE- KRGBK0002- KRGPRO02.pdf`, icerik: PDF }], "orijinal").hata!, /Geçersiz/);
  assert.match(draftEkleriDogrula([{ ad: ad(1, "INVOICE"), icerik: PDF }]).hata!, /Geçersiz/);
});

test("evrak hazir maili: bant, baslik, onay satiri, Quality/Fumigation uyarisi, kacis", () => {
  const adlar = ["ORIJINAL- 1- INVOICE- KRGBK0002- KRGPRO02.pdf", "ORIJINAL- 7- QUALITY- KRGBK0002- KRGPRO02.pdf"];
  const { konu, html } = evrakHazirMail(VERI, adlar, { site: "https://ornek.test", gonderen: "kurgu@example.com", eklenmeyenler: ["Fumigation <x>"] });
  assert.equal(konu, "İhracat Evrakları Hazır · KRGPRO02 · KRGBK0002 · KURGU <GIDA> CO");
  assert.ok(html.includes("UNEX AI · İHRACAT EVRAKLARI") && html.includes("İhracat Evrakları Hazır"));
  assert.ok(html.includes("dosyasının draft onayı alındı") && html.includes("<b>2 belge</b>"));
  assert.ok(html.includes("KURGU &lt;GIDA&gt; CO") && !html.includes("<GIDA>"));
  assert.ok(html.includes("Draft onayı") && html.includes("07.12.2026"));
  assert.ok(html.includes("<b>Quality Certificate</b> müşteriye ait son sevkiyatın bilgileriyle doldurulmuştur"));
  assert.ok(html.includes("Kontrol edilmeden müşteriyle paylaşılmamalıdır."));
  assert.ok(!html.includes("Fumigation Certificate</b> müşteriye"));
  assert.ok(html.includes("Eklenemeyen belge:") && html.includes("Fumigation &lt;x&gt;"));
  assert.ok(html.includes("Orijinal BL sistemde bulunmadığı için"));
  assert.ok(!html.includes("TEST ·"));
  const iki = evrakHazirMail(VERI, [...adlar, "ORIJINAL- 8- FUMIGATION- KRGBK0002- KRGPRO02.pdf"], { site: "https://ornek.test" });
  assert.ok(iki.html.includes("<b>Quality Certificate</b> ve <b>Fumigation Certificate</b> müşteriye ait son sevkiyatın"));
  const yok = evrakHazirMail(VERI, ["ORIJINAL- 1- INVOICE- KRGBK0002- KRGPRO02.pdf"], { site: "https://ornek.test" });
  assert.ok(!yok.html.includes("son sevkiyatın") && !yok.html.includes("Eklenemeyen"));
  assert.deepEqual(eklenmeyenleriTemizle(["a", 3, "", " b ", ...Array(10).fill("c")]).slice(0, 2), ["a", "b"]);
  assert.equal(eklenmeyenleriTemizle("x").length, 0);
  assert.equal(eklenmeyenleriTemizle(Array(20).fill("c")).length, 8);
});
