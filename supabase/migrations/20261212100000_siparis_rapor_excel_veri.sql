-- 12.12.2026 (kullanici: "Siparis raporu mailinde ... Siparis listesindeki rapor gelmiyor"): siparis-rapor mailinin eki
-- Siparis Listesi sayfasindaki "Excel indir" ile BIREBIR olsun. Sayfa Excel'i uc ek veri kullaniyor (kalan odeme sutunu,
-- fiyat kalemlerine bolme, yuklemedeki dosyalar); bu RPC'ler auth.uid() istedigi icin edge (service_role) okuyamiyordu.
-- Govdeler sirket parametreli *_veri fonksiyonlarina tasindi (yalniz service_role); eski RPC'ler ayni yetki kontrolu ile
-- bunlari cagirir (sayfanin gordugu sonuc degismez).

create or replace function public.siparis_yuklemedeki_dosyalar_veri(p_company uuid)
returns table(dosya_no text, toplam integer, alinan integer, dolu integer)
language sql stable security definer set search_path to 'public'
as $function$
  select y.dosya_no, y.toplam, y.alinan, y.dolu from (
    select d.dosya_no,
      (select coalesce(sum(r.konteyner_adedi), 0) from rezervasyonlar r where r.dosya_id = d.id)::int toplam,
      (select count(*) from konteynerler k where k.dosya_id = d.id)::int alinan,
      (select count(*) from konteynerler k where k.dosya_id = d.id and k.dba_dosya_url is not null)::int dolu
    from ihracat_dosyalari d
    where d.company_id = p_company and d.durum in ('Açık', 'Acik') and d.dosya_no is not null
  ) y
  where y.toplam > 0 and y.alinan > 0 and y.dolu < y.toplam;
$function$;

create or replace function public.siparis_fiyat_kalemleri_veri(p_company uuid)
returns table(proforma_anahtar text, urun text, fiyat numeric, mts numeric)
language sql stable security definer set search_path to 'public'
as $function$
  with k as (
    select siparis_anahtar(p.proforma_no) pk, p.updated_at, nullif(btrim(x->>'urun'), '') urun,
      case when btrim(replace(x->>'fiyat', ',', '.')) ~ '^[0-9]+(\.[0-9]+)?$' then btrim(replace(x->>'fiyat', ',', '.'))::numeric end fiyat,
      case when btrim(replace(x->>'mts', ',', '.')) ~ '^[0-9]+(\.[0-9]+)?$' then btrim(replace(x->>'mts', ',', '.'))::numeric end mts,
      coalesce(x->>'fiyat', '') <> '' or coalesce(x->>'mts', '') <> '' dolu
    from proformalar p, jsonb_array_elements(case when jsonb_typeof(p.taslak->'kalemler') = 'array' then p.taslak->'kalemler' else '[]'::jsonb end) x
    where p.company_id = p_company and p.proforma_no is not null
  ),
  -- ayni proforma anahtariyla birden cok kayit varsa en guncel
  son as (select distinct on (k.pk) k.pk, k.updated_at from k order by k.pk, k.updated_at desc),
  kk as (select k.* from k join son s on s.pk = k.pk and s.updated_at = k.updated_at where k.dolu),
  uygun as (
    select kk.pk from kk group by kk.pk
    having count(distinct kk.fiyat) > 1 and bool_and(kk.fiyat is not null and kk.mts is not null and kk.mts > 0)
  )
  select kk.pk, string_agg(distinct kk.urun, ' + '), kk.fiyat, sum(kk.mts)
  from kk join uygun u on u.pk = kk.pk
  group by kk.pk, kk.fiyat
  order by kk.pk, kk.fiyat desc;
$function$;

create or replace function public.siparis_bakiye_durumu_veri(p_company uuid)
returns jsonb
language sql stable security definer set search_path to 'public'
as $function$
  select jsonb_build_object(
    'defter', coalesce((select jsonb_agg(jsonb_build_object('anahtar', 'excel:' || s.id, 'odendi', s.bakiye_odendi, 'tutar', s.bakiye_tutar))
                        from siparis_defteri s
                        where s.company_id = p_company and (s.bakiye_odendi is not null or s.bakiye_tutar is not null)), '[]'::jsonb),
    'dosyalar', coalesce((select jsonb_agg(jsonb_build_object('dosya_no', d.dosya_no,
                            'konsimento', (select jsonb_agg(r.konsimento_durumu) from rezervasyonlar r where r.dosya_id = d.id)))
                          from ihracat_dosyalari d
                          where d.company_id = p_company
                            and exists (select 1 from rezervasyonlar r where r.dosya_id = d.id and r.konsimento_durumu is not null)), '[]'::jsonb),
    'tahsilat', coalesce((select jsonb_agg(jsonb_build_object('proforma_anahtar', t.proforma_anahtar, 'dosya_no', d.dosya_no, 'tutar', t.tutar, 'para', t.para_birimi))
                          from siparis_tahsilatlari t left join ihracat_dosyalari d on d.id = t.dosya_id
                          where t.company_id = p_company and not t.iptal), '[]'::jsonb));
$function$;

revoke all on function public.siparis_yuklemedeki_dosyalar_veri(uuid) from public, anon, authenticated;
revoke all on function public.siparis_fiyat_kalemleri_veri(uuid) from public, anon, authenticated;
revoke all on function public.siparis_bakiye_durumu_veri(uuid) from public, anon, authenticated;
grant execute on function public.siparis_yuklemedeki_dosyalar_veri(uuid) to service_role;
grant execute on function public.siparis_fiyat_kalemleri_veri(uuid) to service_role;
grant execute on function public.siparis_bakiye_durumu_veri(uuid) to service_role;

-- Sayfanin RPC'leri: ayni yetki kontrolu, govde *_veri'den
create or replace function public.siparis_yuklemedeki_dosyalar()
returns table(dosya_no text, toplam integer, alinan integer, dolu integer)
language plpgsql stable security definer set search_path to 'public'
as $function$
begin
  if auth.uid() is null or auth_company_id() is null or not (ic_sayfa_yetkisi('proformalar') or ic_sayfa_yetkisi('analiz')) then
    raise exception 'Yetkiniz yok.';
  end if;
  return query select v.dosya_no, v.toplam, v.alinan, v.dolu from siparis_yuklemedeki_dosyalar_veri(auth_company_id()) v;
end;
$function$;

create or replace function public.siparis_fiyat_kalemleri()
returns table(proforma_anahtar text, urun text, fiyat numeric, mts numeric)
language plpgsql stable security definer set search_path to 'public'
as $function$
begin
  if auth.uid() is null or auth_company_id() is null or not (ic_sayfa_yetkisi('proformalar') or ic_sayfa_yetkisi('analiz')) then
    raise exception 'Yetkiniz yok.';
  end if;
  return query select v.proforma_anahtar, v.urun, v.fiyat, v.mts from siparis_fiyat_kalemleri_veri(auth_company_id()) v;
end;
$function$;

create or replace function public.siparis_bakiye_durumu()
returns jsonb
language plpgsql stable security definer set search_path to 'public'
as $function$
declare
  v_sirket uuid := auth_company_id();
begin
  if auth.uid() is null or v_sirket is null or not (ic_sayfa_yetkisi('proformalar') or ic_sayfa_yetkisi('analiz')) then
    raise exception 'Yetkiniz yok.';
  end if;
  return siparis_bakiye_durumu_veri(v_sirket);
end;
$function$;
