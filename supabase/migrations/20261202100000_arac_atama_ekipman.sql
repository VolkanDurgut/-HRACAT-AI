-- ============================================================================
-- ARAC ATAMA PANELI + SOFOR EKIPMAN BILDIRIMI (02.12.2026, Faz 1 - ihracat)
-- ============================================================================
-- Kullanici: "Sofor formu olmasina gerek yok. Suleyman Bey yonetim panelinden araclari is emirlerine surukleyip
-- 'tamamla' diyecek; her arac icin link olusacak, WhatsApp'tan tek tek sofore iletecek. Sofor linkte booking ve
-- ekipman bilgisini gorecek, gida uygunlugu hatirlatmasi, konteynerin on / arka ve muhur fotografini yukleyecek.
-- Tek dorseye iki ekipman alan araclar '2x'. Depo panelde elle degistirilebilmeli. Konteyner numarasi yanlis
-- yazilirsa bize masraf cikar: kesin dogru okuyamiyorsak manuel kalir."
--
-- Kurallar (tek yer burasi):
--  - Is emri = Yukleme Plani'ndaki booking (yukleme_plani_veri, kaynak excel / sistem). Yeni is emri tablosu YOK.
--  - arac_atamalari: gun + booking + arac (1x / 2x). Taslak -> "Tamamla" -> gonderildi (32 hex token, o gunun sonuna
--    kadar gecerli). Sofor ayni gun ayni linkle yeni sefer acabilir.
--  - ekipman_bildirimleri: sofor fotograflari (3 adet, sira onemsiz) -> okuma (edge 'ekipman', yapay zeka) ->
--    ONAY BEKLIYOR. Konteyner listesine (konteynerler) YALNIZ ofis onayi ile yazilir: ISO 6346 kontrol hanesi tutmali
--    (tutmuyorsa onaylayan ayrica "kapida boyle yaziyor" isaretler), ayni konteyner / muhur iki kez onaylanamaz.
--    Onaylayan 'ihracatlar' yetkili kullanici. Dosya (rezervasyon) yoksa onayli bildirim bekler, dosya acilinca aktarilir.
--  - Booking kalani = plan adedi - dosyadaki konteyner - aktarilmamis (bekleyen / onayli) bildirim. Asilamaz.
--  - Token RPC'leri yalniz service_role (edge). Istemci tablolara yazamaz; her sey fonksiyonlardan.
--  - Hicbir mevcut kayit degismez. Not: Bu dosya gercek musteri verisi icermez.
-- ============================================================================

-- 1) ISO 6346 kontrol hanesi (lib/konteyner-no.ts ile ayni kural) -----------------------------------------
create or replace function public.iso6346_gecerli(p text)
returns boolean
language plpgsql
immutable
set search_path to 'public'
as $$
declare
  s text := upper(regexp_replace(coalesce(p, ''), '[\s-]', '', 'g'));
  toplam bigint := 0;
  d int;
  c text;
  i int;
  k int;
begin
  if s !~ '^[A-Z]{4}[0-9]{7}$' then return false; end if;
  for i in 1..10 loop
    c := substr(s, i, 1);
    if c ~ '[0-9]' then
      d := c::int;
    else
      d := 10;
      for k in 65..(ascii(c) - 1) loop
        d := d + 1;
        if d % 11 = 0 then d := d + 1; end if;
      end loop;
    end if;
    toplam := toplam + d * (2 ^ (i - 1))::bigint;
  end loop;
  return (toplam % 11) % 10 = substr(s, 11, 1)::int;
end;
$$;

-- 2) Tablolar ---------------------------------------------------------------------------------------------
create table if not exists public.arac_atamalari (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id),
  tur text not null default 'ihracat' check (tur in ('ihracat', 'ic_piyasa')),
  tarih date not null,
  booking_anahtar text not null check (char_length(booking_anahtar) between 6 and 40),
  booking_no text not null check (char_length(booking_no) between 1 and 60),
  arac_no int not null check (arac_no between 1 and 500),
  kapasite int not null default 1 check (kapasite in (1, 2)),
  depo text check (depo is null or char_length(depo) <= 120),
  durum text not null default 'taslak' check (durum in ('taslak', 'gonderildi', 'iptal')),
  token text unique check (token is null or token ~ '^[0-9a-f]{32}$'),
  token_son timestamptz,
  olusturan text,
  created_at timestamptz not null default now(),
  gonderim_zamani timestamptz,
  unique (company_id, tarih, arac_no)
);
create index if not exists arac_atamalari_booking on public.arac_atamalari (company_id, booking_anahtar);

create table if not exists public.arac_atama_depolari (
  company_id uuid not null references public.companies(id),
  booking_anahtar text not null,
  depo text not null check (char_length(depo) between 1 and 120),
  guncelleyen text,
  guncelleme timestamptz not null default now(),
  primary key (company_id, booking_anahtar)
);

create table if not exists public.ekipman_bildirimleri (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id),
  atama_id uuid not null references public.arac_atamalari(id) on delete restrict,
  booking_anahtar text not null,
  booking_no text not null,
  sefer int not null default 1 check (sefer between 1 and 50),
  sira int not null default 1 check (sira in (1, 2)),
  fotolar text[] not null default '{}' check (cardinality(fotolar) <= 3),
  durum text not null default 'yukleniyor' check (durum in ('yukleniyor', 'onay_bekliyor', 'onaylandi', 'reddedildi')),
  okuma_durumu text not null default 'bekliyor' check (okuma_durumu in ('bekliyor', 'okundu', 'okunamadi')),
  okunan_konteyner text,
  okunan_muhur text,
  okuma jsonb,
  konteyner_no text check (konteyner_no is null or konteyner_no ~ '^[A-Z]{4}[0-9]{7}$'),
  muhur_no text check (muhur_no is null or char_length(muhur_no) between 3 and 30),
  kontrol_hanesi_elle boolean not null default false,
  red_nedeni text,
  onaylayan text,
  onay_zamani timestamptz,
  konteyner_id uuid references public.konteynerler(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (atama_id, sefer, sira)
);
create index if not exists ekipman_bildirimleri_booking on public.ekipman_bildirimleri (company_id, booking_anahtar);
create index if not exists ekipman_bildirimleri_durum on public.ekipman_bildirimleri (company_id, durum);

alter table public.arac_atamalari enable row level security;
alter table public.arac_atama_depolari enable row level security;
alter table public.ekipman_bildirimleri enable row level security;
revoke insert, update, delete on public.arac_atamalari, public.arac_atama_depolari, public.ekipman_bildirimleri from anon, authenticated;
drop policy if exists arac_atamalari_oku on public.arac_atamalari;
create policy arac_atamalari_oku on public.arac_atamalari for select to authenticated
  using (company_id = auth_company_id() and (ic_sayfa_yetkisi('kantar') or ic_sayfa_yetkisi('ihracatlar')));
drop policy if exists arac_atama_depolari_oku on public.arac_atama_depolari;
create policy arac_atama_depolari_oku on public.arac_atama_depolari for select to authenticated
  using (company_id = auth_company_id() and (ic_sayfa_yetkisi('kantar') or ic_sayfa_yetkisi('ihracatlar')));
drop policy if exists ekipman_bildirimleri_oku on public.ekipman_bildirimleri;
create policy ekipman_bildirimleri_oku on public.ekipman_bildirimleri for select to authenticated
  using (company_id = auth_company_id() and (ic_sayfa_yetkisi('kantar') or ic_sayfa_yetkisi('ihracatlar')));

drop trigger if exists denetim_arac_atamalari on public.arac_atamalari;
create trigger denetim_arac_atamalari after insert or update or delete on public.arac_atamalari
  for each row execute function public.denetim_tetikleyici();
drop trigger if exists denetim_ekipman_bildirimleri on public.ekipman_bildirimleri;
create trigger denetim_ekipman_bildirimleri after insert or update or delete on public.ekipman_bildirimleri
  for each row execute function public.denetim_tetikleyici();

-- 3) Fotograf deposu (ozel). Yukleme edge'in imzali yukleme linkiyle; okuma yetkili kullanicida ------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('ekipman-fotolari', 'ekipman-fotolari', false, 8388608, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;
drop policy if exists ekipman_foto_select on storage.objects;
create policy ekipman_foto_select on storage.objects for select to authenticated
  using (bucket_id = 'ekipman-fotolari' and split_part(name, '/', 1) = (public.auth_company_id())::text
         and (public.ic_sayfa_yetkisi('kantar') or public.ic_sayfa_yetkisi('ihracatlar')));

-- 4) Ic hesaplar ------------------------------------------------------------------------------------------
-- Booking'in dosyalardaki konteyner sayisi (rezervasyon booking'i uzerinden)
create or replace function public.arac_atama_mevcut_konteyner(p_sirket uuid, p_ba text)
returns int
language sql
stable
security definer
set search_path to 'public'
as $$
  select count(distinct k.id)::int
  from public.rezervasyonlar r
  join public.konteynerler k on k.dosya_id = r.dosya_id and (k.rezervasyon_id is null or k.rezervasyon_id = r.id)
  where r.company_id = p_sirket and public.booking_anahtar(r.booking_no) = p_ba;
$$;

-- Booking'in plan adedi (excel satiri once, yoksa sistem rezervasyonu)
create or replace function public.arac_atama_plan_adedi(p_sirket uuid, p_ba text)
returns int
language sql
stable
security definer
set search_path to 'public'
as $$
  select coalesce((
    select v.konteyner from public.yukleme_plani_veri(p_sirket) v
    where v.kaynak in ('excel', 'sistem') and public.booking_anahtar(v.booking_no) = p_ba
    order by (v.kaynak = 'excel') desc, v.sira nulls last limit 1), 0);
$$;

-- Kalan = plan - dosyadaki konteyner - aktarilmamis bildirim (yukleniyor / onay bekliyor / onayli)
create or replace function public.arac_atama_kalan(p_sirket uuid, p_ba text)
returns int
language sql
stable
security definer
set search_path to 'public'
as $$
  select public.arac_atama_plan_adedi(p_sirket, p_ba)
       - public.arac_atama_mevcut_konteyner(p_sirket, p_ba)
       - (select count(*)::int from public.ekipman_bildirimleri b
          where b.company_id = p_sirket and b.booking_anahtar = p_ba
            and b.durum in ('yukleniyor', 'onay_bekliyor', 'onaylandi') and b.konteyner_id is null);
$$;

revoke all on function public.arac_atama_mevcut_konteyner(uuid, text) from public, anon, authenticated;
revoke all on function public.arac_atama_plan_adedi(uuid, text) from public, anon, authenticated;
revoke all on function public.arac_atama_kalan(uuid, text) from public, anon, authenticated;

-- 5) Panel verisi -----------------------------------------------------------------------------------------
-- Is emirleri: bos ekipman (yoksa ardiyesiz / ETD) tarihi p_tarih - 3 .. p_tarih + 21 arasi, gemisi kalkmamis booking'ler.
-- Urun: Siparis Listesi'ne BAGLI plan satirinin proforma urunu ('proforma'), yoksa rezervasyonlu dosyanin urun tanimi
-- ('dosya'), yoksa plandaki cinsi ('plan'). Fiyat yok.
create or replace function public.arac_atama_veri(p_tarih date)
returns jsonb
language plpgsql
stable
security definer
set search_path to 'public'
as $$
declare
  v_sirket uuid := auth_company_id();
  v_sonuc jsonb;
begin
  if auth.uid() is null or v_sirket is null or not (ic_sayfa_yetkisi('kantar') or ic_sayfa_yetkisi('ihracatlar')) then
    raise exception 'Yetkiniz yok.';
  end if;
  if p_tarih is null then raise exception 'Tarih gerekli.'; end if;

  with plan as (
    select distinct on (public.booking_anahtar(v.booking_no)) public.booking_anahtar(v.booking_no) ba, v.*
    from public.yukleme_plani_veri(v_sirket) v
    where v.kaynak in ('excel', 'sistem')
      and char_length(coalesce(public.booking_anahtar(v.booking_no), '')) >= 6
      and coalesce(v.bos_ekipman_tarihi, v.ardiyesiz_giris, v.etd) between p_tarih - 3 and p_tarih + 21
      and (v.etd is null or v.etd >= p_tarih)
    order by public.booking_anahtar(v.booking_no), (v.kaynak = 'excel') desc, v.sira nulls last
  ), zengin as (
    select p.*,
      (select s.urun from public.sevkiyat_plani sp join public.siparis_defteri s on s.id = sp.siparis_id
        where sp.company_id = v_sirket and public.booking_anahtar(sp.booking_no) = p.ba and nullif(btrim(s.urun), '') is not null
        limit 1) as urun_proforma,
      (select s.proforma_no from public.sevkiyat_plani sp join public.siparis_defteri s on s.id = sp.siparis_id
        where sp.company_id = v_sirket and public.booking_anahtar(sp.booking_no) = p.ba limit 1) as proforma_bagli,
      (select d.urun_tanimi from public.rezervasyonlar r join public.ihracat_dosyalari d on d.id = r.dosya_id
        where r.company_id = v_sirket and public.booking_anahtar(r.booking_no) = p.ba and nullif(btrim(d.urun_tanimi), '') is not null
        order by d.olusturma_tarihi desc limit 1) as urun_dosya,
      (select dp.depo from public.arac_atama_depolari dp where dp.company_id = v_sirket and dp.booking_anahtar = p.ba) as depo_elle,
      public.arac_atama_mevcut_konteyner(v_sirket, p.ba) as mevcut,
      public.arac_atama_kalan(v_sirket, p.ba) as kalan
    from plan p
  )
  select jsonb_build_object(
    'tarih', p_tarih,
    'onay_yetkisi', ic_sayfa_yetkisi('ihracatlar'),
    'is_emirleri', coalesce((select jsonb_agg(jsonb_build_object(
        'anahtar', z.ba, 'booking_no', z.booking_no, 'musteri', z.musteri, 'varis', z.varis_limani, 'adet', z.konteyner,
        'urun', coalesce(z.urun_proforma, z.urun_dosya, z.cinsi),
        'urun_kaynak', case when z.urun_proforma is not null then 'proforma' when z.urun_dosya is not null then 'dosya' else 'plan' end,
        'proforma_no', coalesce(z.proforma_bagli, z.proforma_no),
        'depo_plan', coalesce(nullif(btrim(z.ekipman_alim_yeri), ''), nullif(btrim(z.ekipman), '')), 'depo_elle', z.depo_elle,
        'bos_ekipman', z.bos_ekipman_tarihi, 'ardiyesiz', z.ardiyesiz_giris, 'etd', z.etd, 'gemi', z.gemi, 'acente', z.acente,
        'liman', z.liman, 'mevcut', z.mevcut, 'kalan', z.kalan)
      order by coalesce(z.bos_ekipman_tarihi, z.ardiyesiz_giris, z.etd), z.booking_no) from zengin z), '[]'::jsonb),
    'atamalar', coalesce((select jsonb_agg(jsonb_build_object(
        'id', a.id, 'tarih', a.tarih, 'anahtar', a.booking_anahtar, 'booking_no', a.booking_no, 'arac_no', a.arac_no,
        'kapasite', a.kapasite, 'depo', a.depo, 'durum', a.durum, 'token', a.token, 'token_son', a.token_son,
        'bildirim', (select count(*) from public.ekipman_bildirimleri b where b.atama_id = a.id and b.durum <> 'reddedildi'),
        'tamam', (select count(*) from public.ekipman_bildirimleri b where b.atama_id = a.id and b.durum in ('onay_bekliyor', 'onaylandi')))
      order by a.arac_no) from public.arac_atamalari a
      where a.company_id = v_sirket and a.tarih = p_tarih and a.durum <> 'iptal'), '[]'::jsonb),
    'bildirimler', coalesce((select jsonb_agg(jsonb_build_object(
        'id', b.id, 'booking_no', b.booking_no, 'anahtar', b.booking_anahtar, 'arac_no', a.arac_no, 'tarih', a.tarih,
        'sefer', b.sefer, 'sira', b.sira, 'fotolar', to_jsonb(b.fotolar), 'durum', b.durum, 'okuma_durumu', b.okuma_durumu,
        'okunan_konteyner', b.okunan_konteyner, 'okunan_muhur', b.okunan_muhur, 'okuma', b.okuma,
        'konteyner_no', b.konteyner_no, 'muhur_no', b.muhur_no, 'kontrol_hanesi_elle', b.kontrol_hanesi_elle,
        'onaylayan', b.onaylayan, 'onay_zamani', b.onay_zamani, 'aktarildi', b.konteyner_id is not null,
        'red_nedeni', b.red_nedeni, 'created_at', b.created_at)
      order by b.created_at desc) from public.ekipman_bildirimleri b join public.arac_atamalari a on a.id = b.atama_id
      where b.company_id = v_sirket and b.durum <> 'yukleniyor'
        and (b.durum = 'onay_bekliyor' or (b.durum = 'onaylandi' and b.konteyner_id is null) or b.created_at >= now() - interval '3 days')), '[]'::jsonb)
  ) into v_sonuc;
  return v_sonuc;
end;
$$;

-- 6) Atama islemleri (kantar veya ihracatlar yetkisi) -------------------------------------------------------
create or replace function public.arac_atama_ekle(p_tarih date, p_booking text, p_kapasite int)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_sirket uuid := auth_company_id();
  v_ba text := public.booking_anahtar(p_booking);
  v_no int;
  v_acik int;
  v_id uuid;
begin
  if auth.uid() is null or v_sirket is null or not (ic_sayfa_yetkisi('kantar') or ic_sayfa_yetkisi('ihracatlar')) then
    raise exception 'Yetkiniz yok.';
  end if;
  if p_tarih is null or p_tarih < (now() at time zone 'Europe/Istanbul')::date then raise exception 'Geçmiş güne atama yapılamaz.'; end if;
  if p_kapasite not in (1, 2) then raise exception 'Araç 1 ya da 2 ekipman alabilir.'; end if;
  if char_length(coalesce(v_ba, '')) < 6 then raise exception 'Booking numarası gerekli.'; end if;
  if public.arac_atama_plan_adedi(v_sirket, v_ba) = 0 then raise exception 'Bu booking yükleme planında yok.'; end if;
  -- Acik (taslak / gonderildi, bugun ve sonrasi) araclarin henuz doldurmadigi kapasite de kalandan duser
  select coalesce(sum(greatest(a.kapasite - (select count(*) from public.ekipman_bildirimleri b where b.atama_id = a.id and b.durum <> 'reddedildi'), 0)), 0)
    into v_acik from public.arac_atamalari a
   where a.company_id = v_sirket and a.booking_anahtar = v_ba and a.durum in ('taslak', 'gonderildi')
     and a.tarih >= (now() at time zone 'Europe/Istanbul')::date;
  if public.arac_atama_kalan(v_sirket, v_ba) - v_acik < p_kapasite then
    raise exception 'Bu booking için kalan ekipman yok (atanmış araçlar dahil).';
  end if;
  perform pg_advisory_xact_lock(hashtext('arac_atama:' || v_sirket::text || ':' || p_tarih::text));
  select coalesce(max(arac_no), 0) + 1 into v_no from public.arac_atamalari where company_id = v_sirket and tarih = p_tarih;
  insert into public.arac_atamalari (company_id, tarih, booking_anahtar, booking_no, arac_no, kapasite, olusturan)
  values (v_sirket, p_tarih, v_ba, btrim(p_booking), v_no, p_kapasite, lower(coalesce(auth.jwt() ->> 'email', '')))
  returning id into v_id;
  return jsonb_build_object('id', v_id, 'arac_no', v_no);
end;
$$;

create or replace function public.arac_atama_kapasite(p_id uuid, p_kapasite int)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_sirket uuid := auth_company_id();
  v_a public.arac_atamalari%rowtype;
  v_acik int;
begin
  if auth.uid() is null or v_sirket is null or not (ic_sayfa_yetkisi('kantar') or ic_sayfa_yetkisi('ihracatlar')) then
    raise exception 'Yetkiniz yok.';
  end if;
  if p_kapasite not in (1, 2) then raise exception 'Araç 1 ya da 2 ekipman alabilir.'; end if;
  select * into v_a from public.arac_atamalari where id = p_id and company_id = v_sirket for update;
  if not found then raise exception 'Atama bulunamadı.'; end if;
  if v_a.durum <> 'taslak' then raise exception 'Gönderilmiş atama değiştirilemez; iptal edip yeniden atayın.'; end if;
  if p_kapasite > v_a.kapasite then
    select coalesce(sum(greatest(a.kapasite - (select count(*) from public.ekipman_bildirimleri b where b.atama_id = a.id and b.durum <> 'reddedildi'), 0)), 0)
      into v_acik from public.arac_atamalari a
     where a.company_id = v_sirket and a.booking_anahtar = v_a.booking_anahtar and a.durum in ('taslak', 'gonderildi')
       and a.tarih >= (now() at time zone 'Europe/Istanbul')::date;
    if public.arac_atama_kalan(v_sirket, v_a.booking_anahtar) - v_acik < p_kapasite - v_a.kapasite then
      raise exception 'Bu booking için kalan ekipman yetmiyor.';
    end if;
  end if;
  update public.arac_atamalari set kapasite = p_kapasite where id = v_a.id;
  return jsonb_build_object('ok', true);
end;
$$;

-- Taslak silinir; gonderilmis ve bildirimi olmayan iptal edilir; bildirimi olan kaldirilamaz.
create or replace function public.arac_atama_kaldir(p_id uuid)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_sirket uuid := auth_company_id();
  v_a public.arac_atamalari%rowtype;
begin
  if auth.uid() is null or v_sirket is null or not (ic_sayfa_yetkisi('kantar') or ic_sayfa_yetkisi('ihracatlar')) then
    raise exception 'Yetkiniz yok.';
  end if;
  select * into v_a from public.arac_atamalari where id = p_id and company_id = v_sirket for update;
  if not found then raise exception 'Atama bulunamadı.'; end if;
  if exists (select 1 from public.ekipman_bildirimleri b where b.atama_id = v_a.id and b.durum <> 'reddedildi') then
    raise exception 'Bu araç fotoğraf göndermiş; kaldırılamaz.';
  end if;
  if v_a.durum = 'taslak' then
    delete from public.arac_atamalari where id = v_a.id and durum = 'taslak';
    return jsonb_build_object('ok', true, 'islem', 'silindi');
  end if;
  update public.arac_atamalari set durum = 'iptal', token_son = now() where id = v_a.id;
  return jsonb_build_object('ok', true, 'islem', 'iptal');
end;
$$;

create or replace function public.arac_atama_depo_kaydet(p_booking text, p_depo text)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_sirket uuid := auth_company_id();
  v_ba text := public.booking_anahtar(p_booking);
  v_depo text := nullif(left(regexp_replace(btrim(coalesce(p_depo, '')), '\s+', ' ', 'g'), 120), '');
begin
  if auth.uid() is null or v_sirket is null or not (ic_sayfa_yetkisi('kantar') or ic_sayfa_yetkisi('ihracatlar')) then
    raise exception 'Yetkiniz yok.';
  end if;
  if char_length(coalesce(v_ba, '')) < 6 then raise exception 'Booking numarası gerekli.'; end if;
  if v_depo is null then
    delete from public.arac_atama_depolari where company_id = v_sirket and booking_anahtar = v_ba;
  else
    insert into public.arac_atama_depolari (company_id, booking_anahtar, depo, guncelleyen, guncelleme)
    values (v_sirket, v_ba, v_depo, lower(coalesce(auth.jwt() ->> 'email', '')), now())
    on conflict (company_id, booking_anahtar) do update set depo = excluded.depo, guncelleyen = excluded.guncelleyen, guncelleme = now();
  end if;
  -- Henuz gonderilmemis atamalar yeni depoyla gider (gonderilmislerin linki zaten kendi deposunu gosterir)
  return jsonb_build_object('ok', true, 'depo', v_depo);
end;
$$;

-- Tamamla: gunun taslaklari kilitlenir, token + depo (elle > plan) yazilir. Link o gunun sonuna kadar gecerli.
create or replace function public.arac_atama_tamamla(p_tarih date)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_sirket uuid := auth_company_id();
  v_sayi int;
begin
  if auth.uid() is null or v_sirket is null or not (ic_sayfa_yetkisi('kantar') or ic_sayfa_yetkisi('ihracatlar')) then
    raise exception 'Yetkiniz yok.';
  end if;
  update public.arac_atamalari a set
    durum = 'gonderildi',
    token = replace(gen_random_uuid()::text, '-', ''),
    token_son = ((a.tarih + 1)::timestamp at time zone 'Europe/Istanbul'),
    gonderim_zamani = now(),
    depo = coalesce(
      (select dp.depo from public.arac_atama_depolari dp where dp.company_id = v_sirket and dp.booking_anahtar = a.booking_anahtar),
      (select coalesce(nullif(btrim(v.ekipman_alim_yeri), ''), nullif(btrim(v.ekipman), '')) from public.yukleme_plani_veri(v_sirket) v
        where v.kaynak in ('excel', 'sistem') and public.booking_anahtar(v.booking_no) = a.booking_anahtar
        order by (v.kaynak = 'excel') desc limit 1))
  where a.company_id = v_sirket and a.tarih = p_tarih and a.durum = 'taslak';
  get diagnostics v_sayi = row_count;
  return jsonb_build_object('ok', true, 'tamamlanan', v_sayi);
end;
$$;

-- 7) Sofor (token) - YALNIZ service_role (edge 'ekipman') ----------------------------------------------------
create or replace function public.ekipman_token_atama(p_token text)
returns public.arac_atamalari
language sql
stable
security definer
set search_path to 'public'
as $$
  select a.* from public.arac_atamalari a
  where p_token ~ '^[0-9a-f]{32}$' and a.token = p_token and a.durum = 'gonderildi';
$$;

create or replace function public.ekipman_token_bilgi(p_token text)
returns jsonb
language plpgsql
stable
security definer
set search_path to 'public'
as $$
declare
  v_a public.arac_atamalari;
begin
  v_a := public.ekipman_token_atama(p_token);
  if v_a.id is null then return null; end if;
  return jsonb_build_object(
    'booking_no', v_a.booking_no, 'tarih', v_a.tarih, 'kapasite', v_a.kapasite, 'depo', v_a.depo, 'arac_no', v_a.arac_no,
    'gecerli', now() < coalesce(v_a.token_son, now()),
    'kalan', public.arac_atama_kalan(v_a.company_id, v_a.booking_anahtar),
    'bildirimler', coalesce((select jsonb_agg(jsonb_build_object('id', b.id, 'sefer', b.sefer, 'sira', b.sira, 'durum', b.durum,
        'foto', cardinality(b.fotolar)) order by b.sefer, b.sira)
      from public.ekipman_bildirimleri b where b.atama_id = v_a.id and b.durum <> 'reddedildi'), '[]'::jsonb));
end;
$$;

-- Yeni sefer: kapasite kadar (kalan yetmezse kalan kadar) bildirim acar; yarim kalmis sefer varsa onu dondurur.
create or replace function public.ekipman_token_baslat(p_token text)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_a public.arac_atamalari;
  v_sefer int;
  v_adet int;
  v_kalan int;
  i int;
begin
  v_a := public.ekipman_token_atama(p_token);
  if v_a.id is null then raise exception 'Bağlantı geçersiz.'; end if;
  if now() >= coalesce(v_a.token_son, now()) then raise exception 'Bağlantının süresi doldu. Lütfen ofisi arayın.'; end if;
  perform 1 from public.arac_atamalari where id = v_a.id for update;
  if exists (select 1 from public.ekipman_bildirimleri b where b.atama_id = v_a.id and b.durum = 'yukleniyor') then
    return jsonb_build_object('ids', (select jsonb_agg(b.id order by b.sira) from public.ekipman_bildirimleri b
                                      where b.atama_id = v_a.id and b.durum = 'yukleniyor'));
  end if;
  perform pg_advisory_xact_lock(hashtext('ekipman:' || v_a.company_id::text || ':' || v_a.booking_anahtar));
  v_kalan := public.arac_atama_kalan(v_a.company_id, v_a.booking_anahtar);
  v_adet := least(v_a.kapasite, v_kalan);
  if v_adet <= 0 then raise exception 'Bu booking için alınacak ekipman kalmadı. Lütfen ofisi arayın.'; end if;
  select coalesce(max(sefer), 0) + 1 into v_sefer from public.ekipman_bildirimleri where atama_id = v_a.id;
  for i in 1..v_adet loop
    insert into public.ekipman_bildirimleri (company_id, atama_id, booking_anahtar, booking_no, sefer, sira)
    values (v_a.company_id, v_a.id, v_a.booking_anahtar, v_a.booking_no, v_sefer, i);
  end loop;
  return jsonb_build_object('ids', (select jsonb_agg(b.id order by b.sira) from public.ekipman_bildirimleri b
                                    where b.atama_id = v_a.id and b.sefer = v_sefer));
end;
$$;

-- Fotograf yolu: <sirket>/<atama>/<bildirim>/<ad>.jpg (edge imzali yukleme linkini AYNI yola verir)
create or replace function public.ekipman_token_foto(p_token text, p_bildirim uuid, p_yol text)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_a public.arac_atamalari;
  v_b public.ekipman_bildirimleri%rowtype;
begin
  v_a := public.ekipman_token_atama(p_token);
  if v_a.id is null then raise exception 'Bağlantı geçersiz.'; end if;
  select * into v_b from public.ekipman_bildirimleri where id = p_bildirim and atama_id = v_a.id for update;
  if not found or v_b.durum <> 'yukleniyor' then raise exception 'Bu konteyner için fotoğraf alınmıyor.'; end if;
  if p_yol !~ ('^' || v_a.company_id::text || '/' || v_a.id::text || '/' || v_b.id::text || '/[0-9a-z_-]{1,40}\.jpg$') then
    raise exception 'Geçersiz dosya yolu.';
  end if;
  if p_yol = any(v_b.fotolar) then return jsonb_build_object('foto', cardinality(v_b.fotolar)); end if;
  if cardinality(v_b.fotolar) >= 3 then raise exception 'Bu konteynerin üç fotoğrafı tamam.'; end if;
  update public.ekipman_bildirimleri set fotolar = fotolar || p_yol, updated_at = now() where id = v_b.id;
  return jsonb_build_object('foto', cardinality(v_b.fotolar) + 1);
end;
$$;

create or replace function public.ekipman_token_bitir(p_token text, p_bildirim uuid)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_a public.arac_atamalari;
  v_b public.ekipman_bildirimleri%rowtype;
begin
  v_a := public.ekipman_token_atama(p_token);
  if v_a.id is null then raise exception 'Bağlantı geçersiz.'; end if;
  select * into v_b from public.ekipman_bildirimleri where id = p_bildirim and atama_id = v_a.id for update;
  if not found then raise exception 'Kayıt bulunamadı.'; end if;
  if v_b.durum <> 'yukleniyor' then return jsonb_build_object('ok', true, 'zaten', true); end if;
  if cardinality(v_b.fotolar) < 3 then raise exception 'Üç fotoğraf gerekli (ön, arka ve mühür).'; end if;
  update public.ekipman_bildirimleri set durum = 'onay_bekliyor', updated_at = now() where id = v_b.id;
  return jsonb_build_object('ok', true);
end;
$$;

-- Okuma sonucu (edge). Yalniz okunan_* ve okuma yazilir; onayli alanlara dokunmaz.
create or replace function public.ekipman_okuma_yaz(p_bildirim uuid, p_konteyner text, p_muhur text, p_okuma jsonb)
returns void
language plpgsql
security definer
set search_path to 'public'
as $$
begin
  update public.ekipman_bildirimleri set
    okunan_konteyner = nullif(left(upper(regexp_replace(coalesce(p_konteyner, ''), '[\s-]', '', 'g')), 11), ''),
    okunan_muhur = nullif(left(upper(regexp_replace(coalesce(p_muhur, ''), '\s', '', 'g')), 30), ''),
    okuma = p_okuma,
    okuma_durumu = case when nullif(btrim(coalesce(p_konteyner, '')), '') is null then 'okunamadi' else 'okundu' end,
    updated_at = now()
  where id = p_bildirim and durum in ('yukleniyor', 'onay_bekliyor');
end;
$$;

revoke all on function public.ekipman_token_atama(text) from public, anon, authenticated;
revoke all on function public.ekipman_token_bilgi(text) from public, anon, authenticated;
revoke all on function public.ekipman_token_baslat(text) from public, anon, authenticated;
revoke all on function public.ekipman_token_foto(text, uuid, text) from public, anon, authenticated;
revoke all on function public.ekipman_token_bitir(text, uuid) from public, anon, authenticated;
revoke all on function public.ekipman_okuma_yaz(uuid, text, text, jsonb) from public, anon, authenticated;
grant execute on function public.ekipman_token_atama(text) to service_role;
grant execute on function public.ekipman_token_bilgi(text) to service_role;
grant execute on function public.ekipman_token_baslat(text) to service_role;
grant execute on function public.ekipman_token_foto(text, uuid, text) to service_role;
grant execute on function public.ekipman_token_bitir(text, uuid) to service_role;
grant execute on function public.ekipman_okuma_yaz(uuid, text, text, jsonb) to service_role;

-- 8) Dosyaya aktarim: booking'in TEK rezervasyonu varsa konteynerler'e yazar (ayni dosyada ayni no varsa yazmaz) -------
create or replace function public.ekipman_bildirim_aktar_ic(p_id uuid)
returns text
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_b public.ekipman_bildirimleri%rowtype;
  v_r public.rezervasyonlar%rowtype;
  v_sayi int;
  v_kid uuid;
begin
  select * into v_b from public.ekipman_bildirimleri where id = p_id for update;
  if not found or v_b.durum <> 'onaylandi' then return 'onayli_degil'; end if;
  if v_b.konteyner_id is not null then return 'zaten'; end if;
  select count(*) into v_sayi from public.rezervasyonlar r
   where r.company_id = v_b.company_id and public.booking_anahtar(r.booking_no) = v_b.booking_anahtar and r.dosya_id is not null;
  if v_sayi = 0 then return 'dosya_yok'; end if;
  if v_sayi > 1 then return 'birden_fazla_dosya'; end if;
  select * into v_r from public.rezervasyonlar r
   where r.company_id = v_b.company_id and public.booking_anahtar(r.booking_no) = v_b.booking_anahtar and r.dosya_id is not null;
  select k.id into v_kid from public.konteynerler k where k.dosya_id = v_r.dosya_id and k.konteyner_no = v_b.konteyner_no;
  if v_kid is null then
    insert into public.konteynerler (dosya_id, rezervasyon_id, konteyner_no, muhur_no, tip, company_id)
    values (v_r.dosya_id, v_r.id, v_b.konteyner_no, v_b.muhur_no, '20DC', v_b.company_id)
    returning id into v_kid;
  end if;
  update public.ekipman_bildirimleri set konteyner_id = v_kid, updated_at = now() where id = v_b.id;
  return 'aktarildi';
end;
$$;
revoke all on function public.ekipman_bildirim_aktar_ic(uuid) from public, anon, authenticated;

-- 9) Ofis onayi ('ihracatlar' yetkisi) ----------------------------------------------------------------------
create or replace function public.ekipman_bildirim_onayla(p_id uuid, p_konteyner text, p_muhur text, p_kontrol_hanesi_elle boolean default false)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_sirket uuid := auth_company_id();
  v_b public.ekipman_bildirimleri%rowtype;
  v_k text := upper(regexp_replace(coalesce(p_konteyner, ''), '[\s-]', '', 'g'));
  v_m text := upper(regexp_replace(coalesce(p_muhur, ''), '\s', '', 'g'));
  v_aktar text;
begin
  if auth.uid() is null or v_sirket is null or not ic_sayfa_yetkisi('ihracatlar') then
    raise exception 'Onay yetkiniz yok.';
  end if;
  select * into v_b from public.ekipman_bildirimleri where id = p_id and company_id = v_sirket for update;
  if not found then raise exception 'Kayıt bulunamadı.'; end if;
  if v_b.durum <> 'onay_bekliyor' then raise exception 'Bu kayıt onay beklemiyor.'; end if;
  if v_k !~ '^[A-Z]{4}[0-9]{7}$' then raise exception 'Konteyner no 4 harf + 7 rakam olmalı.'; end if;
  if not public.iso6346_gecerli(v_k) and not coalesce(p_kontrol_hanesi_elle, false) then
    raise exception 'Kontrol hanesi tutmuyor. Fotoğrafa tekrar bakın; kapıda gerçekten böyle yazıyorsa "kapıda böyle" işaretleyip onaylayın.';
  end if;
  if char_length(v_m) < 3 or char_length(v_m) > 30 then raise exception 'Mühür no gerekli.'; end if;
  if exists (select 1 from public.ekipman_bildirimleri b where b.company_id = v_sirket and b.id <> v_b.id and b.durum = 'onaylandi'
             and b.konteyner_no = v_k and b.onay_zamani > now() - interval '45 days') then
    raise exception 'Bu konteyner son 45 günde başka bir bildirimde onaylanmış.';
  end if;
  if exists (select 1 from public.ekipman_bildirimleri b where b.company_id = v_sirket and b.id <> v_b.id and b.durum = 'onaylandi'
             and b.muhur_no = v_m and b.onay_zamani > now() - interval '90 days')
     or exists (select 1 from public.konteynerler k where k.company_id = v_sirket and upper(k.muhur_no) = v_m
                and k.olusturma_tarihi > now() - interval '90 days') then
    raise exception 'Bu mühür numarası başka bir konteynerde kayıtlı.';
  end if;
  update public.ekipman_bildirimleri set
    konteyner_no = v_k, muhur_no = v_m, kontrol_hanesi_elle = (not public.iso6346_gecerli(v_k)),
    durum = 'onaylandi', onaylayan = lower(coalesce(auth.jwt() ->> 'email', '')), onay_zamani = now(), red_nedeni = null, updated_at = now()
  where id = v_b.id;
  v_aktar := public.ekipman_bildirim_aktar_ic(v_b.id);
  return jsonb_build_object('ok', true, 'aktarim', v_aktar);
end;
$$;

create or replace function public.ekipman_bildirim_reddet(p_id uuid, p_neden text)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_sirket uuid := auth_company_id();
begin
  if auth.uid() is null or v_sirket is null or not ic_sayfa_yetkisi('ihracatlar') then
    raise exception 'Onay yetkiniz yok.';
  end if;
  if nullif(btrim(coalesce(p_neden, '')), '') is null then raise exception 'Red nedeni gerekli.'; end if;
  update public.ekipman_bildirimleri set durum = 'reddedildi', red_nedeni = left(btrim(p_neden), 300),
    onaylayan = lower(coalesce(auth.jwt() ->> 'email', '')), onay_zamani = now(), updated_at = now()
  where id = p_id and company_id = v_sirket and durum in ('onay_bekliyor', 'yukleniyor');
  if not found then raise exception 'Kayıt reddedilemez (bulunamadı ya da onaylanmış).'; end if;
  return jsonb_build_object('ok', true);
end;
$$;

-- Onayli ama dosyasi o an olmayan bildirimler: dosya acildiktan sonra panelden "Dosyaya aktar"
create or replace function public.ekipman_bildirim_aktar(p_id uuid)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_sirket uuid := auth_company_id();
begin
  if auth.uid() is null or v_sirket is null or not ic_sayfa_yetkisi('ihracatlar') then
    raise exception 'Yetkiniz yok.';
  end if;
  if not exists (select 1 from public.ekipman_bildirimleri where id = p_id and company_id = v_sirket) then
    raise exception 'Kayıt bulunamadı.';
  end if;
  return jsonb_build_object('aktarim', public.ekipman_bildirim_aktar_ic(p_id));
end;
$$;

revoke all on function public.arac_atama_veri(date) from public, anon;
revoke all on function public.arac_atama_ekle(date, text, int) from public, anon;
revoke all on function public.arac_atama_kapasite(uuid, int) from public, anon;
revoke all on function public.arac_atama_kaldir(uuid) from public, anon;
revoke all on function public.arac_atama_depo_kaydet(text, text) from public, anon;
revoke all on function public.arac_atama_tamamla(date) from public, anon;
revoke all on function public.ekipman_bildirim_onayla(uuid, text, text, boolean) from public, anon;
revoke all on function public.ekipman_bildirim_reddet(uuid, text) from public, anon;
revoke all on function public.ekipman_bildirim_aktar(uuid) from public, anon;
grant execute on function public.arac_atama_veri(date) to authenticated;
grant execute on function public.arac_atama_ekle(date, text, int) to authenticated;
grant execute on function public.arac_atama_kapasite(uuid, int) to authenticated;
grant execute on function public.arac_atama_kaldir(uuid) to authenticated;
grant execute on function public.arac_atama_depo_kaydet(text, text) to authenticated;
grant execute on function public.arac_atama_tamamla(date) to authenticated;
grant execute on function public.ekipman_bildirim_onayla(uuid, text, text, boolean) to authenticated;
grant execute on function public.ekipman_bildirim_reddet(uuid, text) to authenticated;
grant execute on function public.ekipman_bildirim_aktar(uuid) to authenticated;
grant execute on function public.iso6346_gecerli(text) to authenticated, service_role;
