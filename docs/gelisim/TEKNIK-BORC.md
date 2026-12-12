# Teknik borç ve inceleme listesi

12 Aralık 2026 · 008/D başlangıç envanteri

Aşağıdaki başlıklar 008/A–008/C değerlendirmelerinden gelen inceleme adaylarıdır.
Bu görevde güncel hata, güvenlik açığı veya canlı yapılandırma olarak doğrulanmadılar.
Öncelik inceleme sırasını belirtir. Bu liste işlem izni vermez.

| Kayıt | Öncelik | İncelenecek konu ve etkisi | Doğrulama veya kapanış kanıtı |
|---|---|---|---|
| TB-001 | Yüksek | CI ile yayın kararının tutarlılığı | Aynı SHA için zorunlu kontroller, dal koruması ve yayın koşullarının eşleşmesi |
| TB-002 | Yüksek | Test ortamının dış sistemlere etkisi | Her bağlı hizmet için üretimden ayrım ve güvenli test kanıtı |
| TB-003 | Yüksek | Veri ve belge kurtarılabilirliği | Güncel geri yükleme provası ve dosya bütünlüğü kanıtı |
| TB-004 | Yüksek | Tip denetimi ve kod kalitesi | Güncel adayın tip, lint ve regresyon sonuçları |
| TB-005 | Yüksek | Bağımlılık güvenliği ve uyumluluk | Güncel sürümlere ait denetim, test ve build sonuçları |
| TB-006 | Orta | Ekran regresyon kapsamı | Kritik iş akışlarını senaryolar ve testlerle eşleştiren kayıt |
| TB-007 | Orta | Çalışma ortamları arasındaki sürüm farkları | CI, geliştirme ve yayın sürümlerinin uyum gerekçesi |
| TB-008 | Düşük | Takip dışı dosya kuralları | Kullanıcı değişiklikleri korunarak ayrı kapsamda inceleme |
| TB-009 | Düşük | Tarihsel teslim paketlerinin saklanması | Paketlerin kullanım ve saklama durumunun doğrulanması |
| TB-010 | Yüksek | 002/A–002/E çalışmalarının devri | Her teslimin başlangıç commit'i, güncel farkı ve yeniden kullanım kararı |

## Devir ve kaynaklar

TB-010 için [008 görev kaydındaki](gorevler/008-calisma-anayasasi.md) ayrı inceleme kapsamını izle.
Önceki test raporunu güncel sürüm sonucu sayma. Teslimler incelenmeden aynı işi yeniden başlatma.

- TB-001–003 için [yayın kontrolleri](YAYIN-VE-GERI-DONUS.md) ve [kurtarma rehberi](../felaket-kurtarma.md).
- TB-004–007 için [kod kontrolleri](../../.github/workflows/kontrol.yml), [bağımlılık taraması](../../.github/workflows/dependency-audit.yml) ve [güncelleme politikası](../../.github/dependabot.yml).
- TB-008–010 için [çalışma anayasası](../../AGENTS.md) ve yetkilendirilmiş yerel envanter.

## Takip kuralı

Güncel kanıt geldiğinde tarih, kaynak sürümü, etki, çözüm önerisi ve durumu kaydet.
Durumlar inceleme adayı, doğrulandı, ertelendi, kabul edildi veya çözüldü olabilir.
Kabul ve erteleme için karar kaynağını, çözüm için doğrulama kanıtını belirt.
Gizli kanıtları ve istismar ayrıntılarını burada saklama.
