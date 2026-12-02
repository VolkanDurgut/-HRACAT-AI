-- ============================================================================
-- SIPARIS BL BAGLAMA + TEK DOSYA AVANSI - CANLI SENARYO TESTI (02.12.2026)
-- Migration: 20261202160000_siparis_bl_baglama_tek_dosya_avans.sql
--
-- NASIL: Supabase SQL Editor'de (postgres) tamamini calistirin. Tum adimlar tek islemdedir ve sonda bilerek hata
-- firlatilir (ROLLBACK). DIKKAT: dosya numarasi sayaci (ihracat_dosya_sira) geri alinmaz; script basta okudugu degere
-- KENDISI geri kurar (setval). Script calisirken baska biri dosya acmamali.
-- Sonuc: "SENARYO SONUCU: 9 gecti / 0 kaldi | ..." (canlida 02.12.2026: 9 / 0)
-- Kapsam: tek dosyali proformada alinan on odemenin tamami avans (proforma yuzdesi degil), avans elle girilmis dosyaya
-- dokunulmamasi, on odeme geri alininca avansin temizlenmesi, iki dosyali (takipsiz) proformada dokunulmamasi,
-- Excel satirinin BASKA proformanin dosyasini gosteren BL'si yerine kendi dosyasina baglanmasi.
-- ============================================================================
do $$
declare
  c uuid;
  v_seq bigint;
  v_cagrildi boolean;
  d1 uuid; d2 uuid; d3 uuid; s1 uuid;
  v jsonb; x record;
  gecti int := 0; kaldi int := 0; satirlar text := '';
begin
  select company_id into c from kullanici_rolleri limit 1;
  select last_value, is_called into v_seq, v_cagrildi from public.ihracat_dosya_sira;

  -- 1) Tek dosya: on odeme kaydi ONCE, dosya SONRA acilir -> avans = alinan tutar
  insert into siparis_on_odemeler (company_id, proforma_anahtar, alindi, tutar, para_birimi, tarih)
  values (c, 'TSTAVANS010126', true, 6949.20, 'USD', current_date);
  insert into ihracat_dosyalari (company_id, proforma_no, alici_firma, toplam_tutar, para_birimi, odeme_sekli, durum, ham_veri)
  values (c, 'TSTAVANS010126', 'KURGU TEST', 36000, 'USD', '%20 ADVANCE', 'Açık', jsonb_build_object('avans_tutari', 7200))
  returning id into d1;
  select ham_veri into v from ihracat_dosyalari where id = d1;
  if (v ->> 'avans_tutari')::numeric = 6949.20 and (v -> 'avans_dagitim' ->> 'tek')::boolean then gecti := gecti + 1;
  else kaldi := kaldi + 1; satirlar := satirlar || ' | KALDI: tek dosya avansi ' || coalesce(v ->> 'avans_tutari', '-'); end if;
  if on_odeme_dagitim(c, 'TSTAVANS010126') ->> 'durum' = 'tek_dosya' then gecti := gecti + 1;
  else kaldi := kaldi + 1; satirlar := satirlar || ' | KALDI: durum tek_dosya degil'; end if;

  -- 2) Tutar degisince avans izler
  update siparis_on_odemeler set tutar = 7000 where company_id = c and proforma_anahtar = 'TSTAVANS010126';
  if (select (ham_veri ->> 'avans_tutari')::numeric from ihracat_dosyalari where id = d1) = 7000 then gecti := gecti + 1;
  else kaldi := kaldi + 1; satirlar := satirlar || ' | KALDI: tutar degisince avans izlemedi'; end if;

  -- 3) Avans elle girildiyse dokunulmaz
  update ihracat_dosyalari set ham_veri = ham_veri || jsonb_build_object('avans_tutari', 6500, 'avans_elle', true) where id = d1;
  update siparis_on_odemeler set tutar = 7100 where company_id = c and proforma_anahtar = 'TSTAVANS010126';
  if (select (ham_veri ->> 'avans_tutari')::numeric from ihracat_dosyalari where id = d1) = 6500 then gecti := gecti + 1;
  else kaldi := kaldi + 1; satirlar := satirlar || ' | KALDI: elle avans ezildi'; end if;

  -- 4) Geri alininca (elle degilse) yazilmadan onceki (proformadan gelen) avans geri gelir
  update ihracat_dosyalari set ham_veri = ham_veri - 'avans_elle' where id = d1;
  update siparis_on_odemeler set tutar = 7150 where company_id = c and proforma_anahtar = 'TSTAVANS010126';
  update siparis_on_odemeler set alindi = false, tutar = null where company_id = c and proforma_anahtar = 'TSTAVANS010126';
  -- (ilk otomatik yazimdan onceki deger proformadaki 7.200'dur)
  if (select (ham_veri ->> 'avans_tutari')::numeric from ihracat_dosyalari where id = d1) = 7200
     and (select not (ham_veri ? 'avans_dagitim') from ihracat_dosyalari where id = d1) then gecti := gecti + 1;
  else kaldi := kaldi + 1; satirlar := satirlar || ' | KALDI: geri alinca onceki avans gelmedi'; end if;

  -- 5) Iki dosyali takipsiz proforma: ilk dosya acilinca tek dosya yazilir, ikinci dosya acilinca onceki avans geri gelir
  insert into siparis_on_odemeler (company_id, proforma_anahtar, alindi, tutar, para_birimi, tarih)
  values (c, 'TSTAVANS020126', true, 9000, 'USD', current_date);
  insert into ihracat_dosyalari (company_id, proforma_no, alici_firma, toplam_tutar, para_birimi, durum, ham_veri)
  values (c, 'TSTAVANS020126', 'KURGU TEST', 20000, 'USD', 'Açık', jsonb_build_object('avans_tutari', 4000)) returning id into d2;
  insert into ihracat_dosyalari (company_id, proforma_no, alici_firma, toplam_tutar, para_birimi, durum, ham_veri)
  values (c, 'TSTAVANS020126', 'KURGU TEST', 20000, 'USD', 'Açık', jsonb_build_object('avans_tutari', 4000)) returning id into d3;
  if (select count(*) from ihracat_dosyalari where id in (d2, d3) and (ham_veri ->> 'avans_tutari')::numeric = 4000) = 2
     and on_odeme_dagitim(c, 'TSTAVANS020126') ->> 'durum' = 'takip_degil' then gecti := gecti + 1;
  else kaldi := kaldi + 1; satirlar := satirlar || ' | KALDI: iki dosyali takipsiz proformaya dokunuldu'; end if;

  -- 6) BL baska proformanin dosyasini gosteriyor, siparisin kendi dosyasi var -> kendi dosyasina baglanir
  update ihracat_dosyalari set bl_no = 'TSTBLX0001' where id = d2;          -- baska proformanin dosyasi
  insert into ihracat_dosyalari (company_id, proforma_no, alici_firma, toplam_tutar, para_birimi, durum)
  values (c, 'TSTBLKEND0101', 'KURGU KENDI', 10000, 'USD', 'Açık') returning id into d1;
  insert into siparis_defteri (company_id, proforma_no, firma, durum, bl_no, miktar_mt, konteyner, kaynak_anahtar)
  values (c, 'TSTBLKEND0101', 'KURGU KENDI', 'rezervasyonlu', 'TSTBLX0001', 25, 1, 'test:bl-baglama') returning id into s1;
  select dosya_no into x from siparis_listesi_veri(c) where anahtar = 'excel:' || s1;
  if x.dosya_no = (select dosya_no from ihracat_dosyalari where id = d1) then gecti := gecti + 1;
  else kaldi := kaldi + 1; satirlar := satirlar || ' | KALDI: BL baska dosyaya bagladi (' || coalesce(x.dosya_no, '-') || ')'; end if;
  if not exists (select 1 from siparis_listesi_veri(c) where anahtar = 'dosya:' || d1) then gecti := gecti + 1;
  else kaldi := kaldi + 1; satirlar := satirlar || ' | KALDI: siparisin kendi dosyasi ayri satir kaldi'; end if;

  -- 7) Kendi dosyasi YOKSA BL ile baglama eskisi gibi
  delete from siparis_defteri where id = s1 and kaynak_anahtar = 'test:bl-baglama';
  insert into siparis_defteri (company_id, proforma_no, firma, durum, bl_no, miktar_mt, konteyner, kaynak_anahtar)
  values (c, 'TSTBLYOK0101', 'KURGU YOK', 'rezervasyonlu', 'TSTBLX0001', 25, 1, 'test:bl-baglama') returning id into s1;
  select dosya_no into x from siparis_listesi_veri(c) where anahtar = 'excel:' || s1;
  if x.dosya_no = (select dosya_no from ihracat_dosyalari where id = d2) then gecti := gecti + 1;
  else kaldi := kaldi + 1; satirlar := satirlar || ' | KALDI: kendi dosyasi yokken BL baglamasi bozuldu'; end if;

  perform setval('public.ihracat_dosya_sira', v_seq, v_cagrildi);
  raise exception 'SENARYO SONUCU: % gecti / % kaldi%', gecti, kaldi, satirlar;
end $$;
