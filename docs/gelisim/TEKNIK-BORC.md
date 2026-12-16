# Teknik borç ve inceleme listesi

## 16 Aralık 2026 · 012/A · Maersk Aşama 1 takibi

- **TB-012** Maersk yolları (`/reference-data/vessels`, `/shipment-deadlines`) ve Deadlines'ın OAuth isteyip istemediği yalnız belge ve örneklerden çıkarıldı; edge yayınından sonra canlı bağlantı testiyle doğrulanacak. Yanlışsa yalnız `MAERSK_YOLLARI` güncellenir.
- **TB-013** Maersk kota bilgisi bilinmiyor; şimdilik istek başına sınırlı tekrar var, kalıcı sayaç / önbellek tablosu yok. Track & Trace aşamasında (otomatik yenileme) hat-takip'teki gibi çağrı kaydı ve kota sınırı eklenecek.
- **TB-014** `kullaniciYetkisi` ve `jwtRolu` yardımcıları hat-takip ile maersk edge fonksiyonlarında kopya. Üçüncü kullanıcıda `_shared` altına taşınacak (bu görevde hat-takip'e dokunulmadı).

## 15 Aralık 2026 · 011/D · 011/C sonrası takip

- **TB-004** Claude’un Linux kopyasında 011/C tip kontrolü 0 hata, CI lint başarılı, LF ve CRLF ayrı ayrı 686/686, build başarılı (45 sayfa). Sentetik font ve Supabase değerleri kullanıldı. Claude ağ izolasyonunu `unshare -n` ve bağlantı denemesiyle doğruladığını bildirdi. CI kapsamı dışındaki test lint yönergesi 011/D’de kaldırıldı. Güncel kaynakta geniş lint, tip kontrolü ve test tekrarı bekliyor.
- **TB-006** Windows doğrulaması, gerçek tarayıcı senaryoları ve canlı yayın doğrulaması açık. Eşit adetli yanlış rezervasyon dağılımında uyarı, eksik adette sayaç, manuel PDF ve MSC davranışları ayrıca kontrol edilecek. Önceki kayıtlar ilgili tarihteki durumu gösterir.

## 15 Aralık 2026 · 011/B-2 · Doğrulama takibi

- **TB-004** Claude’un geniş lint taramasında tests/siparis-rapor-navlun.test.ts:10 için kural tanımı bulunamadı. Yerelde yönerge mevcut. Aynı kapsam ve yapılandırmayla doğrulanacak. 009/G öncesi test biçimine karşılık gelen üç tip tanısı ve 134 stil beklentisi yerelde yeni açık hata sayılmadı. Güncel ağaçta test, tip denetimi, lint ve build bekliyor.
- **TB-006** Kaynak sözleşmeleri kullanıcı etkileşimini kanıtlamaz. İzole ortamda yükleme, eksik şirket, doğrulanamayan rol, yetki reddi, geç yanıt ve dört ekranın sıra/toplam eşitliği sınanacak. 011/B ekran senaryoları ve performans ölçümü açık. Bulut ortamının ağ izolasyonu kanıtlanmadı.

## 14 Aralık 2026 · 010/A-2 · Açık doğrulamalar

- İzole ekran testi bekliyor. Eksik, boş ve tam başarılı sonuçlarda manuel PDF ve indirme, eksiklik uyarısı, MSC, sorgu hatası, kullanıcı/şirket/dosya geçişi, geç başarı veya hata ve URL temizliği kontrol edilecek.
- SQL/Edge uyumu açık. Eksik veya yanlış dağılımda hatırlatmayı engelleme, kuyruktan sonra silme ve rezervasyon değişimi, yeniden hazır olma, tekil gönderim ve manuel tekrar sınırları dış gönderimsiz doğrulanacak. Bu görevde sunucu değişmedi.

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

## 14 Aralık 2026 · 009/J-4 · Açık takip

- **TB-004 / TB-005:** PR #8 (`2fc7319`) ile gelen `unpdf` 1.9.1 için iki okuyucuda üç sonlandırma çağrısı yerelde uyarlandı. Mevcut 1.1.0 ve aday 1.9.1 ile tip denetimi, derleme, belge okuma ve kaynakların serbest bırakılması henüz doğrulanmadı. `import.meta` uyarısı ayrıca incelenecek. PR birleştirmeye hazır değil.
- **TB-002:** Ubuntu temel güncellemesi kullanıcı tarafından tamamlandı olarak bildirildi. Uygulama test ortamının bağımsız izolasyon kabulü bekleniyor.

## Takip kuralı

Güncel kanıt geldiğinde tarih, kaynak sürümü, etki, çözüm önerisi ve durumu kaydet.
Durumlar inceleme adayı, doğrulandı, ertelendi, kabul edildi veya çözüldü olabilir.
Kabul ve erteleme için karar kaynağını, çözüm için doğrulama kanıtını belirt.
Gizli kanıtları ve istismar ayrıntılarını burada saklama.
