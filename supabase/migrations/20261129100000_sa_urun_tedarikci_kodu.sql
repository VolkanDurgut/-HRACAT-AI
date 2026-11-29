-- 29.11.2026 Satin alma: urun katalogunda TEDARIKCI URUN KODU.
-- Kullanici: "Urun kodlarini isimleri ile beraber sisteme ekleyelim" (Avansas sepet listesi).
-- satin_alma_urunleri (bizim urun adi, ad_norm ile) -> tedarikcinin urunu: kod, ad, baglanti,
-- satis birimi + paket ici adet, site fiyati (KDV DAHIL, 1 tedarikci birimi) ve fiyat tarihi.
-- Kolonlar bos olabilir; sa_urun_gecmisi_kaydet tetigi bu kolonlara DOKUNMAZ (upsert yalniz
-- kullanim/kategori/birim/tedarikci/son_miktar gunceller), kod bilgisi korunur.
-- Okuma mevcut "Satin alma yetkilisi okur" politikasiyla; yazma yalniz yonetici SQL'i.
-- Is verisi (kodlar, fiyatlar) bu dosyada YOK; canliya ayrica islenir.

alter table public.satin_alma_urunleri
  add column if not exists tedarikci_kodu text,
  add column if not exists tedarikci_urun_adi text,
  add column if not exists tedarikci_url text,
  add column if not exists tedarikci_birim text,
  add column if not exists tedarikci_paket_ici numeric,
  add column if not exists tedarikci_fiyat numeric,
  add column if not exists tedarikci_fiyat_tarihi date;

alter table public.satin_alma_urunleri
  drop constraint if exists satin_alma_urunleri_tedarikci_kodu_chk,
  add constraint satin_alma_urunleri_tedarikci_kodu_chk check (tedarikci_kodu is null or length(btrim(tedarikci_kodu)) between 1 and 40),
  drop constraint if exists satin_alma_urunleri_tedarikci_urun_adi_chk,
  add constraint satin_alma_urunleri_tedarikci_urun_adi_chk check (tedarikci_urun_adi is null or length(tedarikci_urun_adi) <= 300),
  drop constraint if exists satin_alma_urunleri_tedarikci_url_chk,
  add constraint satin_alma_urunleri_tedarikci_url_chk check (tedarikci_url is null or (tedarikci_url like 'https://%' and length(tedarikci_url) <= 500)),
  drop constraint if exists satin_alma_urunleri_tedarikci_birim_chk,
  add constraint satin_alma_urunleri_tedarikci_birim_chk check (tedarikci_birim is null or tedarikci_birim in ('adet', 'paket', 'koli', 'kutu', 'top', 'kg', 'gr', 'litre', 'metre', 'takim', 'kova', 'bidon', 'sise', 'kavanoz', 'diger')),
  drop constraint if exists satin_alma_urunleri_tedarikci_paket_ici_chk,
  add constraint satin_alma_urunleri_tedarikci_paket_ici_chk check (tedarikci_paket_ici is null or (tedarikci_paket_ici > 0 and tedarikci_paket_ici <= 100000)),
  drop constraint if exists satin_alma_urunleri_tedarikci_fiyat_chk,
  add constraint satin_alma_urunleri_tedarikci_fiyat_chk check (tedarikci_fiyat is null or (tedarikci_fiyat >= 0 and tedarikci_fiyat <= 100000000));

comment on column public.satin_alma_urunleri.tedarikci_kodu is 'Tedarikcinin urun kodu (or. Avansas 52709)';
comment on column public.satin_alma_urunleri.tedarikci_paket_ici is 'Tedarikci satis biriminin icindeki adet (or. 50''li paket = 50); bizim birimimiz adet ise siparis paketi hesaplanir';
comment on column public.satin_alma_urunleri.tedarikci_fiyat is 'Tedarikci sitesindeki fiyat, KDV DAHIL, 1 tedarikci birimi icin (teklif degil)';
