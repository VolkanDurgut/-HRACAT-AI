/**
 * Konsimento talimati "acente sisteminden verildi" isareti (07.12.2026): talimat cut-off'u tamam sayilir
 * (cutoff-utils, dashboard-akis, gunluk rapor). Veriler kurgusaldir.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { talimatCutoffTamamMi } from "@/lib/cutoff-utils";
import { dosyaAkisiHesapla } from "@/lib/dashboard-akis";
import { gunlukRaporHesapla } from "../supabase/functions/_shared/gunluk-rapor.ts";

test("talimatCutoffTamamMi: belge, Draft BL ya da harici isaret", () => {
  assert.equal(talimatCutoffTamamMi({}), false);
  assert.equal(talimatCutoffTamamMi({ konsimento_harici_tarihi: null }), false);
  assert.equal(talimatCutoffTamamMi({ konsimento_harici_tarihi: "2026-12-07T13:50:00Z" }), true);
  assert.equal(talimatCutoffTamamMi({ konsimento_dosya_url: "u" }), true);
  assert.equal(talimatCutoffTamamMi({ draft_bl_dosya_url: "u" }), true);
});

test("dosya akisi: harici isaret konsimento adimini tamamlar", () => {
  const temel = {
    rezervasyonlar: [{ konteyner_adedi: 1, booking_no: "KRG1", talimat_cutoff: "2026-12-08T10:00:00Z", beyanname_cutoff: null }],
    konteynerler: [{ dba_dosya_url: "u" }], faturaVar: true, konsimentoVar: false, draftBlVar: false,
  } as unknown as Parameters<typeof dosyaAkisiHesapla>[0];
  const once = dosyaAkisiHesapla(temel);
  assert.equal(once.adimlar.find((a) => a.anahtar === "konsimento")!.tamam, false);
  const sonra = dosyaAkisiHesapla({ ...temel, talimatHariciVar: true });
  const adim = sonra.adimlar.find((a) => a.anahtar === "konsimento")!;
  assert.equal(adim.tamam, true);
  assert.equal(adim.altEtiket, "Talimat sistemden verildi");
  assert.equal(sonra.talimat.tamam, true);
  assert.ok(!sonra.eksikler.includes("Konşimento talimatı verilmedi"));
});

test("gunluk rapor: isaretli dosyada talimat cut-off uyarisi yok", () => {
  const simdi = Date.parse("2026-12-07T13:43:00Z");
  const dosya = { id: "d1", dosya_no: "IHR-KURGU-1", alici_firma: "KURGU CO", marka: null, fatura_dosya_url: null, fatura_no: null, fatura_tarihi: null,
    varis_limani: null, konsimento_dosya_url: null, draft_bl_dosya_url: null, beyanname_dosya_url: null };
  const rez = [{ dosya_id: "d1", konteyner_adedi: 1, booking_no: "KRG1", gemi_adi: null, gemi_kalkis_tarihi: null,
    talimat_cutoff: "2026-12-08T10:00:00Z", beyanname_cutoff: null }];
  const once = gunlukRaporHesapla("2026-12-07", [dosya] as never, rez as never, [], [], simdi);
  assert.equal(once.cutoffUyarilari.length, 1);
  const sonra = gunlukRaporHesapla("2026-12-07", [{ ...dosya, konsimento_harici_tarihi: "2026-12-07T13:50:00Z" }] as never, rez as never, [], [], simdi);
  assert.equal(sonra.cutoffUyarilari.length, 0);
});
