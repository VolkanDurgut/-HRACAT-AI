/**
 * Ic Piyasa OZET -> DETAY duzeni (16.12.2026). Yalniz on yuz; kaynak sozlesmeleri + acilis yolu. KURGU veri yok.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ilkErisilebilirSayfa } from "@/lib/yetki-utils";

const oku = (p: string) => readFileSync(p, "utf8").replace(/\r\n/g, "\n");

test("acilis: ic_piyasa yetkisi -> Ozet (rapor); yalniz ic_alis -> Alis", () => {
  assert.equal(ilkErisilebilirSayfa({ ic_piyasa: true }), "/ic-piyasa/rapor");
  assert.equal(ilkErisilebilirSayfa({ ic_alis: true }), "/ic-piyasa/alis");
  const menu = oku("components/sidebar.tsx");
  assert.match(menu, /if \(y\.ic_piyasa\) return \[\{ label: "İç Piyasa", href: "\/ic-piyasa\/rapor"/);
  assert.match(menu, /if \(y\.ic_alis\) return \[\{ label: "İç Piyasa", href: "\/ic-piyasa\/alis"/);
});

test("sekmeler: Ozet / Is Emirleri / Alis ana; digerleri 'Diger' menusunde, hicbir sayfa kaybolmadi", () => {
  const s = oku("components/ic-piyasa-sekmeler.tsx");
  const ana = s.slice(s.indexOf("const ANA_SEKMELER"), s.indexOf("const DIGER_SEKMELER"));
  const diger = s.slice(s.indexOf("const DIGER_SEKMELER"), s.indexOf("export function icSekmeAktifMi"));
  for (const h of ["/ic-piyasa/rapor", "/ic-piyasa/is-emirleri", "/ic-piyasa/alis"]) assert.ok(ana.includes(`href: "${h}"`), h);
  for (const h of ["/ic-piyasa/siparis-formu", "/ic-piyasa/siparis-yukle", "/ic-piyasa/gemi", "/ic-piyasa/bildirimler", "/ic-piyasa/musteriler", "href: \"/ic-piyasa\","]) {
    assert.ok(diger.includes(h.startsWith("href") ? h : `href: "${h}"`), h);
  }
  // Bildirim rozeti korunur (Diger dugmesi + menu ici)
  assert.match(s, /ic_bildirimler/);
  assert.match(s, /bekleyen > 0 && !acik && rozet\(bekleyen\)/);
  assert.match(s, /href === "\/ic-piyasa\/bildirimler" && bekleyen > 0 && rozet\(bekleyen\)/);
});

test("Ozet sayfasi: ustte Excel Indir + Siparis Formu Olustur / Yukle; tablolarda Detay baglantilari", () => {
  const s = oku("app/ic-piyasa/rapor/page.tsx");
  const ust = s.slice(s.indexOf("<SayfaBasligi"), s.indexOf("<IcPiyasaSekmeler />"));
  assert.match(ust, /data-testid="rapor-excel"[\s\S]*Excel İndir/);
  assert.match(ust, /href="\/ic-piyasa\/siparis-formu"/);
  assert.match(ust, /href="\/ic-piyasa\/siparis-yukle"/);
  assert.match(s, /detay=\{\{ href: "\/ic-piyasa\/is-emirleri", etiket: "İş Emirleri" \}\}/);
  assert.match(s, /detay=\{\{ href: "\/ic-piyasa\/alis", etiket: "Alış" \}\}/);
  // Excel / PDF ciktilari ve hesaplar ayni fonksiyonlardan
  assert.match(s, /raporXlsx\(bugun, satis, alis, alisYetki\)/);
  assert.match(s, /oz\.ozetPdfOlustur\(jsPDF, oz\.ozetHesapla\(bugun, satis, alis, tamamlananGun\)\)/);
});

test("Ic Piyasa pencereleri ekrandan uzunsa ustu kesilmez (dikey ortalama tasmayi engelleyen kalip)", () => {
  const dosyalar = [
    "app/ic-piyasa/alis/page.tsx", "app/ic-piyasa/musteriler/page.tsx", "components/ic-alis-birlestir.tsx", "components/ic-gemi-pencereler.tsx",
    "components/ic-alis-siparis-form.tsx", "components/ic-gecmis-sevk-penceresi.tsx", "components/ic-alis-gecmis-teslim-penceresi.tsx",
    "components/ic-is-emri-form.tsx", "components/ic-siparis-formu-penceresi.tsx",
  ];
  for (const f of dosyalar) {
    const s = oku(f);
    assert.ok(!s.includes("items-start sm:items-center"), `${f}: eski ortalama kalibi`);
    assert.ok(s.includes("rounded-2xl border shadow-2xl my-8 sm:my-auto"), `${f}: guvenli ortalama`);
  }
  const f = oku("components/ic-is-emri-form.tsx");
  assert.match(f, /sticky top-0 z-10 rounded-t-2xl/);
  assert.match(f, /sticky bottom-0 z-10 rounded-b-2xl/);
});
