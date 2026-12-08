/**
 * 08.12.2026 KISMI REZERVASYON IKI SATIR (siparis_listesi_veri r1 / r2): ana satir + turetilmis '#rez' / '#kalan' satir.
 * Excel'de Durum isareti; sistemin kendi Excel'i geri aktarilinca turetilmis satir atlanir, ana satirin adedi yazilmaz.
 * Kurgusal veri.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { siparisSayfasi } from "@/supabase/functions/_shared/siparis-xlsx";
import { excelGunu, slStil, SL_TON_RENGI, XS, type XlsxSayfa, type SlTon } from "@/supabase/functions/_shared/xlsx-yaz";
import { BOLUM_ETIKETI, bolumTuru, siparisNormalize, turetilmisSatir, type SiparisSatiri } from "@/supabase/functions/_shared/siparis-liste";
import { siparisSayfasiniCoz } from "@/lib/siparis/siparis-excel";
import { rezervasyonHedefi } from "@/lib/siparis/plan-rezervasyon";
import type { HamSayfa, HucreDegeri } from "@/lib/siparis/xlsx-oku";
import type { PlanSatiri } from "@/lib/siparis/liste";

const s = (k: Record<string, unknown>): SiparisSatiri => siparisNormalize({ kaynak: "excel", ...k });

// KURGU1: 40 konteynerlik siparisin 20'si dosyada (r2) -> ana 20 rezervasyonlu + '#kalan' 20
// KURGU2: 3 konteynerlik siparisin 2'si booking'li (r1) -> ana 1 on odeme + '#rez' 2
const LISTE = [
  s({ anahtar: "excel:k1", sira: 1, proforma_no: "KURGU1", firma: "KURGU A", konteyner: 20, miktar_mt: 500, tutar: 100000, durum: "rezervasyonlu", dosya_no: "IHR-K-1", booking_no: "TSTBK1", etd: "2026-12-17", on_odeme: true }),
  s({ anahtar: "excel:k1#kalan", sira: 1, proforma_no: "KURGU1", firma: "KURGU A", konteyner: 20, miktar_mt: 500, tutar: 100000, durum: "on_odeme_alindi", on_odeme: true, bekleyen_konteyner: 20 }),
  s({ anahtar: "excel:k2", sira: 2, proforma_no: "KURGU2", firma: "KURGU B", konteyner: 1, miktar_mt: 25, tutar: 10000, durum: "on_odeme_alindi", on_odeme: true, bekleyen_konteyner: 1 }),
  s({ anahtar: "excel:k2#rez", sira: 2, proforma_no: "KURGU2", firma: "KURGU B", konteyner: 2, miktar_mt: 50, tutar: 20000, durum: "rezervasyonlu", booking_no: "TSTBK2", etd: "2026-12-20", on_odeme: true }),
  s({ anahtar: "excel:k3", sira: 3, proforma_no: "KURGU3", firma: "KURGU C", konteyner: 2, miktar_mt: 50, tutar: 9000, durum: "on_odeme_alindi", on_odeme: true, bekleyen_konteyner: 2 }),
];

function hamSayfa(sayfa: XlsxSayfa, ad: string): HamSayfa {
  const renk = (st: number | undefined): string | null => {
    if (st === XS.slBolum || st === XS.slAltBaslik || st === XS.slToplam) return "D9E1F2";
    if (st === XS.slBaslik || st === XS.slHafta) return "1F3864";
    for (const t of Object.keys(SL_TON_RENGI) as SlTon[]) {
      for (const tur of ["metin", "orta", "para", "tamSayi", "tarih"] as const) if (st === slStil(t, tur)) return SL_TON_RENGI[t];
    }
    return null;
  };
  return {
    ad,
    satirlar: sayfa.satirlar.map((r, i) => [i + 1, r.map((h): HucreDegeri => (h?.v instanceof Date ? excelGunu(h.v) : (h?.v ?? null) as HucreDegeri)),
      renk(r[0]?.s)] as [number, HucreDegeri[], string | null]).filter((r) => r[1].some((v) => v !== null && v !== "")),
  };
}

test("bolumTuru / turetilmisSatir / etiket", () => {
  const a = new Set(LISTE.map((x) => x.anahtar));
  assert.equal(bolumTuru("excel:k1", a), "ana");
  assert.equal(bolumTuru("excel:k1#kalan", a), "kalan");
  assert.equal(bolumTuru("excel:k2#rez", a), "rez");
  assert.equal(bolumTuru("excel:k3", a), null);
  assert.equal(turetilmisSatir("excel:k2#rez"), true);
  assert.equal(turetilmisSatir("excel:k2"), false);
  assert.equal(BOLUM_ETIKETI.rez, "Booking'li kısım");
});

test("kalan satirdan rezervasyon girilemez (Sevkiyat aç)", () => {
  const plan = { kaynak: "siparis", anahtar: "siparis:excel:00000000-0000-0000-0000-000000000001#kalan", dosya_id: null } as unknown as PlanSatiri;
  const h = rezervasyonHedefi(plan, null);
  assert.equal(h.tur, "yok");
  assert.match(h.tur === "yok" ? h.neden : "", /Sevkiyat aç/);
  const normal = { kaynak: "siparis", anahtar: "siparis:excel:00000000-0000-0000-0000-000000000001", dosya_id: null } as unknown as PlanSatiri;
  assert.equal(rezervasyonHedefi(normal, null).tur, "plan_yeni");
});

test("Excel: Durum isareti; geri aktarimda turetilmis satir atlanir, ana satirin adedi yazilmaz", () => {
  const sayfa = siparisSayfasi(LISTE, "Sipariş Listesi");
  const durumSutunu = (sayfa.satirlar[0] as { v: unknown }[]).findIndex((h) => h?.v === "Durum");
  const durumlar = sayfa.satirlar.slice(1).map((r) => String((r[durumSutunu] as { v?: unknown } | null)?.v ?? "")).filter(Boolean);
  assert.ok(durumlar.includes("Rezervasyonlu · kısmi"), durumlar.join(" | "));
  assert.ok(durumlar.includes("Ön ödeme alındı · bölünmüş"), durumlar.join(" | "));
  assert.ok(durumlar.includes("Rezervasyonlu · bölünmüş"), durumlar.join(" | "));
  assert.ok(durumlar.includes("Ön ödeme alındı · kısmi"), durumlar.join(" | "));
  assert.ok(durumlar.includes("Ön ödeme alındı"), durumlar.join(" | "));

  const geri = siparisSayfasiniCoz([hamSayfa(sayfa, "Sipariş Listesi")]);
  assert.equal(geri.satirlar.length, 3, JSON.stringify(geri.satirlar.map((x) => x.proforma_no)));
  const k1 = geri.satirlar.find((x) => x.proforma_no === "KURGU1")!;
  assert.equal(k1.konteyner, null);
  assert.equal(k1.miktar_mt, null);
  assert.equal(k1.tutar, null);
  const k2 = geri.satirlar.find((x) => x.proforma_no === "KURGU2")!;
  assert.equal(k2.konteyner, null);
  const k3 = geri.satirlar.find((x) => x.proforma_no === "KURGU3")!;
  assert.equal(k3.konteyner, 2);
  assert.equal(k3.tutar, 9000);
});

test("Ana Panel'de yuklemesi suren sevkiyat: rezervasyonlu satir mavi bolumde sari + isaret", async () => {
  const { satirTonu, YUKLEME_DEVAM_ISARETI } = await import("@/supabase/functions/_shared/siparis-xlsx");
  const { yuklemeDevamMi } = await import("@/supabase/functions/_shared/siparis-liste");
  const yuklemede = new Set(["IHR-K-1"]);
  assert.equal(yuklemeDevamMi(LISTE[0], yuklemede), true);
  assert.equal(satirTonu(LISTE[0], yuklemede), "sari");
  assert.equal(satirTonu(LISTE[0]), "mavi");
  assert.equal(satirTonu(LISTE[2], yuklemede), "sari"); // on odeme alindi zaten sari (baska bolum)
  assert.equal(yuklemeDevamMi(LISTE[3], yuklemede), false); // dosyasiz booking'li satir
  const sayfa = siparisSayfasi(LISTE, "Sipariş Listesi", undefined, yuklemede);
  const ds = (sayfa.satirlar[0] as { v: unknown }[]).findIndex((h) => h?.v === "Durum");
  const satir = sayfa.satirlar.find((r) => (r[0] as { v?: unknown } | null)?.v === "KURGU1" && String((r[ds] as { v?: unknown })?.v).startsWith("Rezervasyonlu"))!;
  assert.equal(String((satir[ds] as { v?: unknown }).v), `Rezervasyonlu · kısmi · ${YUKLEME_DEVAM_ISARETI}`);
  assert.equal((satir[0] as { s?: number }).s, slStil("sari", "metin"));
  // bolum: hala rezervasyon (mavi) bolumu; geri aktarimda durum yesil degil -> rezervasyonlu kalir
  const geri = siparisSayfasiniCoz([hamSayfa(sayfa, "Sipariş Listesi")]);
  assert.equal(geri.satirlar.find((x) => x.proforma_no === "KURGU1")?.konteyner, null);
});

test("Booking sutunu (08.12.2026 BL NO kalkti): rezervasyonlu satirda booking; blNoGosterimi kurali ayni", async () => {
  const { blNoGosterimi } = await import("@/supabase/functions/_shared/siparis-liste");
  assert.equal(blNoGosterimi({ bl_no: null, booking_no: "TSTBK2", durum: "rezervasyonlu" }), "TSTBK2");
  assert.equal(blNoGosterimi({ bl_no: "BLX1", booking_no: "TSTBK2", durum: "rezervasyonlu" }), "BLX1");
  assert.equal(blNoGosterimi({ bl_no: null, booking_no: "TSTBK3", durum: "bl_eksik" }), null);
  assert.equal(blNoGosterimi({ bl_no: null, booking_no: null, durum: "on_odeme_alindi" }), null);
  const sayfa = siparisSayfasi(LISTE, "Sipariş Listesi");
  const bas = sayfa.satirlar[0] as { v: unknown }[];
  assert.ok(!bas.some((h) => h?.v === "BL NO" || h?.v === "Dosya No"));
  const bl = bas.findIndex((h) => h?.v === "Booking");
  const rez = sayfa.satirlar.find((r) => (r[0] as { v?: unknown } | null)?.v === "KURGU2" && (r[bl] as { v?: unknown } | null)?.v);
  assert.equal((rez![bl] as { v?: unknown }).v, "TSTBK2");
});
