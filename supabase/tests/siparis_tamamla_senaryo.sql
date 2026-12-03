-- ============================================================================
-- SIPARIS LISTESINDEN YONETIM - CANLI SENARYO TESTI (03.12.2026)
-- Migration: 20261203130000_siparis_listesinden_yonetim.sql (siparis_tamamla + Excel booking'inde kismi booking) + 20261203140000
-- NASIL: Supabase SQL Editor'de (postgres) calistirin. Veriye HICBIR SEY BIRAKMAZ (tek islem + sonda bilerek hata = ROLLBACK).
-- Sonuc hata mesajinda: "SENARYO SONUCU: N gecti / 0 kaldi | ...". Firma / proforma / booking KURGU.
-- ============================================================================
do $$
declare
  u uuid; e text; v_sirket uuid;
  sevk uuid; kalan uuid; tek uuid; bkli uuid; ana uuid; r jsonb; d text; b int;
  gecti int := 0; kaldi int := 0; satirlar text := '';
begin
  select y.user_id, lower(us.email), k.company_id into u, e, v_sirket
    from kullanici_yetkileri y join auth.users us on us.id = y.user_id join kullanici_rolleri k on k.user_id = y.user_id
   where (y.sayfa_yetkileri ->> 'proformalar') = 'true' order by us.created_at limit 1;
  if u is null then raise exception 'SENARYO KURULAMADI: proformalar yetkili kullanici yok'; end if;

  -- KURGU kismi sevkiyatli siparis: 2 kont. sevk edildi, 3 kont. kaldi (siparis takibi acik)
  insert into siparis_defteri (company_id, kaynak_anahtar, proforma_no, firma, konteyner, miktar_mt, liman, durum)
  values (v_sirket, 'test:' || gen_random_uuid(), 'UNEXTST990126', 'TEST ALICI LTD', 2, 50, 'TEST PORT', 'sevk_edildi') returning id into sevk;
  insert into siparis_defteri (company_id, kaynak_anahtar, proforma_no, firma, konteyner, miktar_mt, liman, durum)
  values (v_sirket, 'test:' || gen_random_uuid(), 'UNEXTST990126', 'TEST ALICI LTD', 3, 75, 'TEST PORT', 'on_odeme_alindi') returning id into kalan;
  insert into ana_siparisler (company_id, proforma_no, alici_firma, toplam_mts) values (v_sirket, 'UNEXTST990126', 'TEST ALICI LTD', 125)
  returning id into ana;
  -- KURGU tek seferlik siparis (sevk edilmis kismi / siparis takibi yok)
  insert into siparis_defteri (company_id, kaynak_anahtar, proforma_no, firma, konteyner, miktar_mt, liman, durum)
  values (v_sirket, 'test:' || gen_random_uuid(), 'UNEXTST990226', 'TEST ALICI IKI LTD', 2, 50, 'TEST PORT', 'on_odeme_alindi') returning id into tek;
  -- KURGU kismi sevkiyatli, kalanina Excel booking'i baglanmis siparis (3 kont. siparis, 2 kont. booking)
  insert into siparis_defteri (company_id, kaynak_anahtar, proforma_no, firma, konteyner, miktar_mt, liman, durum)
  values (v_sirket, 'test:' || gen_random_uuid(), 'UNEXTST990326', 'TEST ALICI UC LTD', 2, 50, 'TEST PORT', 'sevk_edildi');
  insert into siparis_defteri (company_id, kaynak_anahtar, proforma_no, firma, konteyner, miktar_mt, liman, durum)
  values (v_sirket, 'test:' || gen_random_uuid(), 'UNEXTST990326', 'TEST ALICI UC LTD', 3, 75, 'TEST PORT', 'on_odeme_alindi') returning id into bkli;
  insert into sevkiyat_plani (company_id, booking_no, musteri, konteyner, varis_limani, etd, kaynak, siparis_id)
  values (v_sirket, 'TSTBK000001', 'TEST ALICI UC LTD', 2, 'TEST PORT', current_date + 20, 'excel', bkli);

  -- 1) Excel'den gelen 2 kont. booking 3 kont. siparisi TAMAMEN rezervasyonlu yapmaz: 1 kont. bekler
  select x.durum, x.bekleyen_konteyner into d, b from siparis_listesi_veri(v_sirket) x where x.anahtar = 'excel:' || bkli;
  if d = 'on_odeme_alindi' and b = 1 then gecti := gecti + 1; satirlar := satirlar || ' 1:ok';
  else kaldi := kaldi + 1; satirlar := satirlar || ' 1:KALDI(' || coalesce(d, '-') || '/' || coalesce(b::text, '-') || ')'; end if;

  -- 2) Booking 3 kont.'a cikinca siparis rezervasyonlu olur
  update sevkiyat_plani set konteyner = 3 where siparis_id = bkli and company_id = v_sirket;
  select x.durum into d from siparis_listesi_veri(v_sirket) x where x.anahtar = 'excel:' || bkli;
  if d = 'rezervasyonlu' then gecti := gecti + 1; satirlar := satirlar || ' 2:ok';
  else kaldi := kaldi + 1; satirlar := satirlar || ' 2:KALDI(' || coalesce(d, '-') || ')'; end if;

  -- 3) Yukleme planinda dosyasiz Excel booking'inin proformasi bagli siparis satirindan gelir
  select x.proforma_no into d from yukleme_plani_veri(v_sirket) x where x.booking_no = 'TSTBK000001';
  if d = 'UNEXTST990326' then gecti := gecti + 1; satirlar := satirlar || ' 3:ok';
  else kaldi := kaldi + 1; satirlar := satirlar || ' 3:KALDI(' || coalesce(d, '-') || ')'; end if;

  -- 3b) siparis_id'si olmayan booking'in proformasi Excel siparis satirinin BL NO'sundan (20261203140000)
  insert into siparis_defteri (company_id, kaynak_anahtar, proforma_no, firma, konteyner, miktar_mt, liman, durum, bl_no)
  values (v_sirket, 'test:' || gen_random_uuid(), 'UNEXTST990426', 'TEST ALICI DORT LTD', 2, 50, 'TEST PORT', 'rezervasyonlu', 'TSTBK000002, TSTBK000003');
  insert into sevkiyat_plani (company_id, booking_no, musteri, konteyner, varis_limani, etd, kaynak)
  values (v_sirket, 'TSTBK000003', 'TEST ALICI DORT LTD', 2, 'TEST PORT', current_date + 20, 'excel');
  select x.proforma_no into d from yukleme_plani_veri(v_sirket) x where x.booking_no = 'TSTBK000003';
  if d = 'UNEXTST990426' then gecti := gecti + 1; satirlar := satirlar || ' 3b:ok';
  else kaldi := kaldi + 1; satirlar := satirlar || ' 3b:KALDI(' || coalesce(d, '-') || ')'; end if;

  perform set_config('request.jwt.claims', json_build_object('sub', u, 'email', e, 'role', 'authenticated')::text, true);
  set local role authenticated;

  -- 4) Tek seferlik siparis tamamlanmaz (sevk edilmis kismi yok)
  begin
    perform siparis_tamamla('excel:' || tek);
    kaldi := kaldi + 1; satirlar := satirlar || ' 4:KALDI';
  exception when others then gecti := gecti + 1; satirlar := satirlar || ' 4:ok'; end;

  -- 5) Kalanina booking baglanmis siparis tamamlanmaz (booking sahipsiz kalmasin)
  begin
    perform siparis_tamamla('excel:' || bkli);
    kaldi := kaldi + 1; satirlar := satirlar || ' 5:KALDI';
  exception when others then gecti := gecti + 1; satirlar := satirlar || ' 5:ok'; end;

  -- 6) Sevk edilmis satir ve gecersiz anahtar reddedilir
  begin
    perform siparis_tamamla('excel:' || sevk);
    kaldi := kaldi + 1; satirlar := satirlar || ' 6a:KALDI';
  exception when others then gecti := gecti + 1; satirlar := satirlar || ' 6a:ok'; end;
  begin
    perform siparis_tamamla('dosya:' || gen_random_uuid());
    kaldi := kaldi + 1; satirlar := satirlar || ' 6b:KALDI';
  exception when others then gecti := gecti + 1; satirlar := satirlar || ' 6b:ok'; end;

  -- 7) Kismi sevkiyatli siparisin kalani tamamlanir: satir iptal + aciklama, siparis takibi kapanir
  r := siparis_tamamla('excel:' || kalan);
  if (r ->> 'takip_kapandi')::int = 1
     and exists (select 1 from siparis_defteri where id = kalan and durum = 'iptal' and aciklama like 'Sipariş tamamlandı, kalan sevk edilmeyecek%')
     and exists (select 1 from ana_siparisler where id = ana and tamamlandi and tamamlayan = e)
     and exists (select 1 from siparis_defteri where id = sevk and durum = 'sevk_edildi') then
    gecti := gecti + 1; satirlar := satirlar || ' 7:ok';
  else kaldi := kaldi + 1; satirlar := satirlar || ' 7:KALDI(' || coalesce(r::text, '-') || ')'; end if;

  -- 8) Ikinci kez tamamlanmaz
  begin
    perform siparis_tamamla('excel:' || kalan);
    kaldi := kaldi + 1; satirlar := satirlar || ' 8:KALDI';
  exception when others then gecti := gecti + 1; satirlar := satirlar || ' 8:ok'; end;

  raise exception 'SENARYO SONUCU: % gecti / % kaldi |%', gecti, kaldi, satirlar;
end $$;
