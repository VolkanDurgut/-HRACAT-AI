/**
 * Navlun girisi bildirimi maili (08.12.2026): UNEX AI bandi, liste, YENI isareti, test seridi, dugme baglantisi. Veriler kurgusaldir.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { NAVLUN_GIRIS_YOLU, navlunGirisKonusu, navlunGirisMailHtml, yeniSatirlar, type NavlunGirisSatiri } from "../supabase/functions/_shared/navlun-giris-mail.ts";

const s = (booking_no: string, bildirim: string | null, ek: Partial<NavlunGirisSatiri> = {}): NavlunGirisSatiri => ({
  plan_id: `p-${booking_no}`, booking_no, musteri: "ORNEK ALICI <LTD>", varis_limani: "ORNEK LIMAN", acente: "ACENTE A", konteyner: 4,
  etd: "2026-12-31", dosya_no: null, bildirim_tarihi: bildirim, ...ek,
});

test("navlun girisi maili: bant, liste, yeni, kacis, dugme", () => {
  const l = [s("BK1", null), s("BK2", "2026-12-07T10:00:00Z", { dosya_no: "IHR-2026-0001", konteyner: 6 })];
  const html = navlunGirisMailHtml(l, { site: "https://ornek.test", test: false });
  assert.match(html, /UNEX AI · İHRACAT OPERASYON/);
  assert.match(html, /Navlun girişi bekleniyor/);
  assert.match(html, /<b>2 booking<\/b> \(10 konteyner\)/);
  assert.match(html, /\(<b>1<\/b> yeni\)/);
  assert.equal((html.match(/>YENİ</g) || []).length, 1);
  assert.match(html, /ORNEK ALICI &lt;LTD&gt;/);
  assert.match(html, /IHR-2026-0001/);
  assert.match(html, /Dosya açılmadı/);
  assert.match(html, /lokal masraf <b>400<\/b>/);
  assert.ok(html.includes(`href="https://ornek.test${NAVLUN_GIRIS_YOLU}"`));
  assert.doesNotMatch(html, /TEST MAİLİ/);
  assert.equal(yeniSatirlar(l).length, 1);
});

test("navlun girisi maili: test seridi ve konu", () => {
  const l = [s("BK1", null)];
  const html = navlunGirisMailHtml(l, { site: "https://ornek.test", test: true, canliAlicilar: ["ops@ornek.test"] });
  assert.match(html, /TEST MAİLİ — yalnız test adresine gönderildi. Canlıda alıcı: ops@ornek.test/);
  assert.equal(navlunGirisKonusu(l, "2026-12-08", true), "[TEST] Navlun girişi bekleniyor · 1 booking · 4 konteyner · 08.12.2026");
  assert.equal(navlunGirisKonusu(l, "2026-12-08", false), "Navlun girişi bekleniyor · 1 booking · 4 konteyner · 08.12.2026");
});
