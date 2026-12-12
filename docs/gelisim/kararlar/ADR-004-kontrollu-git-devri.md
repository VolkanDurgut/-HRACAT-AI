# ADR-004 — Kontrollü Git devri

12 Aralık 2026 · Yöntem kabul edildi · [009/A–D](../gorevler/009-kontrollu-devir-teslim.md)

## Karar

**Güncel temel üzerinden seçici ve izlenebilir yeniden kullanım.** Toplu aktarım eski bağımlılıkları geri getirebilir. Seçici devir güncel iş kurallarını korur ve küçük adımların ayrı denetlenmesini sağlar. Devir henüz yapılmadı. Bu karar Git işlem yetkisi vermez.

## Korunacak tarihsel zincir

Kümülatif `ci-01-next16.bundle` zincirini ayrı referans olarak koru. Aşağıdaki tarihsel SHA değerlerini ve sıralamayı muhafaza et. Mevcut `main` ve `ci-01` dallarının üzerine yazma.

| Aşama | Tarihsel commit | Aktarım kararı |
|---|---|---|
| Başlangıç | `7d201775de12e443f87f62f2151d815b828b4f9e` | Ortak geçmişi doğrula |
| 002/B | `816d87cb166330a9e30cf5292b0a43a06d448f16` | JSX metni, booking tür kontrolü ve Excel stil testi düzeltmelerini yeniden kullan |
| 002/C | `81619a79289f4bf3efe606c0651fae02b6f1c5a2` | Paket değişikliklerini güncel hedefe göre değerlendir |
| 002/D | `d394d13032ba92074d329fe5eace5af89591cee2` | Kaynak uyarlamalarını koru, sürüm ve destek hedeflerini yeniden doğrula |

002/E için doğrulanmış son commit yok. Başlangıcı 002/D olan patch’i doğrudan uygulama veya çalıştırma. [ESLint](ADR-002-eslint-teknik-borc.md) ve [regresyon](ADR-003-regresyon-izolasyonu.md) koşulları geçerlidir.

## Gelecek aktarım

Önce [güncel temeli](../GUNCEL-DURUM.md), kullanıcı değişikliklerini ve [008/F](../gorevler/008-calisma-anayasasi.md) geçmişini yeniden doğrula. Geliştirme dalında hem güncel main’i hem de çalışma anayasası commit’ini koru. Main ilerlediyse farkları yeniden değerlendir.

Her aktarımı küçük, bağımsız ve denetlenebilir tut. Kaynak commit, hedef commit, uyarlama gerekçesi ve doğrulama sonucunu eşleştir. Commit’i olmayan teslim için bilinen başlangıç SHA’sını ve teslim özetini kaydet. Dal ve Git teslim işlemleri ayrı S2 yetkisi gerektirir.
