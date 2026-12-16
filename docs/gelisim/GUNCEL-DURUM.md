# Güncel durum ve oturum devri

## 16 Aralık 2026 · 012/A · Maersk API bağlantı altyapısı (Aşama 1)

Maersk Developer Portal entegrasyonu "UNEX AI" oluşturuldu (müşteri kodu 12900986342). Anahtarlar kullanıcı tarafından Supabase Edge Function Secrets'a girildi (`MAERSK_CONSUMER_KEY`, `MAERSK_CLIENT_SECRET`); değerler depoda yok. Kullanıcı bu görevde geliştirmeyi Claude'a verdi (S0 + S1).

Yeni dosyalar: `supabase/functions/_shared/maersk.ts`, `supabase/functions/maersk/index.ts`, `tests/maersk.test.ts`. Edge fonksiyonu yalnız okuma yapar (bağlantı testi, Vessels, Deadlines), veritabanına yazmaz. Yeni tablo veya migration yok. Ayrıntı: [altyapı notu](../claude/altyapi.md).

Doğrulama (ağdan yalıtılmış Linux kopyası, `unshare -n`): tip kontrolü 0 hata, CI lint 0 hata, tests dahil geniş lint 0 hata (300 mevcut uyarı, değişmedi), `npm test` 706/706, build başarılı (45 sayfa; sentetik font ve kurgu Supabase değerleri). Edge dosyası Deno kalıbıyla ayrıca tip kontrolünden geçti. Commit, push ve edge yayını (S3) bekliyor. Canlı bağlantı testi yayından sonra yapılacak.

## 15 Aralık 2026 · 011/D · Commit öncesi durum

Claude’un 011/C denetimindeki Linux çalışma kopyasında tip kontrolü 0 hata, CI kapsamındaki lint başarılı, LF ve CRLF testleri ayrı ayrı 686/686, build başarılı (45 sayfa). Sentetik font ve Supabase değerleri kullanıldı. Claude ağ izolasyonunu `unshare -n` ve bağlantı denemesiyle doğruladığını bildirdi.

Bu sonuçlar 011/D öncesine aittir. 011/D’de eşit adetli konşimento uyarısı, navlun testi tipleri ve teslim kuralları güncellendi. Manuel PDF kararı C ve hazırlık koşulları değişmedi. Yerelde yalnız statik kontrol yapıldı. Windows çalıştırması, gerçek tarayıcı, canlı yayın doğrulaması ve Claude’un son denetimi bekliyor. Commit, push ve yayın yetkisi verilmedi.

## 15 Aralık 2026 · 011/B-3 · Denetime devir

011/B-2 yerel teslimi kabul edildi. Claude’un bağımsız denetimi bekleniyor. [Kalıcı görev dağılımı](PROJE-HAFIZASI.md) ve [AGENTS.md bölüm 5](../../AGENTS.md) geçerlidir. Bu devir kaynak değişikliği, commit, push, bundle veya yayın yetkisi vermez. Önceki dinamik doğrulamalar açık kalır.

## 15 Aralık 2026 · 011/B-2 · Yerel uzlaştırma

- 011/B-1 patch farkları yerel kaynaklarla karşılaştırıldı. Araç Atama oturum yüklenirken bekler. Şirket yoksa RPC çağrılmaz. Rol de okunamadıysa şirket doğrulanamadı uyarısı verilir. SQL ve yetki kuralları değişmedi.
- İhracat Evrakları (/draft-onay) dördüncü gruplama tüketicisi oldu. ETA değişmedi. Acilir testinde çocuk üçüncü argümana taşındı. İki yeni kaynak sözleşmesi LF ve CRLF metnini aynı şekilde okur.
- Claude’un main tabanlı bulut kopyasında bildirilen sonuç 684 testten 683 başarı, bir Excel stil hatası ve üç tip hatası. 011/B dosyalarında lint hatası bildirilmedi. Ağ izolasyonu bağımsız doğrulanmadı. Bu sonuçlar yerel çalışma ağacına ait değildir.
- Yerelde 009/G daraltma ve tip düzeltmeleri ile slPara("gri", "GBP") dahil 154 stil hesabı zaten mevcut. Yeni navlun değişikliği yapılmadı. Yerel doğrulama statik kapsamda. Testler, tip denetimi, lint, build ve izole ekran kontrolleri bekliyor.

## 15 Aralık 2026 · 011/B · Yerel ekran iyileştirmeleri

- Sipariş Listesi’nde Yenile ve teklif düzeltme aynı navlun okumasını geçersiz kılar. Sorgu yalnız Plan’da çalışır. Hata, boş liste ve bekleme ayrıdır. ETA yalnız başarılı kayıtta aynı düzenlemeyi kapatır, İptal korunur.
- Araç Atama’da kullanıcı/şirket değişimi ekran durumunu ayırır. Gün ve yenileme değişiminde eski okuma sonuçları bırakılır. Navlun ve araç okumalarında ortak izleyici ağ isteğini kesmez.
- Kontrol Merkezi (/analiz), Ana Panel (/panel) ve İhracatlar (/ihracatlar) dosya kimliğine göre sıralı gruplama kullanır. Pazar yüklemelerinde yalnız Kutu ve Acilir, İç Piyasa’da yalnız kapatma açıklaması ortaklaştırıldı.
- Statik inceleme yapıldı. tests/ekran-guncelligi.test.ts ve tests/ekran-bellegi.test.ts çalıştırılmadı. İzole ortamda sekme/sorgu sayıları, hata ve tekrar deneme, ETA iptal ve geç yanıt, hızlı gün/şirket değişimi, üç ekranın sıra/toplam eşitliği, iki yükleme görünümü ve iki kapatma penceresi doğrulanacak. Performans ölçümü, tip kontrolü, lint ve build bekliyor. Yayın yok.

## 14 Aralık 2026 · 010/A-2 · Kullanıcı kararı C

- Kullanıcı mevcut manuel PDF davranışını açıkça onayladı. Doğrudan sayfada başarılı sorgular sonrası eksik konteynerle uyarılı görüntüleme ve indirme serbest. Filigran veya yeni belge türü yok. MSC web, onay ve gönderilmiş kayıtları değişmedi.
- Otomatik operasyon hazırlığı ayrı. Kart rezervasyon bazlı, SQL kuyruğu hâlen toplam bazlı. Oturum, şirket ve dosya değişiminde belge durumu ayrıldı. Sorgu hatasında PDF üretilmez. Dinamik doğrulama açık.

## 14 Aralık 2026 · 010/A-1 · Statik inceleme

- PDF adresi güncel model ve şirketle sınırlandı, iptal edilen üretimin hatası yok sayılıyor. Ek sentetik kontroller çalıştırılmadı. Dosya/şirket geçişi, geç hata ve URL temizliği izole doğrulama bekliyor.
- `01e1d72` doğrudan sayfada eksik konteynerle uyarılı PDF üretiyordu. 010/A kısıtı geçici, manuel taslak kararı açık. Kuyruk alımında konteynerlerin yeniden doğrulanması ve geçersizleşen işin tekrar hazır olduğunda ele alınması ayrı kapsamda.

## 14 Aralık 2026 · 010/A · Konşimento hazırlığı

- Kart ve doğrudan PDF sayfası artık `lib/document-readiness.ts` içindeki `konsimentoKonteynerleriHazir` kontrolünü kullanır. Dosya içinde her rezervasyonun pozitif adedi benzersiz ekipmanlarla tam eşleşmeli. Tek rezervasyonda bağlantısız kayıt dosyadan eşleştirilir. Kantar, DBA, onay ve gönderim ayrı kalır.
- Otomatik hatırlatma SQL/Edge akışı değişmedi. Toplam eşit ama dağılım hatalıysa hatırlatma ile ekran ayrışabilir. Ayrı yetkiyle değerlendirilmeli.
- Sentetik kaynaklar eklendi, çalıştırılmadı. İzole ortamda birim testleri, tip/lint/build, kart ve doğrudan bağlantı, silme sonrası yenileme, MSC ve hatırlatma uyumu bekliyor.

## 14 Aralık 2026 · 009/J-4 · Güncel durum

- Kullanıcı 009/J-3 ve Ek Talimat 01 incelemelerini kabul etti. Geliştirme dalı `dev/009-kontrollu-devir`, HEAD `060be80c59985b21a8bd1bd57502f7d3320713ab`. Tarihsel 002/B–D arşiv referansları mevcut.
- İrsaliye okuyucusunda bir, sipariş formu okuyucusunda iki `pdf.destroy()` çağrısı `pdf.loadingTask.destroy()` olarak değiştirildi. Değişiklikler yerel. PDF uyumluluğu dinamik doğrulama bekliyor. Dependabot PR #8 birleştirmeye hazır değil, `import.meta` uyarısı açık.
- Kullanıcı Ubuntu temel güncellemesini tamamladığını bildirdi. Uygulama test ortamı henüz kabul edilmedi. [Açık takip](TEKNIK-BORC.md) sürüyor.
- Sıradaki iş geliştirme görevi **010/A — Konşimento talimatı hazırlık kurallarının birleştirilmesi**. Ayrı yetkilendirme bekleniyor.

## 12 Aralık 2026 · 009/D · O tarihte doğrulanan durum

- Dal `docs/008-sonsuz-gelisim`, HEAD `43a33b1f2a41a9f8772b56e79c3d121705f5831f`. [008/F](gorevler/008-calisma-anayasasi.md) yerel teslimi doğrulandı. Yerel main aşağıdaki 008/D başlangıç SHA’sında kaldı.
- [009/A–C](gorevler/009-kontrollu-devir-teslim.md) envanter, statik kabul ve uyumluluk incelemelerini tamamladı. 002/E koşullu kabulde. Mevcut haliyle uygulama veya çalıştırma izni yok.
- 009/D kapsamında kararlar ve kabul koşulları yerel belgelere aktarıldı. Bu değişiklikler stage edilmedi veya commit edilmedi. Güncel uygulama testleri, uzak sistemler ve yayın durumu doğrulanmadı.

## 009/D sonunda planlanan görev

[ADR-004](kararlar/ADR-004-kontrollu-git-devri.md) uyarınca tarihsel `ci-01-next16.bundle` zincirinin ayrı referansa kontrollü yerel devri bekliyor. **Ayrı S2 yetkisi gerekir.** Önce dalı, SHA’ları, kullanıcı değişikliklerini, yerel belge değişikliklerini ve teslim bütünlüğünü yeniden doğrula. Aktarım henüz yapılmadı.

## 008/D · Doğrulanan başlangıç

- Dal `main`, kaynak commit `a83c59db186b7c0498dc9a9cb2538e220efeef57`.
- Başlangıçta staged dosya yoktu. İki mevcut kullanıcı değişikliği koruma kapsamında.
- Sekiz hedef dosya başlangıçta yoktu. Bu kayıt yazılmadan önce diğer yedi yeni belge yerelde görüldü.
- Bu SHA uygulamanın yerel başlangıç sürümünü gösterir. Uzak dal, yayın ve yeni belgelerin Git teslim durumunu kanıtlamaz.

## 008/D · Başvuru kaynakları

[Çalışma anayasası](../../AGENTS.md) sürüm 1.1 ve [ADR-001](kararlar/ADR-001-calisma-modeli.md) geçerli başvuru kaynaklarıdır.
[008 kaydı](gorevler/008-calisma-anayasasi.md) kapsamı ve ek hükümleri özetler.
[Proje hafızası](PROJE-HAFIZASI.md) ilgili iş kurallarına yönlendirir.
[Teknik borç listesi](TEKNIK-BORC.md) yeniden değerlendirilecek adayları içerir.

## 12 Aralık 2026 · 008/E

Yeni oturum doğrulaması S0 kapsamında tamamlandı. Başlangıçta talimatlar bağlamdaydı.
Diskten otomatik yükleme mekanizması doğrulanamadı. AGENTS.md elle başarıyla okundu.
Denetim sonuçları yukarıdaki 008 kaydında yer alır.

## 008/E sonunda bekleyen işler ve o tarihteki teslim sınırı

1. 002/A–002/E için ayrı devir incelemesi bekliyor. Eski teslimleri uygulamadan önce 008 kaydındaki karşılaştırmayı yap.
2. 008/F yetkisi iki belge güncellemesi, yerel dal, sekiz belgenin stage edilmesi ve tek yerel commit ile sınırlıdır. Yerel commit GitHub'a teslim veya canlı yayın anlamına gelmez.

Bu görevde uygulama testleri, canlı altyapı ve uzak sistemler doğrulama kapsamı dışındadır.
Yeni oturumda bu tarihli kaydı güncel görev ve gerçek çalışma ağacıyla karşılaştır.
Önemli bir değişiklikten sonra yalnızca yetki kapsamında güncelle.
