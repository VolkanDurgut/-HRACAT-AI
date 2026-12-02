-- ============================================================================
-- Arac Atama v2 (02.12.2026)
--  1) Zaman asimi duzeltmesi: arac_atama_veri her booking icin
--     yukleme_plani_veri'yi (~1 sn, siparis listesi dahil) tekrar cagiriyordu
--     (plan_adedi / kalan / tamamla). Yerine yalniz sevkiyat_plani +
--     rezervasyonlar'i okuyan hafif arac_atama_plan(); kalan satir icinde hesaplanir.
--  2) Arac filosu: sirketin kendi araclari (cekici plaka, dorse plaka, sofor ad
--     soyad / telefonu, 2 ekipman alabilir mi). Kayitli ve aktif arac atanabilir;
--     yeni arac plaka + sofor ad soyad ile kaydedilir. Plakalar veride tutulur,
--     repoda yer almaz. (Eski bos 'plakalar' tablosuna dokunulmaz.)
--  3) Atama artik plakaya baglidir; ihracat (booking) ya da ic piyasa:
--     alis siparisi, satis is emri, aktif gemi tahliyesi. Ic piyasa atamasinda
--     sofor linki yoktur; dogrulama kantar tartimindan (ayni gun ayni plaka) gelir.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1) Hafif plan okuyucu (yukleme_plani_veri'nin 'excel' + 'sistem' kismi,
--    siparis listesi olmadan). Kurallar ayni: Excel satiri once, rezervasyon
--    yalniz planda yoksa.
-- ---------------------------------------------------------------------------
create or replace function public.arac_atama_plan(p_sirket uuid)
returns table (
  ba text, booking_no text, kaynak text, sira int, musteri text, cinsi text, konteyner int,
  varis_limani text, acente text, liman text, ekipman text, ekipman_alim_yeri text,
  bos_ekipman_tarihi date, ardiyesiz_giris date, etd date, gemi text, proforma_no text
)
language sql
stable
security definer
set search_path to 'public'
as $$
  with rez as (
    select r.*, d.alici_firma, d.urun_tanimi, d.varis_limani, d.proforma_no
    from public.rezervasyonlar r left join public.ihracat_dosyalari d on d.id = r.dosya_id
    where r.company_id = p_sirket
  ), satirlar as (
    select coalesce(r.booking_no, p.booking_no) booking_no, 'excel'::text kaynak, p.sira::int sira,
      p.musteri::text musteri, p.cinsi::text cinsi, coalesce(r.konteyner_adedi, p.konteyner)::int konteyner,
      coalesce(p.varis_limani, r.varis_limani)::text varis_limani,
      coalesce(nullif(r.acente_ismi, ''), p.acente)::text acente,
      coalesce(nullif(r.yuklenme_limani, ''), p.liman)::text liman, p.ekipman::text ekipman,
      r.ekipman_alim_yeri::text ekipman_alim_yeri,
      coalesce(r.ekipman_alim_tarihi, p.bos_ekipman_tarihi)::date bos_ekipman_tarihi,
      coalesce(r.ardiyesiz_giris, p.ardiyesiz_giris)::date ardiyesiz_giris,
      coalesce(p.etd, r.gemi_kalkis_tarihi)::date etd,
      coalesce(nullif(r.gemi_adi, ''), p.gemi)::text gemi, r.proforma_no::text proforma_no
    from public.sevkiyat_plani p left join rez r on r.id = p.rezervasyon_id
    where p.company_id = p_sirket
    union all
    select r.booking_no, 'sistem', null::int, r.alici_firma, r.urun_tanimi, r.konteyner_adedi, r.varis_limani,
      r.acente_ismi, r.yuklenme_limani, null::text, r.ekipman_alim_yeri, r.ekipman_alim_tarihi, r.ardiyesiz_giris,
      r.gemi_kalkis_tarihi, r.gemi_adi, r.proforma_no
    from rez r
    where not exists (select 1 from public.sevkiyat_plani p where p.company_id = p_sirket
                      and (p.rezervasyon_id = r.id or public.booking_anahtar(p.booking_no) = public.booking_anahtar(r.booking_no)))
  )
  select public.booking_anahtar(s.booking_no), s.booking_no, s.kaynak, s.sira, s.musteri, s.cinsi, s.konteyner,
         s.varis_limani, s.acente, s.liman, s.ekipman, s.ekipman_alim_yeri, s.bos_ekipman_tarihi, s.ardiyesiz_giris,
         s.etd, s.gemi, s.proforma_no
  from satirlar s
  where char_length(coalesce(public.booking_anahtar(s.booking_no), '')) >= 6;
$$;
revoke all on function public.arac_atama_plan(uuid) from public, anon, authenticated;

create or replace function public.arac_atama_plan_adedi(p_sirket uuid, p_ba text)
returns int
language sql
stable
security definer
set search_path to 'public'
as $$
  select coalesce((
    select v.konteyner from public.arac_atama_plan(p_sirket) v
    where v.ba = p_ba
    order by (v.kaynak = 'excel') desc, v.sira nulls last limit 1), 0);
$$;
revoke all on function public.arac_atama_plan_adedi(uuid, text) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 2) Arac filosu
-- ---------------------------------------------------------------------------
create table if not exists public.arac_filosu (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id),
  plaka text not null check (plaka ~ '^[0-9]{2}[A-Z]{1,3}[0-9]{2,5}$'),
  dorse_plaka text check (dorse_plaka is null or dorse_plaka ~ '^[0-9]{2}[A-Z]{1,3}[0-9]{2,5}$'),
  sira int not null default 0 check (sira between 0 and 999),
  iki_ekipman boolean not null default false,
  sofor_ad text check (sofor_ad is null or char_length(sofor_ad) <= 80),
  sofor_tel text check (sofor_tel is null or sofor_tel ~ '^[0-9]{10,13}$'),
  aktif boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (company_id, plaka)
);
alter table public.arac_filosu enable row level security;
revoke insert, update, delete on public.arac_filosu from anon, authenticated;
drop policy if exists arac_filosu_oku on public.arac_filosu;
create policy arac_filosu_oku on public.arac_filosu for select to authenticated
  using (company_id = auth_company_id() and (ic_sayfa_yetkisi('kantar') or ic_sayfa_yetkisi('ihracatlar')));
drop trigger if exists denetim_arac_filosu on public.arac_filosu;
create trigger denetim_arac_filosu after insert or update or delete on public.arac_filosu
  for each row execute function public.denetim_tetikleyici();

create or replace function public.plaka_temizle(p text)
returns text
language sql
immutable
as $$ select nullif(upper(regexp_replace(coalesce(p, ''), '[^0-9A-Za-z]', '', 'g')), '') $$;

-- Filoya arac ekle / guncelle (silme yok: pasife alinir)
create or replace function public.arac_filo_kaydet(p_id uuid, p_plaka text, p_dorse text, p_sofor_ad text, p_sofor_tel text, p_iki_ekipman boolean, p_aktif boolean)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_sirket uuid := auth_company_id();
  v_plaka text := public.plaka_temizle(p_plaka);
  v_dorse text := public.plaka_temizle(p_dorse);
  v_ad text := nullif(regexp_replace(btrim(coalesce(p_sofor_ad, '')), '\s+', ' ', 'g'), '');
  v_tel text := nullif(regexp_replace(coalesce(p_sofor_tel, ''), '[^0-9]', '', 'g'), '');
  v_id uuid;
begin
  if auth.uid() is null or v_sirket is null or not (ic_sayfa_yetkisi('kantar') or ic_sayfa_yetkisi('ihracatlar')) then
    raise exception 'Yetkiniz yok.';
  end if;
  if v_plaka is null or v_plaka !~ '^[0-9]{2}[A-Z]{1,3}[0-9]{2,5}$' then raise exception 'Plaka geçersiz (ör. 34ABC123).'; end if;
  if v_dorse is not null and v_dorse !~ '^[0-9]{2}[A-Z]{1,3}[0-9]{2,5}$' then raise exception 'Dorse plakası geçersiz.'; end if;
  if v_dorse = v_plaka then raise exception 'Dorse plakası çekici plakasıyla aynı olamaz.'; end if;
  if v_ad is not null and char_length(v_ad) > 80 then raise exception 'Şoför adı çok uzun.'; end if;
  if v_tel is not null and left(v_tel, 1) = '0' then v_tel := '90' || substr(v_tel, 2); end if;
  if v_tel is not null and char_length(v_tel) = 10 then v_tel := '90' || v_tel; end if;
  if v_tel is not null and v_tel !~ '^[0-9]{12,13}$' then raise exception 'Telefon geçersiz.'; end if;
  if p_id is null then
    -- Yeni arac: plaka + sofor ad soyad zorunlu
    if v_ad is null or position(' ' in v_ad) = 0 then raise exception 'Şoförün adı ve soyadı gerekli.'; end if;
    if exists (select 1 from public.arac_filosu where company_id = v_sirket and plaka = v_plaka) then
      raise exception '% zaten kayıtlı (pasifse listeden aktif edin).', v_plaka;
    end if;
    insert into public.arac_filosu (company_id, plaka, dorse_plaka, sira, iki_ekipman, sofor_ad, sofor_tel, aktif)
    values (v_sirket, v_plaka, v_dorse,
            coalesce((select max(sira) + 1 from public.arac_filosu where company_id = v_sirket), 1),
            coalesce(p_iki_ekipman, false), v_ad, v_tel, true)
    returning id into v_id;
  else
    if exists (select 1 from public.arac_filosu where company_id = v_sirket and plaka = v_plaka and id <> p_id) then
      raise exception '% başka bir kayıtta var.', v_plaka;
    end if;
    update public.arac_filosu set plaka = v_plaka, dorse_plaka = v_dorse, iki_ekipman = coalesce(p_iki_ekipman, iki_ekipman),
      sofor_ad = v_ad, sofor_tel = v_tel, aktif = coalesce(p_aktif, aktif), updated_at = now()
    where id = p_id and company_id = v_sirket
    returning id into v_id;
    if v_id is null then raise exception 'Araç bulunamadı.'; end if;
  end if;
  return jsonb_build_object('ok', true, 'id', v_id);
end;
$$;

-- ---------------------------------------------------------------------------
-- 3) Atama: plaka + ic piyasa
-- ---------------------------------------------------------------------------
alter table public.arac_atamalari add column if not exists filo_id uuid references public.arac_filosu(id) on delete restrict;
alter table public.arac_atamalari add column if not exists plaka text;
alter table public.arac_atamalari add column if not exists ic_kaynak text;
alter table public.arac_atamalari add column if not exists ic_kaynak_id uuid;
alter table public.arac_atamalari drop constraint if exists arac_atamalari_ic_kaynak_check;
alter table public.arac_atamalari add constraint arac_atamalari_ic_kaynak_check
  check ((tur = 'ihracat' and ic_kaynak is null and ic_kaynak_id is null)
      or (tur = 'ic_piyasa' and ic_kaynak in ('alis', 'satis', 'gemi') and ic_kaynak_id is not null));
create index if not exists arac_atamalari_filo on public.arac_atamalari (company_id, tarih, filo_id);

create or replace function public.arac_atama_ata(p_tarih date, p_filo_id uuid, p_tur text, p_booking text, p_ic_kaynak text, p_ic_id uuid, p_kapasite int)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_sirket uuid := auth_company_id();
  v_f public.arac_filosu%rowtype;
  v_ba text;
  v_no_metin text;
  v_acik int;
  v_no int;
  v_id uuid;
begin
  if auth.uid() is null or v_sirket is null or not (ic_sayfa_yetkisi('kantar') or ic_sayfa_yetkisi('ihracatlar')) then
    raise exception 'Yetkiniz yok.';
  end if;
  if p_tarih is null or p_tarih < (now() at time zone 'Europe/Istanbul')::date then raise exception 'Geçmiş güne atama yapılamaz.'; end if;
  select * into v_f from public.arac_filosu where id = p_filo_id and company_id = v_sirket and aktif;
  if not found then raise exception 'Araç filoda yok.'; end if;
  if v_f.sofor_ad is null then raise exception '% için şoför adı soyadı girilmemiş; önce araç kaydını tamamlayın.', v_f.plaka; end if;

  if p_tur = 'ihracat' then
    if p_kapasite not in (1, 2) then raise exception 'Araç 1 ya da 2 ekipman alabilir.'; end if;
    if p_kapasite = 2 and not v_f.iki_ekipman then raise exception '% iki ekipman alacak şekilde işaretli değil.', v_f.plaka; end if;
    v_ba := public.booking_anahtar(p_booking);
    if char_length(coalesce(v_ba, '')) < 6 then raise exception 'Booking numarası gerekli.'; end if;
    if public.arac_atama_plan_adedi(v_sirket, v_ba) = 0 then raise exception 'Bu booking yükleme planında yok.'; end if;
    select coalesce(sum(greatest(a.kapasite - (select count(*) from public.ekipman_bildirimleri b where b.atama_id = a.id and b.durum <> 'reddedildi'), 0)), 0)
      into v_acik from public.arac_atamalari a
     where a.company_id = v_sirket and a.tur = 'ihracat' and a.booking_anahtar = v_ba and a.durum in ('taslak', 'gonderildi')
       and a.tarih >= (now() at time zone 'Europe/Istanbul')::date;
    if public.arac_atama_kalan(v_sirket, v_ba) - v_acik < p_kapasite then
      raise exception 'Bu booking için kalan ekipman yok (atanmış araçlar dahil).';
    end if;
    v_no_metin := btrim(p_booking);
  elsif p_tur = 'ic_piyasa' then
    if p_ic_kaynak = 'alis' then
      select a.alis_no into v_no_metin from public.ic_alis_siparisleri a
       where a.id = p_ic_id and a.company_id = v_sirket and a.durum = 'acik';
      if v_no_metin is null then raise exception 'Açık bir alış siparişi değil.'; end if;
    elsif p_ic_kaynak = 'satis' then
      select e.is_emri_no into v_no_metin from public.ic_is_emirleri e
       where e.id = p_ic_id and e.company_id = v_sirket and e.durum = 'acik';
      if v_no_metin is null then raise exception 'Açık bir satış iş emri değil.'; end if;
    elsif p_ic_kaynak = 'gemi' then
      select g.gemi_adi into v_no_metin from public.ic_gemi_tahliyeleri g
       where g.id = p_ic_id and g.company_id = v_sirket and g.durum = 'acik';
      if v_no_metin is null then raise exception 'Aktif bir gemi sevkiyatı değil.'; end if;
    else
      raise exception 'İç piyasa iş türü geçersiz.';
    end if;
    v_no_metin := left(btrim(v_no_metin), 60);
    v_ba := rpad(left(upper(v_no_metin), 40), 6, '_');
    p_kapasite := 1;
  else
    raise exception 'Atama türü geçersiz.';
  end if;

  perform pg_advisory_xact_lock(hashtext('arac_atama:' || v_sirket::text || ':' || p_tarih::text));
  if exists (select 1 from public.arac_atamalari a where a.company_id = v_sirket and a.tarih = p_tarih and a.filo_id = v_f.id
               and a.durum <> 'iptal'
               and ((p_tur = 'ihracat' and a.tur = 'ihracat' and a.booking_anahtar = v_ba)
                 or (p_tur = 'ic_piyasa' and a.ic_kaynak_id = p_ic_id))) then
    raise exception '% bu güne bu işe zaten atanmış.', v_f.plaka;
  end if;
  select coalesce(max(arac_no), 0) + 1 into v_no from public.arac_atamalari where company_id = v_sirket and tarih = p_tarih;
  insert into public.arac_atamalari (company_id, tur, tarih, booking_anahtar, booking_no, arac_no, kapasite, olusturan,
                                     filo_id, plaka, ic_kaynak, ic_kaynak_id)
  values (v_sirket, p_tur, p_tarih, v_ba, v_no_metin, v_no, p_kapasite, lower(coalesce(auth.jwt() ->> 'email', '')),
          v_f.id, v_f.plaka, case when p_tur = 'ic_piyasa' then p_ic_kaynak end, case when p_tur = 'ic_piyasa' then p_ic_id end)
  returning id into v_id;
  return jsonb_build_object('id', v_id, 'arac_no', v_no, 'plaka', v_f.plaka);
end;
$$;

-- Kapasite degisikligi: 2x yalniz iki ekipman alabilen araca, yalniz ihracatta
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
  if v_a.tur <> 'ihracat' then raise exception 'İç piyasa atamasında kapasite yok.'; end if;
  if v_a.durum <> 'taslak' then raise exception 'Gönderilmiş atama değiştirilemez; kaldırıp yeniden atayın.'; end if;
  if p_kapasite = v_a.kapasite then return jsonb_build_object('ok', true); end if;
  if p_kapasite = 2 then
    if v_a.filo_id is not null and not exists (select 1 from public.arac_filosu f where f.id = v_a.filo_id and f.iki_ekipman) then
      raise exception '% iki ekipman alacak şekilde işaretli değil.', v_a.plaka;
    end if;
    select coalesce(sum(greatest(a.kapasite - (select count(*) from public.ekipman_bildirimleri b where b.atama_id = a.id and b.durum <> 'reddedildi'), 0)), 0)
      into v_acik from public.arac_atamalari a
     where a.company_id = v_sirket and a.tur = 'ihracat' and a.booking_anahtar = v_a.booking_anahtar and a.durum in ('taslak', 'gonderildi')
       and a.tarih >= (now() at time zone 'Europe/Istanbul')::date and a.id <> v_a.id;
    if public.arac_atama_kalan(v_sirket, v_a.booking_anahtar) - v_acik < 2 then
      raise exception 'Bu booking için 2. ekipman kalmadı.';
    end if;
  end if;
  update public.arac_atamalari set kapasite = p_kapasite where id = v_a.id;
  return jsonb_build_object('ok', true);
end;
$$;

-- Tamamla: ihracat atamalarina sofor linki; ic piyasa atamalari link almadan gonderilir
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
    token = case when a.tur = 'ihracat' then replace(gen_random_uuid()::text, '-', '') end,
    token_son = case when a.tur = 'ihracat' then ((a.tarih + 1)::timestamp at time zone 'Europe/Istanbul') end,
    gonderim_zamani = now(),
    depo = case when a.tur = 'ihracat' then coalesce(
      (select dp.depo from public.arac_atama_depolari dp where dp.company_id = v_sirket and dp.booking_anahtar = a.booking_anahtar),
      (select coalesce(nullif(btrim(v.ekipman_alim_yeri), ''), nullif(btrim(v.ekipman), '')) from public.arac_atama_plan(v_sirket) v
        where v.ba = a.booking_anahtar order by (v.kaynak = 'excel') desc, v.sira nulls last limit 1)) end
  where a.company_id = v_sirket and a.tarih = p_tarih and a.durum = 'taslak';
  get diagnostics v_sayi = row_count;
  return jsonb_build_object('ok', true, 'tamamlanan', v_sayi);
end;
$$;

-- ---------------------------------------------------------------------------
-- 4) Panel verisi (tek plan okumasi; kalan satir icinde)
-- ---------------------------------------------------------------------------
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
    select distinct on (v.ba) v.*
    from public.arac_atama_plan(v_sirket) v
    where coalesce(v.bos_ekipman_tarihi, v.ardiyesiz_giris, v.etd) between p_tarih - 3 and p_tarih + 21
      and (v.etd is null or v.etd >= p_tarih)
    order by v.ba, (v.kaynak = 'excel') desc, v.sira nulls last
  ), zengin as (
    select p.*,
      (select s.urun from public.sevkiyat_plani sp join public.siparis_defteri s on s.id = sp.siparis_id
        where sp.company_id = v_sirket and public.booking_anahtar(sp.booking_no) = p.ba and nullif(btrim(s.urun), '') is not null
        limit 1) as urun_proforma,
      (select s.proforma_no from public.sevkiyat_plani sp join public.siparis_defteri s on s.id = sp.siparis_id
        where sp.company_id = v_sirket and public.booking_anahtar(sp.booking_no) = p.ba limit 1) as proforma_bagli,
      (select case when count(distinct upper(btrim(s.urun))) = 1 then min(s.urun) end from public.siparis_defteri s
        where s.company_id = v_sirket and nullif(btrim(s.urun), '') is not null and s.durum <> 'iptal'
          and exists (select 1 from regexp_split_to_table(coalesce(s.bl_no, ''), '[,;/+ ]+') t where public.booking_anahtar(t) = p.ba)) as urun_bl,
      (select min(s.proforma_no) from public.siparis_defteri s
        where s.company_id = v_sirket and s.durum <> 'iptal'
          and exists (select 1 from regexp_split_to_table(coalesce(s.bl_no, ''), '[,;/+ ]+') t where public.booking_anahtar(t) = p.ba)) as proforma_bl,
      (select d.urun_tanimi from public.rezervasyonlar r join public.ihracat_dosyalari d on d.id = r.dosya_id
        where r.company_id = v_sirket and public.booking_anahtar(r.booking_no) = p.ba and nullif(btrim(d.urun_tanimi), '') is not null
        order by d.olusturma_tarihi desc limit 1) as urun_dosya,
      (select dp.depo from public.arac_atama_depolari dp where dp.company_id = v_sirket and dp.booking_anahtar = p.ba) as depo_elle,
      public.arac_atama_mevcut_konteyner(v_sirket, p.ba) as mevcut,
      (select count(*)::int from public.ekipman_bildirimleri b
        where b.company_id = v_sirket and b.booking_anahtar = p.ba
          and b.durum in ('yukleniyor', 'onay_bekliyor', 'onaylandi') and b.konteyner_id is null) as bekleyen_bildirim
    from plan p
  ), kantar as (
    select public.plaka_temizle(k.plaka) plaka, count(*)::int adet, coalesce(sum(k.net_kg), 0) kg,
           string_agg(distinct nullif(btrim(k.firma), ''), ', ') firmalar
    from public.kantar_tartimlari k
    where k.company_id = v_sirket and (k.giris at time zone 'Europe/Istanbul')::date = p_tarih
    group by 1
  )
  select jsonb_build_object(
    'tarih', p_tarih,
    'onay_yetkisi', ic_sayfa_yetkisi('ihracatlar'),
    'filo', coalesce((select jsonb_agg(jsonb_build_object(
        'id', f.id, 'plaka', f.plaka, 'dorse_plaka', f.dorse_plaka, 'iki_ekipman', f.iki_ekipman, 'sofor_ad', f.sofor_ad, 'sofor_tel', f.sofor_tel,
        'aktif', f.aktif, 'kantar_adet', coalesce(kt.adet, 0), 'kantar_kg', coalesce(kt.kg, 0))
      order by f.aktif desc, f.sira, f.plaka)
      from public.arac_filosu f left join kantar kt on kt.plaka = f.plaka
      where f.company_id = v_sirket), '[]'::jsonb),
    'is_emirleri', coalesce((select jsonb_agg(jsonb_build_object(
        'anahtar', z.ba, 'booking_no', z.booking_no, 'musteri', z.musteri, 'varis', z.varis_limani, 'adet', z.konteyner,
        'urun', coalesce(z.urun_proforma, z.urun_bl, z.urun_dosya, z.cinsi),
        'urun_kaynak', case when coalesce(z.urun_proforma, z.urun_bl) is not null then 'proforma' when z.urun_dosya is not null then 'dosya' else 'plan' end,
        'plan_cinsi', z.cinsi,
        'proforma_no', coalesce(z.proforma_bagli, z.proforma_bl, z.proforma_no),
        'depo_plan', coalesce(nullif(btrim(z.ekipman_alim_yeri), ''), nullif(btrim(z.ekipman), '')), 'depo_elle', z.depo_elle,
        'bos_ekipman', z.bos_ekipman_tarihi, 'ardiyesiz', z.ardiyesiz_giris, 'etd', z.etd, 'gemi', z.gemi, 'acente', z.acente,
        'liman', z.liman, 'mevcut', z.mevcut, 'kalan', coalesce(z.konteyner, 0) - z.mevcut - z.bekleyen_bildirim)
      order by coalesce(z.bos_ekipman_tarihi, z.ardiyesiz_giris, z.etd), z.booking_no) from zengin z), '[]'::jsonb),
    'ic_isler', coalesce((select jsonb_agg(i.j order by i.sira, i.no) from (
        select 1 sira, a.alis_no no, jsonb_build_object(
          'kaynak', 'alis', 'id', a.id, 'no', a.alis_no, 'karsi', t.unvan, 'urun', a.urun, 'yer', a.depo,
          'hedef_kg', a.miktar_kg, 'gerceklesen_kg', (select coalesce(sum(x.net_kg), 0) from public.ic_alis_teslimler x where x.alis_id = a.id),
          'adet', (select count(*) from public.ic_alis_teslimler x where x.alis_id = a.id),
          'termin', a.termin, 'bizim_arac', a.teslim = 'adresten') j
        from public.ic_alis_siparisleri a left join public.ic_tedarikciler t on t.id = a.tedarikci_id
        where a.company_id = v_sirket and a.durum = 'acik'
        union all
        select 2, e.is_emri_no, jsonb_build_object(
          'kaynak', 'satis', 'id', e.id, 'no', e.is_emri_no, 'karsi', m.unvan, 'urun', e.urun, 'yer', coalesce(e.teslim_adresi, e.teslim),
          'hedef_kg', e.hedef_kg, 'gerceklesen_kg', (select coalesce(sum(s.net_kg), 0) from public.ic_sevkler s where s.is_emri_id = e.id) + coalesce(e.devir_kg, 0),
          'adet', (select count(*) from public.ic_sevkler s where s.is_emri_id = e.id),
          'termin', null, 'bizim_arac', coalesce(e.nakliye, '') <> 'alici') j
        from public.ic_is_emirleri e left join public.ic_musteriler m on m.id = e.musteri_id
        where e.company_id = v_sirket and e.durum = 'acik'
        union all
        select 3, g.gemi_adi, jsonb_build_object(
          'kaynak', 'gemi', 'id', g.id, 'no', g.gemi_adi, 'karsi', g.satici, 'urun', g.urun, 'yer', g.tahliye_limani,
          'hedef_kg', g.bl_kg, 'gerceklesen_kg', (select coalesce(sum(x.teslim_kg), 0) from public.ic_gemi_araclari x where x.gemi_id = g.id),
          'adet', (select count(*) from public.ic_gemi_araclari x where x.gemi_id = g.id),
          'termin', null, 'bizim_arac', true) j
        from public.ic_gemi_tahliyeleri g
        where g.company_id = v_sirket and g.durum = 'acik') i), '[]'::jsonb),
    'atamalar', coalesce((select jsonb_agg(jsonb_build_object(
        'id', a.id, 'tur', a.tur, 'tarih', a.tarih, 'anahtar', a.booking_anahtar, 'booking_no', a.booking_no, 'arac_no', a.arac_no,
        'filo_id', a.filo_id, 'plaka', a.plaka, 'ic_kaynak', a.ic_kaynak, 'ic_kaynak_id', a.ic_kaynak_id,
        'kapasite', a.kapasite, 'depo', a.depo, 'durum', a.durum, 'token', a.token, 'token_son', a.token_son,
        'bildirim', (select count(*) from public.ekipman_bildirimleri b where b.atama_id = a.id and b.durum <> 'reddedildi'),
        'tamam', (select count(*) from public.ekipman_bildirimleri b where b.atama_id = a.id and b.durum in ('onay_bekliyor', 'onaylandi')))
      order by a.arac_no) from public.arac_atamalari a
      where a.company_id = v_sirket and a.tarih = p_tarih and a.durum <> 'iptal'), '[]'::jsonb),
    'bildirimler', coalesce((select jsonb_agg(jsonb_build_object(
        'id', b.id, 'booking_no', b.booking_no, 'anahtar', b.booking_anahtar, 'arac_no', a.arac_no, 'plaka', a.plaka, 'tarih', a.tarih,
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

revoke all on function public.arac_filo_kaydet(uuid, text, text, text, text, boolean, boolean) from public, anon;
revoke all on function public.arac_atama_ata(date, uuid, text, text, text, uuid, int) from public, anon;
grant execute on function public.arac_filo_kaydet(uuid, text, text, text, text, boolean, boolean) to authenticated;
grant execute on function public.arac_atama_ata(date, uuid, text, text, text, uuid, int) to authenticated;
