/**
 * Navlun girisi bildirimi maili (08.12.2026): UNEX AI bandi, liste, YENI isareti, test seridi, dugme baglantisi. Veriler kurgusaldir.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { NAVLUN_GIRIS_YOLU, haftaGruplari, navlunGirisKonusu, navlunGirisMailHtml, yeniSatirlar, type NavlunGirisSatiri } from "../supabase/functions/_shared/navlun-giris-mail.ts";

const s = (booking_no: string, bildirim: string | null, ek: Partial<NavlunGirisSatiri> = {}): NavlunGirisSatiri => ({
  plan_id: `p-${booking_no}`, booking_no, musteri: "ORNEK ALICI <LTD>", varis_limani: "ORNEK LIMAN", acente: "ACENTE A", konteyner: 4,
  etd: "2026-12-31", dosya_no: null, bildirim_tarihi: bildirim, ...ek,
});

test("navlun girisi maili: bant, liste, yeni, kacis, dugme", () => {
  const l = [s("BK1", null), s("BK2", "2026-12-07T10:00:00Z", { dosya_no: "IHR-2026-0001", konteyner: 6 })];
  const html = navlunGirisMailHtml(l, { site: "https://ornek.test", test: false });
  assert.match(html, /UNEX AI · İHRACAT OPERASYON/);
  assert.match(html, /Navlun tutarları talebi/);
  assert.match(html, /Volkan Bey merhaba,/);
  assert.match(html, /Güncel yükleme planına göre bu hafta <b>2 booking<\/b> \(10 konteyner\) için navlun tutarları henüz girilmedi\./);
  assert.match(html, /Fatura talimatlarının zamanında hazırlanabilmesi için tutarları iletmenizi rica ederiz\./);
  assert.match(html, /Konteyner başına navlunu ve lokal masrafı "Navlunları Gir" düğmesinden kaydedebilirsiniz\./);
  assert.match(html, />Navlunları Gir</);
  assert.ok(html.indexOf("KONT.") < html.indexOf("ACENTE") && html.indexOf("ACENTE") < html.indexOf(">ETD<") && html.indexOf(">ETD<") < html.indexOf("VARIŞ LİMANI"));
  assert.equal((html.match(/>YENİ</g) || []).length, 1);
  assert.match(html, /ORNEK ALICI &lt;LTD&gt;/);
  assert.match(html, /IHR-2026-0001/);
  assert.match(html, /Dosya açılmadı/);
  assert.ok(html.includes(`href="https://ornek.test${NAVLUN_GIRIS_YOLU}"`));
  assert.doesNotMatch(html, /TEST MAİLİ/);
  assert.equal(yeniSatirlar(l).length, 1);
});

test("navlun girisi maili: test seridi ve konu", () => {
  const l = [s("BK1", null)];
  const html = navlunGirisMailHtml(l, { site: "https://ornek.test", test: true, canliAlicilar: ["ops@ornek.test"] });
  assert.match(html, /TEST MAİLİ — yalnız test adresine gönderildi. Canlıda alıcı: ops@ornek.test/);
  assert.equal(navlunGirisKonusu(l, "2026-12-08", true), "[TEST] Navlun tutarları talebi · 1 booking · 4 konteyner · 08.12.2026");
  assert.equal(navlunGirisKonusu(l, "2026-12-08", false), "Navlun tutarları talebi · 1 booking · 4 konteyner · 08.12.2026");
});

test("navlun girisi maili: yukleme haftasina gore gruplar", () => {
  const l = [
    s("BK3", null, { hafta: 52, yil: 2026, hafta_baslik: "52.HAFTA  (20 ARALIK - 26 ARALIK)", etd: "2026-12-31" }),
    s("BK1", null, { hafta: 51, yil: 2026, hafta_baslik: "51.HAFTA (13 ARALIK - 19 ARALIK)", etd: "2026-12-21", konteyner: 3 }),
    s("BK2", null, { hafta: 51, yil: 2026, hafta_baslik: "51.HAFTA (13 ARALIK - 19 ARALIK)", etd: "2026-12-19", konteyner: 2 }),
    s("BK4", null, { hafta: 1, yil: 2027, hafta_baslik: null }),
    s("BK5", null),
  ];
  const g = haftaGruplari(l);
  assert.deepEqual(g.map((x) => x.etiket), ["51.HAFTA (13 ARALIK - 19 ARALIK)", "52.HAFTA (20 ARALIK - 26 ARALIK)", "1. HAFTA", "HAFTASI BELİRTİLMEMİŞ"]);
  assert.deepEqual(g[0].satirlar.map((x) => x.booking_no), ["BK2", "BK1"]);
  const html = navlunGirisMailHtml(l, { site: "https://ornek.test", test: false });
  assert.match(html, /51\.HAFTA \(13 ARALIK - 19 ARALIK\)<span[^>]*> · 2 booking · 5 konteyner/);
});
