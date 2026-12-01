-- ============================================================================
-- SATIN ALMA: TOPLU LISTEDE SEPET MUTABAKATI (01.12.2026)
-- ============================================================================
-- Kullanici: "Mailde tedarikcinin bize sundugu fiyat ile tutmuyor. Kardesim mail atacaksak satin alma
-- ajanini ne icin gelistiriyoruz?" Tedarikci sepeti, toplu listede olmayan ama DAHA ONCE onaylanmis ve
-- henuz alinmamis kalemleri de icerebilir (ornek: Kantar SA-2026-0007 "A5 KANTAR ETIKETI" = Avansas
-- 63020 A5 fotokopi kagidi). Burak Bey'in gordugu tutar tedarikcinin teklifiyle birebir tutmali.
--
--  - satin_alma_toplu.sepet: { "<TEDARIKCI>": { "teklif": 1234.50 | null,
--        "ekler": [ { kalem_id, tedarikci_kodu, miktar,              <- girdi
--                     urun, kalem_miktar, kalem_birim, liste_no, departman } ] } }   <- anlik kopya (sunulma ani)
--    ekler  = sepette olan, onceden onaylanmis kalemler (BILGI; Burak Bey bunlara karar VERMEZ)
--    teklif = tedarikcinin verdigi (indirimli) sepet tutari; uygulama/mail "tutuyor / fark" gosterir
--  - satin_alma_toplu.sunum_notu: Burak Bey'e not (mailde ve ekranda; ayri mail gerekmez)
--  - sa_sepet_duzelt: dogrular + anlik kopyayi yazar. Ek kalem: ayni sirket, liste sonuclandi,
--    kalem onaylandi ve ALINMAMIS, test bayragi toplu ile ayni; urun kodu o tedarikcinin katalogunda.
--  - sa_toplu_olustur(p_liste_ids, p_indirimler, p_sepet DEFAULT '{}', p_not DEFAULT null):
--    eski 2 parametreli cagri (edge v61) AYNEN calisir.
--  - sa_toplu_json: + sepet, + sunum_notu
-- ============================================================================

alter table public.satin_alma_toplu
  add column sepet jsonb not null default '{}'::jsonb,
  add column sunum_notu text;
alter table public.satin_alma_toplu
  add constraint satin_alma_toplu_sepet_check check (jsonb_typeof(sepet) = 'object'),
  add constraint satin_alma_toplu_sunum_notu_check check (sunum_notu is null or char_length(sunum_notu) <= 1000);

create or replace function public.sa_sepet_duzelt(p jsonb, p_sirket uuid, p_test boolean)
returns jsonb
language plpgsql
stable
set search_path to 'public'
as $function$
declare
  v jsonb := '{}'::jsonb;
  r record;
  e record;
  v_ad text;
  v_teklif numeric;
  v_ekler jsonb;
  v_kalem uuid;
  v_kod text;
  v_miktar numeric;
  v_k record;
  v_gorulen uuid[] := '{}'::uuid[];
begin
  if p is null or jsonb_typeof(p) = 'null' then
    return v;
  end if;
  if jsonb_typeof(p) <> 'object' then
    raise exception 'Sepet bilgisi geçersiz.' using errcode = '22023';
  end if;
  if (select count(*) from jsonb_object_keys(p)) > 20 then
    raise exception 'En çok 20 tedarikçi için sepet bilgisi girilebilir.' using errcode = '23514';
  end if;
  for r in select x.key, x.value from jsonb_each(p) x loop
    v_ad := left(regexp_replace(btrim(r.key), '\s+', ' ', 'g'), 80);
    if v_ad = '' then
      raise exception 'Sepette tedarikçi adı boş olamaz.' using errcode = '22023';
    end if;
    if jsonb_typeof(r.value) <> 'object' then
      raise exception 'Sepet bilgisi geçersiz (%).', v_ad using errcode = '22023';
    end if;
    -- teklif (bos / 0 = girilmedi)
    v_teklif := null;
    if r.value ? 'teklif' and jsonb_typeof(r.value -> 'teklif') <> 'null' then
      if jsonb_typeof(r.value -> 'teklif') <> 'number' then
        raise exception 'Teklif tutarı sayı olmalı (%).', v_ad using errcode = '22023';
      end if;
      v_teklif := round((r.value ->> 'teklif')::numeric, 2);
      if v_teklif < 0 or v_teklif > 1000000 then
        raise exception 'Teklif tutarı 0 ile 1.000.000 TL arasında olmalı (%).', v_ad using errcode = '23514';
      end if;
      if v_teklif = 0 then v_teklif := null; end if;
    end if;
    -- ekler
    v_ekler := '[]'::jsonb;
    if r.value ? 'ekler' and jsonb_typeof(r.value -> 'ekler') <> 'null' then
      if jsonb_typeof(r.value -> 'ekler') <> 'array' then
        raise exception 'Sepet kalemleri geçersiz (%).', v_ad using errcode = '22023';
      end if;
      if jsonb_array_length(r.value -> 'ekler') > 50 then
        raise exception 'Bir tedarikçi için en çok 50 sepet kalemi eklenebilir (%).', v_ad using errcode = '23514';
      end if;
      for e in select a.value from jsonb_array_elements(r.value -> 'ekler') a loop
        if jsonb_typeof(e.value) <> 'object' then
          raise exception 'Sepet kalemi geçersiz (%).', v_ad using errcode = '22023';
        end if;
        begin
          v_kalem := (e.value ->> 'kalem_id')::uuid;
        exception when others then
          raise exception 'Sepet kalemi geçersiz (%).', v_ad using errcode = '22023';
        end;
        if v_kalem is null then
          raise exception 'Sepet kalemi seçilmedi (%).', v_ad using errcode = '22023';
        end if;
        if v_kalem = any (v_gorulen) then
          raise exception 'Aynı kalem sepete iki kez eklenemez.' using errcode = '23514';
        end if;
        v_gorulen := v_gorulen || v_kalem;
        if jsonb_typeof(e.value -> 'miktar') is distinct from 'number' then
          raise exception 'Sepet kalemi miktarı sayı olmalı (%).', v_ad using errcode = '22023';
        end if;
        v_miktar := round((e.value ->> 'miktar')::numeric, 2);
        if v_miktar <= 0 or v_miktar > 100000 then
          raise exception 'Sepet kalemi miktarı 0''dan büyük olmalı (%).', v_ad using errcode = '23514';
        end if;
        v_kod := btrim(coalesce(e.value ->> 'tedarikci_kodu', ''));
        if v_kod = '' or not exists (
          select 1 from public.satin_alma_urunleri u
           where u.company_id = p_sirket and u.tedarikci_kodu = v_kod
             and public.sa_urun_norm(u.tedarikci) = public.sa_urun_norm(v_ad)) then
          raise exception '% ürün kodu % tedarikçinin kataloğunda yok.', nullif(v_kod, ''), v_ad using errcode = '23514';
        end if;
        select k.urun, coalesce(k.onay_miktar, k.miktar) as miktar, k.birim, l.liste_no, d.ad as departman
          into v_k
          from public.satin_alma_kalemleri k
          join public.satin_alma_listeleri l on l.id = k.liste_id
          join public.satin_alma_departmanlari d on d.id = l.departman_id
         where k.id = v_kalem and k.company_id = p_sirket and l.company_id = p_sirket
           and l.durum = 'sonuclandi' and k.karar = 'onaylandi' and coalesce(k.alindi, false) = false
           and coalesce(l.test, false) = coalesce(p_test, false);
        if not found then
          raise exception 'Sepete eklenen kalem önceden onaylanmış ve henüz alınmamış olmalı (sayfayı yenileyin).' using errcode = '23514';
        end if;
        v_ekler := v_ekler || jsonb_build_array(jsonb_build_object(
          'kalem_id', v_kalem, 'tedarikci_kodu', v_kod, 'miktar', v_miktar,
          'urun', v_k.urun, 'kalem_miktar', v_k.miktar, 'kalem_birim', v_k.birim,
          'liste_no', v_k.liste_no, 'departman', v_k.departman));
      end loop;
    end if;
    if v_teklif is not null or jsonb_array_length(v_ekler) > 0 then
      v := v || jsonb_build_object(v_ad, jsonb_build_object('teklif', v_teklif, 'ekler', v_ekler));
    end if;
  end loop;
  return v;
end; $function$;
revoke all on function public.sa_sepet_duzelt(jsonb, uuid, boolean) from public, anon, authenticated;
grant execute on function public.sa_sepet_duzelt(jsonb, uuid, boolean) to service_role;

-- Toplu liste JSON: + sepet, + sunum_notu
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
    'sepet', t.sepet,
    'sunum_notu', t.sunum_notu,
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

-- Toplu liste olustur: + sepet, + not (varsayilanlar sayesinde eski cagrilar aynen calisir)
drop function public.sa_toplu_olustur(uuid[], jsonb);
create function public.sa_toplu_olustur(p_liste_ids uuid[], p_indirimler jsonb default '{}'::jsonb,
                                        p_sepet jsonb default '{}'::jsonb, p_not text default null)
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
  v_sepet jsonb;
  v_not text := nullif(btrim(coalesce(p_not, '')), '');
begin
  select count(distinct x) into v_istenen from unnest(coalesce(p_liste_ids, '{}'::uuid[])) x where x is not null;
  if v_istenen = 0 then
    raise exception 'Toplu listeye eklenecek formu seçin.' using errcode = '23514';
  end if;
  if v_istenen > 100 then
    raise exception 'Bir toplu listeye en fazla 100 form eklenebilir.' using errcode = '23514';
  end if;
  if v_not is not null and char_length(v_not) > 1000 then
    raise exception 'Burak Bey''e not en çok 1.000 karakter olabilir.' using errcode = '23514';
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
  v_sepet := public.sa_sepet_duzelt(p_sepet, v_sirket, coalesce(v_test, false));
  v_yil := extract(year from (now() at time zone 'Europe/Istanbul'))::text;
  insert into public.satin_alma_toplu (company_id, toplu_no, test, olusturan_email, indirimler, sepet, sunum_notu)
  values (v_sirket, 'TSA-' || v_yil || '-' || lpad(pg_catalog.nextval('public.satin_alma_toplu_sira'::regclass)::text, 4, '0'),
          coalesce(v_test, false), v_eposta, v_indirimler, v_sepet, v_not)
  returning id into v_id;
  update public.satin_alma_listeleri
     set durum = 'bekliyor', toplu_id = v_id, on_onay_email = v_eposta,
         onaya_sunma_zamani = now(), gonderim_maili = null, gonderim_maili_hata = null
   where id = any (p_liste_ids) and company_id = v_sirket;
  return public.sa_toplu_json(v_id);
end; $function$;
revoke all on function public.sa_toplu_olustur(uuid[], jsonb, jsonb, text) from public, anon;
grant execute on function public.sa_toplu_olustur(uuid[], jsonb, jsonb, text) to authenticated, service_role;
