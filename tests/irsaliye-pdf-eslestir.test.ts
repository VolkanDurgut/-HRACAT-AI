// Irsaliye PDF eslestirmesi (10.12.2026). KURGU veri: numara / id'ler uydurmadir.
import { test } from "node:test";
import assert from "node:assert/strict";
import { dosyaAdindanIrsaliyeNo, pdfleriEslestir } from "../lib/ic-piyasa/irsaliye-pdf-eslestir";

test("dosya adindan irsaliye numarasi", () => {
  assert.equal(dosyaAdindanIrsaliyeNo("ABC2026000000101.pdf"), "ABC2026000000101");
  assert.equal(dosyaAdindanIrsaliyeNo("abc2026000000101-1.pdf"), "ABC2026000000101");
  assert.equal(dosyaAdindanIrsaliyeNo("KURGU-URUN-ABC2026000000102.pdf"), "ABC2026000000102");
  assert.equal(dosyaAdindanIrsaliyeNo("11-DEPO-ABC2026000000103.pdf"), "ABC2026000000103");
  assert.equal(dosyaAdindanIrsaliyeNo("ABC20260000001044.pdf"), null, "14 hane: yanlis eslesme olmamali");
  assert.equal(dosyaAdindanIrsaliyeNo("tarama.pdf"), null);
});

test("yalniz PDF'siz kayitla, bir kez eslesir", () => {
  const kayitlar = [
    { id: "k1", irsaliye_no: "ABC2026000000101", irsaliye_dosya_yolu: null },
    { id: "k2", irsaliye_no: "ABC2026000000102", irsaliye_dosya_yolu: "s/irsaliye/e/1.pdf" },
    { id: "k3", irsaliye_no: "abc 2026000000103", irsaliye_dosya_yolu: null },
  ];
  const es = pdfleriEslestir(["ABC2026000000101", "ABC2026000000102", "ABC2026000000101", "ABC2026000000103", "ABC2026000000999", null], kayitlar);
  assert.equal(es[0].kayit?.id, "k1");
  assert.equal(es[1].kayit, null);
  assert.equal(es[1].mesaj, "Bu irsaliyenin PDF'i zaten var");
  assert.equal(es[2].kayit, null);
  assert.equal(es[2].mesaj, "Aynı irsaliye iki kez seçildi");
  assert.equal(es[3].kayit?.id, "k3", "bosluk / harf buyuklugu farki eslesmeyi bozmaz");
  assert.equal(es[4].mesaj, "Bu iş emrinde PDF'siz böyle bir araç yok");
  assert.equal(es[5].mesaj, "İrsaliye numarası bulunamadı");
});
