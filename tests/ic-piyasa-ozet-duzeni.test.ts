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

test("sekmeler: cubukta Ozet + Diger; Is Emirleri / Alis / siparis formu yalniz o sayfadayken (konum); hicbir sayfa kaybolmadi", () => {
  const s = oku("components/ic-piyasa-sekmeler.tsx");
  assert.match(s, /const OZET: Sekme = \{ href: "\/ic-piyasa\/rapor"/);
  const konum = s.slice(s.indexOf("const KONUM_SEKMELERI"), s.indexOf("const DIGER_SEKMELER"));
  const diger = s.slice(s.indexOf("const DIGER_SEKMELER"), s.indexOf("export function icSekmeAktifMi"));
  for (const h of ["/ic-piyasa/is-emirleri", "/ic-piyasa/alis", "/ic-piyasa/siparis-formu", "/ic-piyasa/siparis-yukle"]) assert.ok(konum.includes(`href: "${h}"`), h);
  for (const h of ["/ic-piyasa/gemi", "/ic-piyasa/bildirimler", "/ic-piyasa/musteriler"]) assert.ok(diger.includes(`href: "${h}"`), h);
  assert.ok(diger.includes('href: "/ic-piyasa",'), "Fiyat Formu");
  // Diger'de siparis formu olustur / yukle YOK (Ozet'te dugme olarak var)
  assert.ok(!diger.includes("siparis-formu") && !diger.includes("siparis-yukle"));
  // Konum sekmesi yalniz bulunulan sayfada; yalniz-Alis kullanicisinda Alis hep gorunur
  assert.match(s, /KONUM_SEKMELERI\.filter\(\(x\) => icSekmeAktifMi\(x\.href, pathname\) \|\| \(x\.href === "\/ic-piyasa\/alis" && !satisYetkisi\)\)/);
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
  assert.match(s, /detay=\{\{ href: "\/ic-piyasa\/is-emirleri", etiket: "Satış - Detay"/);
  assert.match(s, /detay=\{\{ href: "\/ic-piyasa\/alis", etiket: "Alış - Detay"/);
  // Excel / PDF ciktilari ve hesaplar ayni fonksiyonlardan
  assert.match(s, /raporXlsx\(bugun, satis, alis, alisYetki\)/);
  assert.match(s, /oz\.ozetPdfOlustur\(jsPDF, oz\.ozetHesapla\(bugun, satis, alis, tamamlananGun\)\)/);
});

test("Ic Piyasa pencereleri ekrandan uzunsa ustu kesilmez (dikey ortalama tasmayi engelleyen kalip)", () => {
  const dosyalar = [
    "app/ic-piyasa/alis/page.tsx", "app/ic-piyasa/musteriler/page.tsx", "components/ic-alis-birlestir.tsx", "components/ic-gemi-pencereler.tsx",
    "components/ic-alis-siparis-form.tsx", "components/ic-gecmis-sevk-penceresi.tsx", "components/ic-alis-gecmis-teslim-penceresi.tsx",
    "components/ic-siparis-formu-penceresi.tsx",
  ];
  for (const f of dosyalar) {
    const s = oku(f);
    assert.ok(!s.includes("items-start sm:items-center"), `${f}: eski ortalama kalibi`);
    assert.ok(s.includes("rounded-2xl border shadow-2xl my-8 sm:my-auto"), `${f}: guvenli ortalama`);
  }
  // Yeni Is Emri: pencere ekran yuksekligiyle sinirli, yalniz orta bolum kayar (baslik / Musteri / alt dugmeler hep gorunur)
  const f = oku("components/ic-is-emri-form.tsx");
  assert.ok(!f.includes("items-start sm:items-center"));
  assert.match(f, /rounded-2xl border shadow-2xl my-auto flex flex-col max-h-\[calc\(100dvh-2rem\)\]/);
  assert.match(f, /shrink-0 rounded-t-2xl/);
  assert.match(f, /flex-1 min-h-0 overflow-y-auto px-5 py-4 space-y-5/);
  assert.match(f, /shrink-0 rounded-b-2xl/);
});

test("siparis raporu Excel: %94 acilir; tamamlanan yesil, sevki / teslimi baslamis satir SARI, baslamamis boyasiz", async () => {
  const { raporSayfasi, raporSatirTonu } = await import("@/supabase/functions/_shared/ic-siparis-raporu-xlsx");
  const { XS, xlsxParcalari } = await import("@/supabase/functions/_shared/xlsx-yaz");
  assert.equal(raporSatirTonu(true, 0), "tamam");
  assert.equal(raporSatirTonu(false, 24900), "devam");
  assert.equal(raporSatirTonu(false, 0), "bekliyor");
  assert.equal(raporSatirTonu(false, null), "bekliyor");
  const satis = [
    { tamamlandi: true, sevkKg: 50000 }, { tamamlandi: false, sevkKg: 24900 }, { tamamlandi: false, sevkKg: 0 },
  ].map((x, i) => ({ id: String(i), fisTarihi: "2026-12-15", cari: "KURGU A.S.", siparisNo: null, malzeme: "Razmol", birim: "KG",
    siparisKg: 50000, siparisArac: null, bekleyenKg: 50000 - x.sevkKg, birimFiyat: 14, vade: "30 GÜN", tutar: 700000, termin: "7 GÜN",
    teslim: "FABRİKA", kayitNo: `IE-2026-00${i}`, ...x }));
  const alis = [{ id: "a", fisTarihi: "2026-12-12", cari: "KURGU TMO", siparisNo: null, malzeme: "Buğday", birim: "KG", siparisKg: 1000,
    alinanKg: 300, bekleyenKg: 700, birimFiyat: 19, paraBirimi: "TRY", vade: null, termin: null, teslim: "ADRESTEN", tutar: 19000, kayitNo: "AS-2026-001", tamamlandi: false }];
  type Satis = Parameters<typeof raporSayfasi>[1];
  type Alis = Parameters<typeof raporSayfasi>[2];
  const sayfa = raporSayfasi("2026-12-16", satis as unknown as Satis, alis as unknown as Alis, true);
  assert.equal(sayfa.yakinlastirma, 94);
  const ilkStil = (no: number) => sayfa.satirlar.find((r) => r?.[0]?.v === no && r[14])?.[2]?.s;
  const veri = sayfa.satirlar.filter((r) => typeof r?.[0]?.v === "number");
  assert.equal(veri[0][2]?.s, XS.metinYesil);
  assert.equal(veri[1][2]?.s, XS.metinSari);
  assert.equal(veri[2][2]?.s, XS.metin);
  assert.equal(veri[3][2]?.s, XS.metinSari); // alis: teslim alinan 300 / 1000
  assert.ok(ilkStil(1) !== undefined);
  const xml = xlsxParcalari([sayfa]);
  assert.match(xml.find((x) => x.yol.includes("sheet1"))!.icerik, /zoomScale="94"/);
  const stil = xml.find((x) => x.yol === "xl/styles.xml")!.icerik;
  assert.match(stil, /<fgColor rgb="FFFFFF00"\/>/);
});
