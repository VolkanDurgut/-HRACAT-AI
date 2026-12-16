/**
 * 02.12.2026 Siparis Listesi / Yukleme Plani Excel'i (kullanici: "kusursuz, hatasiz, nizami; kaymalar olmamali; profesyonel
 * renklendirme"; "eski bir yukleme orada ne isi var?"; "bazi satirlar neden digerlerinden buyuk?"). Veriler KURGU.
 *  - sabit satir yuksekligi, hucrede satir sonu yok
 *  - satir tonu: sevk / BL eksik yesil (ice aktarma sevk edildi tanir), rezervasyonlu mavi, on odeme sari; bantlar yesil degil
 *  - sistemin kendi Excel'i geri aktarilinca durumlar ayni (bant uyarisiz atlanir); plan hafta basligina ek yazilmaz
 *  - sistem satiri (Excel'de sirasi yok) listenin sonuna degil ETD'sine gore yerlesir
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { siparisSayfasi, planSayfasi, tekSatir, siparisTonu } from "@/supabase/functions/_shared/siparis-xlsx";
import { xlsxParcalari, excelGunu, slStil, SL_TON_RENGI, XS, type XlsxSayfa, type SlTon } from "@/supabase/functions/_shared/xlsx-yaz";
import { etdIleYerlestir, siparisNormalize, planNormalize, type SiparisSatiri } from "@/supabase/functions/_shared/siparis-liste";
import { siparisSayfasiniCoz, yesilMi } from "@/lib/siparis/siparis-excel";
import { planSayfalariniCoz } from "@/lib/siparis/plan-excel";
import type { HamSayfa, HucreDegeri } from "@/lib/siparis/xlsx-oku";

const s = (k: Record<string, unknown>): SiparisSatiri => siparisNormalize({ kaynak: "excel", konteyner: 2, miktar_mt: 50, ...k });

const LISTE = [
  s({ anahtar: "a", sira: 1, proforma_no: "KURGU010126", firma: "KURGU A", durum: "sevk_edildi", bl_no: "TSTBL0001", etd: "2026-01-10" }),
  s({ anahtar: "b", sira: 2, proforma_no: "KURGU020126 &\nKURGU030126", firma: "KURGU B", durum: "bl_eksik", etd: "2026-03-10", urun: "PREMIUM FLOUR\n(Moisture 14% max)" }),
  s({ anahtar: "c", sira: 3, proforma_no: "KURGU040126", firma: "KURGU C", durum: "rezervasyonlu", bl_no: "TSTBK0001\nTSTBK0002", etd: "2026-06-10" }),
  s({ anahtar: "d", sira: null, kaynak: "sistem", proforma_no: "KURGU050126", firma: "KURGU D", durum: "sevk_edildi", bl_no: "TSTBL0009", etd: "2026-02-15" }),
  s({ anahtar: "e", sira: 4, proforma_no: "KURGU060126", firma: "KURGU E", durum: "on_odeme_alindi" }),
  s({ anahtar: "f", sira: null, kaynak: "sistem", proforma_no: "KURGU070126", firma: "KURGU F", durum: "onay_bekliyor" }),
];

/** XlsxSayfa -> ice aktarmanin okudugu ham satirlar (A hucresinin dolgu rengi stilinden) */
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

test("satir tonu ve ice aktarma yesili: yalniz sevk / BL eksik yesil", () => {
  assert.equal(siparisTonu("sevk_edildi"), "yesil");
  assert.equal(siparisTonu("bl_eksik"), "yesil");
  assert.equal(siparisTonu("rezervasyonlu"), "mavi");
  assert.equal(siparisTonu("on_odeme_alindi"), "sari");
  assert.equal(siparisTonu("iptal"), "gri");
  assert.equal(siparisTonu("onay_bekliyor"), "beyaz");
  assert.equal(yesilMi(SL_TON_RENGI.yesil), true);
  for (const r of [SL_TON_RENGI.mavi, SL_TON_RENGI.sari, SL_TON_RENGI.gri, "D9E1F2", "1F3864"]) assert.equal(yesilMi(r), false, r as string);
});

test("hucrede satir sonu yok; sabit satir yuksekligi; baslik 30, bant 22, veri 18", () => {
  assert.equal(tekSatir("KURGU020126 &\nKURGU030126"), "KURGU020126 & KURGU030126");
  assert.equal(tekSatir("TSTBK0001\nTSTBK0002"), "TSTBK0001 / TSTBK0002");
  assert.equal(tekSatir("A,\n B"), "A, B");
  const sayfa = siparisSayfasi(LISTE);
  for (const r of sayfa.satirlar) for (const h of r) if (typeof h?.v === "string") assert.ok(!/[\r\n]/.test(h.v), `satir sonu: ${h.v}`);
  assert.equal(sayfa.varsayilanYukseklik, 18);
  assert.equal(sayfa.satirYukseklik?.[0], 30);
  const xml = xlsxParcalari([sayfa]).find((x) => x.yol === "xl/worksheets/sheet1.xml")!.icerik;
  const satirlar = xml.match(/<row [^>]*>/g) || [];
  assert.equal(satirlar.length, sayfa.satirlar.length);
  for (const r of satirlar) assert.match(r, /ht="(18|22|30|8)" customHeight="1"/);
  // veri satirlarinda metin hucresi kaydirmaz (wrapText yalniz baslikta)
  const stil = xlsxParcalari([sayfa]).find((x) => x.yol === "xl/styles.xml")!.icerik;
  const xf = stil.match(/<cellXfs[\s\S]*<\/cellXfs>/)![0].match(/<xf [\s\S]*?(?:\/>|<\/xf>)/g)!;
  assert.equal(xf.length, 158); // 08.12.2026 +34 navlun sablonu stili (100..133) + 20 para birimli siparis stili (134..153); 16.12.2026 +4 ic piyasa sari (154..157); 75..99 degismedi
  assert.match(xf[XS.slBaslik], /wrapText="1"/);
  for (let i = 75; i < 100; i++) assert.doesNotMatch(xf[i], /wrapText/);
  assert.match(xf[slStil("yesil", "metin")], /fillId="17"/);
});

test("bolumler bantli; sistem satiri ETD'sine gore yerlesir; durum ayni tonla", () => {
  const sayfa = siparisSayfasi(LISTE);
  const a = sayfa.satirlar.map((r) => String(r[0]?.v ?? ""));
  assert.match(a[1], /^REZERVASYONU ALINAN VE SEVK EDİLEN SİPARİŞLER  ·  4 SİPARİŞ · 8 KONTEYNER$/);
  // sira: a (01.10) -> d (sistem, 15.02) -> b (10.03) -> c
  assert.deepEqual(a.slice(2, 6), ["KURGU010126", "KURGU050126", "KURGU020126 & KURGU030126", "KURGU040126"]);
  assert.equal(sayfa.satirlar[2][0]?.s, slStil("yesil", "metin"));
  assert.equal(sayfa.satirlar[5][0]?.s, slStil("mavi", "metin"));
  assert.ok(a.some((x) => x.startsWith("ÖN ÖDEMESİ ALINMIŞ")));
  assert.ok(sayfa.birlestir?.includes("A2:N2"));
  // ETD'siz sistem satiri sonda
  const l = etdIleYerlestir([
    s({ anahtar: "1", sira: 1, durum: "sevk_edildi", etd: "2026-01-01" }),
    s({ anahtar: "2", sira: null, kaynak: "sistem", durum: "sevk_edildi", etd: null }),
    s({ anahtar: "3", sira: 2, durum: "sevk_edildi", etd: "2026-05-01" }),
    s({ anahtar: "4", sira: null, kaynak: "sistem", durum: "sevk_edildi", etd: "2026-09-01" }),
  ]);
  assert.deepEqual(l.map((x) => x.anahtar), ["1", "3", "4", "2"]);
});

test("geri aktarma: sistemin kendi Excel'i ayni durumlari verir, bant uyarisiz atlanir", () => {
  const sonuc = siparisSayfasiniCoz([hamSayfa(siparisSayfasi(LISTE), "Sipariş Listesi")]);
  const durum = Object.fromEntries(sonuc.satirlar.map((x) => [x.proforma_no, x.durum]));
  assert.equal(durum["KURGU010126"], "sevk_edildi");
  assert.equal(durum["KURGU050126"], "sevk_edildi");
  assert.equal(durum["KURGU020126 & KURGU030126"], "bl_eksik");
  assert.equal(durum["KURGU040126"], "rezervasyonlu");
  assert.equal(durum["KURGU060126"], "on_odeme_alindi");
  assert.equal(durum["KURGU070126"], "onay_bekliyor");
  assert.deepEqual(sonuc.uyarilar, []);
});

test("yukleme plani: hafta ici ardiyesiz sirasi, tonlar, sabit yukseklik, hafta basligi geri aktarmada eksiz", () => {
  const p = (k: Record<string, unknown>) => planNormalize({ kaynak: "excel", konteyner: 2, hafta: 50, yil: 2026, ...k });
  const plan = planSayfasi([
    p({ anahtar: "p1", musteri: "KURGU X", booking_no: "TSTBK1001", ardiyesiz_giris: "2026-12-10", etd: "2026-12-14", sira: 1 }),
    p({ anahtar: "p2", musteri: "KURGU Y", booking_no: "TSTBK1002", ardiyesiz_giris: "2026-12-07", etd: "2026-12-13", sira: 2, cinsi: "SUPER BAKER\nFLOUR" }),
    p({ anahtar: "p3", musteri: "KURGU Z", booking_no: "TSTBK1003", ardiyesiz_giris: "2026-11-02", etd: "2026-11-05", hafta: 45, sira: 3 }),
  ], "Yükleme Planı", "2026-12-02");
  const musteriler = plan.satirlar.map((r) => r[0]?.v).filter((v) => typeof v === "string" && v.startsWith("KURGU"));
  assert.deepEqual(musteriler, ["KURGU Z", "KURGU Y", "KURGU X"], "hafta 45, sonra hafta 50 ardiyesiz 07.12 -> 10.12");
  const z = plan.satirlar.find((r) => r[0]?.v === "KURGU Z")!;
  const y = plan.satirlar.find((r) => r[0]?.v === "KURGU Y")!;
  assert.equal(z[0]?.s, slStil("yesil", "metin"), "ETD'si gecen yesil");
  assert.equal(y[0]?.s, slStil("beyaz", "metin"));
  assert.equal(y[1]?.v, "SUPER BAKER / FLOUR");
  assert.equal(plan.varsayilanYukseklik, 18);
  const sonuc = planSayfalariniCoz([hamSayfa(plan, "2026")]);
  const yy = sonuc.satirlar.find((x) => x.booking_no === "TSTBK1002")!;
  assert.equal(yy.hafta, 50);
  assert.equal(yy.hafta_baslik, "50.HAFTA (06 ARALIK - 12 ARALIK)");
});
