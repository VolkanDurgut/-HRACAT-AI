/**
 * 02.12.2026: Ic Piyasa > Siparis Formu Olustur - PDF uretici mevcut okuyucuyla gidis-donus, taslak kurallari, gelen
 * formu uygulama / karsilastirma. 03.12.2026: PDF = Excel sablonu (konum + metin). Veriler KURGUDUR.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { SF_YATAY_KAYMA, siparisFormuPdfOlustur } from "@/lib/ic-piyasa/siparis-formu-pdf";
import { pdfBilgiMetni, siparisFormunuOku, type MetinParcasi, type SiparisFormuOkuma } from "@/lib/ic-piyasa/siparis-formu-oku";
import {
  VARSAYILAN_KOSULLAR,
  VARSAYILAN_OZELLIKLER,
  bosTaslak,
  fiyatMetni,
  formDosyaAdi,
  formFarklari,
  formNoBul,
  formOzeti,
  kayittanTaslak,
  miktarYazi,
  okumayiTaslagaUygula,
  sayiOku,
  taslakKontrol,
  tonMetni,
  type PdfVerisi,
  type SiparisFormuKaydi,
} from "@/lib/ic-piyasa/siparis-formu-olustur";

const ORNEK: PdfVerisi = {
  form_no: "SF-2026-0007",
  musteri_id: null,
  alici_unvan: "ÖRNEK TARIM ÜRÜNLERİ TİC. LTD. ŞTİ.",
  alici_adres: "Örnek Mah. Deneme Sok. No:1 İç Kapı No:3 Süleymanpaşa / Tekirdağ",
  alici_vergi_dairesi: "NAMIK KEMAL",
  alici_vergi_no: "1234567890",
  alici_yetkili: "Deniz Örnek",
  alici_telefon: "0 555 000 00 00",
  alici_eposta: "satinalma@ornek.test",
  form_tarihi: "2026-12-01",
  urun: "Razmol",
  ambalaj: "Dökme",
  urun_ozellikleri: VARSAYILAN_OZELLIKLER.Razmol,
  miktar_kg: 25000,
  birim_fiyat: 13.5,
  kdv_dahil: false,
  nakliye: "alici",
  teslim_yeri: "UNEX TESLİM",
  sevk_adresi: null,
  teslim_suresi_gun: 7,
  odeme: "vadeli",
  vade_gun: 30,
  kosullar: VARSAYILAN_KOSULLAR,
  notlar: null,
};

async function parcalar(veri: PdfVerisi, kase?: { veri: string; mime: "image/jpeg" }): Promise<MetinParcasi[]> {
  const doc = siparisFormuPdfOlustur(veri, { kase });
  const bayt = new Uint8Array(doc.output("arraybuffer"));
  const { getDocumentProxy } = await import("unpdf");
  const pdf = await getDocumentProxy(bayt);
  const sayfa = await pdf.getPage(1);
  const icerik = await sayfa.getTextContent();
  return (icerik.items as { str?: string; transform?: number[] }[])
    .filter((i) => typeof i.str === "string" && Array.isArray(i.transform))
    .map((i) => ({ metin: i.str as string, x: i.transform![4], y: i.transform![5] }));
}

/** Tum sayfalarin metni (sirali) */
async function tumMetin(doc: ReturnType<typeof siparisFormuPdfOlustur>): Promise<string> {
  const { getDocumentProxy } = await import("unpdf");
  const pdf = await getDocumentProxy(new Uint8Array(doc.output("arraybuffer")));
  const parcalar: string[] = [];
  for (let i = 1; i <= pdf.numPages; i++) {
    const c = await (await pdf.getPage(i)).getTextContent();
    parcalar.push((c.items as { str?: string }[]).map((x) => x.str || "").join(" "));
  }
  return parcalar.join(" ").replace(/\s+/g, " ");
}

async function geriOku(veri: PdfVerisi): Promise<SiparisFormuOkuma> {
  const s = siparisFormunuOku(await parcalar(veri));
  if (!s.tamam) throw new Error(s.hata);
  return s.veri;
}

const icerir = (liste: string[], beklenen: string[]) => {
  for (const b of beklenen) assert.ok(liste.includes(b), `"${b}" yok: ${liste.join(" | ")}`);
};

describe("Sipariş formu PDF -> mevcut okuyucu (gidiş-dönüş)", () => {
  it("örnek form (Razmol, vadeli, alıcıya) tüm alanlarıyla geri okunur", async () => {
    const o = await geriOku(ORNEK);
    assert.deepEqual(o.uyarilar, []);
    assert.equal(o.formTarihi, "2026-12-01");
    assert.deepEqual(o.alici, {
      unvan: "ÖRNEK TARIM ÜRÜNLERİ TİC. LTD. ŞTİ.",
      adres: "Örnek Mah. Deneme Sok. No:1 İç Kapı No:3 Süleymanpaşa / Tekirdağ",
      vergiDairesi: "NAMIK KEMAL",
      vergiNo: "1234567890",
      yetkili: "Deniz Örnek",
      eposta: "satinalma@ornek.test",
      telefon: "05550000000",
    });
    assert.equal(o.urun, "Razmol");
    assert.deepEqual(o.isaretliUrunler, ["RAZMOL"]);
    assert.equal(o.miktar?.kg, 25000);
    assert.equal(o.fiyat?.tlKg, 13.5);
    assert.equal(o.fiyat?.kdvDahil, false);
    assert.equal(o.nakliye, "alici");
    assert.equal(o.teslimYeri, "UNEX TESLİM");
    assert.equal(o.sevkAdresi, null);
    assert.equal(o.teslimSuresiGun, 7);
    assert.equal(o.odeme, "vadeli");
    assert.equal(o.vadeGun, 30);
    assert.deepEqual(o.ozellikler, VARSAYILAN_OZELLIKLER.Razmol);
  });

  it("peşin, satıcıya, KDV dahil, ton olmayan miktar, iki satır sevk adresi, Kırık Buğday", async () => {
    const o = await geriOku({
      ...ORNEK, urun: "Kırık Buğday", miktar_kg: 25500, birim_fiyat: 12.75, kdv_dahil: true, nakliye: "satici", odeme: "pesin", vade_gun: 0,
      teslim_yeri: "ADRESE TESLİM", sevk_adresi: "Organize Sanayi Bölgesi 3. Cadde No:14 Deneme Köyü Yolu Üzeri Ergene / Tekirdağ", urun_ozellikleri: [],
    });
    assert.equal(o.urun, "Kırık Buğday");
    assert.equal(o.miktar?.kg, 25500);
    assert.equal(o.fiyat?.tlKg, 12.75);
    assert.equal(o.fiyat?.kdvDahil, true);
    assert.equal(o.nakliye, "satici");
    assert.equal(o.odeme, "pesin");
    assert.equal(o.vadeGun, 0);
    assert.equal(o.teslimYeri, "ADRESE TESLİM");
    assert.equal(o.sevkAdresi, "Organize Sanayi Bölgesi 3. Cadde No:14 Deneme Köyü Yolu Üzeri Ergene / Tekirdağ");
    assert.deepEqual(o.ozellikler, []);
  });

  it("şablonda olmayan ürün (Kavuz) işaretlenir ve okunur", async () => {
    const o = await geriOku({ ...ORNEK, urun: "Kavuz", urun_ozellikleri: [{ ad: "Rutubet", deger: "%12 En Çok" }] });
    assert.equal(o.urun, "Kavuz");
    assert.deepEqual(o.ozellikler, [{ ad: "Rutubet", deger: "%12 En Çok" }]);
  });

  it("çok özellikli form (20 satır): sol tablo uzar, ilk sayfadan okunur, kapanış gerçek sayfa sayısını yazar", async () => {
    const oz = Array.from({ length: 20 }, (_, i) => ({ ad: `Özellik ${i + 1}`, deger: `%${i + 1} En Çok` }));
    const o = await geriOku({ ...ORNEK, urun_ozellikleri: oz });
    assert.deepEqual(o.ozellikler, oz);
    assert.equal(o.vadeGun, 30);
    const doc = siparisFormuPdfOlustur({ ...ORNEK, urun_ozellikleri: oz });
    const n = doc.getNumberOfPages();
    assert.equal(n, 2);
    const metin = await tumMetin(doc);
    assert.ok(metin.includes(`İş bu Sipariş Formu ${n} sayfadan ibaret`), "kapanış sayfa sayısı");
    for (let i = 1; i <= VARSAYILAN_KOSULLAR.length; i++) assert.ok(metin.includes(`${i}.`), `madde ${i}`);
  });

  it("form numarası sayfada YOK (şablon değişmez); PDF bilgisinde ve dosya adında var", async () => {
    const p = await parcalar(ORNEK);
    assert.equal(formNoBul(p.map((x) => x.metin).join(" ")), null);
    const blob = new Blob([siparisFormuPdfOlustur(ORNEK).output("arraybuffer")], { type: "application/pdf" });
    assert.equal(formNoBul(await pdfBilgiMetni(blob)), "SF-2026-0007");
    assert.equal(formNoBul(formDosyaAdi("SF-2026-0007", ORNEK.alici_unvan, ORNEK.urun, ORNEK.form_tarihi)), "SF-2026-0007");
  });
});

/**
 * Orijinal Excel sablonundaki konumlar (pt; x = sol, y = taban cizgisi sayfanin ustunden) - "sablon degismemeli".
 * Olcum: gercek sablon PDF'i pdf.js ile (03.12.2026). Ayni etiketler ayni yerde durmali.
 */
const SABLON_KONUMLARI: [string, number, number][] = [
  ["TARİH", 431.5, 63.4],
  ["SİPARİŞ FORMU", 236.3, 101.5],
  ["ALICI FİRMA ADI", 21.4, 117.1],
  ["ADRES", 21.1, 135.4],
  ["VERGİ DAİRESİ-VERGİ NO/T.C. NO", 20.9, 155.3],
  ["YETKİLİ KİŞİ", 21.4, 170.7],
  ["İLETİŞİM BİLGİLERİ", 20.6, 184.6],
  ["ÜRÜN CİNSİ", 250.4, 216.8],
  ["BUĞDAY", 49.0, 233.6],
  ["K.BUĞDAY", 140.2, 233.6],
  ["BONKALİT", 260.8, 233.6],
  ["KEPEK", 387.3, 233.6],
  ["ÜRÜN ÖZELLİKLERİ", 74.7, 267.2],
  ["SEVKİYAT VE ÖDEME BİLGİLERİ", 361.3, 266.9],
  ["Rutubet", 20.2, 283.8],
  ["Nişasta", 20.2, 413.9],
  ["Ürün Miktarı :", 306.8, 283.3],
  ["Ürün Fiyatı :", 306.8, 300.1],
  ["Ürün Nakliyesi :", 306.8, 316.9],
  ["Teslim Yeri :", 306.8, 330.6],
  ["Sevk Adresi :", 306.8, 351.2],
  ["Teslim Süresi :", 306.8, 373.3],
  ["Ödeme :", 306.8, 393.7],
  ["Vadeli ise :", 306.8, 413.4],
  ["SİPARİŞ FORMU DİĞER KOŞULLAR", 191.5, 444.4],
  ["SATICI", 98.9, 704.9],
  ["ALICI", 429.8, 704.9],
  ["UNEX GIDA SAN. VE TİC. LTD. ŞTİ.", 45.9, 719.0],
  ["UNEX GIDA SAN VE TIC. LTD. STI.", 21.4, 796.3],
];

/** Kurgu kase gorseli (duz renk JPEG; gercek kase repoda YOK) */
const SAHTE_KASE = { veri: "/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAA0JCgsKCA0LCgsODg0PEyAVExISEyccHhcgLikxMC4pLSwzOko+MzZGNywtQFdBRkxOUlNSMj5aYVpQYEpRUk//2wBDAQ4ODhMREyYVFSZPNS01T09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT0//wAARCAANABwDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwDmKKKK945QooooA//Z", mime: "image/jpeg" as const };

describe("Sipariş formu PDF = Excel şablonu (değişmez)", () => {
  it("satıcı kaşe-imzası verilince şablondaki yerine basılır; tek sayfa ve okuma değişmez", async () => {
    const imzasiz = siparisFormuPdfOlustur(ORNEK);
    const imzali = siparisFormuPdfOlustur(ORNEK, { kase: SAHTE_KASE });
    assert.equal(imzali.getNumberOfPages(), 1);
    const ham = (d: typeof imzali) => new TextDecoder("latin1").decode(new Uint8Array(d.output("arraybuffer")));
    assert.ok(/\/Subtype \/Image/.test(ham(imzali)) && (ham(imzali).match(/\/Subtype \/Image/g) || []).length === (ham(imzasiz).match(/\/Subtype \/Image/g) || []).length + 1, "kaşe görseli eklenmeli");
    // Metin katmani kaseyle birebir ayni -> okuyucu ayni sonucu verir
    assert.deepEqual(await parcalar(ORNEK, SAHTE_KASE), await parcalar(ORNEK));
  });

  it("tek sayfa; etiketler orijinal konumlarında (±2,5 pt), sayfada yatay ortalı", async () => {
    assert.equal(siparisFormuPdfOlustur(ORNEK).getNumberOfPages(), 1);
    const p = await parcalar(ORNEK);
    const SY = 841.89;
    for (const [metin, x, y] of SABLON_KONUMLARI) {
      const b = p.find((q) => q.metin.trim() === metin);
      assert.ok(b, `"${metin}" yok`);
      const xo = x + SF_YATAY_KAYMA; // 03.12.2026: icerik sayfada ortali (sablon olculeri ayni, butun blok kaydirildi)
      assert.ok(Math.abs(b.x - xo) <= 2.5 && Math.abs(SY - b.y - y) <= 2.5, `"${metin}" konumu (${b.x.toFixed(1)}, ${(SY - b.y).toFixed(1)}) ≠ şablon (${xo.toFixed(1)}, ${y})`);
    }
    // Sol ve sag bosluk esit: tablo cercevesi 18..532,3 -> kaydirilmis
    assert.ok(Math.abs(18 + SF_YATAY_KAYMA - (595.28 - (532.3 + SF_YATAY_KAYMA))) < 0.01);
  });

  it("koşullar, kapanış ve özellik değerleri şablon metniyle harfi harfine; sayfada şablon dışı metin yok", async () => {
    const metin = await tumMetin(siparisFormuPdfOlustur(ORNEK));
    assert.ok(metin.includes("Tekirdağ İstinaf mahkemeleri yetkilidir."), "6. madde");
    assert.ok(metin.includes("İş bu Sipariş Formu 1 sayfadan ibaret olup 1 nusha olarak taraflarca imzalandıktan sonra yürürlüğe girecektir."));
    assert.ok(metin.includes("Aslı Satıcıda kalacak kopyası Alıcıya verilicektir."));
    assert.ok(metin.includes("% 0,02 mg/kg(ppm) En Çok"));
    assert.ok(metin.includes("✔"), "seçim işareti ✔");
    for (const yok of ["SF-2026-0007", "TASLAK", "30 kg Çuval", "Kaşe / İmza", "FORM NO"]) assert.ok(!metin.includes(yok), `şablonda olmayan: ${yok}`);
  });
});

describe("Taslak kuralları", () => {
  it("boş taslak kaydedilmez, eksikler yazılır", () => {
    const r = taslakKontrol({ ...bosTaslak(), nakliye: null, odeme: null });
    assert.equal(r.veri, null);
    icerir(r.hatalar, ["Alıcı firma adı yazın.", "Ürün cinsini seçin.", "Ürün miktarını (ton) yazın.", "Ürün nakliyesini seçin (Alıcıya / Satıcıya).", "Ödeme şeklini seçin (Peşin / Vadeli)."]);
  });

  it("geçerli taslak kayda çevrilir (ton -> kg, fiyat 2 hane, peşin vade 0, boş özellik atılır)", () => {
    const r = taslakKontrol({
      ...bosTaslak(), alici_unvan: "  Örnek  Firma ", urun: "Razmol", miktar_ton: "25,5", fiyat: "13,5", odeme: "pesin", vade_gun: "30",
      ozellikler: [{ ad: "Rutubet", deger: "%13 En Çok" }, { ad: "", deger: "" }], alici_vergi_no: "1234567890", alici_eposta: "A@B.Test",
    });
    assert.deepEqual(r.hatalar, []);
    assert.equal(r.veri?.alici_unvan, "Örnek Firma");
    assert.equal(r.veri?.miktar_kg, 25500);
    assert.equal(r.veri?.birim_fiyat, 13.5);
    assert.equal(r.veri?.vade_gun, 0);
    assert.deepEqual(r.veri?.urun_ozellikleri, [{ ad: "Rutubet", deger: "%13 En Çok" }]);
    assert.equal(r.veri?.alici_eposta, "a@b.test");
  });

  it("hatalı vergi no, vadeli ama vadesiz, ton fiyatı, yarım özellik reddedilir", () => {
    const r = taslakKontrol({ ...bosTaslak(), alici_unvan: "Örnek", urun: "Kepek", miktar_ton: "10", fiyat: "13500", odeme: "vadeli", vade_gun: "", alici_vergi_no: "12AB", ozellikler: [{ ad: "Rutubet", deger: "" }] });
    assert.equal(r.veri, null);
    icerir(r.hatalar, ["Vergi / T.C. no 10 ya da 11 hane olmalı.", "Vade gününü yazın (1-365).", "Fiyat TL/kg olmalı; ton fiyatını 1000'e bölün.", "Ürün özelliklerinde adı ya da değeri boş satır var."]);
  });

  it("kayıt -> taslak -> kayıt değişmez", () => {
    const kayit = { ...ORNEK, id: "x", company_id: "c", form_no: "SF-2026-0007", durum: "taslak", imzali_form_yolu: null, imzali_form_adi: null, is_emri_id: null, gonderim_zamani: null, onay_zamani: null, olusturan_email: null, olusturma: "", guncelleme: "" } as SiparisFormuKaydi;
    const r = taslakKontrol(kayittanTaslak(kayit));
    assert.deepEqual(r.hatalar, []);
    const { form_no: _n, ...beklenen } = ORNEK;
    void _n;
    assert.deepEqual(r.veri, { ...beklenen, kosullar: VARSAYILAN_KOSULLAR });
  });

  it("sayı ve yazım yardımcıları", () => {
    assert.equal(sayiOku("1.250,75"), 1250.75);
    assert.equal(sayiOku("13.50"), 13.5);
    assert.equal(sayiOku("abc"), null);
    assert.equal(tonMetni(25500), "25,5");
    assert.equal(fiyatMetni(13.5), "13,50");
    assert.equal(miktarYazi(25000), "25 TON");
    assert.equal(miktarYazi(25500), "25.500 KG");
    assert.equal(formNoBul("imzali form sf 2026 0012 ekte"), "SF-2026-0012");
    assert.equal(formOzeti({ urun: "Razmol", miktar_kg: 25000, birim_fiyat: 13.5, kdv_dahil: false, odeme: "vadeli", vade_gun: 30 }), "25 TON Razmol · 13,50 TL/kg + KDV · Vadeli 30 gün");
  });
});

describe("Gelen formu uygulama ve karşılaştırma", () => {
  it("okunan form taslağa yazılır; boş okunan alan mevcut değeri silmez", async () => {
    const o = await geriOku(ORNEK);
    const t = { ...bosTaslak(), notlar: "iç not", ambalaj: "30 kg Çuval" };
    const { taslak, dolanlar } = okumayiTaslagaUygula(t, { ...o, sevkAdresi: null });
    assert.equal(taslak.alici_unvan, ORNEK.alici_unvan);
    assert.equal(taslak.miktar_ton, "25");
    assert.equal(taslak.fiyat, "13,50");
    assert.equal(taslak.vade_gun, "30");
    assert.equal(taslak.ambalaj, "30 kg Çuval");
    assert.equal(taslak.notlar, "iç not");
    icerir(dolanlar, ["Alıcı", "Miktar", "Fiyat", "Ödeme", "Vade", "Ürün özellikleri"]);
    assert.deepEqual(taslakKontrol(taslak).hatalar, []);
  });

  it("imzalı kopyada değişen miktar / fiyat / vade fark olarak gösterilir", async () => {
    const o = await geriOku({ ...ORNEK, miktar_kg: 30000, birim_fiyat: 13.25, vade_gun: 45 });
    const { form_no: _n, ...kayit } = ORNEK;
    void _n;
    assert.deepEqual(formFarklari(kayit, o).map((x) => x.alan), ["Miktar", "Fiyat", "Vade"]);
    assert.deepEqual(formFarklari(kayit, await geriOku(ORNEK)), []);
  });
});

describe("Yapay zekâ okuması doğrulama (siparis-formu-oku)", async () => {
  const { siparisFormuOkumaSonucu, okunanSayisi } = await import("@/supabase/functions/_shared/siparis-formu-okuma");

  it("tam cevap yerel okuyucu biçimine çevrilir; uygulandığında taslak geçerli olur", () => {
    const o = siparisFormuOkumaSonucu({
      form_no: "sf 2026 0012", form_tarihi: "01.12.2026", alici_unvan: "ÖRNEK GIDA LTD. ŞTİ.", alici_adres: "Deneme Mah. No:1",
      vergi_dairesi: "NAMIK KEMAL", vergi_no: "1234 567 890", yetkili: "Deniz Örnek", eposta: "Satin@Ornek.Test", telefon: "0 555 000 00 00",
      urun: "RAZMOL", ambalaj: "Dökme", miktar: "25 TON", fiyat: "13,50 TL/KG + KDV", nakliye: "Alıcıya", teslim_yeri: "UNEX TESLİM",
      sevk_adresi: null, teslim_suresi_gun: "7 gün", odeme: "Vadeli", vade_gun: "30", ozellikler: [{ ad: "Rutubet", deger: "%13 En Çok" }, { ad: "Kül", deger: "-" }], imzali: true,
    });
    assert.equal(o.formNo, "SF-2026-0012");
    assert.equal(o.formTarihi, "2026-12-01");
    assert.equal(o.alici.vergiNo, "1234567890");
    assert.equal(o.alici.eposta, "satin@ornek.test");
    assert.equal(o.alici.telefon, "05550000000");
    assert.equal(o.urun, "Razmol");
    assert.equal(o.miktar?.kg, 25000);
    assert.equal(o.fiyat?.tlKg, 13.5);
    assert.equal(o.fiyat?.kdvDahil, false);
    assert.equal(o.nakliye, "alici");
    assert.equal(o.odeme, "vadeli");
    assert.equal(o.vadeGun, 30);
    assert.equal(o.teslimSuresiGun, 7);
    assert.deepEqual(o.ozellikler, [{ ad: "Rutubet", deger: "%13 En Çok" }]);
    assert.equal(o.imzali, true);
    assert.equal(o.ambalaj, "Dökme");
    assert.deepEqual(o.uyarilar, []);
    assert.ok(okunanSayisi(o) >= 10);
    const { taslak } = okumayiTaslagaUygula(bosTaslak(), o);
    assert.deepEqual(taslakKontrol(taslak).hatalar, []);
  });

  it("ton fiyatı kg'a çevrilir, döviz ve kg dışı fiyat boş bırakılır, birden çok ürün uyarılır", () => {
    assert.equal(siparisFormuOkumaSonucu({ fiyat: "13.500 TL/TON KDV DAHİL" }).fiyat?.tlKg, 13.5);
    assert.equal(siparisFormuOkumaSonucu({ fiyat: "13.500 TL/TON KDV DAHİL" }).fiyat?.kdvDahil, true);
    assert.equal(siparisFormuOkumaSonucu({ fiyat: "$420 / TON" }).fiyat?.tlKg, null);
    assert.equal(siparisFormuOkumaSonucu({ fiyat: "13500 TL" }).fiyat?.tlKg, null);
    const c = siparisFormuOkumaSonucu({ urun: "Kepek, Razmol" });
    assert.equal(c.urun, null);
    assert.ok(c.uyarilar.some((u) => u.startsWith("Birden fazla ürün")));
  });

  it("boş / bozuk cevapta hiçbir alan uydurulmaz", () => {
    const o = siparisFormuOkumaSonucu({ vergi_no: "12AB", telefon: "12", form_tarihi: "32.13.2026", miktar: "çok", odeme: "kredi kartı", vade_gun: "999", alici_unvan: "UNEX GIDA" });
    assert.equal(o.alici.vergiNo, null);
    assert.equal(o.alici.telefon, null);
    assert.equal(o.formTarihi, null);
    assert.equal(o.miktar?.kg, null);
    assert.equal(o.odeme, null);
    assert.equal(o.vadeGun, null);
    assert.ok(o.uyarilar.includes("Alıcı olarak UNEX okundu; alıcıyı kontrol edin."));
    assert.equal(okunanSayisi(siparisFormuOkumaSonucu(null)), 0);
  });
});
