# Araç Atama Paneli + Şoför Ekipman Bildirimi (02.12.2026, Faz 1 — ihracat)

Kullanıcı: "Şoför formu olmasına gerek yok. Süleyman Bey yönetim panelinden kamyonu sürükleyip iş emrine götürecek,
'tamamla' diyecek; WhatsApp'ta gruba linksiz yönlendirme metni, linkler şoförlere tek tek. Şoför tek ekranda booking,
ekipman (2x), gıda uygunluğu hatırlatması ve fotoğraf yükleme görecek. Konteyner numarası yanlış yazılırsa masraf çıkar:
kesin doğru okuyamıyorsak manuel kalır." Mühür fotoğrafı da istenir (kullanıcı onayı 02.12.2026).

## Akış
1. `/arac-atama` (yetki `kantar`): iş emri = Yükleme Planı booking'i (`yukleme_plani_veri`, excel/sistem; boş ekipman
   — yoksa ardiyesiz / ETD — tarihi seçilen gün −3 … +21, gemisi kalkmamış). Kamyon kartı (1x / 2x) sürükle-bırak
   (telefonda: dokun → "Buraya ata") → `arac_atama_ekle` (taslak). Depo plandan; panelde elle → `arac_atama_depolari`
   (yükleme planı değişmez).
2. "Tamamla" → `arac_atama_tamamla`: 32 hex token, link günün sonuna kadar (TR) geçerli, depo anlık yazılır.
   Grup metni `grupMesaji` (bağlantısız, müşteri adı yok) ve şoför mesajı `soforMesaji` → `wa.me/?text=` (kişi seçici;
   numara SAKLANMAZ).
3. `/ekipman/[token]` (girişsiz, açık tema): Başla → `ekipman_token_baslat` (kapasite kadar konteyner kaydı; kalan
   yetmezse kalan kadar) → fotoğraf (tarayıcıda 1600 px JPEG) → edge imzalı yükleme → `ekipman_token_foto` (depoda
   dosya var mı kontrol edilir) → 3 fotoğraf → `ekipman_token_bitir` → ONAY BEKLİYOR. Okuma arka planda başlar.
   Aynı gün aynı linkle "Yeni konteyner aldım".
4. Okuma (edge `ekipman`, Gemini, 3 fotoğraf tek istek): yalnız ÖNERİ (`okunan_*`, `okuma`). `_shared/ekipman-okuma.ts`:
   rakam bölümünde O→0, I/L→1; ISO 6346; tek geçerli aday + mühür + güven yüksek = "kesin" (yalnız rozet).
5. Onay (yetki `ihracatlar`, panelde fotoğraf yanında): `ekipman_bildirim_onayla` — 4 harf + 7 rakam, kontrol hanesi
   tutmalı (tutmuyorsa "kapıda gerçekten böyle" işareti; gerçek vaka: kapıda hatalı basılmış numara), aynı konteyner 45
   gün / aynı mühür 90 gün içinde ikinci kez onaylanamaz. Onaylanınca booking'in TEK rezervasyonlu dosyası varsa
   `konteynerler`'e yazılır (aynı dosyada aynı no varsa yazmaz); dosya yoksa "dosya bekleniyor", sonra "Dosyaya aktar".
6. Sonra mevcut kontroller: kantar DBA birebir eşleşme, draft BL kontrolü.

## Kurallar (tek yer: migration `20261202100000_arac_atama_ekipman.sql` + `20261202110000_arac_atama_urun.sql`)
- Kalan = plan adedi − dosyadaki konteyner − aktarılmamış bildirim (yükleniyor/onay bekliyor/onaylı). Atama ayrıca açık
  araç kapasitesini düşer; aşılamaz. Bildirimi olan araç kaldırılamaz; gönderilmiş ve bildirimsiz araç İPTAL olur.
- İstemci tablolara yazamaz (RLS yalnız okuma); her şey fonksiyonlardan. Token fonksiyonları yalnız service_role.
- Fotoğraflar `ekipman-fotolari` (özel, 8 MB, jpeg/png/webp); okuma: kendi şirketi + kantar/ihracatlar.
- Ürün adı (kullanıcı: "kesin doğru olduğundan emin olduğumuz proformalardan"): (1) plan satırı Sipariş Listesi
  satırına bağlı → o proforma; (2) Sipariş Listesi BL sütunu booking'i birebir içeren satır(lar), hepsinde aynı ürün;
  (3) rezervasyonlu dosya; (4) plan cinsi. Plan cinsi farklıysa panelde sarı uyarı.
- Denetim: `arac_atamalari`, `ekipman_bildirimleri` → `denetim_tetikleyici`.
- Canlı doğrulama (02.12.2026, geri alınan işlem): 2x atama, fazla atama reddi, depo, tamamla, token, 2 fotoğrafla
  bitirme reddi, yanlış yol reddi, kontrol hanesi reddi, mühür tekrar reddi, onay → `dosya_yok`, kalan 0. 20 fonksiyonun
  gövdesi repo dosyalarıyla md5 birebir.

## Yayın
- Migration'lar CANLIDA (02.12.2026). Edge `ekipman` kullanıcı CLI'siyle: `npx supabase functions deploy ekipman
  --project-ref <ref>` (verify_jwt AÇIK; anon anahtarla çağrılır). `GEMINI_API_KEY` mevcut secret.
- Deploy sonrası `get_edge_function` çıktısı repo ile karşılaştırılır.

## v2 (02.12.2026): filo + iç piyasa + hız
Kullanıcı: "Araç 1 gibi gözükmesin. Bizim kendi kaydettiğimiz plakalar gözüksün. Plaka ve isim soyisim bilgisi ile sisteme
plaka kaydedilebilir; kayıttan sonra araç atanmaya müsait hale gelecek. 8 aracımız orada olsun, altta açık konteyner ve
iç piyasa işleri olsun, oraya sürükleyelim. İç piyasa alış ve satış iş emirlerine ve varsa aktif gemi sevkiyatına da
araç atanabilmeli." Migration `20261202120000_arac_atama_filo.sql` + `20261202130000_arac_atama_kantar_dorse.sql` (CANLIDA).
- **Zaman aşımı düzeltmesi:** eski `arac_atama_plan_adedi` / `tamamla` her booking için `yukleme_plani_veri`'yi (~1 sn,
  sipariş listesi dahil) çağırıyordu → "canceling statement due to statement timeout". Yeni `arac_atama_plan(şirket)`
  yalnız `sevkiyat_plani` + `rezervasyonlar` okur (aynı kurallar; 236 booking'de eski hesapla birebir — EXCEPT 0/0);
  `arac_atama_veri` planı bir kez okur, kalan satırda hesaplanır. Ölçüm (lojistik yetkisiyle): ~0,27 sn.
- **Filo `arac_filosu`:** çekici plaka, dorse plaka, şoför ad soyad, telefon (WhatsApp için, isteğe bağlı), 2x, aktif.
  Plakalar veride, repoda yok. Yeni kayıt `arac_filo_kaydet` (plaka + ad soyad zorunlu; silme yok, pasif). Şoför adı
  boş araç ATANAMAZ ("Kaydı tamamla"). İlk 8 kayıt 30.11 / 01.12 alış e-irsaliyelerindeki (resmi belge) plaka–dorse–şoför
  eşleşmesinden açıldı; bir araçta irsaliye yok → ad/dorse boş, kullanıcı tamamlar. TCKN SAKLANMAZ. Eski boş
  `plakalar` tablosuna dokunulmadı.
- **Atama `arac_atama_ata`:** filo aracı → ihracat booking'i (eski kurallar: plan adedi, kalan, 2x yalnız 2x
  işaretli araçta) ya da iç piyasa: `ic_alis_siparisleri` (açık), `ic_is_emirleri` (açık; nakliye alıcıdaysa panelde
  sarı not, atama serbest — kullanıcı isteği), `ic_gemi_tahliyeleri` (durum açık). Aynı araç aynı güne aynı işe iki kez
  atanamaz. `arac_atamalari`: `filo_id`, `plaka`, `ic_kaynak` (alis/satis/gemi), `ic_kaynak_id` + CHECK.
- **Tamamla:** link (token) yalnız ihracat atamasına; iç piyasa link almadan gönderilir (doğrulama kantar). Grup metni
  ihracat + İÇ PİYASA bölümleri, plakayla; satışta müşteri adı yazılmaz. Şoföre mesaj: telefon kayıtlıysa doğrudan
  `wa.me/<numara>`, yoksa kişi seçici.
- **Kantar:** kantar bazı tartımlarda çekici yerine DORSE plakasını yazıyor (01.12 irsaliyeleriyle doğrulandı) → filo
  kartındaki "Kantar n tartım" çekici VEYA dorse ile eşleşir.
- **Şoför ekranı:** başlıkta plaka (`ekipman_token_bilgi.plaka`; edge değişmedi, aynen iletir).
- Canlı doğrulama (geri alınan işlem, lojistik yetkisiyle): 2x ihracat, fazla atama reddi, isimsiz araç reddi, çift
  atama reddi, alış / satış / gemi ataması, iç piyasada 2x reddi, tamamla (ihracata token, iç piyasaya yok), depo,
  şoför ekranında plaka. Fonksiyon gövdeleri repo ile md5 birebir.

## v3 (02.12.2026): tek ekran + 2 fotoğraf + testler
Kullanıcı: "Tek ekrana sığdırabilmeliyiz. Şoför bağlantısında 3 görsele gerek yok; sadece konteyner ve mühür görselleri
eklenmeli. Gerekli testleri yapınız; karşılaşacağımız hataları tespit edebilmeliyiz."
- **Panel tek ekran:** üstte kompakt filo şeridi (8 araç tek sıra), altta üç sütun — konteyner işleri | iç piyasa |
  sekmeli "Gönderim / Konteyner onayı". Geniş ekranda (≥1280 px) sütun yüksekliği pencereye göre hesaplanır, sütunlar
  kendi içinde kayar; Tamamla araç çubuğunda. Onay bekleyen varsa sağ sütun kendiliğinden "Konteyner onayı"na geçer.
- **Şoför ekranı 2 adım:** `FOTO_ADIMLARI` (Konteyner numarası → Mühür), telefonda kaydırmasız. Fotoğraflar yüklenip
  "bitir" yarıda kalırsa sayfa açılınca BİR KEZ kendisi bitirir, olmazsa "Gönder" düğmesi (sonsuz deneme yok).
- **Kural tek kaynaktan:** `_shared/ekipman-okuma.ts` `EKIPMAN_FOTO_SAYISI = 2` → edge `yukle_url` en fazla 2 izin;
  migration `20261202140000_ekipman_iki_foto.sql` → `ekipman_token_bitir` en az 2. `ekipman_token_foto` üst sınırı 3
  kaldı (yayın sırasında eski ekran kırılmasın; asıl kapı edge). Okuma talimatı "kapı tarafı + mühür".
- **Edge yayını gerekir:** `npx supabase functions deploy ekipman --project-ref <ref>` (verify_jwt açık).
- **Testler:**
  - `tests/ekipman-edge.test.ts` (npm test): edge kodu Deno'suz, sahte ağla — token / yol / iki fotoğraf kapısı, depoda
    olmayan dosya, bitir → okuma (2 görsel tek istek), okuma servisi hatası ve anahtarsız durum, panel "yeniden oku"
    yetkisi, veritabanı hata metninin şoföre ulaşması, ekran / edge / veritabanı fotoğraf sayısı eşitliği (sınır
    değiştirilince test kırılır — denendi).
  - `supabase/tests/arac_atama_senaryo.sql`: SQL Editor'de çalıştırılır; tek işlem, sonda kendini geri alır, sonuç
    hata mesajında ("SENARYO SONUCU: n geçti / m kaldı"). Kimlikler canlı veriden seçilir. 02.12.2026: 39 geçti / 0 kaldı
    (+ kalan sınırı ayrıca: 5 boş yere 6. araç reddedildi).
- Not (02.12.2026): kullanıcı 7 aracın 2x işaretini kaldırdı (operasyon kararı); 2x yalnız işaretli araca atanır.

## Açık / sonraki faz
- Gece yedeği (`yedekleme-gonder`) tablo listesine `arac_atamalari`, `arac_atama_depolari`, `ekipman_bildirimleri`
  eklenmeli (edge yeniden yüklenir).
- Faz 2: kantar DBA eşleşme rozeti / uyuşmazlık alarmı, dara çapraz kontrolü; iç piyasa atamasında kantar tartımı ↔
  irsaliye eşleşmesi (atanan plaka + gün). Panel filosu `panel_filo_durumu` (tahmini filo) yerine `arac_filosu`'na
  bağlanabilir.
- Gece yedeği listesine `arac_filosu` da eklenmeli.
- Faz 3: müşteriye durum mesajları.
