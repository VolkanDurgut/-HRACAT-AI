# Görev 009 — Kontrollü devir teslim

12 Aralık 2026 · [008/F yerel teslimi](008-calisma-anayasasi.md) sonrasındaki kayıt

## Gerçekleşen incelemeler

- **009/A · Envanter.** 16 yerel teslim bulundu. Dört bundle (üç benzersiz içerik), üç patch, dört kanıt arşivi ve beş rapor dosyası. 002/A bağımsız raporu bulunamadı. [Tarihsel zincir](../kararlar/ADR-004-kontrollu-git-devri.md) 002/B–D için doğrulandı. 002/E patch’i ve kanıtları mevcut, commit’i doğrulanamadı.
- **009/B · Statik teknik kabul.** 002/E koşullu kabul edildi. Mevcut haliyle uygulanamaz veya çalıştırılamaz. Geçmiş raporlardaki test sonuçları yalnızca o sürümlere aittir.
- **009/C · Yerel uyumluluk.** 16 teslimin SHA-256 değerleri envanterle eşleşti. Eski temelden yerel main’e gelen 10 commit ve 44 benzersiz dosyadaki geliştirmeler korundu. Doğrudan dosya yolu çakışması görülmedi. Borç envanterindeki dört değişmiş dosya ve 12 iz yeniden değerlendirilmeli. SQL davranışı ayrıca doğrulanmalı.
- **009/D · Karar kaydı.** Kullanıcı [ESLint](../kararlar/ADR-002-eslint-teknik-borc.md) ve [izolasyon ile regresyon](../kararlar/ADR-003-regresyon-izolasyonu.md) için toplam 37 koşulu, 41 davranış hedefinin dağılımını ve seçici devri kabul etti. Bu kayıt yerel dokümantasyon kapsamındadır.

## Açık riskler

009/C, 009/B’deki 16 risk için aşağıdaki teknik karşılıkları tasarladı. Hiçbiri bu çalışmalar kapsamında uygulanmadı veya güncel aday üzerinde sınanmadı.

| Riskler | Planlanan karşılıklar, numara sırasıyla |
|---|---|
| R-01–R-04 | Ortam izin listesi, ağ izolasyonu, test modu doğrulaması, sahte iletişim ve ödeme |
| R-05–R-08 | Güvenilir temel, tutarlı borç azaltma, SHA ve build doğrulaması, tanımsız çağrıları reddetme |
| R-09–R-12 | Zorunlu sonuç şeması, bağımsız CI kontrolü, kaynak sahipliği, bağlamsal iz |
| R-13–R-16 | İstek sayısı ve sırası, güncel davranış kapsamı, dar hata istisnaları, maliyete göre kontrol profilleri |

## Kanıt sınırı

Güncel aday için çalıştırılmış test veya yayın kanıtı yok. Teslimlerin bütünlüğü işlevsel uyumluluğu kanıtlamaz. [Açık borçlar](../TEKNIK-BORC.md) ve [sonraki adım](../GUNCEL-DURUM.md) ayrı izlenir.
