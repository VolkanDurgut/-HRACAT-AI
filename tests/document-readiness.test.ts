/**
 * Evrak hazirlik kontrolleri (lib/document-readiness.ts). Ders (28.10.2026): tarim belgelerinde (4-5-6) TO ORDER
 * yazilmaz; consignee TO ORDER ise notify gerekir.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  konsimentoKonteynerleriHazir as hazir,
  checkCertificateOfOriginReadiness, checkCommercialInvoiceReadiness, checkPackingListReadiness,
} from "@/lib/document-readiness";

test("Konşimento: aynı proformanın diğer dosyası veya fazla ekipman eksiği kapatmaz", () => {
  const a = { id: "a", dosya_id: "d", konteyner_adedi: 1 };
  const b = { ...a, id: "b" };
  const x = { id: "x", dosya_id: "d", rezervasyon_id: "a", konteyner_no: "TEST0000001" };
  const y = { ...x, id: "y", rezervasyon_id: "b", konteyner_no: "TEST0000002" };
  assert.equal(hazir("d", [a], [x]), true);
  assert.equal(hazir("d", [a], [{ ...x, rezervasyon_id: null }]), true);
  assert.equal(hazir("d", [a], [{ ...x, rezervasyon_id: "yabanci" }]), false);
  assert.equal(hazir("d", [a], [x, { ...y, rezervasyon_id: "a" }]), false);
  assert.equal(hazir("d", [], []), false);
  assert.equal(hazir("d", [a, { ...b, konteyner_adedi: 0 }], [x]), false);
  assert.equal(hazir("d", [a, { ...b, dosya_id: "d2" }], [x, y]), false);
  assert.equal(hazir("d", [a, b], [x, y]), true);
  for (const fark of [{ dosya_id: "d2" }, { rezervasyon_id: "a" }, { rezervasyon_id: null },
    { konteyner_no: " " }, { konteyner_no: "test 0000001" }, { id: "x" }]) {
    assert.equal(hazir("d", [a, b], [x, { ...y, ...fark }]), false, JSON.stringify(fark));
  }
  assert.equal(hazir("d", [a, { ...b, konteyner_adedi: NaN }], [x]), false);
});

test("Konşimento: kısmi sevkiyatın kendi adedi, tekrar ve kayıt kaldırılması", () => {
  const r = { id: "r", dosya_id: "d", konteyner_adedi: 2 };
  const x = { id: "x", dosya_id: "d", rezervasyon_id: "r", konteyner_no: "TEST0000001" };
  const liste = [x, { ...x, id: "y", konteyner_no: "TEST0000002" }];
  const kontrol = () => hazir("d", [r], liste);
  assert.equal(kontrol(), true);
  assert.equal(kontrol(), true);
  liste.pop();
  assert.equal(kontrol(), false);
  liste.pop();
  assert.equal(kontrol(), false);
});
import type { Dosya, Konteyner, Rezervasyon } from "@/lib/supabase";

const dosya = (x: Record<string, unknown>) => x as unknown as Dosya;
const rez = (x: Record<string, unknown>) => x as unknown as Rezervasyon;
const kont = (x: Record<string, unknown>) => x as unknown as Konteyner;

const tamFatura = {
  fatura_no: "FT-1", fatura_tarihi: "2026-11-01", alici_firma: "ORNEK ALICI", alici_adresi: "ADRES", consignee: "ORNEK ALICI",
  hesap_adi: "H", banka: "B", swift: "S", iban: "TR00", urun_detaylari: [{ miktar_mts: 1 }],
};

test("commercial invoice: tam dosya hazir, eksikler adlariyla", () => {
  assert.deepEqual(checkCommercialInvoiceReadiness(dosya(tamFatura), [], []), { hazir: true, eksikler: [] });
  const r = checkCommercialInvoiceReadiness(dosya({ ...tamFatura, iban: null, urun_detaylari: [] }), [], []);
  assert.equal(r.hazir, false);
  assert.deepEqual(r.eksikler, ["IBAN", "Ürün Detayları"]);
});

test("packing list: konteyner basina net / brut / kap adedi", () => {
  const d = dosya(tamFatura);
  const rz = [rez({ gemi_adi: "G", sefer_no: "S" })];
  assert.equal(checkPackingListReadiness(d, rz, []).eksikler.includes("Konteyner Bilgileri"), true);
  const r = checkPackingListReadiness(d, rz, [kont({ net_agirlik_kg: 1, brut_agirlik_kg: 2, pieces: 3 }), kont({ net_agirlik_kg: 1, brut_agirlik_kg: null, pieces: 3 })]);
  assert.deepEqual(r.eksikler, ["Brüt Ağırlık (bir veya daha fazla konteynerde eksik)"]);
});

test("mense sahadetnamesi: TO ORDER consignee notify olmadan eksik, notify ile hazir", () => {
  const temel = { urun_tanimi: "UN", ambalaj: "25 KG", lot_no: "L1", alici_firma: null, alici_adresi: null };
  const rz = [rez({ booking_no: "BK" })];
  const k = [kont({ net_agirlik_kg: 1, brut_agirlik_kg: 2 })];
  const eksik = checkCertificateOfOriginReadiness(dosya({ ...temel, consignee: "TO THE ORDER OF ORNEK BANKA", ham_veri: { notify: ["SAME AS CONSIGNEE"] } }), rz, k);
  assert.deepEqual(eksik.eksikler, ["Notify (consignee TO ORDER; notify bilgisi yok)"]);
  const hazir = checkCertificateOfOriginReadiness(dosya({ ...temel, consignee: "TO ORDER", ham_veri: { notify: ["ORNEK NOTIFY LTD"] } }), rz, k);
  assert.equal(hazir.hazir, true);
  const yok = checkCertificateOfOriginReadiness(dosya({ ...temel, consignee: null }), rz, k);
  assert.equal(yok.eksikler[0], "Consignee (konşimento talimatı eklenmemiş)");
});
