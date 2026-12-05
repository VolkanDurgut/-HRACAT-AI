# Satın Alma — Claude notları

> 02.11.2026: CLAUDE.md'den bölünerek taşındı, metin DEĞİŞTİRİLMEDİ (bölüm sırası korunur).
> Bu konudaki yeni notlar bu dosyaya eklenir. Proje çapındaki kurallar kök `CLAUDE.md`'de.

## Satın Alma talepleri (26.10.2026)

- Kullanıcı isteği: departmanlardaki yetkili arkadaşlar ihtiyaç listesi hazırlar, "gönder"
  deyince execution@ + bbt@'ye mail gider; Burak Bey kalem bazında onaylar / reddeder,
  sonuç execution@'ye gider. Kararlar (26.10.2026): departmana özel GİRİŞSİZ link, departman
  ORTAK taslağı, sonuç sadece execution@'ye, kategorili genel satın alma.
- Migration `20261026100000_satin_alma.sql` (ihracat / iç piyasa tablolarına DOKUNMAZ):
  `satin_alma_departmanlari` (ad + 32 hex `token`, aktif), `satin_alma_listeleri`
  (taslak → bekliyor → sonuclandi; departman başına TEK taslak, tekil kısmi indeks;
  `liste_no` SA-YYYY-NNNN gönderimde `satin_alma_liste_sira` ile), `satin_alma_kalemleri`
  (kategori / birim CHECK listeleri `_shared/satin-alma.ts` ile BİREBİR; karar kalem bazında).
  Tablolar istemciye SADECE OKUNUR (`satin_alma` yetkisi + aynı şirket); yazmalar fonksiyonla.
  Denetim tetikleyicisi 3 tabloda. Başlangıç: ekteki formdaki 5 departman + süper adminlere
  (eski kişisel adres, bbt@) `satin_alma` yetkisi.
- Girişsiz sayfa `/talep/[token]` (açık tema, `GenelSayfaCerceve satisSatiri={false}`, noindex):
  ad soyad (localStorage `sa-talep-ad`), kalem ekle / sil (sadece açık taslaktan), "Listeyi
  gönder" (onay kutusu), son 10 gönderilen liste + kalem kararları ve red nedenleri.
  DB'ye doğrudan erişim YOK: edge function `satin-alma` (verify_jwt AÇIK, anon anahtarla)
  service_role ile `sa_token_bilgi / sa_token_kalem_ekle / sa_token_kalem_sil /
  sa_token_liste_gonder / sa_mail_sonuc` çağırır (anon/authenticated'a KAPALI).
  Sınırlar: taslakta 100 kalem, departman başına 24 saatte 10 gönderim. Pasif departman /
  yenilenmiş token → 404.
- Uygulama içi `/satin-alma` (menüde "Şirket İçi › Satın Alma", sadece yetkiliye görünür;
  yeni sayfa yetkisi `satin_alma`: auth-context, app-shell, yetki-utils, Yetkilendirme
  sayfası): Onay bekleyen (her kalemde Onayla / Reddet + isteğe bağlı red nedeni, "Tümünü
  onayla", not, hepsi seçilmeden kaydet kapalı, ConfirmDialog) · Sonuçlananlar (departman
  filtresi, sonuç mailini tekrar gönder) · Departmanlar ve bağlantılar (ekle, yeniden
  adlandır, aktif/pasif, bağlantı kopyala/aç, Yenile = yeni token). Maildeki
  `/satin-alma?liste=<id>` ilgili listeyi açar. Karar SONRADAN DEĞİŞMEZ. (Sekmeler 26.10.2026
  son hali: Onay bekleyen · Çek listeleri · Departman geçmişi · Departmanlar ve bağlantılar.)
- Karar: edge function `karar` (kullanıcının KENDİ JWT'siyle `sa_karar_ver`; yetki DB'de),
  sonra sonuç maili. Mail gönderilemezse liste YİNE kaydedilir, `gonderim_maili` /
  `sonuc_maili` = 'hata' olur; sayfada "tekrar gönder" (`mail_tekrar`, `sa_liste_mail_verisi`).
- UNEX ÇEK LİSTESİ (kullanıcı 26.10.2026: "onaylanan satın alım olduğunda aktif bir unex çeki
  oluşmalı, execution@'ye onaylanmış çek liste ile gelmeli; ilgili departmanı etiketleyip
  ileteceğim"; "çek" = kontrol listesi olarak yorumlandı): karar anında onaylanan kalem varsa
  listede `cek_token` + `cek_durumu='aktif'` (tamamen reddedilende çek yok). execution@'ye
  konu `[Departman] Onaylı satın alma çek listesi · SA-… (n kalem[, m reddedildi])` (iletme
  için departman etiketi), gövdede kutucuklu tablo + reddedilenler + "Çek listesini aç"
  düğmesi → girişsiz `/cek/[token]` (yazdırılabilir; alındı işaretle / geri al, ad isteğe
  bağlı localStorage `sa-cek-ad`). Uygulamada "Çek listeleri" sekmesinden de işaretlenir
  (`sa_cek_isaretle`, alan_ad = e-posta). Tüm onaylananlar alınınca `tamamlandi`; geri alınca
  `aktif`. Kural tek yerde `sa_cek_uygula`; reddedilen kalem işaretlenemez (tablo kısıtı
  `satin_alma_alindi_onayli`). `cek_token` departman sayfasına ASLA gitmez (`sa_liste_json`
  içermez; sadece karar / mail verisinde).
- DEPARTMAN GEÇMİŞİ: onaylanan tüm alımlar departmanın altında — uygulamada "Departman
  geçmişi" sekmesi (departman başına akordeon, arama, alındı / alınacak), departman
  bağlantısında "Onaylanan alımlarımız" (`sa_token_bilgi.onaylananlar`, en yeni 300 kalem).
- Alıcılar (kod varsayılanı, secret ile değişir): `SATIN_ALMA_ALICILARI` = execution@,
  bbt@; `SATIN_ALMA_SONUC_ALICILARI` = execution@. Gönderen "Unex Gıda Satın Alma
  <bildirim@ihracatasistanim.com>". Mail şablonları `supabase/functions/_shared/satin-alma.ts`
  (saf; uygulama da aynı etiketleri kullanır).
- Gece yedeği: 3 tablo `YEDEKLENECEK_TABLOLAR` + mail.ts "Satın alma" grubu + geri yükleme
  betiği `TABLO_SIRASI`.
- CANLI DURUM (27.10.2026 09:50 TR): migration `satin_alma` UYGULANDI (3 tablo, 16 fonksiyon,
  5 departman, `satin_alma` yetkisi bbt@ + eski kişisel adres; RLS açık; token RPC'leri
  anon/authenticated'a KAPALI doğrulandı). Edge function `satin-alma` v1 (canlı duman testi:
  geçersiz token 404, gerçek departman 200, oturumsuz karar 403). `yedekleme-gonder` v19:
  deneme 34 tablo, geri yükleme 32/32, uyarı yok. İlk deneme (26.10) onay penceresi
  yanıtsız kalınca zaman aşımına uğramıştı; o sırada canlıya hiçbir şey yazılmadı.
- Testler (scratchpad `sa/`): yerel PG16 senaryo SQL (yetki, şirket izolasyonu, sınırlar,
  token yenileme), edge function Node'da gerçek PG köprüsüyle (32 kontrol), Playwright e2e
  (girişsiz sayfa masaüstü/mobil, ortak taslak iki cihaz, gönderim maili, karar, sonuç maili,
  departman ekle / token yenile, yetkisiz yönlendirme, geçersiz bağlantı).
- 27.10.2026 GÜNCELLEME (migration `20261027100000_satin_alma_test_sil.sql`):
  - TEST DEPARTMANI: `satin_alma_departmanlari.test` (varsayılan false). Test departmanının
    talep + sonuç + tekrar gönderim mailleri SADECE `SATIN_ALMA_TEST_ALICISI` (varsayılan
    test adresi) adresine gider, konu "[TEST] " ile başlar, mailde sarı test şeridi.
    `sa_liste_json` ve `sa_token_bilgi` `test` döner; edge function yanıtlarında `test`.
    Uygulamada Departmanlar tablosunda "E-posta: Gerçek / Test" anahtarı, listelerde TEST
    rozeti; talep formu ve fişte "TEST MODU" şeridi. Kullanıcıya önerilen test yolu: ayrı bir
    test departmanı ekle → Test yap → bağlantıdan form gönder → onayla → fişi aç → sil.
  - `sa_departman_kaydet(p_id, p_ad, p_aktif, p_test default null)`: eski 3 parametreli sürüm
    kaldırıldı (3 adlı parametreli çağrı yeni sürüme düşer, test değişmez).
  - DEPARTMAN SİLME: `sa_departman_sil(p_id)` (yetki + şirket kontrollü) önce listeleri
    (kalemler cascade) sonra departmanı KALICI siler, `{departman, liste, kalem}` döner.
    Arayüzde çöp kutusu + ConfirmDialog (destructive) liste / kalem / bekleyen / aktif fiş
    sayısını yazar ve "Pasif" önerir.
  - KURUMSAL TASARIM (kullanıcı: "form görünüşünü beğenmedim, daha profesyonel b2b"):
    `/talep` ve `/cek` artık `components/satin-alma-belge.tsx` (ince lacivert bant, 4px
    köşe, tablo düzeni, nokta+metin durum etiketleri) kullanır; `GenelSayfaCerceve` diğer
    girişsiz sayfalar için AYNEN duruyor. `/talep` = "Satın Alma Talep Formu" (belge başlığı,
    tek satırlık kalem girişi, kalem tablosu / mobilde liste, "Formu onaya gönder", gönderilen
    formlar ve onaylanan alımlar tabloları). `/cek` = "ONAYLI SATIN ALMA FİŞİ" A4 belge (fiş
    no, bilgi tablosu, onaylanan kalemler + teslim alındı kutusu, reddedilenler, 3 imza
    alanı; `@page A4`, yazdır / PDF tek sayfa). Mail metinleri "çek listesi" yerine "Onaylı
    satın alma fişi"; uygulamada sekme "Onaylı fişler" + "Satın alma fişini aç" / "Fiş
    bağlantısını kopyala" (Volkan fişi ilgili departmana iletir). DB adları (`cek_*`) aynı.
  - Edge: Postgres'in İngilizce "permission denied for function" (42501) mesajı Türkçe
    "Bu işlem için yetkiniz yok…" olarak döner.
  - CANLI (27.10.2026): migration `satin_alma_test_sil` uygulandı (6 departman, test=false;
    yeni RPC'ler anon'a kapalı, authenticated'a açık doğrulandı), edge `satin-alma` v2
    (duman testi: bilgi 200 + `test` alanı, oturumsuz karar 403 Türkçe mesaj).
- 27.10.2026 (2) GÜNCELLEME (migration `20261027120000_satin_alma_liste_test.sql`):
  - Test bayrağı FORMA yazılır: `satin_alma_listeleri.test` gönderimde (`sa_token_liste_gonder`)
    departmanın o anki bayrağından kopyalanır, sonradan değişmez. `sa_liste_json.test` =
    taslakta departmanın, gönderilmişte formun bayrağı. (Önceden departman "Gerçek"e dönünce
    test formunun tekrar gönderimi gerçek alıcılara gidiyordu.) Canlıdaki test formu
    SA-2026-0001 kullanıcı onayıyla test=true işaretlendi.
  - Burak Bey onay ekranı (kullanıcı: "liste kalabalıksa zaman alır"): tek satır = tek kalem
    sıkı tablo (# · ürün+kategori+açıklama · miktar · talep eden · Onayla|Reddet segmenti),
    "Kalanları onayla (n)" (karar verilmemişleri onaylar; önce redler işaretlenir), hazır red
    nedenleri (Stokta var · Bütçe dışı · Gerekli değil · Ertelendi; `RED_NEDENLERI`) + serbest
    metin, >3 kalemde kısa "Hızlı karar" ipucu.
  - Fiş: imza kutuları KALDIRILDI (kullanıcı: onay sistemde, ıslak imza gereksiz); yerine
    "Elektronik onay · Onaylayan · Tarih" kaydı.
  - Logo: satın alma maillerinde ve `/talep`·`/cek` üst bandında logonun arkasındaki BEYAZ
    KUTU kaldırıldı (logo lacivert zeminde doğrudan, mailde 64px + ince ayırıcı çizgi); mail
    kartı köşesi 6px, düğme 4px.
  - CANLI (27.10.2026): migration `satin_alma_liste_test` uygulandı, SA-2026-0001 test=true
    (kullanıcı onaylı UPDATE), edge `satin-alma` v3 (duman: bilgi 200, departman test=false,
    gönderilmiş form test=true).

## Satın Alma — ad soyad zorunlu, canlıya geçiş (27.10.2026)

- Kullanıcı: "Satın alma kısmını tam anlamıyla kontrol edelim, aktif hale getireceğiz, test
  verilerini silelim. Her departman satın alma oluştururken isim belirtmeli; Volkan Durgut
  olarak gelmemeli." Sebep: talep formu adı localStorage'da (`sa-talep-ad`) HATIRLIYORDU.
- `/talep`: ad artık hatırlanmaz (eski anahtar ilk açılışta silinir); "Talep eden" her
  oturumda yazılır; gönderim onayında ayrı "Gönderen (ad soyad)" alanı (bu oturumda yazılan
  geçerli ad varsa onunla dolar, yoksa boş). `/cek`: "Teslim alan" hatırlanmaz (`sa-cek-ad`
  silinir), "alındı" işaretlerken ad soyad ZORUNLU (geri alırken değil).
- Kural (en az iki kelime, her biri ≥2 karakter, rakam/@ yok, boşluklar teke iner) TEK
  tanım iki yerde birebir: `_shared/satin-alma.ts` `adSoyadGecerli/adSoyadDuzelt` ve
  migration `20261027180000_satin_alma_ad_soyad.sql` `sa_ad_soyad_gecerli/duzelt`
  (`sa_token_kalem_ekle`, `sa_token_liste_gonder`, `sa_cek_token_isaretle` sunucuda da
  zorunlu tutar). Uygulama içi işaretleme (e-posta ile) değişmedi. Edge function değişmedi.
- DİKKAT: `sa_yetki_kontrol` = `satin_alma` sayfa yetkisi → bu yetkisi olan HERKES karar
  verebilir (27.10 canlı: bbt@, eski kişisel adres, operation@, ihracat@).
- CANLI (27.10.2026): migration `satin_alma_ad_soyad` uygulandı (3 token fonksiyonu yalnız
  service_role; doğrulama: "Ayşe Yılmaz" geçerli, "Ayşe" geçersiz). Test verisi (SA-2026-0001
  + Laboratuvar taslağı, hepsi "Volkan Durgut") silinmesi için kullanıcıya korumalı SQL
  verildi (MCP üzerinden DELETE yapılmaz); SQL numaralandırmayı SA-…-0001'e sıfırlar.
  Kullanıcı SQL'i çalıştırdı: 0 liste / 0 kalem / 6 departman, sıradaki form SA-2026-0001.

### Satın alma mail tasarımı v4 (27.10.2026)
- Kullanıcı: "bu tasarımı beğenmedim. Liste büyük olursa her türlü sığıyor değil mi?"
  ESKİ şablonda 100 kalemlik sonuç maili 102,3 KB idi → Gmail 102 KB'den sonra KIRPAR.
- Yeni şablon (`_shared/satin-alma.ts` mail bölümü): /cek fişiyle aynı belge dili — lacivert
  başlık (kutusuz logo, sağda belge adı + no), ince çizgili 2 sütun bilgi tablosu, düz kalem
  tablosu (# | Ürün/hizmet + not | Kategori | Miktar | Öncelik | Talep eden), fişte ayrı
  "Onaylanan" ve "Reddedilen (Red nedeni sütunu)" tabloları, 4px köşeli düğme + yedek bağlantı.
- Boyut: hücre biçimleri `<style>` sınıflarında (her hücrede tekrar yok) + tablo nitelikleri
  yedek. 100 kalem ≈ 26–27 KB (gönderim ve sonuç), 12 kalem ≈ 8 KB. Uzun ürün adları sarar;
  390 px telefonda yatay taşma yok (`@media` dolguları küçültür).
- Konu satırları, düğme metinleri, `/cek/<token>`, "ACİL", test şeridi DEĞİŞMEDİ.
- CANLI: edge `satin-alma` v6 (yalnız şablon; veritabanı değişmedi). Yerel test: edge
  harness 50/50, ölçüm `scratchpad/mail/olc.mjs N`.

### Teslim takibi kaldırıldı (27.10.2026)
- Kullanıcı: "Teslim alınır kısmı gerekli mi anlamadım. Bu kısmı kaldıralım."
- Fiş artık YALNIZ onaylı belge: `/cek` teslim alan alanı + "Teslim alındı" sütunu /
  kutuları yok, durum "Onaylı"; bilgi tablosunda "Onaylanan kalem" / "Reddedilen kalem".
  `/satin-alma` "Onaylı fişler": işaretleme yok, rozet "Onaylı · n/m kalem", filtre
  Onaylı fiş / Tamamı reddedildi; "Departman geçmişi"nde Durum sütunu yok. `/talep`
  onaylanan alımlarda teslim durumu yok. Fiş mailinden işaretleme notu çıktı.
- Veritabanı DEĞİŞMEDİ (alindi / cek_durumu sütunları, sa_cek_isaretle /
  sa_cek_token_isaretle fonksiyonları ve edge "cek_isaretle" işlemi duruyor, arayüz
  kullanmıyor). Edge `satin-alma` v7.
- Departmanlar bilgi kutusundan "Test işaretli departmanın e-postaları…" cümlesi kaldırıldı
  (Test düğmesinin title'ı açıklamayı taşımaya devam eder).

### Mükerrer kontrolü + ürün geçmişi (28.10.2026)
- Kullanıcı: "farklı departmanlarda aynı ürünler geliyor" → hata önleme 3 madde hemen;
  katalog için: "Her manuel olarak yazılan ürün daha önceden sipariş verilen ürünler olarak
  otomatik kayıt altına alınsın." (Ürün bazında birleşik onay / toplu alım listesi henüz YOK.)
- Eşleştirme TEK tanım iki yerde birebir: `_shared/satin-alma.ts` `urunNorm` / `urunEslesme`
  ve migration `20261028100000_satin_alma_mukerrer_urun_gecmisi.sql` `sa_urun_norm`
  (Türkçe harf katlama ç→c ı/İ/I→i ş→s…, küçük harf, harf/rakam dışı → boşluk).
  "ayni" = anahtar eşit; "benzer" = kısa adın TÜM kelimeleri uzun adda (tek kelimede ≥4 harf).
  Canlı PG 17.6'da aynı sonuç doğrulandı.
- Tablo `satin_alma_urunleri` (company_id + ad_norm tekil; ad = ilk yazım, kategori/birim =
  son kullanılan, kullanim sayısı). Tetikleyici `satin_alma_urun_gecmisi`: form taslak →
  bekliyor olunca kalemler eklenir (test formu HARİÇ; reddedilenler de dahil — "yazılan her
  ürün"). İçe aktarma: canlıda 11 ürün. RLS: satin_alma yetkilisi okur; yazma yalnız tetikleyici.
- `sa_token_kalem_ekle`: aynı formda aynı anahtar → 23505 "Bu ürün formda zaten var: X · 3 Adet
  (Ad Soyad). Yeni satır yerine mevcut kalemin miktarını artırın." Yeni `sa_token_kalem_miktar`
  (taslak kalemi; p_acil true ise acil yapar, normal'e çevirmez). Edge `satin-alma` v8:
  işlemler `urunler`, `kalem_miktar`.
- `/talep`: ürün alanı combobox — "Daha önce sipariş verilen ürünler" (yön tuşu/Enter/Esc;
  seçince kategori + birim dolar, imleç miktara). Yazılan ürün için notlar: formda aynısı
  (turuncu kutu + "Mevcut kalemi N Birim yap"; birim farklıysa açıklama; Kalem ekle eklemez),
  formda benzeri, departmanın onay bekleyen formunda, son 30 günde departmana onaylanan.
- `/satin-alma` karar kartı: kalem altında "Bu formda N kez geçiyor", "Başka departmanda da
  onay bekliyor: Dep · ürün · miktar (SA-…)" (aynı formdakiler tek satırda; yalnız aynı test
  durumundaki formlar), "Son 30 günde bu departmana onaylandı: … · tarih (SA-…)"; başlıkta
  "N kalemde not". Hesap istemcide (`kalemNotlariHesapla`, yüklenen son 300 liste).
- Yerel test: `scratchpad/sa/mukerrer.sql`, edge `test.mjs` A2 bölümü, `edge/e2e3.mjs`
  (öneri, mükerrer, birleştirme, notlar, onay ekranı, 31 gün sınırı). e2e2 (50) da geçti.
- Sonraki adım (konuşuldu, yapılmadı): ürün bazında birleşik onay + toplu satın alma listesi;
  ürün geçmişinde yanlış yazımları gizleme / birleştirme ekranı.

### Katalog, tedarikçi, toplu ekleme, haftalık liste (31.10.2026)
- Kullanıcı: "Her hafta perşembe sipariş veriliyor (mutfak alışveriş listesi, Excel); Burak Bey
  onayı gerekiyor" + "ÜRÜNLER HER SEFERİNDE KENDİNİ OTOMATİK KAYIT ETSİN… bir süre sonra
  seçerek ilerleyebilmeliyiz."
- Migration `20261031100000_satin_alma_katalog_haftalik.sql` (CANLIDA, adı
  `satin_alma_katalog_haftalik`; repo dosyası canlı `schema_migrations.statements` metninden
  birebir, md5 ee02bfd2…): birimler + gr / kova / bidon; `satin_alma_kalemleri.tedarikci`;
  katalog (`satin_alma_urunleri`) + tedarikci / son_miktar; `sa_token_urunler` departmana özel
  `dep_*` alanları; `sa_token_kalemler_ekle` (toplu, ≤100, formda olan atlanır, geçersiz satır
  hepsini geri alır, `olusturma = clock_timestamp()` sıra korunur); departman `haftalik_gun`
  (1=Pzt..7), `hatirlatma_eposta` (≤3), `son_hatirlatma`; `sa_departman_haftalik` (yetkili),
  `sa_haftalik_hatirlatma_al / _sonuc` (service_role).
- Edge `satin-alma` v9 (canlı = repo, birebir doğrulandı): `kalemler_ekle`, `haftalik_hatirlatma`
  (pg_cron `satin-alma-haftalik` 06:00 UTC = 09:00 TR, MCP ile kuruldu, komut repoda YOK).
  Haftalık departmanın onay e-postası konusu "Haftalık satın alma listesi: …"; onaylı fiş
  e-postası ve `/cek` onaylananları TEDARİKÇİYE göre gruplar (ilk görünüş sırası,
  belirtilmemiş en sonda, sıra no gruplar boyunca ardışık).
- `/talep`: "Hızlı liste" — Katalogdan seç / Geçen listeyi kopyala (reddedilen seçili gelmez) /
  Excel'den yükle (`lib/satin-alma/excel.ts`, jszip + düzenli ifade, YAPAY ZEKÂ YOK; sütunlar
  başlık + İÇERİĞE göre: örnek dosyada 2. "Birim" sütunu ürün adı; "NOT: X" → açıklama;
  bilinmeyen birim / okunamayan miktar turuncu işaretlenir, SESSİZCE ATLANMAZ). Panel
  `components/satin-alma-toplu.tsx`; formda olan ürün "Formda var", tekrar "Listede tekrar".
  Kalemde Tedarikçi alanı (datalist); öneride "son 8 Kova · 1 kez aldınız · CEM MARKET".
- `/satin-alma` Departmanlar: "Haftalık liste" sütunu (gün + hatırlatma e-postası).
- 02.11.2026 NOT: ilk teslimden önce çalışma ortamı sıfırlandı, commit'lenmemiş ekran kodu
  kayboldu; migration + edge canlıdan birebir geri alındı, ekranlar yeniden yazıldı. Test:
  Excel okuyucu birim testi + Playwright 46 kontrol (taklit edge, gerçek Excel 49 kalem).
  DERS: her parça bitince HEMEN commit + bundle.

### Teslim takibi GERİ EKLENDİ (03.11.2026)
- Kullanıcı: "Satın alma kısmında onayını aldığımız ürünlerin siparişlerini verdik. Ve geldi.
  Şimdi teslim edeceğiz fakat nasıl izleyebiliriz?" 27.10 kapalı kararı açıkça soruldu →
  "Evet, geri ekle"; işaretleyen: İKİSİ DE (satın alma + departman); aşama: YALNIZ teslim.
- Veritabanı / edge DEĞİŞMEDİ (alindi / alinma_zamani / alan_ad, cek_durumu / cek_tamamlanma,
  sa_cek_token_isaretle + edge "cek_isaretle" zaten canlıda). İşaretleme HER İKİ YERDEN fiş
  token'ıyla edge "cek_isaretle": `alan_ad` = TESLİM ALANIN ad soyadı (zorunlu; sunucuda da
  `sa_ad_soyad_gecerli`). `sa_cek_isaretle` (e-postayı yazar) arayüzde KULLANILMIYOR.
- `/cek`: "Teslim" sütunu (kutu → tarih + ad, "Geri al" iki adımlı), araç çubuğunda "Teslim
  alan (ad soyad)" + "Tümünü teslim aldım (n)"; Durum "Teslim bekliyor · a/b" / "Teslim
  tamamlandı"; bilgi tablosunda Teslim + Bekleyen / Tamamlanma satırı. Ad HATIRLANMAZ.
  Yazdırmada geri al gizli; A4 tek sayfa (test fişi 941/1032 px).
- `/satin-alma` Onaylı fişler: rozet "Teslim bekliyor · a/b" / "Teslim tamamlandı", filtre
  Teslim bekleyen / Teslim tamamlanan / Tamamı reddedildi, sekme "(n · m teslim bekliyor)".
  Açılan fişte `TeslimPaneli`: teslim alan ad soyad + kalem "Teslim edildi" + "Tümünü teslim
  edildi"; geri al ConfirmDialog. Departman geçmişinde "x teslim edildi · y bekliyor" + Teslim
  sütunu. `/talep` onaylanan alımlarda Teslim sütunu, form durumu "Tamamlandı · tümü teslim".
- Fiş mailinin metni DEĞİŞMEDİ (edge deploy yok). Test: e2e_teslim 24 + e2e 46.

### Haftalık liste kolaylıkları (14.11.2026)
- Kullanıcı: "Burak Bey bir sürü kalemi tek tek onaylayacak… her cumartesi zahmetli. Kendi
  şablonumuza uyarlatamaz mıyız?" Plan onaylandı (Faz 1 + 2). Faz 3 (standart liste /
  otomatik onay) ONAYLANMADI: Burak Bey'in kararı bekleniyor, YAPILMADI.
- Excel okuyucu ÇOKLU BLOK (`lib/satin-alma/excel.ts`): her "Miktar" başlık hücresi bir blok
  (yan yana + alt alta). Blok başlığı ("ALIŞVERİŞ LİSTESİ (30.10.2026) CEM MARKET") ve bant
  satırı ("TAKOZLAR · 12 kalem") → tedarikçi (`baslikTedarikcisi`; "GENEL İHTİYAÇLAR", tarih,
  "Alışveriş Listesi" tedarikçi sayılmaz). Satırdaki tedarikçi önce gelir. Hiçbir bloğa
  girmeyen dolu hücre UYARI ile listelenir (eskiden 30.10 dosyasında SÖNMEZ ET + TOPTANCI
  sessizce düşüyordu: 46 kalemin 32'si okunuyordu; şimdi 46/46). "20 kg" tek hücre → miktar +
  birim. Diğer dolu sayfa varsa uyarı. Önizleme anahtarı hücre adresi (`hucre`, ör. "I3").
- TEKRAR KURALI ürün + TEDARİKÇİ (`kalemAnahtari`; DB `sa_token_kalem_ekle`, migration
  20261114120000). Patates hem TAKOZLAR'dan hem CEM MARKET'ten eklenebilir.
- Karar ekranı (`/satin-alma`): tedarikçi grupları (aç/kapa, "Bu grubu onayla"), "geçen
  haftaya göre" rozetleri (`lib/satin-alma/karsilastir.ts`: Yeni / Miktar arttı / Birim
  değişti / Geçen sefer reddedildi / Miktar azaldı / Geçen sefer de vardı / Her hafta;
  karşılaştırma aynı departmanın önceki SONUÇLANAN listesiyle, onaylanan miktarla),
  "Yalnız değişenleri göster" (gizlenen kalemler "Kalanları onayla" ile onaylanır).
- DEĞİŞTİREREK ONAYLA: `satin_alma_kalemleri.onay_miktar` (null = talep edilen) + `onay_notu`
  (migration 20261114130000; `sa_karar_ver`, `sa_liste_json`, `sa_token_bilgi`). Edge
  "karar" alanları geçirir. Fiş (/cek), sonuç maili, /talep ve Onaylı fişler onaylanan
  miktarı + "Talep: X" + onay notunu gösterir. Eski istemci alanları göndermezse davranış aynı.
- `/talep` "Haftalık şablonu indir": son gönderilen liste, okuyucunun okuduğu bant düzeninde
  (`lib/satin-alma/sablon.ts`; reddedilenler yok, onaylanan miktar). Gidiş-dönüş testli.
- Testler: tests/satin-alma-excel.test.ts, tests/satin-alma-karsilastir.test.ts. DB testleri
  geri alınan işlemde (kalıcı veri yok). Gerçek mail GÖNDERİLMEDİ.

## Ön onay + haftalık toplu liste (21.11.2026)

- Kullanıcı: "Departmanlar her sipariş verdiğinde sadece bana gelsin. Ben onay verince Burak
  Beye onaya gönderilsin ... cumartesiden cumartesiye satın alma günü ... cumartesi gününe kadar
  birikecek. (Acil durumda hemen de onaya gönderebileceğim.) Daha sonra toplu alışveriş listesi
  oluşacak. Bütün departmanlar için ve onaya sunacağız."
- Akış: `taslak → on_onay (Volkan Bey) → bekliyor (Burak Bey) → sonuclandi`.
  Migration `20261121050000_satin_alma_on_onay_toplu.sql`: durum CHECK'e `on_onay`;
  `satin_alma_toplu` (TSA-YYYY-NNNN, `satin_alma_toplu_sira`, RLS yalnız okuma, denetim
  tetikleyicisi); listelere `toplu_id`, `on_onay_email`, `onaya_sunma_zamani`.
  - Departman "gonder" → `sa_token_liste_on_onaya_gonder` (durum on_onay). Eski
    `sa_token_liste_gonder` (doğrudan bekliyor) edge deploy geçişi için DURUYOR, yeni kod çağırmaz.
  - Acil → `sa_onaya_sun(liste)`; toplu → `sa_toplu_olustur(liste_ids[])` (hepsi on_onay olmalı;
    test + gerçek form karışamaz); Burak Bey toplu karar → `sa_toplu_karar_ver(toplu, kararlar, not)`:
    her form için MEVCUT `sa_karar_ver` (tek işlem). Onaylı fiş / sonuç maili form bazında aynı.
  - Ürün kataloğu tetikleyicisi artık `taslak → on_onay|bekliyor` geçişinde (ikinci kez saymaz).
  - `sa_liste_json` + `toplu_id`, `onaya_sunma_zamani`.
- Edge `satin-alma` yeni işlemler (oturum): `onaya_sun`, `toplu_sun`, `toplu_karar`,
  `toplu_mail_tekrar`. Alıcılar: `SATIN_ALMA_ON_ONAY_ALICILARI` (vars. execution@: departman
  formu geldi), `SATIN_ALMA_ONAY_ALICILARI` (vars. bbt@: acil form + toplu liste).
  Eski `SATIN_ALMA_ALICILARI` KULLANILMIYOR. Mail: `gonderimMaili(l, "on_onay" | "acil" | "onay")`,
  `topluOnayMaili(t)` (departman tablosu + tedarikçiye göre kalemler, departman sütunlu).
- UI `/satin-alma`: "Ön onay" sekmesi (yönetici açınca varsayılan): form seçimi (varsayılan tüm
  gerçek formlar), toplu liste önizlemesi, "Toplu listeyi oluştur ve Burak Bey'e sun", kartta
  "Acil: hemen onaya sun". "Onay bekleyen"de toplu liste TEK `KararKarti` (sanal liste,
  `lib/satin-alma/toplu.ts`; talep eden sütununda departman). `?toplu=<id>` bağlantısı.
  Toplu liste okuma `lib/satin-alma/veri.ts`. Departman sayfası: "Ön onayda · cumartesi toplu listeye girer".
- Excel okuyucu: "Tedarikçi / Not" hücresinde `TEDARİKÇİ · not` (· • | boşluklu) → tedarikçi +
  açıklama (`tedarikciNotAyir`; önce not tedarikçi adına yapışıp ayrı grup açıyordu). Birimler +
  `sise` (Şişe), `kavanoz` (Kavanoz): CHECK, `sa_token_kalem_ekle`, `BIRIMLER`, `BIRIM_ESLER` birlikte.
- Testler: `tests/satin-alma-on-onay.test.ts`.

## 28.11.2026 Birleşik toplu liste, eşit dağıtım, son sipariş, tedarikçi PDF

- Kullanıcı: "Aynı siparişler birleştirilmeli ve yanında da hangi departmanların ne kadar dahil
  olduğu da belirtilmeli." YALNIZ GÖRÜNÜM: veritabanında kalemler form bazında ayrı kalır,
  karar kalem bazında kaydedilir (`sa_karar_ver` değişmedi, migration yok).
- `_shared/satin-alma.ts`: `birlesikSatirlar` (anahtar = tedarikçi + `urunNorm` + birim; birimi
  farklı olan ayrı satır), `departmanKisaAd` ("UNEX GIDA- LOJİSTİK" → "Lojistik",
  "UNEXLİDAS- İDARİ BİNA" → "Unex Lidaş", kullanıcı kararı), `esitDagit`, `sonSiparisHaritasi`.
- `esitDagit(toplam, talepler)` (kullanıcı onayı 28.11): toplam departmanlara EŞİT bölünür;
  azaltmada kimse istediğinden fazla almaz (artan pay diğerlerine); talepler tam sayıysa sonuç
  tam sayı, kalan birim en çok isteyene (eşitse ilk forma). 0 pay = o kalem "Toplu onayda miktar
  azaltıldı" nedeniyle reddedilir. Artırmada fark eşit eklenir.
- Karar ekranı (toplu): 2+ departmanlı ürün `birlesikSatiri` (Onayla / Değiştir / Reddet tüm
  paylara). Değiştir: "Yeni toplam" → eşit dağıtım → paylar tek tek düzeltilebilir (0 = verilmez).
  Tek departmanlı satır eski `kalemSatiri`. Ön onay "Toplu listeyi önizle" de birleşik.
- Son sipariş: tüm departmanlarda ürünün en son onaylanan siparişi ("14.11.2026 · 2 koli ·
  Muhasebe"); test ve gerçek ayrı. Karar ekranında ve ön onay önizlemesinde.
- `topluOnayMaili`: Toplam + "Departman payı" sütunu (talep eden payın yanında). Edge `satin-alma`
  bu sürümle yeniden deploy edilmeli (deploy sonrası canlı = repo karşılaştırması).
- Tedarikçi sipariş listesi PDF (`lib/satin-alma/tedarikci-liste.ts` + `tedarikci-pdf.ts`):
  Unex logolu, departman bilgisi YOK, aynı ürün tek satır. Ön onay önizlemesinde "Sipariş listesi
  önizle (PDF)" (talep miktarları, ÖNİZLEME filigranı); "Onaylı fişler" üstünde "Tedarikçi
  sipariş listeleri" (son 3 toplu liste, onaylanan miktarlar). Avansas müşteri temsilcisine
  e-postayla gönderim henüz YOK (adres bekleniyor; ilk gönderim test adresiyle).

## 29.11.2026 Tedarikçi ürün kodu (Avansas)

- Migration `20261129100000_sa_urun_tedarikci_kodu.sql` (canlıya ÖNCE uygulandı): `satin_alma_urunleri`
  + `tedarikci_kodu`, `tedarikci_urun_adi`, `tedarikci_url`, `tedarikci_birim`, `tedarikci_paket_ici`,
  `tedarikci_fiyat` (site fiyatı, KDV DAHİL, 1 tedarikçi birimi; TEKLİF DEĞİL), `tedarikci_fiyat_tarihi`.
  `sa_urun_gecmisi_kaydet` tetiği bu kolonlara dokunmaz. Kodlar/fiyatlar (iş verisi) repoda YOK,
  canlıya SQL ile işlendi (Avansas 9 ürün).
- `lib/satin-alma/tedarikci-kod.ts`: eşleşme `urunNorm(urun)` = `ad_norm` (+ kalemde tedarikçi
  yazılıysa aynı tedarikçi). Sipariş hesabı: birim aynıysa miktar aynen; bizde "adet", tedarikçide
  "N'li paket" ise yukarı yuvarlanmış paket ("50 adet → 1 paket (50'li)"); başka fark → tutar yok +
  uyarı ("Birim farklı"). `tahminiToplam` grup başlığında ("Tahmini … TL (site fiyatı, KDV dahil)").
- Ekran: karar ekranı (tek ve birleşik satır, "Değiştir"de yeni toplamla), ön onay önizlemesi;
  `veri.ts tedarikciKodlariOku` (okunamazsa boş, sayfa bozulmaz).
- Tedarikçi PDF: "KOD" sütunu, tedarikçinin ürün adı ürünün altında, miktar tedarikçi biriminde
  (talep açıklamada: "Talep: 50 adet").

## 01.12.2026 Tedarikçi indirimi + genel toplam / indirimli toplam + fiyatlı onay maili

- Kullanıcı: "500 TL indirim aldığımızı da belirtmeliyiz. İndirim girilecek alanı her seferinde indirim
  olacaksa girebilmeliyiz ve genel toplam ve genel toplamdan düşülmüş hali belirtilmeli."
- Migration `20261201160000_satin_alma_indirim.sql` (canlıya ÖNCE uygulandı, geriye uyumlu):
  `satin_alma_toplu.indirimler jsonb` ({"AVANSAS": 500}); `sa_indirim_duzelt` (0–1.000.000 TL, 2 basamak,
  0 = yok, en çok 20 tedarikçi); `sa_toplu_olustur(p_liste_ids, p_indirimler DEFAULT '{}')` (eski imza
  düşürüldü, varsayılan sayesinde eski edge çağrısı aynen çalışır); `sa_toplu_indirim_kaydet` (yalnız karar
  verilmeden önce); `sa_toplu_json` + `indirimler` + `fiyatlar` (tedarikçi kodlu ürünler, mail için).
- Hesap TEK yerde: `_shared/satin-alma.ts` (tedarikçi kod hesabı buraya taşındı; `lib/satin-alma/tedarikci-kod.ts`
  yeniden dışa aktarır): `indirimBul`, `indirimMetniOku` ("500", "1.250,50"), `indirimleriTopla`, `tutarOzeti`
  (genel − indirim = indirimli, en az 0), `tutarlariTopla`.
- Edge `satin-alma`: `toplu_sun` + `indirimler`; yeni `toplu_indirim` { toplu_id, indirimler } (mail göndermez).
  Onay maili: kalemde "Tahmini tutar" sütunu (+ kod, adet→paket notu), tedarikçi altında genel toplam /
  indirim / indirimli toplam, bilgi tablosunda "Tahmini tutar … − … indirim = …".
- Ekran: ön onayda "Tutar özeti" (tedarikçi başına genel toplam, İndirim (TL) kutusu, indirimli toplam;
  geçersiz / genel toplamdan büyük indirim sunmayı engeller); karar ekranında grup başlığında indirim ve
  "İndirim gir / düzelt" (karar öncesi), altta "Onayladıklarınız: …" (değiştirilen miktarlarla).
- Test: `tests/satin-alma-indirim.test.ts` (kurgusal veri).
- 01.12.2026 (kullanıcı: "birim fiyatlar da belirtilmeli"): `birimFiyatYazi` ("539,90 TL / koli"); onay mailinde
  "Birim fiyat" + "Tutar" sütunları, ekranda kod etiketinde birim fiyat. Edge `satin-alma` v59 dağıtıldı
  (yayındaki 3 dosya repoyla birebir karşılaştırıldı).

## 01.12.2026 Ön onayda kalem düzenleme

- Kullanıcı: "ön onay kısmında adet kısmını ve ürün kısımlarında düzenleme yapılabilmeli."
- Migration `20261201170000_sa_on_onay_kalem_duzenle.sql` (canlıya ÖNCE uygulandı; oturum taklidiyle 5 senaryo
  denendi ve geri alındı): `sa_on_onay_kalem_duzenle(kalem, urun, miktar, birim)` YALNIZ `on_onay` formda;
  kurallar departman formuyla aynı (ürün 2–200, 0 < miktar ≤ 1.000.000, birim listesi, aynı formda aynı ürün +
  tedarikçi tekrarı yok). Eski hal `denetim_kayitlari`'na düşer. Talep eden / tedarikçi değişmez.
- Edge `on_onay_kalem_duzenle` (mail göndermez), v60 dağıtıldı; yayındaki 3 dosya repoyla birebir.
- Ekran: ön onay formunda "Kalemler" açılınca her satırda kalem düzenleme düğmesi (kalem simgesi) → ürün adı, miktar, birim,
  Kaydet / Vazgeç (Enter / Esc); satırda Avansas kodu, birim fiyat ve tutar da görünür; kayıttan sonra tutar
  özeti yenilenir.
- Veri (01.12.2026, kullanıcı onayıyla): 07 uç Muhasebe 1 + Unex Lidaş 1 (toplam 2).

## 01.12.2026 Tedarikçi sipariş listesi PDF'inde fiyatlar

- Kullanıcı: "PDF ön izle kısmında fiyatlar gözükmüyor." (28.11'de PDF fiyatsız tasarlanmıştı; 29.11 / 01.12 fiyat
  eklemelerinde PDF'e taşınmamıştı.)
- `tedarikci-liste.ts`: kodlu satıra `birimFiyat` + `tutar` (tedarikçi satış biriminde; ekran/mail ile aynı hesap).
- `tedarikci-pdf.ts`: BİRİM FİYAT + TUTAR sütunları, altta Genel toplam (KDV dahil) / İndirim / İndirimli toplam
  kutusu + "liste fiyatı" ve "N satırın fiyatı yok" notu (fiyatlı satır yoksa kutu basılmaz). `indirim` seçeneği:
  ön onay önizlemesinde Tutar özeti'ne girilen indirim, onaylı listede toplu listenin kayıtlı indirimi.
- Görsel kontrol: jsPDF çağrılarını tarayıcıda Inter fontuyla SVG'ye çizen test aracıyla (yerelde jsPDF yok),
  gerçek ön onay verisiyle 4.617,60 / −500 / 4.117,60 doğrulandı.

## 01.12.2026 Ön onayda kalem silme

- Kullanıcı: "Ön onayda ürün silebilmeliyim. Mesela 07 uç kaldırılmalı."
- Migration `20261201180000_sa_on_onay_kalem_sil.sql` (canlıya ÖNCE; oturum taklidiyle 3 senaryo denendi, geri alındı):
  `sa_on_onay_kalem_sil(kalem)` YALNIZ `on_onay` formda; formun SON kalemi silinmez (form toplu listeye
  eklenmez, işareti kaldırılır). Silinen kalemin tamamı `denetim_kayitlari`'nda.
- Edge `on_onay_kalem_sil` (mail göndermez), v61 dağıtıldı; yayındaki 3 dosya repoyla birebir.
- Ekran: ön onay kalem satırında düzenle düğmesinin yanında çöp kutusu → onay penceresi ("formdan kaldırılsın mı?");
  formun tek kalemiyse düğme pasif ve açıklamalı.
- Veri (01.12.2026, kullanıcı isteği): 07 uç SA-2026-0021 ve SA-2026-0022'den bu fonksiyonla kaldırıldı.

## 01.12.2026 Sepet mutabakatı (önceden onaylı sepet kalemleri + tedarikçi teklifi + Burak Bey'e not)

- Kullanıcı: "Mailde tedarikçinin sunduğu fiyat ile tutmuyor. Mail atacaksak satın alma ajanını ne için
  geliştiriyoruz?" / "Biz bunun onayını önceden zaten almıştık. Burak Bey onay ekranında onların zaten önceden
  onaylandığını görebilmeli." Tedarikçi sepeti, toplu listede olmayan ama DAHA ÖNCE onaylanmış ve henüz
  alınmamış kalemleri de içerebilir (ör. Kantar fişinde "A5 kantar etiketi" = tedarikçinin A5 fotokopi kağıdı).
- Migration `20261201190000_satin_alma_sepet_mutabakati.sql` (canlıya ÖNCE):
  `satin_alma_toplu.sepet` jsonb `{ "<TEDARIKCI>": { teklif, ekler: [{ kalem_id, tedarikci_kodu, miktar, + kopya:
  urun, kalem_miktar, kalem_birim, liste_no, departman }] } }` ve `sunum_notu` (≤ 1.000).
  `sa_sepet_duzelt`: ek kalem aynı şirket, fiş `sonuclandi`, kalem `onaylandi` ve ALINMAMIŞ, test bayrağı toplu ile
  aynı; ürün kodu o tedarikçinin kataloğunda; aynı kalem iki kez eklenemez; teklif 0–1.000.000.
  `sa_toplu_olustur(liste_ids, indirimler, sepet DEFAULT '{}', not DEFAULT null)` (eski çağrı aynen çalışır);
  `sa_toplu_json` + sepet, sunum_notu. Doğrulama: gerçek kalemlerle olumlu + 5 olumsuz senaryo (salt okunur).
- Hesap (`_shared/satin-alma.ts`, ekran / mail / PDF aynı): `TutarOzeti.ek` (önceden onaylı tutar genel toplama
  dahil), `sepetEkSatirlari`, `sepetEkToplami`, `teklifKarsilastir` (kuruş hassasiyeti), `sepetEkKaynagi`,
  `tedarikciKatalogu`, `koddanUrun`.
- Ön onay → Tutar özeti: tedarikçi satırının altında **Önceden onaylı kalem ekle** (onaylı fiş kalemi + tedarikçi
  ürünü + sepetteki miktar; ad katalogda varsa kod/miktar kendiliğinden), **Tedarikçi teklifi (TL)** (tutuyor /
  fark rozeti), **Burak Bey'e not**. Eksik satır / hatalı teklif sunmayı engeller; teklif farkı engellemez (uyarı).
- Burak Bey: mailde tedarikçi grubunun altında "Sepette · önceden onaylı (karar gerekmez)" tablosu, tutar kutusunda
  Bu liste + Önceden onaylı = Sepet toplamı − İndirim = İndirimli toplam + Tedarikçi teklifi ✓; not kutusu.
  Karar ekranında aynı satırlar "ÖNCEDEN ONAYLI" rozetiyle (karar düğmesi yok) ve not.
- Tedarikçi PDF'i (ön onay önizleme ve onaylı liste): önceden onaylı satırlar "Önceden onaylı · fiş" açıklamasıyla
  listeye ve toplama girer (tedarikçi sepetiyle birebir).
- Edge v62 (`toplu_sun` + sepet, not). Testler `tests/satin-alma-sepet.test.ts` (kurgusal veri).
- Gerçek ön onay verisiyle mail önizlemesi yapıldı: liste + önceden onaylı − indirim, tedarikçi teklifiyle kuruşu kuruşuna tuttu.
- 03.12.2026: SA-2026-0025 (ASİSTAN; tahta silgisi + tahta kalemi, AVANSAS) kullanıcı isteğiyle token fonksiyonlarıyla ön
  onaya gönderildi; katalogda Avansas kodları 135927 ve 20NZFD (fiyat + paket içi) tamamlandı. Avansas sepetiyle
  (4.881,66 − 500 kupon = 4.381,66) ortak hesapla fark 0 doğrulandı.

## Onaylı kalemi iptal etme (05.12.2026)
- Kullanıcı: "Nevresim takımı için onay göndermiştik fakat gerek kalmadı... İptal butonu olsaydı ... teslim
  tamamlandı olarak gözükürdü." Onaylı fişler → fiş → teslim bekleyen kalemde **İptal** (neden zorunlu; hızlı
  nedenler: Gerek kalmadı / Stokta var / Başka yerden alındı / Tedarikçide yok). **İptali geri al** mümkün.
- Veritabanı (migration `20261205160000_satin_alma_kalem_iptal.sql`): `satin_alma_kalemleri.iptal_zamani /
  iptal_eden / iptal_nedeni`; yazma yalnız `sa_kalem_iptal(kalem, iptal, neden)` (satin_alma yetkisi; anon kapalı).
  Karar (onaylandi) DEĞİŞMEZ. İptal edilen kalem teslim beklemez (fiş tamamlanabilir), teslim işaretlenemez
  (`sa_cek_uygula`), sepete "önceden onaylı" eklenemez (`sa_sepet_duzelt`); teslim edilmiş kalem iptal edilemez.
  Mevcut 4 fonksiyon elle yeniden yazılmadı: canlı tanım okunup tek satır yamalandı (eşleşmezse migration durur).
- Ekran: `lib/satin-alma/iptal.ts` (saf: `teslimBekliyor`, `teslimOzeti`, `teslimDurumuHesapla`), çağrı
  `lib/satin-alma/veri.ts` `kalemIptalEt`. Fiş rozeti "Teslim tamamlandı · n kalem · 1 iptal"; departman fiş
  sayfası (/cek) ve talep sayfası (/talep) "İptal edildi" gösterir (iptal edemez). `ConfirmDialog` isteğe bağlı `children`.
- Canlı doğrulama (geri alınan deneme): SA-2026-0006 nevresim iptal → fiş tamamlandi; iptalli kalem teslim reddi;
  geri al → aktif; teslimli kalem iptal reddi; nedensiz iptal reddi. Testler `tests/satin-alma-iptal.test.ts`.
- Aynı gün: SA-2026-0018 yumuşatma tuzu onay miktarı 3.000 → 2.500 kg (`onay_miktar` + not; talep 3.000 kayıtta).

## Sade onay ekranı (05.12.2026)

Kullanıcı: "Ürün ismi, departman birleşimi, miktar, fiyat gibi sadece ve öz, kolay okunabilir ve onaylanabilir olmalı." Örnek tasarım onaylandı, ardından uygulandı.

- `KararKarti` satırı: **Ürün | Departman | Miktar | Tutar | Karar**. Karar düğmeleri yalnız simge (✓ onayla, kalem değiştir, ✕ reddet); `aria-label` ve `aria-pressed` korunur. Sıra numarası sütunu kaldırıldı.
- Ayrıntılar (kategori, açıklama, talep eden, tedarikçi kodu, birim fiyat, son sipariş, departman payları, kalem notları) ürün adına tıklayınca açılır. Notlu kalemde "Not" rozeti, acilde "ACİL", geçen haftaya göre rozet satırda kalır.
- **Fiyat her zaman girilmiyor:** kodlu ürün ya da fiyat yoksa tutar "—". Grup toplamı yalnız fiyatlı kalemlerden; fiyatsız kalem sayısı altta yazılır. Hiç fiyat yoksa tutar bloğu gösterilmez.
- Tedarikçi başlığı: ad · kalem (satır) sayısı · tahmini / ödenecek tutar + dolu **Tümünü onayla** düğmesi (`kalanlariOnayla(g.kalemler)`; mantık aynı).
- "Sepette, önceden onaylı" kalemler tek kapalı satır (tutarıyla); tıklayınca liste açılır (`SepetEkSatirlari baslik={false}`).
- Grup altı hesap: `ozetSatirlari` → Bu listedeki kalemler / Sepette önceden onaylı / İndirim / Ödenecek (indirim yoksa "Toplam", yalnız liste varsa "Tahmini toplam"). İndirim düzenleme ve teklif rozeti aynı blokta.
- Saf yardımcılar: `lib/satin-alma/onay-gorunum.ts` (`satirTutari`, `departmanlarYazi`, `ozetSatirlari`), testler `tests/satin-alma-onay-gorunum.test.ts`. Karar kaydı, e-posta ve veritabanı değişmedi.
