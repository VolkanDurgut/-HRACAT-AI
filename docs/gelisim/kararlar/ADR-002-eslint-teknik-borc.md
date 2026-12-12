# ADR-002 — ESLint teknik borç yönetimi

12 Aralık 2026 · Kabul edildi · [009/B–D](../gorevler/009-kontrollu-devir-teslim.md)

## Karar ve gerekçe

Tarihsel 183 ihlal yalnızca başlangıç envanteridir. Yeni adayda ham tarama yeniden yapılacak. Dosya başına sayı, aynı sayıda farklı ihlalin yer değiştirmesini kaçırabilir. Bu nedenle adet ve bağlamsal kaynak izi birlikte değerlendirilecek.

Kural seviyelerini ve lint kapsamını koru. Adayın kendi kayıtlarına tek başına güvenme. CI içinde kayıtları, kuralları ve kontrol bütünlüğünü güvenilir temel sürüme göre bağımsız denetle. Onaysız artışı engelle ve mevcut borcu zamanla azalt. Tarama başarısızsa kayıtları değiştirme. Azaltmada her iki kayıt tutarlı kalmalı. İz biçimi ve güncelleme tekniği henüz seçilmedi.

## Kabul kriterleri

Koşullar kabul edildi. Güncel uygulama ve doğrulama kanıtı henüz yok.

| Kimlik | Kabul koşulu | Güncel aday |
|---|---|---|
| ESL-01 | Güncel hedef commit için eksiksiz ham lint raporu üret. | Doğrulama bekliyor |
| ESL-02 | Tüm mevcut borçları dosya, kural ve kaynak izi bazında gerekçelendir. | Doğrulama bekliyor |
| ESL-03 | Yeni ve onaysız ESLint hata sayısı sıfır olmalı. | Doğrulama bekliyor |
| ESL-04 | Yeni ve onaysız suppression kaydı sayısı sıfır olmalı. | Doğrulama bekliyor |
| ESL-05 | Borç kayıtlarının güvenilir temel sürüme göre otomatik büyümesini engelle. | Doğrulama bekliyor |
| ESL-06 | İki JSON kaydı arasında hiçbir tutarsızlık kalmamalı. | Doğrulama bekliyor |
| ESL-07 | Onaysız kural kapatma veya hata seviyesini düşürme kontrolü başarısız kılmalı. | Doğrulama bekliyor |
| ESL-08 | Eksik, geçersiz veya yarım lint çıktısını başarısız say. | Doğrulama bekliyor |
| ESL-09 | Azaltma başarısızsa her iki kayıt dosyasının sonuç SHA-256 değeri kendi başlangıç değeriyle eşleşmeli. | Doğrulama bekliyor |
| ESL-10 | 009/B’deki 12 ESLint senaryosunun tümünü güvenli ortamda beklenen sonuçlarıyla doğrula. | Doğrulama bekliyor |
| ESL-11 | Veri erişimi dahil mimari ihlallerde onaysız artışa izin verme. | Doğrulama bekliyor |
| ESL-12 | Kontrol betiklerinin kendilerine ve regresyon koduna uygun statik denetim uygula. | Doğrulama bekliyor |

## Doğrulanacak 12 durum

1. Yeni ihlal, eşit sayıda ihlal değişimi, başka satıra taşıma, başka dosyaya taşıma ve aynı metinle yeni ihlal. Salt satır kaymasını bağlam değişikliğinden ayır.
2. Yetkisiz kayıt değişikliği, suppression artışı ve kural kapatma. Onaysız değişiklikleri reddet.
3. Gerçek borç azaltma, kontrol betiği hatası, beklenmeyen ESLint hatası ve CI kontrolünün atlanması. Yalnız doğrulanmış azaltmayı kabul et.

[Genel CI koşulları](../YAYIN-VE-GERI-DONUS.md) ve [borç takibi](../TEKNIK-BORC.md) geçerlidir.
