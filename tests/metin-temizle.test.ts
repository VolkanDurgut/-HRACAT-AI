/**
 * Arsiv betigi 30.11.2026: veritabaninin reddettigi karakterlerin temizlenmesi. Veriler KURGUSALDIR.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { derinTemizle, guvenliKes, metinTemizle } from "@/supabase/functions/_shared/metin-temizle";

test("NUL ve kontrol karakterleri atilir; sekme, satir sonu ve Turkce korunur", () => {
  assert.equal(metinTemizle("a\u0000b\u0007c\u001Fd\u007F"), "abcd");
  assert.equal(metinTemizle("Sayın Müşteri,\n\tİyi günler\r\n"), "Sayın Müşteri,\n\tİyi günler\r\n");
});

test("eslesmemis UTF-16 yarilari atilir, gecerli emoji kalir", () => {
  const emoji = "😀";
  assert.equal(metinTemizle(`ok ${emoji}`), `ok ${emoji}`);
  assert.equal(metinTemizle("x\uD83Dy"), "xy");
  assert.equal(metinTemizle("x\uDE00y"), "xy");
  assert.equal(metinTemizle("\uDE00başta"), "başta");
  assert.equal(metinTemizle("sonda\uD83D"), "sonda");
});

test("guvenliKes emojiyi ortadan bolmez ve sonucu JSON->Postgres icin guvenli birakir", () => {
  const s = "ab😀cd";
  assert.equal(guvenliKes(s, 3), "ab");
  assert.equal(guvenliKes(s, 4), "ab😀");
  assert.equal(guvenliKes(null, 10), "");
  assert.equal(guvenliKes("a\u0000b", 10), "ab");
  // JSON'a donusunce yalniz \\u escape'i kalmamali (yarim yari "\\ud83d" olarak yazilirdi)
  assert.doesNotMatch(JSON.stringify(guvenliKes("Teklif 😀\uD83D".repeat(3), 30)), /\\ud[89ab][0-9a-f]{2}(?!\\udc)/i);
});

test("derinTemizle: ic ice nesne ve dizilerde tum metinler, sayilar aynen", () => {
  const v = derinTemizle({ mesaj_id: "<a\u0000@b>", liste: ["x\uD83D", { n: 5, t: "ok\u0001" }], bos: null, dogru: true });
  assert.deepEqual(v, { mesaj_id: "<a@b>", liste: ["x", { n: 5, t: "ok" }], bos: null, dogru: true });
});
