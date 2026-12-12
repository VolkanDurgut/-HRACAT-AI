# UNEX-AI proje hafızası

Bu dizin, bir göreve başlarken hangi kaynağın okunacağını gösterir.
[Çalışma anayasası](../../AGENTS.md) yetkiyi, [güncel durum](GUNCEL-DURUM.md) son yerel doğrulamayı belirtir.
Aşağıdaki iş kuralları mevcut belgelerden özetlenmiştir. Canlı davranışın doğrulaması ayrı yapılır.

## Projenin kapsamı

UNEX-AI siparişten sevkiyata kadar ihracat işlemlerini, iç piyasayı, satın almayı ve raporlamayı bir araya getirir.
Bir işlemde değişen miktar, tarih veya durum başka bir ekrandaki görevi, belgeyi ya da hesaplamayı etkileyebilir.
Önce kaydın kaynağını, ardından onu kullanan ekranları, belgeleri ve zamanlanmış işleri belirle.

## Konu dizini

| Konu ve kaynak | Önce araştırılacak ilişki |
|---|---|
| [İhracat](../claude/ihracat.md) | Proforma, rezervasyon, konteyner, evrak hazırlığı, draft onayı, kantar, ETD ve ETA |
| [Sipariş](../claude/siparis.md) | Excel aktarımı, kısmi sevkiyat, yükleme planı, ön ödeme, navlun ve rapor |
| [İç piyasa](../claude/ic-piyasa.md) | İş emri, alış ve satış, sipariş formu, irsaliye, kantar ve kapanış |
| [Satın alma](../claude/satin-alma.md) | Talep, ön onay, tedarikçi sepeti, iptal ve teslim |
| [Pazar](../claude/pazar.md) | Müşteri dönüşümü, sipariş bağlantısı ve takip |
| [Analiz ve rapor](../claude/analiz-rapor.md) | Panel, analiz, sevkiyat raporu ve gece yedeği |
| [Altyapı](../claude/altyapi.md) | Yetkilendirme, veri erişimi, kapasite ve bakım |
| [Araç atama](../claude/arac-atama.md) | Filo, ekipman, sürücü akışı ve ofis onayı |

## Kaynak kodunda yön bulma

[CLAUDE.md](../../CLAUDE.md) içindeki bölüm başlıklarını esas al. Satır aralıkları 008/D başlangıç sürümüne aittir.

- 78–99 ve 209–251. Sayfalar ve bileşenler mevcut tema ve ERP kitini kullanır. Yeni veri erişimi ilgili lib modülünde tutulur. Geniş kapsamlı yeniden düzenleme ayrı değerlendirilir.
- 221–224. Evrak hazırlık kurallarını ortak yardımcıdan çağır. Aynı belgeye iki ekranda farklı sonuç üretme.
- 250–251 ve 270–284. Kantarın kendi oturum kontrolünü koru. Yetkiler yüklenmeden yönlendirme yapma. Yetkisiz sekme ve sıfır yetki durumlarını ayrı denetle.
- 308–329. Uygulama ve Edge ortak hesaplarında Deno import düzenini ve uygulamadaki adlandırılmış dışa aktarımları koru. Değişen ortak dosyanın tüm tüketicilerini bul.

## Kritik kararlar ve regresyon örnekleri

- Sipariş listesinde sistem kaydı önceliklidir. Aynı proforma birden fazla sevkiyata bölünebilir. Excel satırı yüzünden dosya kaybolmamalı. Bağlı ve bağsız satırları ayrı dene (61–64).
- Birleşik faturada beklenen tutarı grubun toplamıyla karşılaştır. Aynı grup için mükerrer beyanname görevi oluşturma (65–66).
- Cut-off tarih ve saatlerini ham okuyan proje yardımcılarını kullan. Gece geç saatte girilen tarihin ekranda ve PDF'te ertesi güne kaymadığını denetle (286–297).
- Navlun karşılaştırmasında ortak konteyner maliyetini kullan. Süresi geçmiş teklif en iyi seçilemez. Sipariş belgesindeki 4.28 bölümüne bak.
- İç piyasa sipariş formunda onaylanan şablonu ve belge kaynağı işaretlerini koru. Uygulama markası ile müşteri belgesinin marka kuralları ayrıdır (51–56, 116–124).
- Yönetici görevleri ile gönderim işaretlerini ayır. Hazır metni otomatik gönderime dönüştürme (58–60).
- Satın alma sepetinde önceden onaylanmış kalemlerin mutabakatını denetle. Teslim takibi için eski kaldırma kararının sonradan değiştiğini dikkate al (125–126).
- Kapatılmış kararlar için önce 101–126 bölümünü ve konu belgesindeki son kullanıcı kararını karşılaştır. Askıya alınan özelliği eksik iş sayma.

## Operasyonel başvuru

- [Kantar ve otomatik DBA](../kantar-dba-otomatik.md) deneme, elle karşılaştırma ve durdurma adımlarını içerir.
- [Felaket kurtarma](../felaket-kurtarma.md) veri ve dosya kurtarma kapsamını ayrı ele alır.
- [Güvenlik](GUVENLIK.md) ve [yayın prosedürü](YAYIN-VE-GERI-DONUS.md) işlem öncesi kontrolleri açıklar.

Yeni bir modül veya kalıcı karar geldiğinde burada yalnızca yönlendirmeyi güncelle.
Karar gerekçesini [kararlar](kararlar/) altında, önemli sonuçları [görevlerde](gorevler/) tut.

## Kalite ve devir kaynakları

- [009 görev kaydı](gorevler/009-kontrollu-devir-teslim.md) envanteri, kanıt sınırını ve açık riskleri özetler.
- [ADR-002](kararlar/ADR-002-eslint-teknik-borc.md) lint borcunu, [ADR-003](kararlar/ADR-003-regresyon-izolasyonu.md) izolasyonu ve davranış hedeflerini tanımlar.
- [ADR-004](kararlar/ADR-004-kontrollu-git-devri.md) tarihsel kaynakları güncel geliştirmelerle ilişkilendirir. İşlem öncesinde [güncel durumu](GUNCEL-DURUM.md) kontrol et.
