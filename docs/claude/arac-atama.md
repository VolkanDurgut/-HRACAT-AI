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

## Açık / sonraki faz
- Gece yedeği (`yedekleme-gonder`) tablo listesine `arac_atamalari`, `arac_atama_depolari`, `ekipman_bildirimleri`
  eklenmeli (edge yeniden yüklenir).
- Faz 2: kantar DBA eşleşme rozeti / uyuşmazlık alarmı, dara çapraz kontrolü; iç piyasa sekmesi (kantar fişi fotoğrafı).
- Faz 3: müşteriye durum mesajları.
