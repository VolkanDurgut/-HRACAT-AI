import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { okumayiIzle } from "@/lib/okumayi-izle";
import { dosyayaGoreGrupla } from "@/lib/dosya-gruplama";
import { kapatmaAciklamasi } from "@/lib/ic-piyasa/is-emri";
import { Acilir, Kutu } from "@/components/pazar/yukleme-ozeti";

test("Tarih, şirket veya yenileme değişince eski başarı ve hata yeni okumaya karışmaz", async () => {
  const olaylar: (string | null)[] = [];
  const bitir = (sonuc: string | null) => olaylar.push(sonuc);
  let tamamla!: (s: string) => void;
  const eski = new Promise<string>((resolve) => { tamamla = resolve; });
  const birak = okumayiIzle(eski, bitir);
  birak();
  const hata = okumayiIzle(Promise.reject<string>(new Error("sentetik")), bitir);
  hata();
  await Promise.resolve();
  assert.deepEqual(olaylar, []);
  okumayiIzle(Promise.resolve("yeni"), bitir);
  tamamla("eski");
  await eski;
  assert.deepEqual(olaylar, ["yeni"]);
});

test("Navlun okumasında başarılı boş liste ile sorgu hatası ayrılır", async () => {
  const sonuclar: (number[] | null)[] = [];
  const bitir = (liste: number[] | null) => sonuclar.push(liste);
  okumayiIzle(Promise.resolve<number[]>([]), bitir);
  okumayiIzle(Promise.reject<number[]>(new Error("sentetik")), bitir);
  await Promise.resolve();
  assert.deepEqual(sonuclar, [[], null]);
});

// Ekran bağlantıları için kaynak sözleşmeleri. Tarayıcı etkileşimleri ayrıca sınanmalı.
test("Plan dışı okumama, tek çağrı noktası ve genel yenileme korunur", () => {
  const s = readFileSync("app/siparisler/page.tsx", "utf8");
  assert.match(s, /sekme !== "plan" \|\| !teklifAnahtari \|\| guncelTeklif/);
  assert.equal(s.split("sonNavlunTeklifleriOku()").length - 1, 1);
  assert.match(s, /teklifleriYenile\(\); void yukle\(\)/);
  assert.match(s, /return okumayiIzle\(teklifOkuma\.current\.istek/);
});

test("Araç okuması kullanıcı, şirket, tarih ve yenileme ile sınırlandırılır", () => {
  const s = readFileSync("app/arac-atama/page.tsx", "utf8");
  assert.match(s, /return okumayiIzle\(aracAtamaVeri<Veri>\(tarih\)/);
  assert.match(s, /\[loading, rol, yetkili, companyId, user\?\.id, tarih, yenileme\]/);
});

test("ETA alanını yalnız başarı kapatır, yeni giriş ve bilinçli iptal korunur", () => {
  const s = readFileSync("app/etd-eta/page.tsx", "utf8");
  const kayit = s.split("const handleEtaKaydet =")[1].split("\n  };")[0];
  assert.equal(kayit.split("setEditingEta(").length - 1, 1);
  assert.match(kayit, /if \(hata\) [^]*?else \{[^]*?setEditingEta\(\(aktif\) => aktif === editingEta \? null : aktif\);[^]*?catch/);
  assert.match(s, /onClick=\{\(\) => setEditingEta\(null\)\}/);
});

test("Dosya grupları filtreyle aynı sırada, tekrarlı ve eksik satırlar korunur", () => {
  const a = { dosya_id: "a", n: 2 };
  const satirlar = [a, { dosya_id: "b", n: 1 }, { dosya_id: "a", n: 3 }, a];
  const gruplar = dosyayaGoreGrupla(satirlar);
  for (const id of ["b", "a", "c"]) {
    assert.deepEqual(gruplar.get(id) ?? [], satirlar.filter((s) => s.dosya_id === id));
  }
  assert.equal(dosyayaGoreGrupla(null).size, 0);
});

test("Pazar özeti sıfırı gösterir, boş bölüm gizlidir, dolu bölüm kapalı başlar", () => {
  const kutu = renderToStaticMarkup(React.createElement(Kutu, { etiket: "Örnek", deger: 0, testId: "ozet" }));
  assert.match(kutu, /data-testid="ozet"/);
  assert.match(kutu, />0<\/p>/);
  const bolum = (adet: number) => renderToStaticMarkup(React.createElement(Acilir, { baslik: "Örnek", adet } as React.ComponentProps<typeof Acilir>, "içerik"));
  assert.equal(bolum(0), "");
  assert.match(bolum(1), /aria-expanded="false"/);
  assert.doesNotMatch(bolum(1), /içerik/);
});

test("İş emri kapatma açıklaması devir, hedef türü ve araç varlığını ayırır", () => {
  const kg = kapatmaAciklamasi({ hedef_tur: "kg", hedef_kg: 100, hedef_arac: null, devir_kg: 20 }, [{ net_kg: 80 }]);
  assert.match(kg, /Yüklenen 100 kg \/ hedef 100 kg\. Müşteriye/);
  const arac = kapatmaAciklamasi({ hedef_tur: "arac", hedef_kg: null, hedef_arac: 2 }, []);
  assert.match(arac, /Yüklenen 0 araç \/ hedef 2 araç\. Araç yüklenmediği için müşteriye mesaj hazırlanmaz/);
});
