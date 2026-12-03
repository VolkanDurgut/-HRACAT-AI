/**
 * 03.12.2026: Ic piyasa siparis raporu - ortak birlestirme (ekran = mail), ozet hesabi, ozet PDF, mail metni; siparis formu
 * urun ozelligi kaynagi. Veriler KURGUDUR (tests/fixtures/ic-siparis-raporu-kurgu.ts).
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { jsPDF } from "jspdf";
import {
  KURGU_ALISLAR, KURGU_BUGUN, KURGU_EMIRLER, KURGU_SEVKLER, KURGU_TESLIMLER,
} from "./fixtures/ic-siparis-raporu-kurgu";
import {
  PARA_SEMBOL as P2, alisSatirlari, alisUrunYazi as u2, raporGirdileri, satisSatirlari, vadeExcelYazi as v2,
} from "@/supabase/functions/_shared/ic-siparis-raporu";
import { PARA_SEMBOL, alisUrunYazi, vadeExcelYazi } from "@/lib/ic-piyasa/alis";
import { ozetHesapla, ozetPdfAdi, ozetPdfOlustur, urunGorunur } from "@/lib/ic-piyasa/siparis-raporu-ozet";
import { raporExcelAdi } from "@/lib/ic-piyasa/siparis-raporu-xlsx";
import { icSiparisRaporHtml, icSiparisRaporKonusu } from "@/supabase/functions/_shared/ic-siparis-raporu-mail";
import { ozellikKaynagi, ozelliklerAyni, ozellikKaynakYazisi, urunKdvDahil } from "@/lib/ic-piyasa/siparis-formu-olustur";

const girdi = () => raporGirdileri({ emirler: KURGU_EMIRLER, sevkler: KURGU_SEVKLER, alislar: KURGU_ALISLAR, teslimler: KURGU_TESLIMLER });
const ozet = () => {
  const g = girdi();
  return ozetHesapla(KURGU_BUGUN, satisSatirlari(g.satis, KURGU_BUGUN, 7), alisSatirlari(g.alis, KURGU_BUGUN, 7), 7);
};

async function sayfaMetinleri(doc: ReturnType<typeof ozetPdfOlustur>): Promise<string[]> {
  const { getDocumentProxy } = await import("unpdf");
  const pdf = await getDocumentProxy(new Uint8Array(doc.output("arraybuffer")));
  const l: string[] = [];
  for (let i = 1; i <= pdf.numPages; i++) {
    const c = await (await pdf.getPage(i)).getTextContent();
    l.push((c.items as { str?: string }[]).map((x) => x.str || "").join(" ").replace(/\s+/g, " "));
  }
  return l;
}

describe("Sipariş raporu ortak birleştirme (ekran = mail)", () => {
  it("sevk toplamı + devir, listede olmayan iş emrinin sevki sayılmaz, araç sayısı", () => {
    const { satis } = girdi();
    const e2 = satis.find((s) => s.is_emri_no === "IE-2026-0002")!;
    assert.equal(e2.sevk_kg, 78520);
    assert.equal(e2.sevk_arac, 2);
    assert.equal(satis.reduce((t, s) => t + s.sevk_kg, 0), 60140 + 78520 + 54360 + 95440 + 18720 + 24160);
  });
  it("alış teslimi satış aracına bağlıysa iş emri doğrudan (TMO); geçmiş parti araç sayılmaz", () => {
    const { satis, alis } = girdi();
    assert.equal(satis.find((s) => s.is_emri_no === "IE-2026-0007")!.dogrudan, true);
    assert.equal(satis.filter((s) => s.dogrudan).length, 1);
    const a2 = alis.find((a) => a.alis_no === "AS-2026-0002")!;
    assert.equal(a2.alinan_kg, 300000 + 26940 + 27340 + 24160);
    assert.equal(a2.alinan_arac, 3);
  });
  it("alış okunamazsa (null) doğrudan bilinmez, alış boş", () => {
    const g = raporGirdileri({ emirler: KURGU_EMIRLER, sevkler: KURGU_SEVKLER, alislar: null, teslimler: null });
    assert.equal(g.alis.length, 0);
    assert.equal(g.satis.some((s) => s.dogrudan), false);
  });
  it("ortak modüldeki küçük yardımcılar lib/ic-piyasa/alis.ts ile aynı", () => {
    assert.deepEqual(P2, PARA_SEMBOL);
    for (const a of [{ urun: "BUĞDAY", urun_kodu: "1222" }, { urun: "Mısır", urun_kodu: null }]) assert.equal(u2(a), alisUrunYazi(a));
    for (const g of [null, undefined, 0, 30]) assert.equal(v2(g), vadeExcelYazi(g));
  });
});

describe("Özet hesabı", () => {
  it("açık / tamamlanan ayrımı ve tonajlar", () => {
    const v = ozet();
    assert.deepEqual(v.satisAcik.map((s) => s.kayitNo).sort(), ["IE-2026-0005", "IE-2026-0006", "IE-2026-0007"]);
    // Son 7 gun: 0002 (02.12), 0003 (01.12), 0004 (28.11); 0001 (10.11) disarida
    assert.deepEqual(v.satisTamam.map((s) => s.kayitNo).sort(), ["IE-2026-0002", "IE-2026-0003", "IE-2026-0004"]);
    assert.equal(v.satisBekleyenKg, 21280 + 25000);
    assert.equal(v.satisSevkKg, 18720 + 24160);
    assert.equal(v.alisAcik.length, 2);
    assert.equal(v.alisTamam.length, 0); // 25.11 kapanan 7 gun disinda
    assert.equal(v.alisBekleyenKg, 1668580 - 378440 + 100000);
  });
  it("ilerleme oranı yalnız ton hedefli siparişlerden (araç hedefli paya da paydaya da girmez)", () => {
    const v = ozet();
    assert.ok(Math.abs((v.satisIlerleme ?? 0) - 18720 / 65000) < 1e-9);
  });
  it("ürün adı tek yazım (KEPEK / Kepek) ve dilim oranları toplamı 1", () => {
    assert.equal(urunGorunur("KEPEK"), "Kepek");
    assert.equal(urunGorunur("kırık buğday"), "Kırık Buğday");
    assert.equal(urunGorunur("BUĞDAY (1222)"), "Buğday (1222)");
    const v = ozet();
    assert.deepEqual(v.urunler.map((d) => d.ad), ["Razmol", "Kepek"]);
    assert.ok(Math.abs(v.urunler.reduce((t, d) => t + d.oran, 0) - 1) < 1e-9);
  });
});

describe("Özet PDF", () => {
  it("2 sayfa; 1. sayfa KPI ve dağılımlar, 2. sayfa sipariş kartları; dosya adı", async () => {
    const doc = ozetPdfOlustur(jsPDF, ozet());
    assert.equal(doc.getNumberOfPages(), 2);
    const [s1, s2] = await sayfaMetinleri(doc);
    for (const m of ["UNEX İÇ PİYASA", "Bekleyen sevkiyat (ton)", "46,3", "42,9", "1.390,1", "Ürün dağılımı", "Müşteri bazında bekleyen", "Alış · teslim alınacak", "ilerleme %28,8"]) {
      assert.ok(s1.includes(m), `1. sayfa: ${m}`);
    }
    // Harf aralikli ust etiket metin cikariminda bolunebilir: bosluksuz karsilastir
    assert.ok(s2.replace(/\s/g, "").includes("SİPARİŞKARTLARI"));
    for (const m of ["IE-2026-0005", "AS-2026-0002", "TAMAMLANDI", "Kalan 1.290,1 t", "1 / 3 araç"]) {
      assert.ok(s2.includes(m) || s1.includes(m), `kart: ${m}`);
    }
    assert.equal(ozetPdfAdi(KURGU_BUGUN), "03.12.2026_IC_PIYASA_OZET_RAPOR.pdf");
  });
  it("veri yoksa da üretilir (boş durum metinleri)", async () => {
    const doc = ozetPdfOlustur(jsPDF, ozetHesapla(KURGU_BUGUN, [], [], 7));
    const [s1, s2] = await sayfaMetinleri(doc);
    assert.ok(s1.includes("Açık satış siparişi yok."));
    assert.ok(s2.includes("Açık sipariş yok"));
  });
});

describe("Rapor maili", () => {
  it("konşimento kalıbı: 'Sipariş raporu ve özet rapor ektedir.', test şeridi; konu", () => {
    const v = ozet();
    const html = icSiparisRaporHtml(v, { test: true, canliAlicilar: [], canliCc: [] });
    for (const m of ["Sipariş raporu ve özet rapor ektedir.", "UNEX GIDA · İÇ PİYASA", "İç Piyasa Sipariş Raporu", "TEST · Bu e-posta yalnızca test adresine gönderildi.",
      "Canlı alıcı henüz tanımlı değil", "3 sipariş"]) {
      assert.ok(html.includes(m), m);
    }
    const canli = icSiparisRaporHtml(v, { test: true, canliAlicilar: ["lojistik@ornek.test"], canliCc: ["yonetim@ornek.test"] });
    assert.ok(canli.includes("Canlıda alıcı: lojistik@ornek.test · CC: yonetim@ornek.test"));
    assert.equal(icSiparisRaporKonusu(KURGU_BUGUN, true), "[TEST] İç Piyasa Sipariş Raporu · 03.12.2026");
  });
  it("03.12.2026 kullanıcı kararı: ekler satırı, düğmeler, açıklama / imza türü alt not YOK", () => {
    const html = icSiparisRaporHtml(ozet(), { test: false, canliAlicilar: [], canliCc: [] });
    for (const yok of ["Ekler", ".xlsx", ".pdf", "Sipariş Raporunu Aç", "İş Emirleri", "UNEX-AI tarafından", "itibarıyla", "rakamlar Sipariş Raporu"]) {
      assert.ok(!html.includes(yok), `olmamalı: ${yok}`);
    }
  });
  it("özet PDF'te dolgu metni yok", async () => {
    const [s1, s2] = await sayfaMetinleri(ozetPdfOlustur(jsPDF, ozet()));
    for (const yok of ["UNEX-AI tarafından", "ekteki Excel", "Tüm satırlar"]) assert.ok(!(s1 + s2).includes(yok), yok);
  });
});

describe("Sipariş formu: ürün özelliği kaynağı (boş gelme düzeltmesi)", () => {
  const ie = [
    { no: "IE-2026-0024", urun: "Buğday", tarih: "2026-11-25", urun_ozellikleri: [{ ad: "Rutubet", deger: "%14 En Çok" }] },
    { no: "IE-2026-0026", urun: "Buğday", tarih: "2026-11-26", urun_ozellikleri: [{ ad: "Rutubet", deger: "%14 En Çok" }, { ad: "Protein", deger: "%11,5 En Az" }] },
    { no: "IE-2026-0027", urun: "KEPEK", tarih: "2026-11-30", urun_ozellikleri: [{ ad: "Nişasta", deger: "en az %14" }, { ad: "", deger: "boş ad atılır" }] },
    { no: "IE-2026-0030", urun: "Bonkalit", tarih: "2026-12-01", urun_ozellikleri: [] },
  ];
  it("en yeni iş emri (aynı ürün, büyük/küçük harf duyarsız)", () => {
    const k = ozellikKaynagi("Buğday", [], ie);
    assert.equal(k.kaynak, "is_emri");
    assert.equal(k.no, "IE-2026-0026");
    assert.equal(k.ozellikler.length, 2);
    assert.equal(ozellikKaynakYazisi(k), "IE-2026-0026 (26.11.2026) iş emrinden");
    assert.deepEqual(ozellikKaynagi("Kepek", [], ie).ozellikler, [{ ad: "Nişasta", deger: "en az %14" }]);
  });
  it("sipariş formu iş emrinden önce gelir; yoksa standart; o da yoksa boş", () => {
    const f = [{ no: "SF-2026-0001", urun: "Buğday", tarih: "2026-11-01", urun_ozellikleri: [{ ad: "Hektolitre", deger: "77" }] }];
    assert.equal(ozellikKaynagi("Buğday", f, ie).kaynak, "form");
    assert.equal(ozellikKaynagi("Razmol", [], ie).kaynak, "standart");
    assert.equal(ozellikKaynagi("Bonkalit", [], ie).kaynak, null);
    assert.equal(ozellikKaynagi("", [], ie).kaynak, null);
  });
  it("elle değiştirilmiş tablo tespiti", () => {
    const a = [{ ad: "Rutubet", deger: "%14 En Çok" }];
    assert.equal(ozelliklerAyni(a, [{ ad: " Rutubet ", deger: "%14 En Çok" }]), true);
    assert.equal(ozelliklerAyni(a, [{ ad: "Rutubet", deger: "%13 En Çok" }]), false);
    assert.equal(ozelliklerAyni([...a, { ad: "", deger: "" }], a), true);
  });
});

describe("Sipariş formu: KDV yalnız Kırık Buğday'da dahil (03.12.2026)", () => {
  it("Kırık Buğday (her yazımıyla) -> KDV dahil; diğer ürünler -> + KDV", () => {
    for (const u of ["Kırık Buğday", "KIRIK BUĞDAY", " kırık  buğday ", "K.BUĞDAY"]) assert.equal(urunKdvDahil(u), true, u);
    for (const u of ["Buğday", "Razmol", "Kepek", "Bonkalit", "Kavuz", ""]) assert.equal(urunKdvDahil(u), false, u);
  });
});
