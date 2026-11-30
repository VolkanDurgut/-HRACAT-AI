-- 30.11.2026 ARSIV BETIKLERI: sayac duzeltmesi (20261130090000'in devami).
-- Canli deneme (geri alinan islem): bozuk + saglam iki maillik pakette sonuc {"yeni": 2, "hatali": 1} dondu; bozuk mailin
-- kaydi geri alindigi halde "yeni" sayaci artmisti (plpgsql degiskenleri alt islemle geri alinmaz). Sayaclar artik mail
-- TAMAMEN kaydedildikten sonra artar. Kayit mantigi degismedi.

create or replace function public.pazar_gelen_kaydet(p_mesajlar jsonb)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  m jsonb;
  v_eposta text;
  v_alan text;
  v_mesaj_id text;
  v_tarih timestamptz;
  v_konu text;
  v_ozet text;
  v_firma uuid;
  v_tur text;
  v_oneri text;
  f public.pazar_firmalar;
  v_kaydedilen integer := 0;
  v_cevap integer := 0;
  v_eslesmeyen integer := 0;
  v_atlanan integer := 0;
  v_hatali integer := 0;
begin
  if jsonb_typeof(p_mesajlar) <> 'array' then raise exception 'Gecersiz veri.'; end if;
  for m in select * from jsonb_array_elements(p_mesajlar) limit 200 loop
    begin
      v_firma := null;
      v_eposta := lower(trim(coalesce(m ->> 'gonderen', '')));
      v_mesaj_id := left(trim(coalesce(m ->> 'mesaj_id', '')), 300);
      v_alan := split_part(v_eposta, '@', 2);
      if v_mesaj_id = '' or v_eposta !~ '^[^\s@]+@[^\s@]+\.[^\s@]+$'
         or v_alan in ('unex.com.tr', 'ihracatasistanim.com')
         or v_eposta ~ '^(mailer-daemon|postmaster|no-?reply|do-?not-?reply|bounce)' then
        v_atlanan := v_atlanan + 1; continue;
      end if;
      if exists (select 1 from public.pazar_gelenler where mesaj_id = v_mesaj_id) then
        v_atlanan := v_atlanan + 1; continue;
      end if;
      begin
        v_tarih := coalesce((m ->> 'tarih')::timestamptz, now());
      exception when others then v_tarih := now();
      end;
      v_konu := left(coalesce(m ->> 'konu', ''), 300);
      v_ozet := left(coalesce(m ->> 'ozet', ''), 2000);

      -- 1) yetkili e-postasi (birden cok firmada varsa son temasi olan)
      select k.firma_id into v_firma
        from public.pazar_kisiler k join public.pazar_firmalar x on x.id = k.firma_id
       where lower(k.eposta) = v_eposta
       order by x.son_temas desc nulls last, x.durum = 'musteri' desc
       limit 1;
      -- 2) ozel alan adi (ucretsiz posta servisleri haric), tek firma eslesirse
      if v_firma is null and v_alan !~ '^(gmail|googlemail|hotmail|outlook|live|msn|yahoo|ymail|aol|icloud|me|mail|gmx|yandex|protonmail|zoho|rocketmail)\.' then
        select min(k.firma_id::text)::uuid into v_firma
          from public.pazar_kisiler k
         where lower(k.eposta) like '%@' || v_alan
        having count(distinct k.firma_id) = 1;
      end if;
      if v_firma is null then v_eslesmeyen := v_eslesmeyen + 1; continue; end if;
      select * into f from public.pazar_firmalar where id = v_firma for update;

      v_tur := case when v_konu ~* '(out of (the )?office|automatic reply|auto[- ]?reply|autoreply|abwesen|absence|vacation|r[ée]ponse automatique|risposta automatica|respuesta autom|undeliver|delivery status|delivery failure|mail delivery|returned mail|otomatik yan[ıi]t|ofis d[ıi][şs][ıi]|izindeyim)'
                         or v_ozet ~* '(i am (currently )?out of (the )?office|i will be out of|this is an automatic|automatic reply|i am on (annual )?leave)'
                    then 'otomatik' else 'cevap' end;
      v_oneri := null;
      if v_tur = 'cevap' then
        v_oneri := public.pazar_gelen_oneri(v_konu, v_ozet);
      end if;

      insert into public.pazar_gelenler (company_id, firma_id, mesaj_id, gonderen, gonderen_ad, konu, ozet, tarih, tur, oneri)
      values (f.company_id, f.id, v_mesaj_id, v_eposta, left(m ->> 'gonderen_ad', 200), v_konu, v_ozet, v_tarih, v_tur, v_oneri)
      on conflict (mesaj_id) do nothing;

      if v_tur = 'cevap' then
        if f.crm_asama in ('sorgulandi', 'hatirlatma1', 'hatirlatma2', 'sessiz') then
          update public.pazar_firmalar
             set crm_asama = 'cevap', sonraki_adim = null,
                 bekleme_bitis = (v_tarih at time zone 'Europe/Istanbul')::date + 30,
                 son_temas = greatest(coalesce(son_temas, v_tarih), v_tarih), updated_at = now()
           where id = f.id;
          insert into public.pazar_temaslar (company_id, firma_id, adim, kanal, sonuc, alici, konu, isleyen)
          values (f.company_id, f.id, 'sonuc', 'eposta', 'cevap', v_eposta, v_konu, 'arşiv (otomatik)');
        else
          -- Surec disi yazisma: 14 gun sorgulama secilmez
          update public.pazar_firmalar
             set bekleme_bitis = greatest(coalesce(bekleme_bitis, (v_tarih at time zone 'Europe/Istanbul')::date), (v_tarih at time zone 'Europe/Istanbul')::date + 14),
                 updated_at = now()
           where id = f.id;
        end if;
      end if;
      -- 30.11.2026: sayaclar yalniz mail tamamen kaydedilince artar (hata olursa alt islem geri alinir)
      v_kaydedilen := v_kaydedilen + 1;
      if v_tur = 'cevap' then v_cevap := v_cevap + 1; end if;
    exception when others then
      -- 30.11.2026: tek mailin hatasi paketi dusurmez; mail atlanir ve gorunur kalir
      v_hatali := v_hatali + 1;
      perform public.betik_hatali_kaydet('pazar', m, sqlerrm);
    end;
  end loop;
  return jsonb_build_object('kaydedilen', v_kaydedilen, 'cevap', v_cevap, 'eslesmeyen', v_eslesmeyen, 'atlanan', v_atlanan, 'hatali', v_hatali);
end;
$function$;

create or replace function public.navlun_kaydet(p_company uuid, p_mesajlar jsonb)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  m jsonb;
  o jsonb;
  v_sira integer;
  v_mesaj text;
  v_mevcut text;
  v_yeni integer := 0;
  v_guncel integer := 0;
  v_atlanan integer := 0;
  v_olay integer := 0;
  v_olay_m integer;
  v_hatali integer := 0;
  v_tt text;
  v_kalem jsonb;
begin
  if p_company is null or jsonb_typeof(p_mesajlar) <> 'array' then
    raise exception 'gecersiz girdi';
  end if;
  for m in select * from jsonb_array_elements(p_mesajlar) loop
    begin
      v_mesaj := left(btrim(coalesce(m->>'mesaj_id', '')), 300);
      if char_length(v_mesaj) < 3 or nullif(m->>'tarih', '') is null then
        v_atlanan := v_atlanan + 1;
        continue;
      end if;
      v_kalem := case when jsonb_typeof(m->'kalemler') = 'array' and jsonb_array_length(m->'kalemler') <= 60
                           and pg_column_size(m->'kalemler') <= 32000 then m->'kalemler' end;
      select durum into v_mevcut from navlun_mesajlari where company_id = p_company and mesaj_id = v_mesaj;
      if v_mevcut in ('duzeltildi', 'yoksayildi') then
        update navlun_mesajlari set
          govde = coalesce(nullif(left(m->>'govde', 8000), ''), govde),
          ek_metin = coalesce(nullif(left(m->>'ek_metin', 12000), ''), ek_metin),
          ek_kaynak = coalesce(nullif(m->>'ek_kaynak', ''), ek_kaynak),
          kalemler = coalesce(v_kalem, kalemler)
        where company_id = p_company and mesaj_id = v_mesaj;
        v_tt := nullif(m->'ek_bilgi'->>'transit_gun', '');
        if v_tt is not null and v_tt !~ '^\d{1,3}(-\d{1,3})?$' then v_tt := null; end if;
        update navlun_teklifleri set
          free_time_gun = coalesce(free_time_gun, case when (m->'ek_bilgi'->>'free_time_gun') ~ '^\d{1,2}$' then (m->'ek_bilgi'->>'free_time_gun')::integer end),
          transit_gun = coalesce(transit_gun, v_tt),
          armator = coalesce(armator, nullif(left(m->'ek_bilgi'->>'ek_armator', 40), ''))
        where company_id = p_company and mesaj_id = v_mesaj and kaynak = 'elle' and tur in ('teklif', 'karsi_teklif');
        v_atlanan := v_atlanan + 1;
        continue;
      end if;
      insert into navlun_mesajlari (company_id, mesaj_id, konu, gonderen, acente, liman, liman_anahtar, tarih, kaynak, durum, olay_sayisi, ozet,
                                    govde, ek_metin, ek_kaynak, kalemler)
      values (p_company, v_mesaj, left(m->>'konu', 300), left(m->>'gonderen', 200), nullif(left(m->>'acente', 60), ''),
              nullif(left(m->>'liman', 80), ''), nullif(left(m->>'liman_anahtar', 80), ''), (m->>'tarih')::timestamptz,
              coalesce(nullif(m->>'kaynak', ''), 'metin'), m->>'durum',
              coalesce(jsonb_array_length(m->'olaylar'), 0), left(m->>'ozet', 2000),
              nullif(left(m->>'govde', 8000), ''), nullif(left(m->>'ek_metin', 12000), ''),
              case when m->>'ek_kaynak' in ('pdf', 'gorsel') then m->>'ek_kaynak' end, v_kalem)
      on conflict (company_id, mesaj_id) do update set
        konu = excluded.konu, gonderen = excluded.gonderen, acente = excluded.acente, liman = excluded.liman, liman_anahtar = excluded.liman_anahtar,
        tarih = excluded.tarih, kaynak = excluded.kaynak, durum = excluded.durum, olay_sayisi = excluded.olay_sayisi,
        ozet = excluded.ozet,
        govde = coalesce(excluded.govde, navlun_mesajlari.govde),
        ek_metin = coalesce(excluded.ek_metin, navlun_mesajlari.ek_metin),
        ek_kaynak = coalesce(excluded.ek_kaynak, navlun_mesajlari.ek_kaynak),
        kalemler = coalesce(excluded.kalemler, navlun_mesajlari.kalemler),
        updated_at = now();

      delete from navlun_teklifleri where company_id = p_company and mesaj_id = v_mesaj and kaynak <> 'elle';
      v_sira := 0;
      v_olay_m := 0;
      for o in select * from jsonb_array_elements(coalesce(m->'olaylar', '[]'::jsonb)) loop
        v_sira := v_sira + 1;
        if o->>'tur' in ('teklif', 'karsi_teklif') and exists (
          select 1 from navlun_teklifleri e
          where e.company_id = p_company and e.mesaj_id = v_mesaj and e.kaynak = 'elle' and e.tur in ('teklif', 'karsi_teklif')
            and e.liman_anahtar is not distinct from nullif(left(o->>'liman_anahtar', 80), '')
            and coalesce(e.ekipman, '20DC') = coalesce(nullif(o->>'ekipman', ''), '20DC')) then
          continue;
        end if;
        v_tt := nullif(o->>'transit_gun', '');
        if v_tt is not null and v_tt !~ '^\d{1,3}(-\d{1,3})?$' then v_tt := null; end if;
        insert into navlun_teklifleri (company_id, mesaj_id, sira, tur, liman, liman_anahtar, acente, armator, tutar,
          ekipman, free_time_gun, transit_gun, gecerlilik, lokal_dahil, pol, kaynak, tarih, para_birimi)
        values (p_company, v_mesaj, v_sira, o->>'tur', nullif(left(o->>'liman', 80), ''), nullif(left(o->>'liman_anahtar', 80), ''),
          nullif(left(m->>'acente', 60), ''), nullif(left(o->>'armator', 40), ''), nullif(o->>'tutar', '')::numeric,
          nullif(o->>'ekipman', ''), nullif(o->>'free_time_gun', '')::integer, v_tt, nullif(left(o->>'gecerlilik', 20), ''),
          nullif(o->>'lokal_dahil', '')::boolean, nullif(left(o->>'pol', 40), ''),
          coalesce(nullif(m->>'kaynak', ''), 'metin'), (m->>'tarih')::timestamptz,
          case when o->>'para_birimi' = 'EUR' then 'EUR' else 'USD' end);
        v_olay_m := v_olay_m + 1;
      end loop;
      -- 30.11.2026: sayaclar yalniz mail tamamen kaydedilince artar (hata olursa alt islem geri alinir)
      if v_mevcut is null then v_yeni := v_yeni + 1; else v_guncel := v_guncel + 1; end if;
      v_olay := v_olay + v_olay_m;
    exception when others then
      -- 30.11.2026: tek mailin hatasi paketi dusurmez; mail atlanir ve gorunur kalir
      v_hatali := v_hatali + 1;
      perform public.betik_hatali_kaydet('navlun', m, sqlerrm);
    end;
  end loop;
  return jsonb_build_object('yeni', v_yeni, 'guncellenen', v_guncel, 'atlanan', v_atlanan, 'olay', v_olay, 'hatali', v_hatali);
end;
$function$;
