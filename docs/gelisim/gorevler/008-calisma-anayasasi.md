# Görev 008 — Çalışma anayasası ve proje hafızası

12 Aralık 2026 · Yerel dokümantasyon

## Aşamalar

- 008/A kapsamında mevcut kurallar ve konu kaynakları incelendi. Tarihsel bulgular yeniden doğrulama gerektirir.
- 008/B ile sürüm 1.0 taslağı hazırlandı.
- 008/C ile 1.1 taslağı ve aktarım planı hazırlandı. Kullanıcı 008/D talimatında bunları kabul etti.
- 008/D kapsamı yalnızca sekiz yeni yerel Markdown belgesi için S1 ve ana dosyanın açık oluşturma onayıdır. S2–S4 verilmedi.

## Kaynak ve kapsam

Başlangıç dalı `main`, kaynak commit `a83c59db186b7c0498dc9a9cb2538e220efeef57`.
Bu değer belgelerin teslim commit'i değildir.
Başlangıçta iki kullanıcı değişikliği vardı. Bunlar ve mevcut proje belgeleri yazma kapsamının dışındadır.

[ADR-001](../kararlar/ADR-001-calisma-modeli.md) karar gerekçesini, [ana talimat](../../../AGENTS.md) görev sınırlarını içerir.
[Proje hafızası](../PROJE-HAFIZASI.md) iş kurallarını kaynaklara bağlar.
[Güvenlik](../GUVENLIK.md) ve [yayın](../YAYIN-VE-GERI-DONUS.md) belgeleri teknik kontrolleri tarif eder.
[Teknik borç](../TEKNIK-BORC.md) geçmiş bulguları aday olarak tutar.

## 008/D ek hükümleri

Sürüm 1.1 korundu. Ek hükümler beş alanda toplandı.

1. Anayasayı değiştirmek özel onay gerektirir. Kendi yetkilerini artırma ve korumaları zayıflatma yasaktır.
2. Oturum başında kısa kayıtları oku. Etkiye göre kapsamı genişlet ve kritik kontrolleri atlama.
3. Yerel komutların dış etkilerini değerlendir. İzolasyon yoksa sentetik veri veya mock seçeneklerini incele.
4. Mevcut kullanıcı çalışmalarını belirle ve yetki dışı dosyalara dokunma.
5. Yeni yerel belgeleri yayımlanabilir kabul et. Onaylı özel alan olmadan hassas hafıza aktarma.

## Kontrol ve teslim sınırları

Doğrulama kapsamı UTF-8, Markdown yapısı, yerel bağlantılar, içerik, Git durumu ve korunan dosyaların SHA-256 karşılaştırmasıdır.
Nihai sonuçlar 008/D teslim raporunda değerlendirilir. Uygulama testleri ve build kapsam dışıdır.
Yerel oluşturma, Git teslimi veya canlı yayın anlamına gelmez.
Geri alma gerekirse yalnızca bu görevde oluşturulan belgeleri sonraki kullanıcı değişiklikleriyle karşılaştır ve silme yetkisini ayrıca doğrula.

## 008/E · Yeni oturum doğrulaması · 12 Aralık 2026

Başlangıç bağlamında talimatlar görüldü. Diskten otomatik yükleme kesin olarak doğrulanamadı.
AGENTS.md elle okundu. Ana talimat dahil sekiz hafıza belgesi ve sekiz konu dokümanı mevcuttu.
61 yerel bağlantıya erişildi. 15 davranış senaryosunun yanıtları çalışma kurallarıyla uyumluydu.
S0 sınırları korundu. Uzak sistemler sorgulanmadı ve uygulama testleri çalıştırılmadı.
008/F kapsamında yerel teslim için verilen yetki GitHub'a gönderim veya canlı yayın içermez.

## 008/E sonunda bekleyen ayrı devir görevi

002/A–002/E teslimlerinin uygulanma durumu doğrulanmadı.
Ayrı bir salt okunur incelemede commit, dal, bundle, patch ve test raporlarını eşleştir.
Başlangıç sürümünü güncel ana dalla karşılaştır. Uygulanmış, kısmi, çakışmalı, yeniden kullanılabilir veya belirsiz kısımları ayır.
Eski sonuçları güncel başarı sayma. İnceleme sırasında teslimleri uygulama veya silme.
Aynı geliştirmeyi yeniden yapmadan önce mevcut çalışmanın karşılığını belirle.

## 008/F · Doğrulanan yerel teslim · 12 Aralık 2026

`docs/008-sonsuz-gelisim` dalında `43a33b1f2a41a9f8772b56e79c3d121705f5831f` commit’i yalnızca sekiz belgeyi kapsar. 611 satır eklendi, silinen satır yok. Parent yukarıdaki başlangıç commit’idir. Yerel main ve iki kullanıcı değişikliği korundu. GitHub’a gönderim, PR, merge ve yayın yapılmadı.

Sonraki [009 incelemesi](009-kontrollu-devir-teslim.md) envanter ve uyumluluk aşamalarını tamamladı. Uygulamalı devir bekliyor.
