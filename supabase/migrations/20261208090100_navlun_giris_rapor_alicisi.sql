-- 08.12.2026 Ayarlar > Rapor Alicilari: 'navlun_giris' (edge navlun-giris-bildirim). Kurulumda CANLI DEGIL; alici operation@unex.com.tr;
-- test maili yalniz test adresine (NAVLUN_GIRIS_TEST_ALICISI). Bu migration uygulanana kadar edge ayni varsayilanla (canli degil) calisir.
alter table public.rapor_alicilari drop constraint if exists rapor_alicilari_rapor_check;
alter table public.rapor_alicilari add constraint rapor_alicilari_rapor_check check (rapor in (
  'siparis', 'navlun', 'navlun_haftalik', 'fatura_onay', 'fatura_dagitim', 'musteri_durum', 'gunluk_ihracat', 'diib', 'vgm',
  'konsimento_hatirlatma', 'pazar_gorev', 'satin_alma', 'siparis_formu', 'siparissiz', 'siparis_formu_lojistik', 'siparis_formu_spek',
  'draft_evrak', 'ic_siparis', 'navlun_giris'));

create or replace function public.rapor_alicilari_kaydet(p_rapor text, p_alicilar text[], p_cc text[], p_canli boolean)
returns void
language plpgsql security definer set search_path = public as $$
declare
  v_sirket uuid := public.yetki_super_admin_sirketi();
  v_liste text[];
  v_cc text[];
begin
  if p_rapor not in ('siparis', 'navlun', 'navlun_haftalik', 'fatura_onay', 'fatura_dagitim', 'musteri_durum',
                     'gunluk_ihracat', 'diib', 'vgm', 'konsimento_hatirlatma', 'pazar_gorev', 'satin_alma', 'siparis_formu', 'siparissiz',
                     'siparis_formu_lojistik', 'siparis_formu_spek', 'draft_evrak', 'ic_siparis', 'navlun_giris') then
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
returns table(rapor text, alicilar text[], cc text[], canli boolean, kayitli boolean, guncelleyen text, guncelleme timestamptz)
language plpgsql stable security definer set search_path = public as $$
declare
  v_sirket uuid := public.yetki_super_admin_sirketi();
begin
  return query
    select r.rapor, coalesce(a.alicilar, '{}'::text[]), coalesce(a.cc, '{}'::text[]), coalesce(a.canli, false), a.rapor is not null,
           a.guncelleyen, a.guncelleme
    from unnest(array['gunluk_ihracat', 'siparis', 'ic_siparis', 'navlun', 'navlun_giris', 'navlun_haftalik', 'diib', 'vgm', 'draft_evrak',
                      'konsimento_hatirlatma', 'fatura_onay', 'fatura_dagitim', 'siparis_formu', 'siparis_formu_spek', 'siparis_formu_lojistik',
                      'pazar_gorev', 'siparissiz', 'musteri_durum', 'satin_alma'])
         with ordinality as r(rapor, sira)
    left join public.rapor_alicilari a on a.company_id = v_sirket and a.rapor = r.rapor
    order by r.sira;
end;
$$;

-- Kurulum: alici operation@, CANLI KAPALI (kullanici onayiyla Ayarlar'dan acilir). Sirket, yukleme plani olan sirket(ler).
insert into public.rapor_alicilari (company_id, rapor, alicilar, cc, canli, guncelleyen, guncelleme)
select distinct p.company_id, 'navlun_giris', array['operation@unex.com.tr'], '{}'::text[], false, 'kurulum', now()
from public.sevkiyat_plani p where p.company_id is not null
on conflict (company_id, rapor) do nothing;
