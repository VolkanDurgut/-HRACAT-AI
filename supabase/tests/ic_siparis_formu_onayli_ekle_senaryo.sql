-- ============================================================================
-- SIPARIS FORMU - ONAYLI FORMU SONRADAN EKLEME - CANLI SENARYO TESTI (03.12.2026)
-- Migration: 20261203120000_ic_siparis_formu_onayli_ekle.sql
-- NASIL: Supabase SQL Editor'de (postgres) calistirin. Veriye HICBIR SEY BIRAKMAZ (tek islem + sonda bilerek hata = ROLLBACK).
-- Sonuc hata mesajinda: "SENARYO SONUCU: N gecti / 0 kaldi | ...". Sayaclar sonda eski degerine alinir. Alici KURGU.
-- ============================================================================
do $$
declare
  u uuid; e text; v_sirket uuid; m_id uuid; f1 uuid; f2 uuid; ie uuid; r jsonb; n int;
  sf_son bigint; sf_cagrildi boolean; ie_son bigint; ie_cagrildi boolean;
  gecti int := 0; kaldi int := 0; satirlar text := '';
begin
  select last_value, is_called into sf_son, sf_cagrildi from public.ic_siparis_formu_sira;
  select last_value, is_called into ie_son, ie_cagrildi from public.ic_is_emri_sira;
  select y.user_id, lower(us.email), k.company_id into u, e, v_sirket
    from kullanici_yetkileri y join auth.users us on us.id = y.user_id join kullanici_rolleri k on k.user_id = y.user_id
   where (y.sayfa_yetkileri ->> 'ic_piyasa') = 'true' order by us.created_at limit 1;
  if u is null then raise exception 'SENARYO KURULAMADI: ic_piyasa yetkili kullanici yok'; end if;
  select id into m_id from ic_musteriler where company_id = v_sirket and aktif order by olusturma limit 1;
  perform set_config('request.jwt.claims', json_build_object('sub', u, 'email', e, 'role', 'authenticated')::text, true);
  set local role authenticated;

  insert into ic_siparis_formlari (company_id, alici_unvan, form_tarihi, urun, miktar_kg, birim_fiyat, kdv_dahil, nakliye,
                                   teslim_yeri, teslim_suresi_gun, odeme, vade_gun, urun_ozellikleri, kosullar, durum)
  values (v_sirket, 'TEST ALICI A.S.', current_date, 'Razmol', 25000, 13.5, false, 'alici', 'UNEX TESLİM', 7, 'vadeli', 30,
          '[]', '["Madde 1"]', 'gonderildi') returning id into f1;

  -- 1) Onay bekleyen formda sonradan ekleme REDDEDILIR
  begin
    perform ic_siparis_formu_onayli_ekle(f1, v_sirket::text || '/siparis/a.pdf', 'a.pdf');
    kaldi := kaldi + 1; satirlar := satirlar || ' 1:KALDI';
  exception when others then gecti := gecti + 1; satirlar := satirlar || ' 1:ok'; end;

  -- Is emri sistemin formuyla (imzasiz kopya olmadan) acilir
  r := ic_siparis_formu_is_emri_ac(f1, m_id, v_sirket::text || '/siparis/sistem.pdf', 'SF sistem.pdf', false);
  ie := (r ->> 'is_emri_id')::uuid;

  -- 2) Gecersiz yol (baska sirket / klasor / uzanti / ..) REDDEDILIR
  begin
    perform ic_siparis_formu_onayli_ekle(f1, v_sirket::text || '/alis/x.pdf', 'x.pdf');
    kaldi := kaldi + 1; satirlar := satirlar || ' 2:KALDI';
  exception when others then gecti := gecti + 1; satirlar := satirlar || ' 2:ok'; end;
  begin
    perform ic_siparis_formu_onayli_ekle(f1, v_sirket::text || '/siparis/../x.pdf', 'x.pdf');
    kaldi := kaldi + 1; satirlar := satirlar || ' 3:KALDI';
  exception when others then gecti := gecti + 1; satirlar := satirlar || ' 3:ok'; end;

  -- 4) Gecerli ekleme: form + is emri ayni belgeye baglanir; bildirim uretilmez
  select count(*) into n from ic_bildirimler where is_emri_id = ie;
  r := ic_siparis_formu_onayli_ekle(f1, v_sirket::text || '/siparis/onayli.pdf', 'Onayli.pdf');
  if (select imzali_form_yolu from ic_siparis_formlari where id = f1) = v_sirket::text || '/siparis/onayli.pdf'
     and (select siparis_formu_yolu from ic_is_emirleri where id = ie) = v_sirket::text || '/siparis/onayli.pdf'
     and (select siparis_formu_adi from ic_is_emirleri where id = ie) = 'Onayli.pdf'
     and (select durum from ic_is_emirleri where id = ie) = 'acik'
     and (select count(*) from ic_bildirimler where is_emri_id = ie) = n
     and r ->> 'is_emri_no' is not null then
    gecti := gecti + 1; satirlar := satirlar || ' 4:ok';
  else kaldi := kaldi + 1; satirlar := satirlar || ' 4:KALDI'; end if;

  -- 5) Ikinci kez ekleme (ustune yazma) REDDEDILIR
  begin
    perform ic_siparis_formu_onayli_ekle(f1, v_sirket::text || '/siparis/ikinci.pdf', 'ikinci.pdf');
    kaldi := kaldi + 1; satirlar := satirlar || ' 5:KALDI';
  exception when others then gecti := gecti + 1; satirlar := satirlar || ' 5:ok'; end;

  -- 6) Onayli formun diger alanlari hala kilitli (tetikleyici)
  begin
    update ic_siparis_formlari set miktar_kg = 1 where id = f1;
    kaldi := kaldi + 1; satirlar := satirlar || ' 6:KALDI';
  exception when others then gecti := gecti + 1; satirlar := satirlar || ' 6:ok'; end;

  -- 7) Yetkisiz (anon) cagiramaz
  reset role;
  set local role anon;
  begin
    perform ic_siparis_formu_onayli_ekle(f1, v_sirket::text || '/siparis/z.pdf', 'z.pdf');
    kaldi := kaldi + 1; satirlar := satirlar || ' 7:KALDI';
  exception when others then gecti := gecti + 1; satirlar := satirlar || ' 7:ok'; end;
  reset role;

  perform setval('public.ic_siparis_formu_sira', sf_son, sf_cagrildi);
  perform setval('public.ic_is_emri_sira', ie_son, ie_cagrildi);
  raise exception 'SENARYO SONUCU: % gecti / % kaldi |%', gecti, kaldi, satirlar;
end $$;
