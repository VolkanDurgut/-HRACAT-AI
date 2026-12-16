/** 011/B-1 (15.12.2026): bagimsiz inceleme bulgulari - kaynak sekli denetimi (sentetik, dis sisteme erismez). */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("Arac Atama: sirketsiz hesap sessiz bos ekran yerine acik mesaj gorur, sorgu gonderilmez", () => {
  const s = readFileSync("app/arac-atama/page.tsx", "utf8").replace(/\r\n/g, "\n");
  const etki = s.split("useEffect(() => {\n    if (loading || !yetkili || !user?.id) return;")[1]?.split("}, [loading, rol, yetkili, companyId, user?.id, tarih, yenileme]);")[0];
  assert.ok(etki, "okuma etkisi bulunamadi");
  const sirketsiz = etki.indexOf("if (!companyId)");
  assert.ok(sirketsiz >= 0 && sirketsiz < etki.indexOf("aracAtamaVeri"), "sirket kontrolu sorgudan once olmali");
  assert.ok(etki.includes("return okumayiIzle(aracAtamaVeri<Veri>(tarih)"));
  assert.match(etki, /if \(!companyId\) \{[^}]*setYukleniyor\(false\);[^}]*return;\s*\}/);
  assert.match(etki, /if \(!companyId\) \{[^}]*setHata\("Hesabınıza bağlı şirket bulunamadı/);
});

test("Ihracat Evraklari (draft-onay) ortak dosya gruplamasini kullanir; eski elle gruplama kalmadi", () => {
  const s = readFileSync("app/draft-onay/page.tsx", "utf8").replace(/\r\n/g, "\n");
  assert.match(s, /import \{ dosyayaGoreGrupla \} from "@\/lib\/dosya-gruplama";/);
  assert.match(s, /const rezMap = dosyayaGoreGrupla<Rezervasyon>\(rezRes\.data\);/);
  assert.match(s, /const kontMap = dosyayaGoreGrupla<Konteyner>\(kontRes\.data\);/);
  assert.doesNotMatch(s, /rezMap\[|kontMap\[/);
});
