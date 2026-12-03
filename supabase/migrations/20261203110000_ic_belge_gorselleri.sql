-- ============================================================================
-- 03.12.2026 (kullanici): "Ic piyasa siparis formunda bizim taraf otomatik olarak imzali olarak eklenmeli. Ekteki ornek
-- belgeden imzayi al." -> SATICI kutusuna Unex kase + imza gorseli.
-- GUVENLIK: depo HERKESE ACIK (GitHub public) -> imzali kase REPOYA / KODA KONMAZ. Gorsel bu tabloda durur; yalniz
-- ic_piyasa yetkili kullanici kendi sirketininkini OKUR; uygulamadan yazma / silme YOK (kayit yalniz yonetici SQL'i ile).
-- Gorselin kendisi bu dosyada YOK; canliya ayrica (veri olarak) islendi.
-- ============================================================================
create table if not exists public.ic_belge_gorselleri (
  company_id uuid not null references public.companies(id) on delete cascade,
  ad text not null check (ad in ('satici_kase_imza')),
  mime text not null check (mime in ('image/png', 'image/jpeg')),
  -- base64 (data: oneki YOK); en cok ~300 KB gorsel
  veri text not null check (length(veri) between 100 and 400000 and veri ~ '^[A-Za-z0-9+/]+={0,2}$'),
  genislik integer not null check (genislik between 1 and 5000),
  yukseklik integer not null check (yukseklik between 1 and 5000),
  guncelleme timestamptz not null default now(),
  primary key (company_id, ad)
);
alter table public.ic_belge_gorselleri enable row level security;
revoke all on table public.ic_belge_gorselleri from anon, authenticated;
grant select on table public.ic_belge_gorselleri to authenticated;
drop policy if exists ic_belge_gorselleri_select on public.ic_belge_gorselleri;
create policy ic_belge_gorselleri_select on public.ic_belge_gorselleri
  for select using (company_id = auth_company_id() and ic_sayfa_yetkisi('ic_piyasa'));
