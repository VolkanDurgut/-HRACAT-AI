/**
 * Proforma banka masrafi ifadesi (16.12.2026). KURGU veri: gercek musteri / proforma yok.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  BANKA_MASRAFI_TR_AYRIK,
  VARSAYILAN_ALT_BILGI,
  VARSAYILAN_OZEL_SARTLAR,
  VARSAYILAN_UST_BILGI,
  bankaMasrafiUygula,
} from "@/lib/proforma/sabitler";
import { belgeOlustur, bosTaslak, musteriUygula, taslakNormalle, type MusteriSecenegi } from "@/lib/proforma/belge";
import { KAYIT_LISTE_KOLONLARI, sonBankaMasrafi, type ProformaKaydi } from "@/lib/proforma/kayitli";

const SABLON = { ozelSartlar: VARSAYILAN_OZEL_SARTLAR, altBilgi: VARSAYILAN_ALT_BILGI, ustBilgi: { ...VARSAYILAN_UST_BILGI } };
const OUR = /bank charges.*OUR/i;

test("metin kullanicinin verdigi metinle birebir ayni", () => {
  assert.equal(
    BANKA_MASRAFI_TR_AYRIK,
    "ALL BANKING CHARGES INSIDE TURKIYE ARE FOR SELLERS' ACCOUNT. ALL BANKING CHARGES OUTSIDE TURKIYE ARE FOR THE BUYERS' ACCOUNT."
  );
});

test("OUR (varsayilan): alt bilgi ve ozel sartlar aynen", () => {
  const b = belgeOlustur(bosTaslak("2026-12-16"), SABLON);
  assert.deepEqual(b.altBilgi, VARSAYILAN_ALT_BILGI);
  assert.deepEqual(b.ozelSartlar, VARSAYILAN_OZEL_SARTLAR);
  assert.ok(!b.altBilgi.includes(BANKA_MASRAFI_TR_AYRIK));
});

test("TR_AYRIK: alt bilgide YALNIZ ilk satir degisir, diger iki satir sabit", () => {
  const b = belgeOlustur({ ...bosTaslak("2026-12-16"), bankaMasrafi: "TR_AYRIK" }, SABLON);
  assert.equal(b.altBilgi.length, VARSAYILAN_ALT_BILGI.length);
  assert.equal(b.altBilgi[0], BANKA_MASRAFI_TR_AYRIK);
  assert.equal(b.altBilgi[1], "QUALITY,QUANTITY AND CONDITION OF THE CARGO IS FINAL AT LOADING PORT");
  assert.equal(b.altBilgi[2], "GOODS ARE OF TURKISH ORIGIN");
});

test("TR_AYRIK: ozel sartlarda YALNIZ banka masrafi maddesi degisir (sira ve sayi korunur)", () => {
  const b = belgeOlustur({ ...bosTaslak("2026-12-16"), bankaMasrafi: "TR_AYRIK" }, SABLON);
  assert.equal(b.ozelSartlar.length, VARSAYILAN_OZEL_SARTLAR.length);
  const degisen = b.ozelSartlar.map((s, i) => (s === VARSAYILAN_OZEL_SARTLAR[i] ? -1 : i)).filter((i) => i >= 0);
  assert.equal(degisen.length, 1);
  const i = degisen[0];
  assert.match(VARSAYILAN_OZEL_SARTLAR[i], OUR);
  assert.equal(b.ozelSartlar[i], BANKA_MASRAFI_TR_AYRIK);
  // Ziraat / banka tablosundan iki madde once (sondan ikinci madde; son madde GAFTA)
  assert.equal(i, VARSAYILAN_OZEL_SARTLAR.length - 2);
  assert.ok(!b.ozelSartlar.some((s) => OUR.test(s)));
});

test("sablon dizileri degistirilmez (paylasilan sabit bozulmaz)", () => {
  const once = JSON.stringify([VARSAYILAN_ALT_BILGI, VARSAYILAN_OZEL_SARTLAR]);
  bankaMasrafiUygula(VARSAYILAN_ALT_BILGI, "TR_AYRIK");
  belgeOlustur({ ...bosTaslak(), bankaMasrafi: "TR_AYRIK" }, SABLON);
  assert.equal(JSON.stringify([VARSAYILAN_ALT_BILGI, VARSAYILAN_OZEL_SARTLAR]), once);
});

test("taslakNormalle: eski kayit (alan yok) ve gecersiz deger -> OUR; gecerli korunur", () => {
  const eski = { ...bosTaslak("2026-12-01") } as Record<string, unknown>;
  delete eski.bankaMasrafi;
  assert.equal(taslakNormalle(eski)?.bankaMasrafi, "OUR");
  assert.equal(taslakNormalle({ ...eski, bankaMasrafi: "XYZ" })?.bankaMasrafi, "OUR");
  assert.equal(taslakNormalle({ ...eski, bankaMasrafi: "TR_AYRIK" })?.bankaMasrafi, "TR_AYRIK");
});

const kayit = (unvan: string, guncel: string, secim?: string | null): ProformaKaydi => ({
  id: guncel, proforma_no: "UNEXKRG" + guncel.slice(8, 10), alici_unvan: unvan, tarih: "2026-12-01", para_birimi: "USD",
  toplam: 1, toplam_mts: 1, olusturan_email: null, guncelleyen_email: null, created_at: guncel, updated_at: guncel,
  ...(secim === undefined ? {} : { banka_masrafi: secim }),
});

test("sonBankaMasrafi: ayni alicinin EN SON guncellenen kaydi; baska alici etkilemez", () => {
  const liste = [
    kayit("KURGU GIDA A.S.", "2026-12-10T10:00:00Z", "OUR"),
    kayit("KURGU GIDA A.S.", "2026-12-12T10:00:00Z", "TR_AYRIK"),
    kayit("ORNEK TICARET LTD.", "2026-12-15T10:00:00Z", "OUR"),
  ];
  assert.equal(sonBankaMasrafi(liste, "KURGU GIDA A.S."), "TR_AYRIK");
  assert.equal(sonBankaMasrafi(liste, "ORNEK TICARET LTD."), "OUR");
  assert.equal(sonBankaMasrafi(liste, "YENI MUSTERI"), "OUR");
  assert.equal(sonBankaMasrafi(liste, null), "OUR");
  // eski bellek kaydi (alan yok) / gecersiz deger -> OUR
  assert.equal(sonBankaMasrafi([kayit("KURGU GIDA A.S.", "2026-12-12T10:00:00Z")], "KURGU GIDA A.S."), "OUR");
  assert.equal(sonBankaMasrafi([kayit("KURGU GIDA A.S.", "2026-12-12T10:00:00Z", "hack")], "KURGU GIDA A.S."), "OUR");
});

test("musteriUygula: secim forma gelir; verilmezse OUR", () => {
  const m = {
    anahtar: "KURGU GIDA A.S.", kod: "KGA", unvan: "KURGU GIDA A.S.", kaynak: "gecmis", ozet: "", adres: "", ilgiliKisi: "",
    teslimSekli: "CIF", teslimIfadesi: "CIF KURGU PORT BASIS", sevkiyat: "", odeme: "", banka: "", paraBirimi: "USD",
    evraklar: null, kalemler: [], sonProforma: null,
  } as MusteriSecenegi;
  assert.equal(musteriUygula(bosTaslak(), m, [], "TR_AYRIK").bankaMasrafi, "TR_AYRIK");
  assert.equal(musteriUygula({ ...bosTaslak(), bankaMasrafi: "TR_AYRIK" }, m, []).bankaMasrafi, "OUR");
});

test("liste kolonu taslak icindeki alani okur (PostgREST json yolu)", () => {
  assert.match(KAYIT_LISTE_KOLONLARI, /banka_masrafi:taslak->>bankaMasrafi/);
});

test("PDF: iki secimde de 3 sayfa (banka + imza blogu 3. sayfada kalir)", async () => {
  const { proformaPdf } = await import("@/lib/proforma/pdf");
  for (const secim of ["OUR", "TR_AYRIK"] as const) {
    const t = {
      ...bosTaslak("2026-12-16"), unvan: "KURGU GIDA A.S.", kod: "KGA", proformaNo: "UNEXKGA161226", banka: "ziraat" as const,
      teslimIfadesi: "CIF KURGU PORT BASIS", odeme: "100% CASH AGAINST DOCUMENTS",
      kalemler: [{ urun: "WHEAT FLOUR", marka: "", ambalajKg: "25", mts: "100", fiyat: "400" }], bankaMasrafi: secim,
    };
    const doc = proformaPdf(belgeOlustur(t, SABLON, true));
    assert.equal(doc.getNumberOfPages(), 3, secim);
  }
});
