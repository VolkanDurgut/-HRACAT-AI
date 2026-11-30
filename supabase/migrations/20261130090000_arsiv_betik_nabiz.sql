-- 30.11.2026 ARSIV BETIKLERI SAGLIGI (kullanici onayi: Asama 1 + 4).
-- Olay: 25.11.2026 12:07'den itibaren Pazar "gelen" paketi sunucuda hata verdi; Apps Script imleci ilerletmedigi icin
-- ayni araligi 10 dakikada bir yeniden okudu, arsiv Gmail'in gunluk kotasi 26.11 sabahi doldu, navlunTara da durdu ve
-- Google iki tetikleyiciyi kapatti. Navlun sayfasi 26.11 07:43'ten beri guncellenmedi, kimse fark etmedi.
--
-- Bu migration:
--  1) betik_nabizlari: arsiv betiklerinin (navlun / pazar / etiket) her calismasinin izi (edge arsiv-betik yazar).
--     Sayfa + Ana Panel uyarisi ve 3 saatlik sessizlik maili buradan.
--  2) betik_hatali_mesajlar: kaydedilemeyen tek mail (paket artik dusmez; mail atlanir ve burada gorunur).
--  3) pazar_gelen_kaydet + navlun_kaydet: mesaj basina alt islem (begin/exception). Bir mailin veritabani hatasi
--     paketi dusurmez; o mail betik_hatali_mesajlar'a yazilir, sonuca "hatali" sayisi eklenir. Mantik DEGISMEDI
--     (govde canlidaki surumle ayni; yalniz sarmalandi).
--  4) Vault 'betik_nabiz_anahtari' (sunucuda uretilir, kimseye gosterilmez) + dogrulama RPC; cron 'arsiv-betik-kontrol'
--     30 dakikada bir edge arsiv-betik {"islem":"kontrol"} cagirir (sessizlik / hata uyarisi maili).
-- Is verisi yok; mevcut kayitlar degismez.

-- ---------------------------------------------------------------------------
-- 1) Nabiz
-- ---------------------------------------------------------------------------
create table if not exists public.betik_nabizlari (
  company_id uuid not null references public.companies(id),
  betik text not null check (betik in ('navlun', 'pazar', 'etiket')),
  son_calisma timestamptz not null default now(),
  son_basari timestamptz,
  son_durum text not null default 'tamam' check (son_durum in ('tamam', 'hata', 'kota')),
  son_hata text check (son_hata is null or char_length(son_hata) <= 500),
  son_ozet jsonb,
  ardisik_hata integer not null default 0,
  uyari_zamani timestamptz,
  primary key (company_id, betik)
);
alter table public.betik_nabizlari enable row level security;
drop policy if exists "Sirket kullanicisi okur" on public.betik_nabizlari;
create policy "Sirket kullanicisi okur" on public.betik_nabizlari
  for select to authenticated using (company_id = get_auth_company_id());
grant select on public.betik_nabizlari to authenticated;

create table if not exists public.betik_hatali_mesajlar (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id),
  kaynak text not null check (kaynak in ('navlun', 'pazar')),
  mesaj_id text not null check (char_length(mesaj_id) between 1 and 300),
  gonderen text check (gonderen is null or char_length(gonderen) <= 200),
  konu text check (konu is null or char_length(konu) <= 300),
  tarih timestamptz,
  hata text check (hata is null or char_length(hata) <= 500),
  olusturma timestamptz not null default now(),
  unique (company_id, kaynak, mesaj_id)
);
alter table public.betik_hatali_mesajlar enable row level security;
drop policy if exists "Sirket kullanicisi okur" on public.betik_hatali_mesajlar;
create policy "Sirket kullanicisi okur" on public.betik_hatali_mesajlar
  for select to authenticated using (company_id = get_auth_company_id());
grant select on public.betik_hatali_mesajlar to authenticated;

-- Arsiv betiklerinin sirketi: navlun acente tablosunun TEK sirketi (navlun-bildirimi ile ayni kural). Degilse null.
create or replace function public.arsiv_betik_sirketi()
 returns uuid
 language sql
 stable
 security definer
 set search_path to 'public'
as $function$
  select case when count(distinct company_id) = 1 then min(company_id::text)::uuid end from public.navlun_acenteler;
$function$;
revoke all on function public.arsiv_betik_sirketi() from public, anon, authenticated;
grant execute on function public.arsiv_betik_sirketi() to service_role;

create or replace function public.betik_nabiz_kaydet(p_betik text, p_durum text, p_ozet jsonb, p_hata text)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  v_sirket uuid := public.arsiv_betik_sirketi();
  v_durum text := case when p_durum in ('tamam', 'hata', 'kota') then p_durum else 'hata' end;
begin
  if v_sirket is null then raise exception 'sirket belirlenemedi'; end if;
  if p_betik not in ('navlun', 'pazar', 'etiket') then raise exception 'gecersiz betik'; end if;
  insert into public.betik_nabizlari as b (company_id, betik, son_calisma, son_basari, son_durum, son_hata, son_ozet, ardisik_hata)
  values (v_sirket, p_betik, now(), case when v_durum = 'tamam' then now() end, v_durum,
          case when v_durum = 'tamam' then null else left(p_hata, 500) end,
          case when jsonb_typeof(p_ozet) = 'object' and pg_column_size(p_ozet) <= 4000 then p_ozet end,
          case when v_durum = 'tamam' then 0 else 1 end)
  on conflict (company_id, betik) do update set
    son_calisma = now(),
    son_basari = case when v_durum = 'tamam' then now() else b.son_basari end,
    son_durum = v_durum,
    son_hata = case when v_durum = 'tamam' then null else left(p_hata, 500) end,
    son_ozet = coalesce(excluded.son_ozet, b.son_ozet),
    ardisik_hata = case when v_durum = 'tamam' then 0 else b.ardisik_hata + 1 end;
  return jsonb_build_object('ok', true);
end;
$function$;
revoke all on function public.betik_nabiz_kaydet(text, text, jsonb, text) from public, anon, authenticated;
grant execute on function public.betik_nabiz_kaydet(text, text, jsonb, text) to service_role;

create or replace function public.betik_hatali_kaydet(p_kaynak text, p_mesaj jsonb, p_hata text)
 returns void
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  v_sirket uuid := public.arsiv_betik_sirketi();
  v_id text := left(btrim(coalesce(p_mesaj ->> 'mesaj_id', '')), 300);
  v_tarih timestamptz;
begin
  if v_sirket is null or v_id = '' or p_kaynak not in ('navlun', 'pazar') then return; end if;
  begin v_tarih := nullif(p_mesaj ->> 'tarih', '')::timestamptz; exception when others then v_tarih := null; end;
  insert into public.betik_hatali_mesajlar (company_id, kaynak, mesaj_id, gonderen, konu, tarih, hata)
  values (v_sirket, p_kaynak, v_id, left(p_mesaj ->> 'gonderen', 200), left(p_mesaj ->> 'konu', 300), v_tarih, left(p_hata, 500))
  on conflict (company_id, kaynak, mesaj_id) do update set hata = excluded.hata, olusturma = now();
end;
$function$;
revoke all on function public.betik_hatali_kaydet(text, jsonb, text) from public, anon, authenticated;
grant execute on function public.betik_hatali_kaydet(text, jsonb, text) to service_role;

-- Uyari maili isaretleri (edge kontrol; yalniz service_role)
create or replace function public.betik_uyari_isaretle(p_betikler text[])
 returns void
 language sql
 security definer
 set search_path to 'public'
as $function$
  update public.betik_nabizlari set uyari_zamani = now()
   where company_id = public.arsiv_betik_sirketi() and betik = any(p_betikler);
$function$;
revoke all on function public.betik_uyari_isaretle(text[]) from public, anon, authenticated;
grant execute on function public.betik_uyari_isaretle(text[]) to service_role;

-- ---------------------------------------------------------------------------
-- 2) pazar_gelen_kaydet: mesaj basina alt islem (govde 20261110090000 ile ayni)
-- ---------------------------------------------------------------------------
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
      v_kaydedilen := v_kaydedilen + 1;

      if v_tur = 'cevap' then
        v_cevap := v_cevap + 1;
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
    exception when others then
      -- 30.11.2026: tek mailin hatasi paketi dusurmez; mail atlanir ve gorunur kalir
      v_hatali := v_hatali + 1;
      perform public.betik_hatali_kaydet('pazar', m, sqlerrm);
    end;
  end loop;
  return jsonb_build_object('kaydedilen', v_kaydedilen, 'cevap', v_cevap, 'eslesmeyen', v_eslesmeyen, 'atlanan', v_atlanan, 'hatali', v_hatali);
end;
$function$;

-- ---------------------------------------------------------------------------
-- 3) navlun_kaydet: mesaj basina alt islem (govde canlidaki 20261124180000 surumuyle ayni)
-- ---------------------------------------------------------------------------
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
      if v_mevcut is null then v_yeni := v_yeni + 1; else v_guncel := v_guncel + 1; end if;

      delete from navlun_teklifleri where company_id = p_company and mesaj_id = v_mesaj and kaynak <> 'elle';
      v_sira := 0;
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
        v_olay := v_olay + 1;
      end loop;
    exception when others then
      -- 30.11.2026: tek mailin hatasi paketi dusurmez; mail atlanir ve gorunur kalir
      v_hatali := v_hatali + 1;
      perform public.betik_hatali_kaydet('navlun', m, sqlerrm);
    end;
  end loop;
  return jsonb_build_object('yeni', v_yeni, 'guncellenen', v_guncel, 'atlanan', v_atlanan, 'olay', v_olay, 'hatali', v_hatali);
end;
$function$;

-- ---------------------------------------------------------------------------
-- 4) Kontrol anahtari (vault) + cron
-- ---------------------------------------------------------------------------
create or replace function public.betik_nabiz_anahtari_dogru(p_anahtar text)
 returns boolean
 language sql
 stable
 security definer
 set search_path to 'public', 'vault'
as $function$
  select coalesce(char_length(p_anahtar) between 32 and 128
    and exists (select 1 from vault.decrypted_secrets s where s.name = 'betik_nabiz_anahtari' and s.decrypted_secret = p_anahtar), false);
$function$;
revoke all on function public.betik_nabiz_anahtari_dogru(text) from public, anon, authenticated;
grant execute on function public.betik_nabiz_anahtari_dogru(text) to service_role;

do $$ begin
  if not exists (select 1 from vault.secrets where name = 'betik_nabiz_anahtari') then
    perform vault.create_secret(encode(extensions.gen_random_bytes(24), 'hex'), 'betik_nabiz_anahtari', 'arsiv-betik kontrol (sessizlik uyarisi)');
  end if;
end $$;

do $$
declare
  v_kaynak text;
  v_yetki text;
  v_komut text;
begin
  if to_regnamespace('cron') is null then
    raise notice 'pg_cron yok; zamanlanmadi.';
    return;
  end if;
  select command into v_kaynak from cron.job where jobname = 'navlun-tablosu-sabah' limit 1;
  v_yetki := substring(v_kaynak from '''Authorization'',\s*''(Bearer [A-Za-z0-9._-]+)''');
  if v_yetki is null then
    raise notice 'navlun-tablosu-sabah beklenen bicimde degil; kontrol zamanlanmadi.';
    return;
  end if;
  v_komut := format($c$
  SELECT net.http_post(
    url := 'https://tnzbihsfbhqzkcliicdk.supabase.co/functions/v1/arsiv-betik',
    headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', %L,
      'x-cron-anahtar', (select decrypted_secret from vault.decrypted_secrets where name = 'betik_nabiz_anahtari')),
    body := '{"islem": "kontrol"}'::jsonb,
    timeout_milliseconds := 60000
  );
  $c$, v_yetki);
  perform cron.unschedule(j.jobname) from cron.job j where j.jobname = 'arsiv-betik-kontrol';
  perform cron.schedule('arsiv-betik-kontrol', '4,34 * * * *', v_komut);
end $$;
