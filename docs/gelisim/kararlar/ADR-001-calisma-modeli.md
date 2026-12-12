# ADR-001 — SONSUZ GELİŞİM çalışma modeli

12 Aralık 2026 · Görev 008 · Kullanıcı tarafından kabul edildi

## İhtiyaç

Yeni oturumlar geçmiş kullanıcı kararlarını korurken değişen teknik koşulları yeniden doğrulayabilmeli.
Yerel geliştirme, Git teslimi ve canlı müdahalenin sınırları açık olmalı.

## Değerlendirilen seçenekler

- Yalnızca sohbet özetleriyle ilerlemek güncel teknik durumun izlenmesini zorlaştırır.
- Bütün tarihçeyi tek belgeye kopyalamak tekrar, gizlilik ve güncellik riski taşır.
- Kısa bir ana talimat ve konuya göre okunabilen mevcut kaynaklar geçmişi korur ve inceleme kapsamını sınırlar.

## Karar

Üçüncü yaklaşım seçildi. [AGENTS.md sürüm 1.1](../../../AGENTS.md) çalışma kurallarını belirler.
[Proje hafızası](../PROJE-HAFIZASI.md) mevcut iş kararlarına yönlendirir.
[Güncel durum](../GUNCEL-DURUM.md) tarihli doğrulama ve devir için kullanılır.

## Sonuçlar

Yetki işlemin etkisine göre belirlenir. Yardımcı kayıtlar yetki vermez.
Ana talimatın değişmesi özel kullanıcı onayı gerektirir.
Çalışma kuralları teknik erişim korumalarının yerine geçmez.
Tarihsel teslimler güncel kaynakla karşılaştırılmadan uygulanmaz.

## Geçerlilik

008/C kabulü ve 008/D ek hükümleri dayanak alınmıştır.
Gelecekte değişirse önceki kararın durumunu ve yeni kararın kaynağını belirt.
[Görev kaydı](../gorevler/008-calisma-anayasasi.md) uygulama kapsamını açıklar.
