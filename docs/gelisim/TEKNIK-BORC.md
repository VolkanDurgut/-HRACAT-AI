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

## 12 Aralık 2026 · 009/C sonrası takip

Başlangıç envanteri ve kapanış kanıtları yukarıda korunmuştur. On kayıt da açıktır.

| Kayıt | Mevcut kanıt ve kalan iş |
|---|---|
| TB-001 | Yerel CI tanımı incelendi. Uzak dal koruması ve aynı SHA için yayın koşulları doğrulanmalı. |
| TB-002 | Statik izolasyon eksikleri saptandı. [ADR-003](kararlar/ADR-003-regresyon-izolasyonu.md) için uygulama ve bağımsız kanıt bekleniyor. |
| TB-003 | Güncel geri yükleme provası ve dosya bütünlüğü kanıtı bekleniyor. |
| TB-004 | 002/B’deki üç düzeltme korunuyor. Güncel tip, [lint](kararlar/ADR-002-eslint-teknik-borc.md) ve test sonuçları bekleniyor. |
| TB-005 | Paket değişiklikleri incelendi. Güncel destek, uyumluluk ve güvenlik doğrulanmalı. |
| TB-006 | 60 tarihsel senaryo ve yedi belge kontrolü mevcut. 41 davranış hedefi kabul edildi. Güncel kapsam ve sonuçlar doğrulanmalı. |
| TB-007 | Yerel CI tanımı biliniyor. Geliştirme ve yayın ortamlarının gerçek sürümleri karşılaştırılmalı. |
| TB-008 | Mevcut kullanıcı dosyaları korundu. Takip dışı dosya kuralları ayrı inceleme bekliyor. |
| TB-009 | 16 teslimin bütünlüğü karşılaştırıldı. Kalıcı saklama kararı bekleniyor. |
| TB-010 | Envanter ve statik uyumluluk incelemesi tamamlandı. [Kontrollü aktarım](kararlar/ADR-004-kontrollu-git-devri.md) ve uygulamalı doğrulama bekleniyor. |

[009 kaydındaki 16 risk](gorevler/009-kontrollu-devir-teslim.md) için teknik karşılıklar tasarlandı. Uygulama ve doğrulama yapılmadı.

## Devir ve kaynaklar

TB-010 için [008’de belirlenen kapsamı](gorevler/008-calisma-anayasasi.md) ve [009 sonuçlarını](gorevler/009-kontrollu-devir-teslim.md) birlikte değerlendir.
Önceki test raporunu güncel sürüm sonucu sayma. Teslimler incelenmeden aynı işi yeniden başlatma.

- TB-001–003 için [yayın kontrolleri](YAYIN-VE-GERI-DONUS.md) ve [kurtarma rehberi](../felaket-kurtarma.md).
- TB-004–007 için [kod kontrolleri](../../.github/workflows/kontrol.yml), [bağımlılık taraması](../../.github/workflows/dependency-audit.yml) ve [güncelleme politikası](../../.github/dependabot.yml).
- TB-008–010 için [çalışma anayasası](../../AGENTS.md) ve yetkilendirilmiş yerel envanter.

## Takip kuralı

Güncel kanıt geldiğinde tarih, kaynak sürümü, etki, çözüm önerisi ve durumu kaydet.
Durumlar inceleme adayı, doğrulandı, ertelendi, kabul edildi veya çözüldü olabilir.
Kabul ve erteleme için karar kaynağını, çözüm için doğrulama kanıtını belirt.
Gizli kanıtları ve istismar ayrıntılarını burada saklama.
