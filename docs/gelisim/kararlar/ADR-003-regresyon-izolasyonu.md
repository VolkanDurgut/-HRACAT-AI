# ADR-003 — Regresyon izolasyonu ve doğrulama

12 Aralık 2026 · Kabul edildi · [009/B–D](../gorevler/009-kontrollu-devir-teslim.md)

## Karar ve gerekçe

Sahte servis tek başına dış erişimi önlemez. Paket edinimini uygulama çalıştırmadan ayır. Build ve uygulama başlangıcından önce güvenli ortamı doğrula. Yalnız sentetik veri ve izinli yerel servisler kullan. Build, Node.js, tarayıcı ve alt süreçler için uygulamadan bağımsız ağ ve süreç izolasyonu sağla. İzolasyon teknolojisi seçilmedi. Kurulum veya doğrulama kaydı yok.

Mock sonuçları gerçek PostgreSQL, RLS ve şirket izolasyonunu kanıtlamaz. Bunlar için üretimden ayrı, sentetik şirket ve roller içeren güvenli entegrasyon ortamı gerekir. [Güvenlik prosedürü](../GUVENLIK.md) geçerlidir.

## İzolasyon kriterleri

Her iki tablodaki koşullar kabul edildi. Güncel uygulama ve doğrulama kanıtı henüz yok.

| Kimlik | Kabul koşulu | Güncel aday |
|---|---|---|
| ISO-01 | Test süreçlerine hiçbir gerçek servis kimlik bilgisi aktarma. | Doğrulama bekliyor |
| ISO-02 | Uygulama çalışırken izin dışı başarılı ağ bağlantısı sayısı sıfır olmalı. | Doğrulama bekliyor |
| ISO-03 | Beklenmeyen tüm dış bağlantı girişimlerini engelle ve test hatası olarak kaydet. | Doğrulama bekliyor |
| ISO-04 | Gerçek müşteriye ulaşma. Gerçek e-posta ve WhatsApp gönderimi sıfır olmalı. | Doğrulama bekliyor |
| ISO-05 | Gerçek ödeme, operasyon veya zamanlanmış görev tetikleme sayısı sıfır olmalı. | Doğrulama bekliyor |
| ISO-06 | Gerçek Supabase DB, Auth, Storage ve Edge erişimi sıfır olmalı. | Doğrulama bekliyor |
| ISO-07 | Uygulama başlamadan test modunu doğrula. Doğrulama yoksa çalışmayı durdur. | Doğrulama bekliyor |
| ISO-08 | Tüm test sunucularını yalnızca izin verilen yerel ağ sınırlarında çalıştır. | Doğrulama bekliyor |
| ISO-09 | Tanımsız mock isteklerini reddet ve testi başarısız say. | Doğrulama bekliyor |
| ISO-10 | Test raporlarında gerçek gizli değer veya operasyon verisi bulunmamalı. | Doğrulama bekliyor |

## Regresyon kriterleri

Yalnız ilgili koşunun oluşturduğu ve sahipliği doğrulanmış kaynakları temizle. Eksik zorunlu sonuç başarı sayılamaz.

| Kimlik | Kabul koşulu | Güncel aday |
|---|---|---|
| REG-01 | Mevcut 60 senaryonun tamamını koru. | Doğrulama bekliyor |
| REG-02 | Zorunlu senaryolarda başarısız veya atlanmış sonuç sayısı sıfır olmalı. | Doğrulama bekliyor |
| REG-03 | Hedef ve referans sürümlerin tam commit SHA değerlerini rapora yaz. | Doğrulama bekliyor |
| REG-04 | Kullanılan build kimliğinin belirtilen kaynak commit’iyle eşleştiğini kanıtla. | Doğrulama bekliyor |
| REG-05 | Beklenen 54 ekran karşılaştırmasında eksik görüntü sayısı sıfır olmalı. | Doğrulama bekliyor |
| REG-06 | Kritik metinlerde ve iş kurallarında onaysız fark bulunmamalı. | Doğrulama bekliyor |
| REG-07 | Kritik isteklerin yöntemini, hedefini, alanlarını, değerlerini ve adetlerini doğrula. Gerekli akışlarda sırayı da denetle. | Doğrulama bekliyor |
| REG-08 | Yedi belge işleminin zorunlu sonuç alanlarını ayrı ayrı doğrula. | Doğrulama bekliyor |
| REG-09 | OCR kabul profilinde eksik veri setini başarı sayma. | Doğrulama bekliyor |
| REG-10 | Beklenmeyen konsol ve uygulama hatası sayısı sıfır olmalı. | Doğrulama bekliyor |
| REG-11 | Başarısız, kesilmiş veya zaman aşımına uğramış koşu başarılı rapor üretememeli. | Doğrulama bekliyor |
| REG-12 | Çalıştırıcının geride bıraktığı istenmeyen süreç, açık port veya worktree sayısı sıfır olmalı. | Doğrulama bekliyor |
| REG-13 | Kullanıcı dosyaları ve önceden mevcut worktree’ler değişmemeli. | Doğrulama bekliyor |
| REG-14 | Güncel sekiz kritik iş alanının davranış testlerini tamamla. | Doğrulama bekliyor |
| REG-15 | Aynı sürüm ve veri setiyle art arda üç tam koşuda açıklanamayan sonuç farkı bulunmamalı. | Doğrulama bekliyor |

## Korunan kapsam ve yeni hedefler

26 modül, 28 token ve 6 API senaryosunu koru. Yedi ayrı belge kontrolü elle tartım PDF, vektör PDF, Excel yazma ve okuma, metin PDF irsaliye, görsel irsaliye OCR ve çuval OCR işlemlerini kapsar.

| İş alanı | Birim | API | Tarayıcı | Belge | İzole entegrasyon | Toplam |
|---|---:|---:|---:|---:|---:|---:|
| Çoklu proforma ve birleşik dosya | 1 | 0 | 2 | 0 | 3 | 6 |
| Yükleme planı ve sipariş eşleşmesi | 1 | 0 | 2 | 0 | 2 | 5 |
| İç piyasa irsaliye PDF | 1 | 0 | 1 | 1 | 3 | 6 |
| Ana panel açık sevkiyatlar | 2 | 0 | 2 | 0 | 0 | 4 |
| Fatura talimatı ülkesi | 2 | 0 | 0 | 2 | 0 | 4 |
| Sipariş raporu ve Excel uyumu | 2 | 0 | 1 | 3 | 0 | 6 |
| Sipariş raporu e-posta şablonu | 0 | 1 | 0 | 2 | 1 | 4 |
| ETD/ETA ödeme hatırlatma | 1 | 2 | 1 | 0 | 2 | 6 |
| Toplam | 10 | 3 | 9 | 8 | 11 | 41 |

41 hedefin birincil test seviyeleri kabul edildi. Önce mevcut testlerle eşleştir, yalnız eksik davranışları tamamla. Test sayısı tek başına başarı ölçütü değildir. [Aday kabulü](../YAYIN-VE-GERI-DONUS.md) ayrıca doğrulanır.
