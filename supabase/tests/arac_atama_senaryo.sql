-- ============================================================================
-- ARAC ATAMA + SOFOR EKIPMAN - CANLI SENARYO TESTI (02.12.2026)
-- Kullanici: "Gerekli testleri yapiniz. Karsilasacagimiz hatalari tespit edebilmeliyiz."
--
-- NASIL: Supabase SQL Editor'de (postgres) tamamini calistirin. Script veriye HICBIR SEY BIRAKMAZ: tum adimlar tek
-- islemdedir ve sonda bilerek hata firlatilir (ROLLBACK). Sonuc o hata mesajindadir:
--   "SENARYO SONUCU: 31 gecti / 0 kaldi | ..."  -> kaldi > 0 ise satirlarda "KALDI" yazan adimlara bakin.
-- Kimlikler sabit yazilmaz (2x isareti araclarda kapaliysa yalniz bu islem icinde acilir): sirketin 'kantar' ve 'ihracatlar' yetkili kullanicisi, plandaki uygun bir booking, filodaki
-- adi girilmis araclar ve acik ic piyasa / gemi isleri canli veriden secilir. Tarih: yarin (bugunun gercek isine dokunmaz).
-- Kapsam: hiz, plan denkligi, atama kurallari (2x, kalan, cift, gecmis gun, isimsiz arac), ic piyasa / gemi, kaldirma,
-- tamamla (token yalniz ihracata), sofor akisi (2 fotograf, yol dogrulama, bitir), ofis onayi (kontrol hanesi, ayni
-- konteyner / muhur tekrari), red, filo kaydi, istemcinin tabloya dogrudan yazamamasi.
-- ============================================================================
do $$
declare
  v_t date := (now() at time zone 'Europe/Istanbul')::date + 1;
  u_kantar uuid; e_kantar text; u_ihr uuid; e_ihr text; v_sirket uuid;
  f1 uuid; f2 uuid; f3 uuid; f_isimsiz uuid; v_b text; v_kalan int;
  v_alis uuid; v_satis uuid; v_gemi uuid;
  r jsonb; v jsonb; a1 uuid; a_ic uuid; tok text; b1 uuid; b2 uuid; yol text; kont text; t0 timestamptz;
  gecti int := 0; kaldi int := 0; satirlar text := '';
  hata_metni text;
begin
  -- ---------- yardimci: kullanici olarak calis ----------
  select y.user_id, lower(u.email), r.company_id into u_kantar, e_kantar, v_sirket
    from kullanici_yetkileri y join auth.users u on u.id = y.user_id join kullanici_rolleri r on r.user_id = y.user_id
   where (y.sayfa_yetkileri ->> 'kantar') = 'true' order by u.created_at limit 1;
  select y.user_id, lower(u.email) into u_ihr, e_ihr
    from kullanici_yetkileri y join auth.users u on u.id = y.user_id join kullanici_rolleri r on r.user_id = y.user_id
   where (y.sayfa_yetkileri ->> 'ihracatlar') = 'true' and r.company_id = v_sirket order by u.created_at limit 1;
  if u_kantar is null or u_ihr is null then raise exception 'SENARYO KURULAMADI: kantar / ihracatlar yetkili kullanici yok'; end if;

  perform set_config('request.jwt.claims', json_build_object('sub', u_kantar, 'email', e_kantar, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);

  -- 1) Hiz
  t0 := clock_timestamp(); v := arac_atama_veri(v_t);
  if extract(epoch from clock_timestamp() - t0) < 3 then gecti := gecti + 1; satirlar := satirlar || ' | gecti: panel verisi ' || round(extract(epoch from clock_timestamp() - t0) * 1000) || ' ms';
  else kaldi := kaldi + 1; satirlar := satirlar || ' | KALDI: panel verisi yavas ' || round(extract(epoch from clock_timestamp() - t0) * 1000) || ' ms'; end if;
  if v ? 'filo' and v ? 'ic_isler' and v ? 'is_emirleri' and v ? 'atamalar' and v ? 'bildirimler' then gecti := gecti + 1; else kaldi := kaldi + 1; satirlar := satirlar || ' | KALDI: panel verisi alanlari eksik'; end if;

  -- 2) Plan denkligi (hafif plan = yukleme planinin excel/sistem kismi)
  perform set_config('role', 'postgres', true);
  if (select count(*) from (
        (select distinct on (booking_anahtar(booking_no)) booking_anahtar(booking_no), konteyner, coalesce(nullif(btrim(ekipman_alim_yeri), ''), nullif(btrim(ekipman), ''))
           from yukleme_plani_veri(v_sirket) where kaynak in ('excel', 'sistem') and char_length(coalesce(booking_anahtar(booking_no), '')) >= 6
          order by booking_anahtar(booking_no), (kaynak = 'excel') desc, sira nulls last)
        except
        (select distinct on (ba) ba, konteyner, coalesce(nullif(btrim(ekipman_alim_yeri), ''), nullif(btrim(ekipman), ''))
           from arac_atama_plan(v_sirket) order by ba, (kaynak = 'excel') desc, sira nulls last)) x) = 0
  then gecti := gecti + 1; else kaldi := kaldi + 1; satirlar := satirlar || ' | KALDI: arac_atama_plan yukleme planindan farkli'; end if;
  perform set_config('role', 'authenticated', true);

  -- 3) Secimler (canli veriden)
  select (x ->> 'booking_no'), (x ->> 'kalan')::int into v_b, v_kalan from jsonb_array_elements(v -> 'is_emirleri') x
   where (x ->> 'kalan')::int >= 3 order by (x ->> 'kalan')::int limit 1;  -- en kucuk: filo kalani asabilsin (red denenir)
  select (x ->> 'id')::uuid into f1 from jsonb_array_elements(v -> 'filo') x where (x ->> 'aktif')::boolean and (x ->> 'sofor_ad') is not null
   order by (x ->> 'iki_ekipman')::boolean limit 1;
  select (x ->> 'id')::uuid into f2 from jsonb_array_elements(v -> 'filo') x where (x ->> 'aktif')::boolean and (x ->> 'sofor_ad') is not null and (x ->> 'id')::uuid <> f1 limit 1;
  select (x ->> 'id')::uuid into f3 from jsonb_array_elements(v -> 'filo') x where (x ->> 'aktif')::boolean and (x ->> 'sofor_ad') is not null and (x ->> 'id')::uuid not in (f1, f2) limit 1;
  select (x ->> 'id')::uuid into f_isimsiz from jsonb_array_elements(v -> 'filo') x where (x ->> 'sofor_ad') is null limit 1;
  select (x ->> 'id')::uuid into v_alis from jsonb_array_elements(v -> 'ic_isler') x where x ->> 'kaynak' = 'alis' limit 1;
  select (x ->> 'id')::uuid into v_satis from jsonb_array_elements(v -> 'ic_isler') x where x ->> 'kaynak' = 'satis' limit 1;
  select (x ->> 'id')::uuid into v_gemi from jsonb_array_elements(v -> 'ic_isler') x where x ->> 'kaynak' = 'gemi' limit 1;
  if v_b is null or f1 is null or f2 is null or f3 is null then raise exception 'SENARYO KURULAMADI: kalan >= 3 booking ya da 3 adli arac yok (booking %, araclar % % %)', v_b, f1, f2, f3; end if;

  -- 4) Atama kurallari
  -- 2x yalniz "iki konteyner alabilir" isaretli araca; isaret yoksa red beklenir, sonra (yalniz bu islemde) acilir
  if not (select iki_ekipman from arac_filosu where id = f1) then
    begin perform arac_atama_ata(v_t, f1, 'ihracat', v_b, null, null, 2); kaldi := kaldi + 1; satirlar := satirlar || ' | KALDI: 2x isaretsiz araca 2 konteyner atandi';
    exception when others then gecti := gecti + 1; end;
    perform arac_filo_kaydet(f.id, f.plaka, f.dorse_plaka, f.sofor_ad, f.sofor_tel, true, true) from arac_filosu f where f.id = f1;
  end if;
  r := arac_atama_ata(v_t, f1, 'ihracat', v_b, null, null, 2); a1 := (r ->> 'id')::uuid;
  gecti := gecti + 1;
  begin perform arac_atama_ata(v_t, f1, 'ihracat', v_b, null, null, 1); kaldi := kaldi + 1; satirlar := satirlar || ' | KALDI: ayni arac ayni booking iki kez atandi';
  exception when others then gecti := gecti + 1; end;
  begin perform arac_atama_ata(v_t - 2, f2, 'ihracat', v_b, null, null, 1); kaldi := kaldi + 1; satirlar := satirlar || ' | KALDI: gecmis gune atama kabul edildi';
  exception when others then gecti := gecti + 1; end;
  -- kalan dolana kadar ata, sonra red beklenir
  declare n int := 0; reddedildi boolean := false; fx uuid;
  begin
    for fx in select f.id from arac_filosu f where f.company_id = v_sirket and f.aktif and f.sofor_ad is not null and f.id <> f1 loop
      begin perform arac_atama_ata(v_t, fx, 'ihracat', v_b, null, null, 1); n := n + 1;
      exception when others then reddedildi := true; exit; end;
    end loop;
    if reddedildi and 2 + n = v_kalan then gecti := gecti + 1;
    elsif not reddedildi and 2 + n <= v_kalan then gecti := gecti + 1; satirlar := satirlar || ' | not: filo kalan ' || v_kalan || ' ekipmani doldurmaya yetmedi';
    else kaldi := kaldi + 1; satirlar := satirlar || ' | KALDI: kalan asimi (' || (2 + n) || ' / ' || v_kalan || ')'; end if;
  end;
  if f_isimsiz is not null then
    begin perform arac_atama_ata(v_t, f_isimsiz, 'ic_piyasa', null, 'alis', v_alis, 1); kaldi := kaldi + 1; satirlar := satirlar || ' | KALDI: sofor adi olmayan arac atandi';
    exception when others then gecti := gecti + 1; end;
  end if;

  -- 5) Ic piyasa / gemi
  if v_alis is not null then
    r := arac_atama_ata(v_t, f2, 'ic_piyasa', null, 'alis', v_alis, 1); a_ic := (r ->> 'id')::uuid; gecti := gecti + 1;
    begin perform arac_atama_kapasite(a_ic, 2); kaldi := kaldi + 1; satirlar := satirlar || ' | KALDI: ic piyasada 2x kabul edildi';
    exception when others then gecti := gecti + 1; end;
    begin perform arac_atama_ata(v_t, f2, 'ic_piyasa', null, 'alis', v_alis, 1); kaldi := kaldi + 1; satirlar := satirlar || ' | KALDI: ic piyasa cift atama';
    exception when others then gecti := gecti + 1; end;
  end if;
  if v_satis is not null then perform arac_atama_ata(v_t, f3, 'ic_piyasa', null, 'satis', v_satis, 1); gecti := gecti + 1; end if;
  if v_gemi is not null then perform arac_atama_ata(v_t, f3, 'ic_piyasa', null, 'gemi', v_gemi, 1); gecti := gecti + 1; end if;
  begin perform arac_atama_ata(v_t, f3, 'ic_piyasa', null, 'gemi', gen_random_uuid(), 1); kaldi := kaldi + 1; satirlar := satirlar || ' | KALDI: olmayan ise atama';
  exception when others then gecti := gecti + 1; end;

  -- 6) Taslak kaldirma
  if a_ic is not null then
    perform arac_atama_kaldir(a_ic);
    if not exists (select 1 from arac_atamalari where id = a_ic) then gecti := gecti + 1; else kaldi := kaldi + 1; satirlar := satirlar || ' | KALDI: taslak kaldirilamadi'; end if;
  end if;

  -- 7) Tamamla
  r := arac_atama_tamamla(v_t);
  perform set_config('role', 'postgres', true);
  select token into tok from arac_atamalari where id = a1;
  if tok ~ '^[0-9a-f]{32}$' and not exists (select 1 from arac_atamalari where tarih = v_t and company_id = v_sirket and tur = 'ic_piyasa' and token is not null)
  then gecti := gecti + 1; else kaldi := kaldi + 1; satirlar := satirlar || ' | KALDI: tamamla token kurali'; end if;
  perform set_config('role', 'authenticated', true);
  if (arac_atama_tamamla(v_t) ->> 'tamamlanan')::int = 0 then gecti := gecti + 1; else kaldi := kaldi + 1; satirlar := satirlar || ' | KALDI: tamamla iki kez calisti'; end if;

  -- 8) Sofor akisi (edge'in cagirdigi fonksiyonlar, service_role yerine postgres)
  perform set_config('role', 'postgres', true);
  v := ekipman_token_bilgi(tok);
  if v ->> 'plaka' is not null and (v ->> 'kapasite')::int = 2 then gecti := gecti + 1; else kaldi := kaldi + 1; satirlar := satirlar || ' | KALDI: sofor bilgisi (plaka / 2x)'; end if;
  if ekipman_token_bilgi('0123456789abcdef0123456789abcdef') is null then gecti := gecti + 1; else kaldi := kaldi + 1; satirlar := satirlar || ' | KALDI: sahte token kabul edildi'; end if;
  r := ekipman_token_baslat(tok);
  select id into b1 from ekipman_bildirimleri where atama_id = a1 and sira = 1;
  select id into b2 from ekipman_bildirimleri where atama_id = a1 and sira = 2;
  if b1 is not null and b2 is not null then gecti := gecti + 1; else kaldi := kaldi + 1; satirlar := satirlar || ' | KALDI: 2x baslat iki kayit acmadi'; end if;
  perform ekipman_token_baslat(tok);
  if (select count(*) from ekipman_bildirimleri where atama_id = a1) = 2 then gecti := gecti + 1; else kaldi := kaldi + 1; satirlar := satirlar || ' | KALDI: baslat tekrarinda fazla kayit'; end if;
  begin perform ekipman_token_foto(tok, b1, 'baska/yol/dosya.jpg'); kaldi := kaldi + 1; satirlar := satirlar || ' | KALDI: yanlis dosya yolu kabul edildi';
  exception when others then gecti := gecti + 1; end;
  yol := v_sirket || '/' || a1 || '/' || b1 || '/test1.jpg';
  perform ekipman_token_foto(tok, b1, yol);
  begin perform ekipman_token_bitir(tok, b1); kaldi := kaldi + 1; satirlar := satirlar || ' | KALDI: tek fotografla bitirildi';
  exception when others then gecti := gecti + 1; end;
  perform ekipman_token_foto(tok, b1, yol);  -- ayni yol tekrar: sayilmaz
  perform ekipman_token_foto(tok, b1, v_sirket || '/' || a1 || '/' || b1 || '/test2.jpg');
  if (select cardinality(fotolar) from ekipman_bildirimleri where id = b1) = 2 then gecti := gecti + 1; else kaldi := kaldi + 1; satirlar := satirlar || ' | KALDI: fotograf sayimi'; end if;
  r := ekipman_token_bitir(tok, b1);
  if (select durum from ekipman_bildirimleri where id = b1) = 'onay_bekliyor' and (ekipman_token_bitir(tok, b1) ->> 'zaten')::boolean
  then gecti := gecti + 1; else kaldi := kaldi + 1; satirlar := satirlar || ' | KALDI: iki fotografla bitir / tekrar bitir'; end if;
  perform ekipman_token_foto(tok, b2, v_sirket || '/' || a1 || '/' || b2 || '/test3.jpg');
  perform ekipman_token_foto(tok, b2, v_sirket || '/' || a1 || '/' || b2 || '/test4.jpg');
  perform ekipman_token_bitir(tok, b2);

  -- 9) Ofis onayi (ihracat yetkilisi)
  perform set_config('request.jwt.claims', json_build_object('sub', u_ihr, 'email', e_ihr, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
  select c into kont from (select 'TSTU100000' || d::text c from generate_series(0, 9) d) z where iso6346_gecerli(c) limit 1;
  select c into hata_metni from (select 'TSTU100000' || d::text c from generate_series(0, 9) d) z where not iso6346_gecerli(c) limit 1;
  begin perform ekipman_bildirim_onayla(b1, hata_metni, 'TST9001', false);
    kaldi := kaldi + 1; satirlar := satirlar || ' | KALDI: kontrol hanesi tutmayan numara onaylandi';
  exception when others then gecti := gecti + 1; end;
  r := ekipman_bildirim_onayla(b1, kont, 'TST9001', false);
  if (select durum from ekipman_bildirimleri where id = b1) = 'onaylandi' then gecti := gecti + 1; satirlar := satirlar || ' | gecti: onay (' || coalesce(r ->> 'aktarim', '-') || ')';
  else kaldi := kaldi + 1; satirlar := satirlar || ' | KALDI: gecerli numara onaylanamadi'; end if;
  begin perform ekipman_bildirim_onayla(b2, kont, 'TST9002', false); kaldi := kaldi + 1; satirlar := satirlar || ' | KALDI: ayni konteyner ikinci kez onaylandi';
  exception when others then gecti := gecti + 1; end;
  begin perform ekipman_bildirim_onayla(b2, 'TSTU2000000', 'TST9001', true); kaldi := kaldi + 1; satirlar := satirlar || ' | KALDI: ayni muhur ikinci kez onaylandi';
  exception when others then gecti := gecti + 1; end;
  perform ekipman_bildirim_reddet(b2, 'senaryo testi');
  if (select durum from ekipman_bildirimleri where id = b2) = 'reddedildi' then gecti := gecti + 1; else kaldi := kaldi + 1; satirlar := satirlar || ' | KALDI: red'; end if;

  -- 10) Fotograf gondermis arac kaldirilamaz
  begin perform arac_atama_kaldir(a1); kaldi := kaldi + 1; satirlar := satirlar || ' | KALDI: fotograf gondermis atama kaldirildi';
  exception when others then gecti := gecti + 1; end;

  -- 11) Filo kaydi
  perform set_config('request.jwt.claims', json_build_object('sub', u_kantar, 'email', e_kantar, 'role', 'authenticated')::text, true);
  begin perform arac_filo_kaydet(null, '99 TST 999', null, 'TEK', null, false, true); kaldi := kaldi + 1; satirlar := satirlar || ' | KALDI: soyadsiz sofor kabul edildi';
  exception when others then gecti := gecti + 1; end;
  begin perform arac_filo_kaydet(null, 'PLAKA YOK', null, 'AD SOYAD', null, false, true); kaldi := kaldi + 1; satirlar := satirlar || ' | KALDI: gecersiz plaka kabul edildi';
  exception when others then gecti := gecti + 1; end;
  r := arac_filo_kaydet(null, '99 tst 999', '99 tst 998', 'test sofor', '0555 000 00 00', true, true);
  if exists (select 1 from arac_filosu where id = (r ->> 'id')::uuid and plaka = '99TST999' and dorse_plaka = '99TST998' and sofor_tel = '905550000000')
  then gecti := gecti + 1; else kaldi := kaldi + 1; satirlar := satirlar || ' | KALDI: filo kaydi bicimi'; end if;
  begin perform arac_filo_kaydet(null, '99TST999', null, 'BASKA SOFOR', null, false, true); kaldi := kaldi + 1; satirlar := satirlar || ' | KALDI: ayni plaka iki kez kaydedildi';
  exception when others then gecti := gecti + 1; end;
  perform arac_filo_kaydet((r ->> 'id')::uuid, '99TST999', null, 'TEST SOFOR', null, true, false);
  begin perform arac_atama_ata(v_t, (r ->> 'id')::uuid, 'ic_piyasa', null, 'alis', v_alis, 1); kaldi := kaldi + 1; satirlar := satirlar || ' | KALDI: pasif arac atandi';
  exception when others then gecti := gecti + 1; end;

  -- 12) Istemci tabloya dogrudan yazamaz
  begin insert into arac_atamalari (company_id, tarih, booking_anahtar, booking_no, arac_no, kapasite) values (v_sirket, v_t, 'TEST000001', 'TEST000001', 499, 1);
    kaldi := kaldi + 1; satirlar := satirlar || ' | KALDI: istemci arac_atamalari tablosuna yazabildi';
  exception when others then gecti := gecti + 1; end;
  begin update arac_filosu set sofor_ad = 'X' where company_id = v_sirket;
    if found then kaldi := kaldi + 1; satirlar := satirlar || ' | KALDI: istemci arac_filosu guncelleyebildi'; else gecti := gecti + 1; end if;
  exception when others then gecti := gecti + 1; end;

  raise exception 'SENARYO SONUCU: % gecti / % kaldi%', gecti, kaldi, satirlar;
end $$;
