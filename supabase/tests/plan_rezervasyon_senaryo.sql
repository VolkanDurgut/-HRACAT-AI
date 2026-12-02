-- ============================================================================
-- YUKLEME PLANI REZERVASYON GIR / DUZENLE + NAVLUN TEKLIFI DUZELTME - CANLI SENARYO TESTI (02.12.2026)
-- Migration: 20261202150000_plan_rezervasyon_gir.sql
--
-- NASIL: Supabase SQL Editor'de (postgres) tamamini calistirin. Script veriye HICBIR SEY BIRAKMAZ: tum adimlar tek
-- islemdedir ve sonda bilerek hata firlatilir (ROLLBACK). Sonuc o hata mesajindadir:
--   "SENARYO SONUCU: 33 gecti / 0 kaldi | ..."  -> kaldi > 0 ise "KALDI" yazan adimlara bakin.
-- Kimlikler sabit yazilmaz: 'proformalar' yetkili kullanici, rezervasyon bekleyen (dosyasiz, en az 2 konteyner) bir Excel
-- siparisi, Excel'den gelen bir plan satiri ve bir navlun teklifi canli veriden secilir. Booking'ler KURGU (TSTPLAN...).
-- Kapsam: alan denetimleri, kismi booking (kalan adet bekler), tamamlama (siparis rezervasyonlu, bekleyenden cikar),
-- ayni booking iki kez, hafta / cut-off kurali, duzenleme (navlun / free time / transit planda gorunur), denetim kaydi,
-- kaldirma (siparis geri bekleyene), Excel satiri kaldirilamaz, proforma yolu, rezervasyon (dosya) yolu, teklif duzeltme,
-- yetkisiz cagri, istemcinin tabloya dogrudan yazamamasi.
-- ============================================================================
do $$
declare
  u uuid; e text; v_sirket uuid;
  s_anahtar text; s_kont int; s_pf text;
  p_anahtar text; rz_anahtar text; ex_plan uuid; tk record;
  r jsonb; v jsonb; p1 uuid; p2 uuid; n int; x record;
  gecti int := 0; kaldi int := 0; satirlar text := '';
  hata text;
  t_ardiyesiz date := (now() at time zone 'Europe/Istanbul')::date + 10;
begin
  select y.user_id, lower(us.email), k.company_id into u, e, v_sirket
    from kullanici_yetkileri y join auth.users us on us.id = y.user_id join kullanici_rolleri k on k.user_id = y.user_id
   where (y.sayfa_yetkileri ->> 'proformalar') = 'true' order by us.created_at limit 1;
  if u is null then raise exception 'SENARYO KURULAMADI: proformalar yetkili kullanici yok'; end if;

  select s.anahtar, s.bekleyen_konteyner, s.proforma_no into s_anahtar, s_kont, s_pf from siparis_listesi_veri(v_sirket) s
   where s.durum = 'on_odeme_alindi' and s.anahtar like 'excel:%' and s.dosya_no is null and s.bekleyen_konteyner >= 2
   order by s.bekleyen_konteyner limit 1;
  if s_anahtar is null then raise exception 'SENARYO KURULAMADI: dosyasiz, en az 2 konteyner bekleyen Excel siparisi yok'; end if;
  select 'siparis:' || s.anahtar into p_anahtar from siparis_listesi_veri(v_sirket) s
   where s.durum = 'on_odeme_alindi' and s.anahtar like 'proforma:%' and s.dosya_no is null and coalesce(s.bekleyen_konteyner, 0) >= 1 limit 1;
  select y.anahtar into rz_anahtar from yukleme_plani_veri(v_sirket) y where y.kaynak = 'sistem' limit 1;
  select id into ex_plan from sevkiyat_plani where company_id = v_sirket and kaynak = 'excel' limit 1;

  -- Kimlik: jwt (auth.uid / e-posta). Okumalar postgres rolunde (siparis_listesi_veri / yukleme_plani_veri yalniz service_role);
  -- istemci yetkisi 11. adimda 'authenticated' rolunde denenir.
  perform set_config('request.jwt.claims', json_build_object('sub', u, 'email', e, 'role', 'authenticated')::text, true);

  -- 1) Alan denetimleri
  begin perform plan_rezervasyon_kaydet('siparis:' || s_anahtar, jsonb_build_object('konteyner', 1, 'acente', 'TEST ACENTE', 'ardiyesiz_giris', t_ardiyesiz));
    kaldi := kaldi + 1; satirlar := satirlar || ' | KALDI: booking no olmadan kaydedildi'; exception when others then gecti := gecti + 1; end;
  begin perform plan_rezervasyon_kaydet('siparis:' || s_anahtar, jsonb_build_object('booking_no', 'TSTPLAN0001', 'konteyner', s_kont + 1, 'acente', 'TEST ACENTE', 'ardiyesiz_giris', t_ardiyesiz));
    kaldi := kaldi + 1; satirlar := satirlar || ' | KALDI: bekleyenden fazla konteyner kabul edildi'; exception when others then gecti := gecti + 1; end;
  begin perform plan_rezervasyon_kaydet('siparis:' || s_anahtar, jsonb_build_object('booking_no', 'TSTPLAN0001', 'konteyner', 1, 'ardiyesiz_giris', t_ardiyesiz));
    kaldi := kaldi + 1; satirlar := satirlar || ' | KALDI: acentesiz kaydedildi'; exception when others then gecti := gecti + 1; end;
  begin perform plan_rezervasyon_kaydet('siparis:' || s_anahtar, jsonb_build_object('booking_no', 'TSTPLAN0001', 'konteyner', 1, 'acente', 'TEST ACENTE'));
    kaldi := kaldi + 1; satirlar := satirlar || ' | KALDI: ardiyesiz / ETD olmadan kaydedildi'; exception when others then gecti := gecti + 1; end;
  begin perform plan_rezervasyon_kaydet('siparis:' || s_anahtar, jsonb_build_object('booking_no', 'TSTPLAN0001', 'konteyner', 1, 'acente', 'TEST ACENTE', 'etd', '2026-13-45'));
    kaldi := kaldi + 1; satirlar := satirlar || ' | KALDI: gecersiz tarih kabul edildi'; exception when others then gecti := gecti + 1; end;
  begin perform plan_rezervasyon_kaydet('siparis:' || s_anahtar, jsonb_build_object('booking_no', 'TSTPLAN0001', 'konteyner', 1, 'acente', 'TEST ACENTE', 'ardiyesiz_giris', t_ardiyesiz, 'free_time_gun', 120));
    kaldi := kaldi + 1; satirlar := satirlar || ' | KALDI: free time 120 kabul edildi'; exception when others then gecti := gecti + 1; end;
  begin perform plan_rezervasyon_kaydet('dosya:00000000-0000-0000-0000-000000000000', '{}'::jsonb);
    kaldi := kaldi + 1; satirlar := satirlar || ' | KALDI: dosya satiri RPC ile kaydedildi'; exception when others then gecti := gecti + 1; end;

  -- 2) Kismi booking: kalan adet bekler
  r := plan_rezervasyon_kaydet('siparis:' || s_anahtar, jsonb_build_object('booking_no', 'TSTPLAN0001', 'konteyner', s_kont - 1, 'acente', 'TEST ACENTE',
         'liman', 'TEST LIMAN', 'ekipman', 'TEST DEPO', 'gemi', 'TEST GEMI', 'sefer', '001E', 'ardiyesiz_giris', t_ardiyesiz, 'etd', t_ardiyesiz + 5,
         'talimat_cutoff', (t_ardiyesiz + 3)::text || 'T10:00', 'beyan_cutoff', (t_ardiyesiz + 4)::text || 'T16:00', 'navlun', 1500, 'lokal', 200, 'navlun_para', 'USD',
         'free_time_gun', 14, 'transit_gun', 28));
  p1 := (r ->> 'plan_id')::uuid;
  select * into x from sevkiyat_plani where id = p1;
  if x.kaynak = 'elle' and x.siparis_id::text = substr(s_anahtar, 7) and x.hafta = plan_haftasi(t_ardiyesiz) and x.yil = extract(year from t_ardiyesiz)
     and to_char(x.talimat_cutoff at time zone 'UTC', 'HH24:MI') = '10:00' and x.navlun_kaynak = 'elle' and x.navlun_giren = e and x.free_time_gun = 14
  then gecti := gecti + 1; else kaldi := kaldi + 1; satirlar := satirlar || ' | KALDI: plan satiri alanlari (kaynak / hafta / cut-off / navlun)'; end if;
  select durum, bekleyen_konteyner into x from siparis_listesi_veri(v_sirket) where anahtar = s_anahtar;
  if x.durum = 'on_odeme_alindi' and x.bekleyen_konteyner = 1 then gecti := gecti + 1;
  else kaldi := kaldi + 1; satirlar := satirlar || ' | KALDI: kismi booking sonrasi durum ' || coalesce(x.durum, '?') || ' / bekleyen ' || coalesce(x.bekleyen_konteyner::text, '?'); end if;
  select count(*) into n from yukleme_plani_veri(v_sirket) where anahtar = 'siparis:' || s_anahtar and konteyner = 1;
  if n = 1 then gecti := gecti + 1; else kaldi := kaldi + 1; satirlar := satirlar || ' | KALDI: bekleyen panelde kalan 1 konteyner yok'; end if;
  select count(*) into n from yukleme_plani_veri(v_sirket) where plan_id = p1 and plan_kaynak = 'elle' and free_time_gun = 14 and transit_gun = 28 and navlun = 1500;
  if n = 1 then gecti := gecti + 1; else kaldi := kaldi + 1; satirlar := satirlar || ' | KALDI: plan satiri yukleme planinda gorunmuyor'; end if;

  -- 3) Ayni booking iki kez (yazim farkiyla)
  begin perform plan_rezervasyon_kaydet('siparis:' || s_anahtar, jsonb_build_object('booking_no', 'tstplan 0001', 'konteyner', 1, 'acente', 'TEST ACENTE', 'ardiyesiz_giris', t_ardiyesiz));
    kaldi := kaldi + 1; satirlar := satirlar || ' | KALDI: ayni booking ikinci kez kaydedildi'; exception when others then gecti := gecti + 1; end;

  -- 4) Tamamlama: siparis rezervasyonlu, bekleyenden cikar
  r := plan_rezervasyon_kaydet('siparis:' || s_anahtar, jsonb_build_object('booking_no', 'TSTPLAN0002', 'konteyner', 1, 'acente', 'TEST ACENTE', 'etd', t_ardiyesiz + 6));
  p2 := (r ->> 'plan_id')::uuid;
  select durum, booking_no into x from siparis_listesi_veri(v_sirket) where anahtar = s_anahtar;
  if x.durum = 'rezervasyonlu' and x.booking_no like '%TSTPLAN0001%' and x.booking_no like '%TSTPLAN0002%' then gecti := gecti + 1;
  else kaldi := kaldi + 1; satirlar := satirlar || ' | KALDI: tamamlaninca durum ' || coalesce(x.durum, '?'); end if;
  if not exists (select 1 from yukleme_plani_veri(v_sirket) where anahtar = 'siparis:' || s_anahtar) then gecti := gecti + 1;
  else kaldi := kaldi + 1; satirlar := satirlar || ' | KALDI: tamamlanan siparis hala bekleyende'; end if;
  begin perform plan_rezervasyon_kaydet('siparis:' || s_anahtar, jsonb_build_object('booking_no', 'TSTPLAN0003', 'konteyner', 1, 'acente', 'TEST ACENTE', 'etd', t_ardiyesiz));
    kaldi := kaldi + 1; satirlar := satirlar || ' | KALDI: bekleyeni kalmayan siparise booking girildi'; exception when others then gecti := gecti + 1; end;

  -- 5) Duzenleme (navlun / free time / transit / ETD); hafta ardiyesizden yeniden
  r := plan_rezervasyon_kaydet('excel:' || p1, jsonb_build_object('booking_no', 'TSTPLAN0001', 'konteyner', s_kont - 1, 'acente', 'TEST ACENTE 2',
         'ardiyesiz_giris', t_ardiyesiz + 7, 'etd', t_ardiyesiz + 12, 'navlun', 75, 'lokal', 0, 'navlun_para', 'USD', 'free_time_gun', 21, 'transit_gun', 30));
  select * into x from yukleme_plani_veri(v_sirket) where plan_id = p1;
  if x.navlun = 75 and x.lokal = 0 and x.free_time_gun = 21 and x.transit_gun = 30 and x.acente = 'TEST ACENTE 2' and x.etd = t_ardiyesiz + 12
     and x.hafta = plan_haftasi(t_ardiyesiz + 7) and x.talimat_cutoff is null
  then gecti := gecti + 1; else kaldi := kaldi + 1; satirlar := satirlar || ' | KALDI: duzenleme planda gorunmuyor'; end if;
  select count(*) into n from denetim_kayitlari where tablo_adi = 'sevkiyat_plani' and kayit_id in (p1, p2) and company_id = v_sirket;
  if n = 3 then gecti := gecti + 1; else kaldi := kaldi + 1; satirlar := satirlar || ' | KALDI: denetim kaydi sayisi ' || n; end if;
  -- navlun degismeden kaydet: giren / tarih korunur
  update sevkiyat_plani set navlun_tarihi = now() - interval '1 day' where id = p1;
  perform plan_rezervasyon_kaydet('excel:' || p1, jsonb_build_object('booking_no', 'TSTPLAN0001', 'konteyner', s_kont - 1, 'acente', 'TEST ACENTE 2',
         'ardiyesiz_giris', t_ardiyesiz + 7, 'navlun', 75, 'lokal', 0, 'navlun_para', 'USD'));
  if (select navlun_tarihi < now() - interval '12 hours' from sevkiyat_plani where id = p1) then gecti := gecti + 1;
  else kaldi := kaldi + 1; satirlar := satirlar || ' | KALDI: navlun degismedigi halde navlun tarihi yenilendi'; end if;

  -- 6) Kaldirma: siparis geri bekleyene
  r := plan_rezervasyon_kaydet('excel:' || p2, '{}'::jsonb, 'sil');
  select durum, bekleyen_konteyner into x from siparis_listesi_veri(v_sirket) where anahtar = s_anahtar;
  if x.durum = 'on_odeme_alindi' and x.bekleyen_konteyner = 1 and not exists (select 1 from sevkiyat_plani where id = p2) then gecti := gecti + 1;
  else kaldi := kaldi + 1; satirlar := satirlar || ' | KALDI: kaldirinca siparis bekleyene donmedi'; end if;

  -- 7) Excel satiri kaldirilamaz
  if ex_plan is not null then
    begin perform plan_rezervasyon_kaydet('excel:' || ex_plan, '{}'::jsonb, 'sil');
      kaldi := kaldi + 1; satirlar := satirlar || ' | KALDI: Excel satiri kaldirildi'; exception when others then gecti := gecti + 1; end;
  else satirlar := satirlar || ' | atlandi: Excel plan satiri yok'; end if;

  -- 8) Proforma yolu (sistem proformasi; dosya acilinca da bagli kalir)
  if p_anahtar is not null then
    select bekleyen_konteyner into n from siparis_listesi_veri(v_sirket) where 'siparis:' || anahtar = p_anahtar;
    r := plan_rezervasyon_kaydet(p_anahtar, jsonb_build_object('booking_no', 'TSTPLAN0004', 'konteyner', n, 'acente', 'TEST ACENTE', 'etd', t_ardiyesiz));
    select durum into x from siparis_listesi_veri(v_sirket) where 'siparis:' || anahtar = p_anahtar;
    if x.durum = 'rezervasyonlu' and (select proforma_id is not null from sevkiyat_plani where id = (r ->> 'plan_id')::uuid) then gecti := gecti + 1;
    else kaldi := kaldi + 1; satirlar := satirlar || ' | KALDI: proforma yolunda siparis rezervasyonlu olmadi'; end if;
  else satirlar := satirlar || ' | atlandi: rezervasyon bekleyen sistem proformasi yok'; end if;

  -- 9) Rezervasyon (dosya) yolu: plan satiri acilir, "sistemden" satiri tekrar etmez
  if rz_anahtar is not null then
    select * into x from yukleme_plani_veri(v_sirket) where anahtar = rz_anahtar;
    r := plan_rezervasyon_kaydet(rz_anahtar, jsonb_build_object('booking_no', x.booking_no, 'konteyner', coalesce(x.konteyner, 1), 'acente', coalesce(x.acente, 'TEST ACENTE'),
           'etd', coalesce(x.etd, t_ardiyesiz), 'ardiyesiz_giris', x.ardiyesiz_giris, 'free_time_gun', 10));
    if not exists (select 1 from yukleme_plani_veri(v_sirket) where anahtar = rz_anahtar)
       and exists (select 1 from yukleme_plani_veri(v_sirket) where plan_id = (r ->> 'plan_id')::uuid and rezervasyon_id::text = substr(rz_anahtar, 5) and free_time_gun = 10)
    then gecti := gecti + 1; else kaldi := kaldi + 1; satirlar := satirlar || ' | KALDI: rezervasyon yolu'; end if;
    -- ayni rezervasyon ikinci kez: yeni satir acilmaz, mevcut plan satiri guncellenir
    v := plan_rezervasyon_kaydet(rz_anahtar, jsonb_build_object('booking_no', x.booking_no, 'konteyner', coalesce(x.konteyner, 1), 'acente', coalesce(x.acente, 'TEST ACENTE'),
           'etd', coalesce(x.etd, t_ardiyesiz), 'ardiyesiz_giris', x.ardiyesiz_giris, 'free_time_gun', 12));
    if v ->> 'plan_id' = r ->> 'plan_id' and (select count(*) from sevkiyat_plani where rezervasyon_id::text = substr(rz_anahtar, 5)) = 1
       and (select free_time_gun from sevkiyat_plani where id = (r ->> 'plan_id')::uuid) = 12
    then gecti := gecti + 1; else kaldi := kaldi + 1; satirlar := satirlar || ' | KALDI: rezervasyonun plan satiri ikinci kayitta yeniden acildi'; end if;
    begin perform plan_rezervasyon_kaydet('excel:' || (r ->> 'plan_id'), '{}'::jsonb, 'sil');
      kaldi := kaldi + 1; satirlar := satirlar || ' | KALDI: dosya rezervasyonuna bagli satir kaldirildi'; exception when others then gecti := gecti + 1; end;
  else satirlar := satirlar || ' | atlandi: planda olmayan dosya rezervasyonu yok'; end if;

  -- 10) Navlun teklifi duzeltme
  select id, tutar, kaynak, mesaj_id, liman_anahtar, ekipman into tk from navlun_teklifleri
   where company_id = v_sirket and tur in ('teklif', 'karsi_teklif') and tutar is not null order by tarih desc limit 1;
  if tk.id is not null then
    begin perform navlun_teklif_duzelt(tk.id, 0, null, null); kaldi := kaldi + 1; satirlar := satirlar || ' | KALDI: 0 tutar kabul edildi';
    exception when others then gecti := gecti + 1; end;
    begin perform navlun_teklif_duzelt(tk.id, tk.tutar, 14, 'yirmi'); kaldi := kaldi + 1; satirlar := satirlar || ' | KALDI: gecersiz transit kabul edildi';
    exception when others then gecti := gecti + 1; end;
    r := navlun_teklif_duzelt(tk.id, tk.tutar + 11, 14, '28-30', 'senaryo testi');
    if (r ->> 'degisti')::boolean and exists (select 1 from navlun_teklifleri where id = tk.id and tutar = tk.tutar + 11 and free_time_gun = 14 and transit_gun = '28-30' and kaynak = 'elle')
       and exists (select 1 from navlun_kontrol_islemleri where hedef_tur = 'teklif' and hedef_id = tk.id::text and islem = 'duzelt' and kullanici = u)
    then gecti := gecti + 1; else kaldi := kaldi + 1; satirlar := satirlar || ' | KALDI: teklif duzeltmesi / islem kaydi'; end if;
    r := navlun_teklif_duzelt(tk.id, tk.tutar + 11, 14, '28-30');
    if not (r ->> 'degisti')::boolean then gecti := gecti + 1; else kaldi := kaldi + 1; satirlar := satirlar || ' | KALDI: degismeyen teklif yeniden yazildi'; end if;
  else satirlar := satirlar || ' | atlandi: navlun teklifi yok'; end if;

  -- 11) Yetkisiz cagri ve istemcinin tabloya dogrudan yazamamasi
  perform set_config('role', 'authenticated', true);
  begin insert into sevkiyat_plani (company_id, booking_no, yil, navlun_para, kaynak) values (v_sirket, 'TSTPLAN0009', 2026, 'USD', 'elle');
    kaldi := kaldi + 1; satirlar := satirlar || ' | KALDI: istemci sevkiyat_plani tablosuna yazabildi'; exception when others then gecti := gecti + 1; end;
  begin update navlun_teklifleri set tutar = 1 where company_id = v_sirket;
    if found then kaldi := kaldi + 1; satirlar := satirlar || ' | KALDI: istemci teklif guncelleyebildi'; else gecti := gecti + 1; end if;
  exception when others then gecti := gecti + 1; end;
  perform set_config('request.jwt.claims', '{}', true);
  begin perform plan_rezervasyon_kaydet('excel:' || p1, '{}'::jsonb, 'sil');
    kaldi := kaldi + 1; satirlar := satirlar || ' | KALDI: oturumsuz cagri kabul edildi'; exception when others then gecti := gecti + 1; end;
  begin perform navlun_teklif_duzelt(coalesce(tk.id, gen_random_uuid()), 100, null, null);
    kaldi := kaldi + 1; satirlar := satirlar || ' | KALDI: oturumsuz teklif duzeltmesi kabul edildi'; exception when others then gecti := gecti + 1; end;

  perform set_config('role', 'postgres', true);

  -- 12) Hafta kurali: SQL plan_haftasi = _shared/siparis-liste.ts haftaNo (Pazar baslar; 08.11.2026 = 46, 14.11.2026 = 46, 15.11.2026 = 47, 01.01.2027 = 1)
  if plan_haftasi('2026-11-08') = 46 and plan_haftasi('2026-11-14') = 46 and plan_haftasi('2026-11-15') = 47 and plan_haftasi('2027-01-01') = 1 and plan_haftasi(null) is null
  then gecti := gecti + 1; else kaldi := kaldi + 1; satirlar := satirlar || ' | KALDI: hafta kurali'; end if;

  raise exception 'SENARYO SONUCU: % gecti / % kaldi%', gecti, kaldi, satirlar;
end $$;
