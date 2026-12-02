-- ============================================================================
-- IC PIYASA SIPARIS FORMU + TEK SEFERLIK IS EMRI + ALIS IRSALIYE PDF EKLEME - CANLI SENARYO TESTI (02.12.2026)
-- Migration: 20261202230000_ic_siparis_formu_olustur.sql
--
-- NASIL: Supabase SQL Editor'de (postgres) tamamini calistirin. Script veriye HICBIR SEY BIRAKMAZ: tum adimlar tek
-- islemdedir ve sonda bilerek hata firlatilir (ROLLBACK). Sonuc o hata mesajindadir:
--   "SENARYO SONUCU: N gecti / 0 kaldi | ..."  -> kaldi > 0 ise "KALDI" yazan adimlara bakin.
-- Sayaclar (ic_siparis_formu_sira, ic_is_emri_sira) sonda eski degerine geri alinir (sira islemi geri alinmaz).
-- Kimlikler sabit yazilmaz: ic_piyasa + ic_alis yetkili kullanici, bir musteri karti ve PDF'siz bir alis teslimi canli
-- veriden secilir. Form alicisi KURGU (TEST ALICI A.S.).
-- ============================================================================
do $$
declare
  u uuid; e text; v_sirket uuid; m_id uuid; t_id uuid; t_alis uuid;
  f1 uuid; f2 uuid; r jsonb; x record; n int;
  sf_son bigint; sf_cagrildi boolean; ie_son bigint; ie_cagrildi boolean;
  gecti int := 0; kaldi int := 0; satirlar text := '';
begin
  select last_value, is_called into sf_son, sf_cagrildi from public.ic_siparis_formu_sira;
  select last_value, is_called into ie_son, ie_cagrildi from public.ic_is_emri_sira;

  select y.user_id, lower(us.email), k.company_id into u, e, v_sirket
    from kullanici_yetkileri y join auth.users us on us.id = y.user_id join kullanici_rolleri k on k.user_id = y.user_id
   where (y.sayfa_yetkileri ->> 'ic_piyasa') = 'true' and (y.sayfa_yetkileri ->> 'ic_alis') = 'true'
   order by us.created_at limit 1;
  if u is null then raise exception 'SENARYO KURULAMADI: ic_piyasa + ic_alis yetkili kullanici yok'; end if;
  select id into m_id from ic_musteriler where company_id = v_sirket and aktif order by olusturma limit 1;
  if m_id is null then raise exception 'SENARYO KURULAMADI: musteri karti yok'; end if;
  select t.id, t.alis_id into t_id, t_alis from ic_alis_teslimler t
   where t.company_id = v_sirket and t.irsaliye_dosya_yolu is null and t.sevk_id is null limit 1;

  perform set_config('request.jwt.claims', json_build_object('sub', u, 'email', e, 'role', 'authenticated')::text, true);
  set local role authenticated;

  -- 1) Taslak kaydi: numara, olusturan
  insert into ic_siparis_formlari (company_id, alici_unvan, form_tarihi, urun, miktar_kg, birim_fiyat, kdv_dahil, nakliye,
                                   teslim_yeri, teslim_suresi_gun, odeme, vade_gun, urun_ozellikleri, kosullar)
  values (v_sirket, '  TEST ALICI A.S.  ', current_date, 'Razmol', 25000, 13.5, false, 'alici', 'UNEX TESLİM', 7, 'vadeli', 30,
          '[{"ad":"Rutubet","deger":"%13 En Çok"}]', '["Madde 1"]')
  returning id into f1;
  select * into x from ic_siparis_formlari where id = f1;
  if x.form_no ~ '^SF-\d{4}-\d{4}$' and x.alici_unvan = 'TEST ALICI A.S.' and x.olusturan = u and x.durum = 'taslak' and x.gonderim_zamani is null
    then gecti := gecti + 1; else kaldi := kaldi + 1; satirlar := satirlar || ' | KALDI: taslak numara/olusturan ' || coalesce(x.form_no, '-'); end if;

  -- 2) Dogrudan "onaylandi" ile kayit / onaya cekme / is emri baglama engelli
  begin insert into ic_siparis_formlari (company_id, durum, alici_unvan, form_tarihi, urun, miktar_kg) values (v_sirket, 'onaylandi', 'TEST B', current_date, 'Kepek', 1000);
    kaldi := kaldi + 1; satirlar := satirlar || ' | KALDI: onaylandi olarak kaydedildi'; exception when others then gecti := gecti + 1; end;
  begin update ic_siparis_formlari set durum = 'onaylandi' where id = f1;
    kaldi := kaldi + 1; satirlar := satirlar || ' | KALDI: dogrudan onaylandi yapildi'; exception when others then gecti := gecti + 1; end;
  begin update ic_siparis_formlari set is_emri_id = (select id from ic_is_emirleri where company_id = v_sirket limit 1) where id = f1;
    kaldi := kaldi + 1; satirlar := satirlar || ' | KALDI: is emri elle baglandi'; exception when others then gecti := gecti + 1; end;
  begin update ic_siparis_formlari set form_no = 'SF-1999-0001' where id = f1;
    select form_no into x from ic_siparis_formlari where id = f1;
    if x.form_no <> 'SF-1999-0001' then gecti := gecti + 1; else kaldi := kaldi + 1; satirlar := satirlar || ' | KALDI: form no degisti'; end if;
  exception when others then gecti := gecti + 1; end;

  -- 3) Taslak duzenlenir; pesin -> vade 0; gonderildi -> gonderim zamani
  update ic_siparis_formlari set miktar_kg = 26000, odeme = 'pesin', vade_gun = 45 where id = f1;
  select * into x from ic_siparis_formlari where id = f1;
  if x.miktar_kg = 26000 and x.vade_gun = 0 then gecti := gecti + 1; else kaldi := kaldi + 1; satirlar := satirlar || ' | KALDI: taslak duzenleme / pesin vade'; end if;
  update ic_siparis_formlari set odeme = 'vadeli', vade_gun = 30, durum = 'gonderildi' where id = f1;
  select * into x from ic_siparis_formlari where id = f1;
  if x.durum = 'gonderildi' and x.gonderim_zamani is not null and x.vade_gun = 30 then gecti := gecti + 1;
    else kaldi := kaldi + 1; satirlar := satirlar || ' | KALDI: gonderildi zamani'; end if;

  -- 4) Is emri ac: hatali dosya yolu / baska sirket yolu / bilinmeyen musteri reddedilir
  begin perform ic_siparis_formu_is_emri_ac(f1, m_id, v_sirket::text || '/irsaliye/x.pdf');
    kaldi := kaldi + 1; satirlar := satirlar || ' | KALDI: irsaliye klasoru kabul edildi'; exception when others then gecti := gecti + 1; end;
  begin perform ic_siparis_formu_is_emri_ac(f1, m_id, gen_random_uuid()::text || '/siparis/x.pdf');
    kaldi := kaldi + 1; satirlar := satirlar || ' | KALDI: baska sirket yolu kabul edildi'; exception when others then gecti := gecti + 1; end;
  begin perform ic_siparis_formu_is_emri_ac(f1, gen_random_uuid(), v_sirket::text || '/siparis/x.pdf');
    kaldi := kaldi + 1; satirlar := satirlar || ' | KALDI: bilinmeyen musteri kabul edildi'; exception when others then gecti := gecti + 1; end;

  -- 5) Is emri ac (dogru): alanlar is emrine dogru tasinir, form onaylanir
  r := ic_siparis_formu_is_emri_ac(f1, m_id, v_sirket::text || '/siparis/test-senaryo.pdf', 'imzali.pdf', true);
  select i.* into x from ic_is_emirleri i where i.id = (r ->> 'is_emri_id')::uuid;
  if x.is_emri_no = r ->> 'is_emri_no' and x.hedef_tur = 'kg' and x.hedef_kg = 26000 and x.birim_fiyat = 13.5 and x.vade_gun = 30
     and x.teslim = 'Fabrika Teslim' and x.nakliye = 'alici' and x.teslim_suresi_gun = 7 and x.siparis_formu_id = f1
     and x.musteri_id = m_id and x.siparis_tarihi = current_date and x.durum = 'acik' and x.urun = 'Razmol'
     and jsonb_array_length(x.urun_ozellikleri) = 1 and x.siparis_formu_adi = 'imzali.pdf'
    then gecti := gecti + 1; else kaldi := kaldi + 1; satirlar := satirlar || ' | KALDI: is emri alanlari'; end if;
  select * into x from ic_siparis_formlari where id = f1;
  if x.durum = 'onaylandi' and x.is_emri_id = (r ->> 'is_emri_id')::uuid and x.onay_zamani is not null and x.musteri_id = m_id
     and x.imzali_form_yolu = v_sirket::text || '/siparis/test-senaryo.pdf'
    then gecti := gecti + 1; else kaldi := kaldi + 1; satirlar := satirlar || ' | KALDI: form onay alanlari'; end if;
  select count(*) into n from ic_bildirimler where is_emri_id = (r ->> 'is_emri_id')::uuid and sablon = 'siparis_alindi';
  if n >= 1 then gecti := gecti + 1; else kaldi := kaldi + 1; satirlar := satirlar || ' | KALDI: siparis alindi bildirimi olusmadi'; end if;

  -- 6) Tek seferlik: ikinci kez acilamaz; onaylanan form degistirilemez / silinemez; notu degisebilir
  begin perform ic_siparis_formu_is_emri_ac(f1, m_id, v_sirket::text || '/siparis/test-2.pdf');
    kaldi := kaldi + 1; satirlar := satirlar || ' | KALDI: ikinci is emri acildi'; exception when others then gecti := gecti + 1; end;
  begin update ic_siparis_formlari set miktar_kg = 1 where id = f1;
    kaldi := kaldi + 1; satirlar := satirlar || ' | KALDI: onayli form miktari degisti'; exception when others then gecti := gecti + 1; end;
  begin update ic_siparis_formlari set durum = 'iptal' where id = f1;
    kaldi := kaldi + 1; satirlar := satirlar || ' | KALDI: is emirli form iptal edildi'; exception when others then gecti := gecti + 1; end;
  begin delete from ic_siparis_formlari where id = f1;
    get diagnostics n = row_count;
    if n = 0 then gecti := gecti + 1; else kaldi := kaldi + 1; satirlar := satirlar || ' | KALDI: onayli form silindi'; end if;
  exception when others then gecti := gecti + 1; end;
  update ic_siparis_formlari set notlar = 'not degisebilir' where id = f1;
  select notlar into x from ic_siparis_formlari where id = f1;
  if x.notlar = 'not degisebilir' then gecti := gecti + 1; else kaldi := kaldi + 1; satirlar := satirlar || ' | KALDI: onayli form notu'; end if;

  -- 7) Iptal edilen formdan is emri acilmaz; iptal formu degismez; taslak silinir
  insert into ic_siparis_formlari (company_id, alici_unvan, form_tarihi, urun, miktar_kg) values (v_sirket, 'TEST C', current_date, 'Kepek', 5000)
  returning id into f2;
  update ic_siparis_formlari set durum = 'iptal' where id = f2;
  begin perform ic_siparis_formu_is_emri_ac(f2, m_id, v_sirket::text || '/siparis/x.pdf');
    kaldi := kaldi + 1; satirlar := satirlar || ' | KALDI: iptal formdan is emri'; exception when others then gecti := gecti + 1; end;
  begin update ic_siparis_formlari set miktar_kg = 9 where id = f2;
    kaldi := kaldi + 1; satirlar := satirlar || ' | KALDI: iptal form degisti'; exception when others then gecti := gecti + 1; end;
  update ic_siparis_formlari set durum = 'taslak' where id = f2;
  delete from ic_siparis_formlari where id = f2;
  get diagnostics n = row_count;
  if n = 1 then gecti := gecti + 1; else kaldi := kaldi + 1; satirlar := satirlar || ' | KALDI: taslak silinemedi'; end if;

  -- 8) Gecersiz alanlar
  begin insert into ic_siparis_formlari (company_id, alici_unvan, form_tarihi, urun, miktar_kg, alici_vergi_no) values (v_sirket, 'TEST D', current_date, 'Kepek', 5000, '12AB');
    kaldi := kaldi + 1; satirlar := satirlar || ' | KALDI: gecersiz vergi no'; exception when others then gecti := gecti + 1; end;
  begin insert into ic_siparis_formlari (company_id, alici_unvan, form_tarihi, urun, miktar_kg) values (v_sirket, 'TEST E', current_date, 'Kepek', 0);
    kaldi := kaldi + 1; satirlar := satirlar || ' | KALDI: sifir miktar'; exception when others then gecti := gecti + 1; end;
  begin insert into ic_siparis_formlari (company_id, alici_unvan, form_tarihi, urun, miktar_kg) values (gen_random_uuid(), 'TEST F', current_date, 'Kepek', 5000);
    kaldi := kaldi + 1; satirlar := satirlar || ' | KALDI: baska sirkete kayit'; exception when others then gecti := gecti + 1; end;

  -- 9) Alis irsaliye PDF ekleme (PDF'siz teslim varsa)
  if t_id is not null then
    begin perform ic_alis_teslim_pdf_ekle(t_id, v_sirket::text || '/alis/' || gen_random_uuid()::text || '/x.pdf');
      kaldi := kaldi + 1; satirlar := satirlar || ' | KALDI: baska alis klasoru kabul edildi'; exception when others then gecti := gecti + 1; end;
    r := ic_alis_teslim_pdf_ekle(t_id, v_sirket::text || '/alis/' || t_alis::text || '/test.pdf', 'IRS-TEST.pdf');
    select * into x from ic_alis_teslimler where id = t_id;
    if x.irsaliye_dosya_yolu = v_sirket::text || '/alis/' || t_alis::text || '/test.pdf' and x.irsaliye_dosya_adi = 'IRS-TEST.pdf'
       and not ('İrsaliye PDF henüz eklenmedi.' = any (coalesce(x.uyarilar, '{}')))
      then gecti := gecti + 1; else kaldi := kaldi + 1; satirlar := satirlar || ' | KALDI: PDF eklenmedi'; end if;
    begin perform ic_alis_teslim_pdf_ekle(t_id, v_sirket::text || '/alis/' || t_alis::text || '/test2.pdf');
      kaldi := kaldi + 1; satirlar := satirlar || ' | KALDI: PDF ikinci kez degisti'; exception when others then gecti := gecti + 1; end;
  else
    satirlar := satirlar || ' | (PDF siz teslim yok; 9. adim atlandi)';
  end if;
  reset role;
  -- Kayit degismezligi (postgres rolunde bile): baska alan degismez, isaret olmadan PDF yolu degismez
  begin update ic_alis_teslimler set net_kg = net_kg + 1 where id = coalesce(t_id, (select id from ic_alis_teslimler limit 1));
    kaldi := kaldi + 1; satirlar := satirlar || ' | KALDI: teslim kg degisti'; exception when others then gecti := gecti + 1; end;

  -- 10) Yetkisiz kullanici
  select y.user_id into u from kullanici_yetkileri y join kullanici_rolleri k on k.user_id = y.user_id
   where k.company_id = v_sirket and coalesce(y.sayfa_yetkileri ->> 'ic_piyasa', 'false') <> 'true' limit 1;
  if u is not null then
    perform set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated')::text, true);
    set local role authenticated;
    begin perform ic_siparis_formu_is_emri_ac(f1, m_id, v_sirket::text || '/siparis/x.pdf');
      kaldi := kaldi + 1; satirlar := satirlar || ' | KALDI: yetkisiz is emri acti'; exception when others then gecti := gecti + 1; end;
    select count(*) into n from ic_siparis_formlari;
    if n = 0 then gecti := gecti + 1; else kaldi := kaldi + 1; satirlar := satirlar || ' | KALDI: yetkisiz formlari gordu'; end if;
    reset role;
  end if;

  perform setval('public.ic_siparis_formu_sira', sf_son, sf_cagrildi);
  perform setval('public.ic_is_emri_sira', ie_son, ie_cagrildi);
  raise exception 'SENARYO SONUCU: % gecti / % kaldi%', gecti, kaldi, satirlar;
end $$;
