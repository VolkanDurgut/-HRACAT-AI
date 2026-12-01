-- ============================================================================
-- SATIN ALMA: TOPLU LISTEDE TEDARIKCI INDIRIMI + FIYATLI ONAY MAILI (01.12.2026)
-- ============================================================================
-- Kullanici: "on onaydaki siparislerimiz icin fiyat bilgilerini eklemeliyiz ve 500 TL indirim
-- aldigimizi da belirtmeliyiz. Indirim girilecek alani her seferinde indirim olacaksa girebilmeliyiz
-- ve genel toplam ve genel toplamdan dusulmus hali belirtilmeli."
--
--  - satin_alma_toplu.indirimler: { "<tedarikci>": tutar_TL } (ornek {"AVANSAS": 500}). Bos = indirim yok.
--  - sa_toplu_olustur(p_liste_ids, p_indirimler DEFAULT '{}'): toplu liste olusurken indirim girilir.
--    Eski imza (yalniz p_liste_ids) dusurulur; yeni imzanin varsayilani sayesinde eski edge cagrisi
--    ({p_liste_ids}) AYNEN calisir (geriye uyumlu).
--  - sa_toplu_indirim_kaydet(toplu, indirimler): karar verilmeden once indirim girilir / duzeltilir.
--  - sa_toplu_json: + indirimler, + fiyatlar (tedarikci kodlu urunler: onay mailinde tahmini tutar icin).
-- Tutarlar tedarikci sitesindeki liste fiyatlari (KDV dahil); teklif degildir. Hesap TS'te
-- (_shared/satin-alma.ts, uygulama ve mail AYNI fonksiyon).
-- ============================================================================

alter table public.satin_alma_toplu
  add column indirimler jsonb not null default '{}'::jsonb;
alter table public.satin_alma_toplu
  add constraint satin_alma_toplu_indirimler_check check (jsonb_typeof(indirimler) = 'object');

-- Indirim nesnesini dogrular ve duzeltir: anahtar = tedarikci adi (bosluklar teke, en cok 80 karakter),
-- deger = sayi (0 - 1.000.000 TL, 2 basamak). 0 olanlar atilir. En cok 20 tedarikci.
create or replace function public.sa_indirim_duzelt(p jsonb)
returns jsonb
language plpgsql
immutable
set search_path to 'public'
as $function$
declare
  v jsonb := '{}'::jsonb;
  r record;
  v_ad text;
  v_tutar numeric;
begin
  if p is null or jsonb_typeof(p) = 'null' then
    return v;
  end if;
  if jsonb_typeof(p) <> 'object' then
    raise exception 'İndirim bilgisi geçersiz.' using errcode = '22023';
  end if;
  for r in select e.key, e.value from jsonb_each(p) e loop
    v_ad := left(regexp_replace(btrim(r.key), '\s+', ' ', 'g'), 80);
    if v_ad = '' then
      raise exception 'İndirimde tedarikçi adı boş olamaz.' using errcode = '22023';
    end if;
    if jsonb_typeof(r.value) <> 'number' then
      raise exception 'İndirim tutarı sayı olmalı (%).', v_ad using errcode = '22023';
    end if;
    v_tutar := round((r.value #>> '{}')::numeric, 2);
    if v_tutar < 0 or v_tutar > 1000000 then
      raise exception 'İndirim tutarı 0 ile 1.000.000 TL arasında olmalı (%).', v_ad using errcode = '23514';
    end if;
    if v_tutar > 0 then
      v := v || jsonb_build_object(v_ad, v_tutar);
    end if;
  end loop;
  if (select count(*) from jsonb_object_keys(v)) > 20 then
    raise exception 'En çok 20 tedarikçi için indirim girilebilir.' using errcode = '23514';
  end if;
  return v;
end; $function$;
revoke all on function public.sa_indirim_duzelt(jsonb) from public, anon, authenticated;
grant execute on function public.sa_indirim_duzelt(jsonb) to service_role;

-- Toplu liste JSON: + indirimler, + fiyatlar (sirketin tedarikci kodlu urunleri)
create or replace function public.sa_toplu_json(p_toplu_id uuid)
returns jsonb
language sql
stable security definer
set search_path to 'public'
as $function$
  select jsonb_build_object(
    'id', t.id, 'toplu_no', t.toplu_no, 'test', t.test, 'olusturma', t.olusturma,
    'olusturan_email', t.olusturan_email, 'onay_maili', t.onay_maili,
    'indirimler', t.indirimler,
    'fiyatlar', coalesce((
      select jsonb_agg(jsonb_build_object(
        'ad_norm', u.ad_norm, 'tedarikci', u.tedarikci, 'tedarikci_kodu', u.tedarikci_kodu,
        'tedarikci_urun_adi', u.tedarikci_urun_adi, 'tedarikci_url', u.tedarikci_url,
        'tedarikci_birim', u.tedarikci_birim, 'tedarikci_paket_ici', u.tedarikci_paket_ici,
        'tedarikci_fiyat', u.tedarikci_fiyat, 'tedarikci_fiyat_tarihi', u.tedarikci_fiyat_tarihi) order by u.ad_norm)
      from public.satin_alma_urunleri u
      where u.company_id = t.company_id and u.tedarikci_kodu is not null), '[]'::jsonb),
    'listeler', coalesce((
      select jsonb_agg(public.sa_liste_json(l.id) order by l.gonderim_zamani, l.id)
      from public.satin_alma_listeleri l where l.toplu_id = t.id), '[]'::jsonb))
  from public.satin_alma_toplu t
  where t.id = p_toplu_id;
$function$;

-- Toplu liste olustur: + indirimler (varsayilan bos; eski cagrilar aynen calisir)
drop function public.sa_toplu_olustur(uuid[]);
create function public.sa_toplu_olustur(p_liste_ids uuid[], p_indirimler jsonb default '{}'::jsonb)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_sirket uuid := public.sa_yetki_kontrol();
  v_istenen int;
  v_adet int;
  v_test_cesit int;
  v_test boolean;
  v_id uuid;
  v_yil text;
  v_eposta text := lower(nullif(coalesce(auth.jwt() ->> 'email', ''), ''));
  v_indirimler jsonb := public.sa_indirim_duzelt(p_indirimler);
begin
  select count(distinct x) into v_istenen from unnest(coalesce(p_liste_ids, '{}'::uuid[])) x where x is not null;
  if v_istenen = 0 then
    raise exception 'Toplu listeye eklenecek formu seçin.' using errcode = '23514';
  end if;
  if v_istenen > 100 then
    raise exception 'Bir toplu listeye en fazla 100 form eklenebilir.' using errcode = '23514';
  end if;
  perform 1 from public.satin_alma_listeleri l
   where l.id = any (p_liste_ids) and l.company_id = v_sirket for update;
  select count(*), count(distinct coalesce(l.test, false)), bool_or(coalesce(l.test, false))
    into v_adet, v_test_cesit, v_test
    from public.satin_alma_listeleri l
   where l.id = any (p_liste_ids) and l.company_id = v_sirket and l.durum = 'on_onay';
  if v_adet <> v_istenen then
    raise exception 'Seçilen formlardan biri artık ön onayda değil (onaya sunulmuş olabilir). Sayfayı yenileyip tekrar deneyin.' using errcode = '23514';
  end if;
  if v_test_cesit > 1 then
    raise exception 'Test departmanının formları gerçek formlarla aynı toplu listeye eklenemez.' using errcode = '23514';
  end if;
  v_yil := extract(year from (now() at time zone 'Europe/Istanbul'))::text;
  insert into public.satin_alma_toplu (company_id, toplu_no, test, olusturan_email, indirimler)
  values (v_sirket, 'TSA-' || v_yil || '-' || lpad(pg_catalog.nextval('public.satin_alma_toplu_sira'::regclass)::text, 4, '0'),
          coalesce(v_test, false), v_eposta, v_indirimler)
  returning id into v_id;
  update public.satin_alma_listeleri
     set durum = 'bekliyor', toplu_id = v_id, on_onay_email = v_eposta,
         onaya_sunma_zamani = now(), gonderim_maili = null, gonderim_maili_hata = null
   where id = any (p_liste_ids) and company_id = v_sirket;
  return public.sa_toplu_json(v_id);
end; $function$;
revoke all on function public.sa_toplu_olustur(uuid[], jsonb) from public, anon;
grant execute on function public.sa_toplu_olustur(uuid[], jsonb) to authenticated, service_role;

-- Karar verilmeden once indirimi gir / duzelt (bos nesne = indirim yok)
create or replace function public.sa_toplu_indirim_kaydet(p_toplu_id uuid, p_indirimler jsonb)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_sirket uuid := public.sa_yetki_kontrol();
  v_indirimler jsonb := public.sa_indirim_duzelt(p_indirimler);
begin
  perform 1 from public.satin_alma_toplu t where t.id = p_toplu_id and t.company_id = v_sirket for update;
  if not found then
    raise exception 'Toplu liste bulunamadı.' using errcode = 'P0002';
  end if;
  if not exists (select 1 from public.satin_alma_listeleri l where l.toplu_id = p_toplu_id and l.durum = 'bekliyor') then
    raise exception 'Bu toplu liste için karar verildi; indirim artık değiştirilemez.' using errcode = '23514';
  end if;
  update public.satin_alma_toplu set indirimler = v_indirimler where id = p_toplu_id;
  return public.sa_toplu_json(p_toplu_id);
end; $function$;
revoke all on function public.sa_toplu_indirim_kaydet(uuid, jsonb) from public, anon;
grant execute on function public.sa_toplu_indirim_kaydet(uuid, jsonb) to authenticated, service_role;
