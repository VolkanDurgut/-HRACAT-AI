# Yayın ve geri dönüş prosedürü

Bu kontrol listesi işlem yetkisi vermez. [AGENTS.md](../../AGENTS.md) ve [güvenlik kuralları](GUVENLIK.md) geçerlidir.
Aşağıdaki adımlar hedeflenen süreçtir. Uzak servislerin güncel ayarlarını ayrıca doğrula.

## 1. Yayın adayını belirle

- Başlangıç commit'ini, özellik dalını, PR hedefini, aday SHA'yı ve son çalışan sürümü eşleştir.
- Kullanıcı değişikliklerini kapsam dışında tut. Dosya listesini ve beklenmeyen bağımlılık değişikliklerini incele.
- Push ve merge öncesinde otomatik build, yayın ve maliyet etkilerini değerlendir. Belgeler de tetikleyici olabilir.

## 2. Ortam ve zorunlu kontroller

[İhracat notlarındaki test ortamı bölümü](../claude/ihracat.md) tarihsel davranışı açıklar.
Bir prova işleminin güvenli olması diğer işlemlerin izole olduğunu göstermez.
[Ortam seçimini](../../next.config.js), veritabanını, Storage, Edge, Cron ve dış servisleri ayrı doğrula.
İzolasyon kanıtlanmadıysa gerçek kayıt veya iletişim oluşturma. Mock testinin sınırını belirt.

| Kontrol | Kanıt |
|---|---|
| Tip, lint ve regresyon | [Komutlar](../../package.json) ve [CI tanımı](../../.github/workflows/kontrol.yml) ile eşleşen aday sonuçları |
| Güvenlik | [Bağımlılık denetimi](../../.github/workflows/dependency-audit.yml) ve gerekli güvenlik kontrollerinin sonucu |
| Derleme | [Netlify yapılandırması](../../netlify.toml) ile uyumlu üretim derlemesi |
| İş akışı | İlgili yetki, sınır durumları, rapor ve belge tutarlılığı |
| Geri dönüş | Önceki sürümün erişilebilirliği, veri uyumu ve durdurma ölçütü |

Zorunlu sonuç başarısız, eksik, atlanmış veya başka bir commit'e aitse yayımlama.
Başarılı önizleme tek başına yayın onayı sağlamaz.

### 009/B ile kabul edilen iş kuralları ve CI koşulları

Güncel main üzerindeki tüm kullanıcı geliştirmelerini koru. Güncel test sayısını yeniden belirle. Mevcut testleri gerekçesiz silme veya devre dışı bırakma.

Aynı aday commit için sıfır TypeScript hatası, sıfır yeni onaysız lint hatası, tüm güncel birim testlerinin başarısı, başarılı zorunlu build ve güncel güvenlik denetimleri gerekir. Zorunlu CI sonuçlarının aynı uygulama commit’ine ait olduğunu doğrula. Kritik kontrolleri atlayarak başarılı teslim bildirme.

[ADR-002](kararlar/ADR-002-eslint-teknik-borc.md) ve [ADR-003](kararlar/ADR-003-regresyon-izolasyonu.md) kriterleri kabul edildi. Güncel adayın bu koşulları sağladığı henüz doğrulanmadı.

## 3. Şema ve sunucu tarafı

[Proje notlarında](../../CLAUDE.md) migration ve ortak Edge modülleri bölümlerini kontrol et.

1. Eski ve yeni uygulamanın eski ve yeni şemayla uyumunu belirle. Uygulama sırasını bu sonuca göre seç.
2. Mümkünse geriye uyumlu eklemeleri önce, eski alanların kaldırılmasını ayrı bir değişiklikte planla.
3. Tarih önekli migration kaydını, hedefe uygulanmasını ve şema doğrulamasını ayrı izle. Uygulanmış geçmişi sessizce değiştirme.
4. Ortak modül değiştiyse etkilenen tüm fonksiyonları belirle. Git teslimini Edge dağıtımı sayma.
5. Yetkilendirilmiş dağıtım sonrasında dağıtılan dosyaları aday kaynakla karşılaştır. Açıklanamayan farkta dur.
6. Zamanlanmış görevler ve bildirimler için tekrar çalışma ve istenmeyen gönderim riskini değerlendir.

## 4. Yayın ve doğrulama

İşleme özel onaydan önce hedefi, değişiklikleri, kontrolleri, kalan riski ve geri dönüş yöntemini özetle.
Yayın sonrası canlı commit, dağıtım sonucu ve ilgili işlevleri yan etkisiz kontrollerle doğrula.
Beklenmeyen veri, erişim veya işlem etkisinde sonraki dağıtım adımlarını durdur.

## 5. Geri dönüş planı

- Uygulama için son çalışan deploy ve SHA'yı, Edge için önceki kaynak sürümünü belirle.
- Şema ve mevcut verinin önceki uygulamayı desteklediğini doğrula. Uygulama geri dönüşü veritabanını geri almaz.
- [Felaket kurtarma rehberindeki](../felaket-kurtarma.md) veri kaybı ve süre hedeflerini güncel prova kanıtıyla karşılaştır.
- Dosya listesinin, dosya içeriğinin ve erişim bağlantılarının ayrı ayrı kurtarılabildiğini doğrula.
- Kurtarma için gerekli özel onayı kontrol et. Acil durum yeni yetki vermez.
- Sonuçta sürümü, veri bütünlüğünü, erişim kontrollerini ve dış işlem tekrarlarını doğrula. Gerçek sonuçları kaydet.
