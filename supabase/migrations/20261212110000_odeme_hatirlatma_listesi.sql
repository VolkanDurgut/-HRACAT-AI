-- 12.12.2026 (kullanici: "ETD/ETA raporu yuklendiginde hatirlatilacak musteriler mail olarak gonderilmeli. Ilk etapta test
-- adresine; ben onay verdikten sonra canliya alacagiz"; secim: ic liste maili). Edge: odeme-hatirlatma-listesi.
--  1) odeme_liste_bildirimleri: gonderim kaydi (yukleme basina tek mail; 24 saat siniri). Yalniz service_role (RLS acik, politika yok).
--  2) Ayarlar > Rapor Alicilari: 'odeme_listesi' (kurulumda CANLI DEGIL; alici export@unex.com.tr).

create table if not exists public.odeme_liste_bildirimleri (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  yukleme_id uuid references public.odeme_excel_yuklemeleri(id) on delete set null,
  test boolean not null default true,
  alicilar text,
  satir integer not null default 0,
  tetikleyen text,
  olusturma timestamptz not null default now()
);
create unique index if not exists odeme_liste_bildirimleri_yukleme_uq on public.odeme_liste_bildirimleri (yukleme_id) where yukleme_id is not null;
create index if not exists odeme_liste_bildirimleri_sirket_idx on public.odeme_liste_bildirimleri (company_id, olusturma desc);
alter table public.odeme_liste_bildirimleri enable row level security;
revoke all on public.odeme_liste_bildirimleri from anon, authenticated;

alter table public.rapor_alicilari drop constraint if exists rapor_alicilari_rapor_check;
alter table public.rapor_alicilari add constraint rapor_alicilari_rapor_check check (rapor in (
  'siparis', 'navlun', 'navlun_haftalik', 'fatura_onay', 'fatura_dagitim', 'musteri_durum', 'gunluk_ihracat', 'diib', 'vgm',
  'konsimento_hatirlatma', 'pazar_gorev', 'satin_alma', 'siparis_formu', 'siparissiz', 'siparis_formu_lojistik', 'siparis_formu_spek',
  'draft_evrak', 'ic_siparis', 'navlun_giris', 'odeme_listesi'));

-- rapor_alicilari_kaydet (4 parametreli) ve rapor_alicilari_liste: listeye 'odeme_listesi' eklenir (govdenin geri kalani aynen)
do $$
declare
  v_def text;
  v_yeni text;
begin
  v_def := pg_get_functiondef('public.rapor_alicilari_kaydet(text, text[], text[], boolean)'::regprocedure);
  v_yeni := replace(v_def, $a$'draft_evrak', 'ic_siparis', 'navlun_giris') then$a$, $a$'draft_evrak', 'ic_siparis', 'navlun_giris', 'odeme_listesi') then$a$);
  if v_yeni = v_def then raise exception 'rapor_alicilari_kaydet: beklenen liste bulunamadi'; end if;
  execute v_yeni;

  v_def := pg_get_functiondef('public.rapor_alicilari_liste()'::regprocedure);
  v_yeni := replace(v_def, $a$'navlun', 'navlun_giris', 'navlun_haftalik'$a$, $a$'navlun', 'navlun_giris', 'odeme_listesi', 'navlun_haftalik'$a$);
  if v_yeni = v_def then raise exception 'rapor_alicilari_liste: beklenen liste bulunamadi'; end if;
  execute v_yeni;
end $$;

-- Kurulum: alici export@, CANLI KAPALI (kullanici onayiyla Ayarlar'dan acilir). Sirket: ETD/ETA Excel'i yukleyen sirket(ler).
insert into public.rapor_alicilari (company_id, rapor, alicilar, cc, canli, guncelleyen, guncelleme)
select distinct y.company_id, 'odeme_listesi', array['export@unex.com.tr'], '{}'::text[], false, 'kurulum', now()
from public.odeme_excel_yuklemeleri y where y.company_id is not null
on conflict (company_id, rapor) do nothing;
