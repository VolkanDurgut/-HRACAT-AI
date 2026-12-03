-- ============================================================================
-- 03.12.2026 (kullanici): "Ic piyasa siparis raporu exceli ekteki Maersk ozet raporu gibi PDF olarak da iletilmeli. Yani hem
-- Excel hem PDF. 'Siparis raporu ve ozet rapor ektedir.' seklinde UNEX AI mail olarak iletmeli. Ama ilk olarak test adresine."
--  1) rapor_alicilari: yeni tur 'ic_siparis' (kisit + kaydetme izin listesi + Ayarlar listesi). Diger turler AYNEN.
--     Satir EKLENMEZ: kayit yokken rapor canli DEGIL -> her gonderim yalniz test adresine (edge ic-siparis-rapor).
--  2) ic_siparis_rapor_gonderimleri: gonderim kaydi (test orani; ileride zamanlanmis gonderimde gun tekligi).
-- Hicbir mevcut kayit degismez; fonksiyon govdeleri canli surumle (20261125120000) ayni, yalniz 'ic_siparis' eklendi.
-- ============================================================================

-- 1) Rapor turu -------------------------------------------------------------------------------------------------------
alter table public.rapor_alicilari drop constraint if exists rapor_alicilari_rapor_check;
alter table public.rapor_alicilari add constraint rapor_alicilari_rapor_check check (rapor in (
  'siparis', 'navlun', 'navlun_haftalik', 'fatura_onay', 'fatura_dagitim', 'musteri_durum', 'gunluk_ihracat', 'diib', 'vgm',
  'konsimento_hatirlatma', 'pazar_gorev', 'satin_alma', 'siparis_formu', 'siparissiz', 'siparis_formu_lojistik', 'siparis_formu_spek',
  'draft_evrak', 'ic_siparis'));

create or replace function public.rapor_alicilari_kaydet(p_rapor text, p_alicilar text[], p_cc text[], p_canli boolean)
returns void
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_sirket uuid := public.yetki_super_admin_sirketi();
  v_liste text[];
  v_cc text[];
begin
  if p_rapor not in ('siparis', 'navlun', 'navlun_haftalik', 'fatura_onay', 'fatura_dagitim', 'musteri_durum',
                     'gunluk_ihracat', 'diib', 'vgm', 'konsimento_hatirlatma', 'pazar_gorev', 'satin_alma', 'siparis_formu', 'siparissiz',
                     'siparis_formu_lojistik', 'siparis_formu_spek', 'draft_evrak', 'ic_siparis') then
    raise exception 'Bilinmeyen rapor.';
  end if;
  v_liste := public.rapor_adres_temizle(p_alicilar, 'Alıcı');
  v_cc := array(select x from unnest(public.rapor_adres_temizle(p_cc, 'CC')) x where not (x = any (v_liste)));
  -- Alicisi raporun kendisinden gelenler: musteri_durum (musteri), pazar_gorev (ekip)
  if p_rapor not in ('musteri_durum', 'pazar_gorev') and coalesce(array_length(v_liste, 1), 0) = 0
     and (p_canli or p_rapor in ('gunluk_ihracat', 'diib', 'vgm', 'konsimento_hatirlatma', 'satin_alma')) then
    raise exception 'En az bir alıcı gerekli.';
  end if;
  insert into public.rapor_alicilari (company_id, rapor, alicilar, cc, canli, guncelleyen, guncelleme)
  values (v_sirket, p_rapor, v_liste, v_cc, coalesce(p_canli, false), lower(coalesce(auth.jwt() ->> 'email', '')), now())
  on conflict (company_id, rapor) do update
    set alicilar = excluded.alicilar, cc = excluded.cc, canli = excluded.canli, guncelleyen = excluded.guncelleyen, guncelleme = now();
end;
$$;

create or replace function public.rapor_alicilari_liste()
returns table(rapor text, alicilar text[], cc text[], canli boolean, kayitli boolean, guncelleyen text, guncelleme timestamp with time zone)
language plpgsql
stable security definer
set search_path to 'public'
as $$
declare
  v_sirket uuid := public.yetki_super_admin_sirketi();
begin
  return query
    select r.rapor, coalesce(a.alicilar, '{}'::text[]), coalesce(a.cc, '{}'::text[]), coalesce(a.canli, false), a.rapor is not null,
           a.guncelleyen, a.guncelleme
    from unnest(array['gunluk_ihracat', 'siparis', 'ic_siparis', 'navlun', 'navlun_haftalik', 'diib', 'vgm', 'draft_evrak', 'konsimento_hatirlatma', 'fatura_onay',
                      'fatura_dagitim', 'siparis_formu', 'siparis_formu_spek', 'siparis_formu_lojistik', 'pazar_gorev', 'siparissiz', 'musteri_durum', 'satin_alma'])
         with ordinality as r(rapor, sira)
    left join public.rapor_alicilari a on a.company_id = v_sirket and a.rapor = r.rapor
    order by r.sira;
end;
$$;

-- 2) Gonderim kaydi ---------------------------------------------------------------------------------------------------
create table if not exists public.ic_siparis_rapor_gonderimleri (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  gun date not null,
  durum text not null check (durum in ('gonderiliyor', 'gonderildi')),
  test boolean not null default false,
  elle boolean not null default false,
  alicilar text,
  ozet jsonb,
  olusturma timestamptz not null default now(),
  gonderim_zamani timestamptz
);
alter table public.ic_siparis_rapor_gonderimleri enable row level security;
create unique index if not exists ic_siparis_rapor_gonderimleri_gun_tek
  on public.ic_siparis_rapor_gonderimleri (company_id, gun) where not elle;
create index if not exists ic_siparis_rapor_gonderimleri_sirket_zaman
  on public.ic_siparis_rapor_gonderimleri (company_id, olusturma desc);
revoke all on public.ic_siparis_rapor_gonderimleri from anon, authenticated;
