// e-Irsaliye GORUNTUSU okuma (05.12.2026): OCR metni ayristirma + PDF'ten resim cikarma + cizgi silme.
// Tum veriler KURGUSALDIR (gercek irsaliye, plaka, VKN, sofor yok). Calistirma: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { irsaliyeNoDuzelt, irsaliyeOcrMetniniAyristir, ocrKatla, ocrPlakaDuzelt } from "../lib/ic-piyasa/irsaliye-ocr-ayristir";
import { cizgileriSil, griyeCevir, metinAnlamliMi, pdfGorseliCikar } from "../lib/ic-piyasa/irsaliye-gorsel";
import { irsaliyeDosyaTuru } from "../lib/ic-piyasa/irsaliye-dosya-oku";

// Tesseract'in Logo GoWings irsaliyesinde urettigi tipik gurultuyu taklit eden KURGUSAL metin
const OCR_ORNEK = `————EEEEeeee
ORNEK GIDA SANAYI VE TICARET LIMITED SIRKET
VKN: 1111111111 e-IRSALIYE
SAYIN
DENEME UN SANAYI A.S.
E-Posta: Ozellestirme No: /TR1.2.1
Tel: Fax: 0000 000 00 00 ISenaryo: —_—{TEMELIRSALIYE
Vergi Dairesi: ORNEK VERGI DAIRE irsaliye Tipi:
VKN: 1111111111 Irsaliye No: 1RS2O26000001234
TESLIMAT ADRESI irsaliye Tarihi: 03-12-2026
ORNEK CAD. NO:1 lirsaliye Zamami: [14:05:09
ORNEK MAH. Sevk Tarihi: 04-12-2026
TR, TURKIYE ISevk Zaman: —[08:00:00
ETTN: ABCDEFSS-0000-1111-2222-333344445555
Ee
1 150000001) BUGDAY 26.880,0 kg
a a es  (
ToplamTutar}
ilgili Dokiimanlar
Aciklamalar Tastyic Bilgileri
Not: YUKLEME YERI: ORNEK DEPO Arac plaka numarasi: 064BC123
Dorse plaka numarast: O6XYZ45
Sofér: AHMET ORNEK , TCKN: 11111111111
`;

test("OCR metni: irsaliye no, tarih/saat, plakalar, net kg, urun", () => {
  const o = irsaliyeOcrMetniniAyristir(OCR_ORNEK);
  assert.equal(o.irsaliyeNo, "IRS2026000001234"); // "1RS2O26..." duzeltildi
  assert.equal(o.tarih, "2026-12-03T14:05:09+03:00"); // irsaliye tarihi + zamani (sevk degil)
  assert.equal(o.plaka, "06 ABC 123"); // "064BC123": 4 -> A
  assert.equal(o.dorsePlaka, "06 XYZ 45"); // "O6XYZ45": O -> 0
  assert.equal(o.netKg, 26880);
  assert.equal(o.urun, "BUGDAY");
  assert.equal(o.kalemler.length, 1);
  assert.equal(o.kalemler[0].malKodu, "150000001");
});

test("OCR metni: ETTN BILEREK alinmaz, TCKN okunmaz", () => {
  const o = irsaliyeOcrMetniniAyristir(OCR_ORNEK);
  assert.equal(o.ettn, null);
  assert.equal(o.soforAd, "AHMET ORNEK");
  assert.ok(!JSON.stringify(o).includes("11111111111"));
});

test("OCR metni: ton birimi kg'a cevrilir; bos / alakasiz metin bos doner", () => {
  const o = irsaliyeOcrMetniniAyristir("2 1234567 MISIR 25,5 TON");
  assert.equal(o.netKg, 25500);
  const b = irsaliyeOcrMetniniAyristir("bu bir irsaliye degil");
  assert.deepEqual([b.irsaliyeNo, b.tarih, b.plaka, b.netKg], [null, null, null, null]);
});

test("irsaliyeNoDuzelt: seri harf + 13 rakam, yil 20xx", () => {
  assert.equal(irsaliyeNoDuzelt("1RS2026000001234"), "IRS2026000001234");
  assert.equal(irsaliyeNoDuzelt("ABC2O2600000I234"), "ABC2026000001234");
  assert.equal(irsaliyeNoDuzelt("IRS202600000123"), null); // 15 karakter
  assert.equal(irsaliyeNoDuzelt("IRS1926000001234"), null); // yil degil
});

test("ocrPlakaDuzelt: gecerli plakaya dokunmaz, OCR karisikliklarini duzeltir", () => {
  assert.equal(ocrPlakaDuzelt("34AB0123"), "34 AB 0123"); // 0 harfe CEVRILMEZ
  assert.equal(ocrPlakaDuzelt("06A0P953"), "06 AOP 953");
  assert.equal(ocrPlakaDuzelt("348TG574"), "34 BTG 574");
  assert.equal(ocrPlakaDuzelt("12"), null);
});

test("ocrKatla: Turkce harfler Latin, buyuk harf", () => {
  assert.equal(ocrKatla("İrsaliye Şoför çğü"), "IRSALIYE SOFOR CGU");
});

test("cizgileriSil: uzun yatay / dikey cizgi silinir, kisa harf vurusu kalir", () => {
  const g = 858, y = 60;
  const gri = new Uint8Array(g * y).fill(255);
  for (let x = 10; x < 700; x++) gri[20 * g + x] = 0; // yatay tablo cizgisi
  for (let k = 5; k < 55; k++) gri[k * g + 800] = 0; // dikey tablo cizgisi
  for (let k = 40; k < 50; k++) gri[k * g + 100] = 0; // harf vurusu (10 px)
  const c = cizgileriSil(gri, g, y);
  assert.equal(c[20 * g + 300], 255);
  assert.equal(c[30 * g + 800], 255);
  assert.equal(c[45 * g + 100], 0);
  assert.equal(gri[20 * g + 300], 0); // girdi degismez
});

test("griyeCevir: RGB ve saydam RGBA", () => {
  assert.deepEqual(Array.from(griyeCevir(new Uint8Array([255, 255, 255, 0, 0, 0]), 2, 1, 3)), [255, 0]);
  assert.deepEqual(Array.from(griyeCevir(new Uint8Array([0, 0, 0, 0]), 1, 1, 4)), [255]); // tam saydam -> beyaz
});

test("metinAnlamliMi ve irsaliyeDosyaTuru", () => {
  assert.equal(metinAnlamliMi("   \n "), false);
  assert.equal(metinAnlamliMi("İrsaliye No: IRS2026000001234 İrsaliye Tarihi: 03-12-2026"), true);
  assert.equal(irsaliyeDosyaTuru({ name: "a.PDF", type: "" }), "pdf");
  assert.equal(irsaliyeDosyaTuru({ name: "ekran.png", type: "image/png" }), "png");
  assert.equal(irsaliyeDosyaTuru({ name: "foto.jpeg", type: "" }), "jpeg");
  assert.equal(irsaliyeDosyaTuru({ name: "belge.docx", type: "" }), null);
});

test("pdfGorseliCikar: Logo GoWings gibi tek resimli (FlateDecode, DeviceRGB) PDF'ten pikseller aynen cikar", async () => {
  const { PDFDocument } = await import("pdf-lib");
  const doc = await PDFDocument.create();
  const page = doc.addPage([612, 792]);
  const g = 120, y = 150;
  const rgb = new Uint8Array(g * y * 3);
  for (let i = 0; i < rgb.length; i++) rgb[i] = (i * 7) % 251;
  const akis = doc.context.flateStream(rgb, { Type: "XObject", Subtype: "Image", Width: g, Height: y, ColorSpace: "DeviceRGB", BitsPerComponent: 8 });
  const ref = doc.context.register(akis);
  page.node.newXObject("img0", ref);
  const baytlar = await doc.save();
  const sonuc = await pdfGorseliCikar(baytlar);
  assert.ok(sonuc && sonuc.tur === "ham");
  if (sonuc && sonuc.tur === "ham") {
    assert.equal(sonuc.genislik, g);
    assert.equal(sonuc.yukseklik, y);
    assert.equal(sonuc.kanal, 3);
    assert.deepEqual(Buffer.from(sonuc.veri.subarray(0, rgb.length)), Buffer.from(rgb));
  }
  // Resimsiz PDF -> null
  const bos = await PDFDocument.create();
  bos.addPage();
  assert.equal(await pdfGorseliCikar(await bos.save()), null);
});
