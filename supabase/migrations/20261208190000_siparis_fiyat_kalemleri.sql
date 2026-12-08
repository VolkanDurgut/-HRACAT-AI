-- 08.12.2026 Siparis listesi Excel: birden cok BIRIM FIYATLI proforma (or. 475 MT Hard @475 + 275 MT Soft @445) dosya /
-- proforma satirinda ortalama fiyatla (464) gorunuyordu. Kullanici: "Fiyata gore 2 satir". Bu fonksiyon yalniz farkli
-- fiyatli kalemi olan proformalarin kalemlerini FIYATA GORE toplar (urunler birlestirilir, MT toplanir); Excel bu satiri
-- fiyat kalemlerine boler (lib: siparis-liste.ts fiyatKalemlerineBol). Fiyati / MT'si okunamayan kalemi olan proforma donmez.
create or replace function public.siparis_fiyat_kalemleri()
returns table(proforma_anahtar text, urun text, fiyat numeric, mts numeric)
language plpgsql stable security definer set search_path to 'public' as $$
begin
  if auth.uid() is null or auth_company_id() is null or not (ic_sayfa_yetkisi('proformalar') or ic_sayfa_yetkisi('analiz')) then
    raise exception 'Yetkiniz yok.';
  end if;
  return query
  with k as (
    select siparis_anahtar(p.proforma_no) pk, p.updated_at, nullif(btrim(x->>'urun'), '') urun,
      case when btrim(replace(x->>'fiyat', ',', '.')) ~ '^[0-9]+(\.[0-9]+)?$' then btrim(replace(x->>'fiyat', ',', '.'))::numeric end fiyat,
      case when btrim(replace(x->>'mts', ',', '.')) ~ '^[0-9]+(\.[0-9]+)?$' then btrim(replace(x->>'mts', ',', '.'))::numeric end mts,
      coalesce(x->>'fiyat', '') <> '' or coalesce(x->>'mts', '') <> '' dolu
    from proformalar p, jsonb_array_elements(case when jsonb_typeof(p.taslak->'kalemler') = 'array' then p.taslak->'kalemler' else '[]'::jsonb end) x
    where p.company_id = auth_company_id() and p.proforma_no is not null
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
end;
$$;
revoke all on function public.siparis_fiyat_kalemleri() from public, anon;
grant execute on function public.siparis_fiyat_kalemleri() to authenticated;
