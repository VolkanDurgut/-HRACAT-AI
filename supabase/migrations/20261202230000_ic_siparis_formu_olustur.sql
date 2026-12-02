-- ============================================================================
-- IC PIYASA - SIPARIS FORMU OLUSTUR + TEK SEFERLIK IS EMRI + ALIS IRSALIYE PDF EKLEME (02.12.2026)
-- ============================================================================
-- Kullanici: "Ihracat paneli gibi olmali surec. Ihracat kisminda nasil proforma yukleme varsa burada siparis listesi
-- olusturulabilmeli ... Siparis formu olusturulduktan sonra otomatik olarak tek seferlik dosya acilarak devam etmeli ve
-- bizim ana panele dahil etmeliyiz ... siparis bildirim formu da proforma gibi dusunebilirsin."
--
-- 1) ic_siparis_formlari: sistemde hazirlanan Unex "SIPARIS FORMU" (SF-YYYY-NNNN). Durum: taslak -> gonderildi ->
--    onaylandi (is emri acildi) | iptal. Alici bilgisi formda SABITLENIR (musteri karti sonradan degisse de form
--    gonderildigi gibi kalir); musteri_id karti gosterir (yeni musteride bos, is emri acilirken dolar).
--    Yazma: ic_piyasa yetkilisi (RLS). "onaylandi" durumu ve is_emri_id YALNIZ ic_siparis_formu_is_emri_ac ile.
-- 2) ic_is_emirleri.siparis_formu_id (yeni, bos olabilir): is emrinin acildigi form. Bir forma tek is emri (benzersiz).
-- 3) ic_siparis_formu_is_emri_ac: TEK ISLEMDE is emri + formun onayi. Ayni form ikinci kez is emri acamaz.
--    Numara / takip anahtari / "Siparisiniz alindi" bildirimi mevcut tetikleyicilerden (ic_is_emri_hazirla,
--    ic_bildirim_is_emri) - mevcut "Siparis Formundan Ac" akisiyla AYNI.
-- 4) ic_alis_teslim_pdf_ekle + ic_alis_teslim_koru: irsaliye PDF'i olmadan girilmis teslime PDF SONRADAN, BIR KEZ
--    eklenebilir (yalniz bos yol doldurulur; baska hicbir alan degismez). Teslim kaydinin degismezligi aynen surer.
-- Mevcut kayitlara DOKUNULMAZ. Ihracat tablolarina dokunmaz.
-- ============================================================================

create sequence if not exists public.ic_siparis_formu_sira;

create table if not exists public.ic_siparis_formlari (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  form_no text unique,
  durum text not null default 'taslak' check (durum in ('taslak', 'gonderildi', 'onaylandi', 'iptal')),
  musteri_id uuid references public.ic_musteriler(id) on delete set null,
  alici_unvan text not null check (char_length(btrim(alici_unvan)) between 2 and 200),
  alici_adres text check (alici_adres is null or char_length(alici_adres) <= 400),
  alici_vergi_dairesi text check (alici_vergi_dairesi is null or char_length(alici_vergi_dairesi) <= 80),
  alici_vergi_no text check (alici_vergi_no is null or alici_vergi_no ~ '^[0-9]{10,11}$'),
  alici_yetkili text check (alici_yetkili is null or char_length(alici_yetkili) <= 120),
  alici_telefon text check (alici_telefon is null or char_length(alici_telefon) <= 40),
  alici_eposta text check (alici_eposta is null or char_length(alici_eposta) <= 120),
  form_tarihi date not null,
  urun text not null check (char_length(btrim(urun)) between 1 and 60),
  ambalaj text check (ambalaj is null or char_length(ambalaj) <= 60),
  urun_ozellikleri jsonb not null default '[]'::jsonb
    check (jsonb_typeof(urun_ozellikleri) = 'array' and jsonb_array_length(urun_ozellikleri) <= 20),
  miktar_kg numeric(12, 2) not null check (miktar_kg > 0 and miktar_kg <= 100000000),
  birim_fiyat numeric(12, 2) check (birim_fiyat is null or birim_fiyat >= 0),
  kdv_dahil boolean not null default false,
  nakliye text check (nakliye is null or nakliye in ('alici', 'satici')),
  teslim_yeri text check (teslim_yeri is null or char_length(teslim_yeri) <= 120),
  sevk_adresi text check (sevk_adresi is null or char_length(sevk_adresi) <= 300),
  teslim_suresi_gun integer check (teslim_suresi_gun is null or teslim_suresi_gun between 0 and 365),
  odeme text check (odeme is null or odeme in ('pesin', 'vadeli')),
  vade_gun integer check (vade_gun is null or vade_gun between 0 and 365),
  kosullar jsonb not null default '[]'::jsonb
    check (jsonb_typeof(kosullar) = 'array' and jsonb_array_length(kosullar) <= 20),
  notlar text check (notlar is null or char_length(notlar) <= 500),
  imzali_form_yolu text check (imzali_form_yolu is null or (
    split_part(imzali_form_yolu, '/', 1) = company_id::text and split_part(imzali_form_yolu, '/', 2) = 'siparis'
    and imzali_form_yolu ~ '\.pdf$' and position('..' in imzali_form_yolu) = 0)),
  imzali_form_adi text check (imzali_form_adi is null or char_length(imzali_form_adi) <= 255),
  is_emri_id uuid references public.ic_is_emirleri(id) on delete set null,
  gonderim_zamani timestamptz,
  onay_zamani timestamptz,
  olusturan uuid,
  olusturan_email text,
  olusturma timestamptz not null default now(),
  guncelleme timestamptz not null default now()
);
comment on table public.ic_siparis_formlari is
  'Ic piyasa siparis formu (SF-YYYY-NNNN; 02.12.2026). Alici bilgisi formda sabit. durum onaylandi ve is_emri_id yalniz ic_siparis_formu_is_emri_ac ile.';
create index if not exists ic_siparis_formlari_sirket on public.ic_siparis_formlari (company_id, olusturma desc);
create index if not exists ic_siparis_formlari_musteri on public.ic_siparis_formlari (musteri_id);
create index if not exists ic_siparis_formlari_is_emri on public.ic_siparis_formlari (is_emri_id);

alter table public.ic_is_emirleri
  add column if not exists siparis_formu_id uuid references public.ic_siparis_formlari(id) on delete set null;
create unique index if not exists ic_is_emirleri_siparis_formu_tek on public.ic_is_emirleri (siparis_formu_id)
  where siparis_formu_id is not null;
comment on column public.ic_is_emirleri.siparis_formu_id is
  'Is emrinin acildigi sistem siparis formu (ic_siparis_formlari; 02.12.2026). Bir forma tek is emri.';

-- Numara, sirket / yetki ve durum kurallari
create or replace function public.ic_siparis_formu_hazirla()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_onay boolean := coalesce(current_setting('ic.siparis_formu_onay', true), '') = '1';
  tr_gun date := (now() at time zone 'Europe/Istanbul')::date;
begin
  if tg_op = 'DELETE' then
    if old.is_emri_id is not null or old.durum = 'onaylandi' then
      raise exception 'İş emri açılmış sipariş formu silinemez; iptal edin.' using errcode = '23514';
    end if;
    return old;
  end if;
  if auth.uid() is not null and (new.company_id is distinct from auth_company_id() or not ic_sayfa_yetkisi('ic_piyasa')) then
    raise exception 'Sipariş formu yetkiniz yok.' using errcode = '42501';
  end if;
  new.alici_unvan := btrim(new.alici_unvan);
  new.urun := btrim(new.urun);
  if new.musteri_id is not null and not exists (
    select 1 from public.ic_musteriler m where m.id = new.musteri_id and m.company_id = new.company_id) then
    raise exception 'Müşteri bulunamadı.' using errcode = '23503';
  end if;
  if new.odeme = 'pesin' then new.vade_gun := 0; end if;
  if tg_op = 'INSERT' then
    if new.durum not in ('taslak', 'gonderildi') or new.is_emri_id is not null then
      raise exception 'Yeni sipariş formu taslak ya da gönderildi olarak kaydedilir.' using errcode = '23514';
    end if;
    new.form_no := 'SF-' || extract(year from tr_gun)::text || '-'
      || lpad(pg_catalog.nextval('public.ic_siparis_formu_sira'::regclass)::text, 4, '0');
    new.olusturan := auth.uid();
    new.olusturan_email := lower(nullif(auth.jwt() ->> 'email', ''));
    new.olusturma := now();
    new.guncelleme := now();
    new.onay_zamani := null;
    new.gonderim_zamani := case when new.durum = 'gonderildi' then now() else null end;
    return new;
  end if;
  -- UPDATE
  new.id := old.id;
  new.company_id := old.company_id;
  new.form_no := old.form_no;
  new.olusturan := old.olusturan;
  new.olusturan_email := old.olusturan_email;
  new.olusturma := old.olusturma;
  new.guncelleme := now();
  if not v_onay then
    if new.is_emri_id is distinct from old.is_emri_id
       or (new.durum = 'onaylandi' and old.durum <> 'onaylandi')
       or new.onay_zamani is distinct from old.onay_zamani then
      raise exception 'Sipariş formu yalnız "Onay geldi" ile onaylanır.' using errcode = '42501';
    end if;
    if old.durum = 'onaylandi' and new.durum = 'onaylandi'
       and (to_jsonb(new) - 'guncelleme' - 'notlar' - 'imzali_form_yolu' - 'imzali_form_adi' - 'musteri_id')
           is distinct from (to_jsonb(old) - 'guncelleme' - 'notlar' - 'imzali_form_yolu' - 'imzali_form_adi' - 'musteri_id') then
      raise exception 'Onaylanmış sipariş formu değiştirilemez (iş emrinden düzenleyin).' using errcode = '23514';
    end if;
    if old.durum = 'onaylandi' and new.durum not in ('onaylandi') and old.is_emri_id is not null then
      raise exception 'İş emri açılmış formun durumu değiştirilemez.' using errcode = '23514';
    end if;
    if old.durum = 'iptal' and new.durum = 'iptal'
       and (to_jsonb(new) - 'guncelleme' - 'notlar') is distinct from (to_jsonb(old) - 'guncelleme' - 'notlar') then
      raise exception 'İptal edilmiş form değiştirilemez; önce yeniden açın.' using errcode = '23514';
    end if;
  end if;
  if new.durum = 'gonderildi' and old.durum <> 'gonderildi' then
    new.gonderim_zamani := now();
  elsif new.durum = 'taslak' then
    new.gonderim_zamani := null;
  end if;
  return new;
end;
$$;

drop trigger if exists ic_siparis_formu_hazirla on public.ic_siparis_formlari;
create trigger ic_siparis_formu_hazirla before insert or update or delete on public.ic_siparis_formlari
  for each row execute function public.ic_siparis_formu_hazirla();
drop trigger if exists denetim_ic_siparis_formlari on public.ic_siparis_formlari;
create trigger denetim_ic_siparis_formlari after insert or update or delete on public.ic_siparis_formlari
  for each row execute function denetim_tetikleyici();

alter table public.ic_siparis_formlari enable row level security;
revoke all on table public.ic_siparis_formlari from anon;
grant select, insert, update, delete on table public.ic_siparis_formlari to authenticated;
drop policy if exists ic_siparis_formlari_select on public.ic_siparis_formlari;
create policy ic_siparis_formlari_select on public.ic_siparis_formlari
  for select using (company_id = auth_company_id() and ic_sayfa_yetkisi('ic_piyasa'));
drop policy if exists ic_siparis_formlari_insert on public.ic_siparis_formlari;
create policy ic_siparis_formlari_insert on public.ic_siparis_formlari
  for insert with check (company_id = auth_company_id() and ic_sayfa_yetkisi('ic_piyasa'));
drop policy if exists ic_siparis_formlari_update on public.ic_siparis_formlari;
create policy ic_siparis_formlari_update on public.ic_siparis_formlari
  for update using (company_id = auth_company_id() and ic_sayfa_yetkisi('ic_piyasa'))
  with check (company_id = auth_company_id() and ic_sayfa_yetkisi('ic_piyasa'));
drop policy if exists ic_siparis_formlari_delete on public.ic_siparis_formlari;
create policy ic_siparis_formlari_delete on public.ic_siparis_formlari
  for delete using (company_id = auth_company_id() and ic_sayfa_yetkisi('ic_piyasa'));
revoke all on sequence public.ic_siparis_formu_sira from anon, authenticated;

-- "Onay geldi": tek islemde is emri + form onayi. Musteri karti (yeni musteride) istemcide ONCE olusturulur.
-- p_yol: depoya yuklenmis PDF (<sirket>/siparis/<uuid>.pdf) - imzali kopya (p_imzali) ya da sistemin urettigi form.
create or replace function public.ic_siparis_formu_is_emri_ac(
  p_form_id uuid, p_musteri_id uuid, p_yol text, p_ad text default null, p_imzali boolean default false)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_sirket uuid := auth_company_id();
  v_email text := lower(nullif(auth.jwt() ->> 'email', ''));
  v_f public.ic_siparis_formlari%rowtype;
  v_mevcut text;
  v_yol text := btrim(coalesce(p_yol, ''));
  v_ad text := nullif(left(btrim(coalesce(p_ad, '')), 255), '');
  v_ie public.ic_is_emirleri%rowtype;
begin
  if auth.uid() is null or v_sirket is null or not ic_sayfa_yetkisi('ic_piyasa') then
    raise exception 'İç piyasa yetkiniz yok.' using errcode = '42501';
  end if;
  select * into v_f from public.ic_siparis_formlari where id = p_form_id and company_id = v_sirket for update;
  if v_f.id is null then raise exception 'Sipariş formu bulunamadı.' using errcode = 'P0002'; end if;
  if v_f.durum = 'iptal' then raise exception 'İptal edilmiş formdan iş emri açılamaz.' using errcode = '23514'; end if;
  if v_f.is_emri_id is not null then
    select is_emri_no into v_mevcut from public.ic_is_emirleri where id = v_f.is_emri_id;
    raise exception 'Bu form için iş emri zaten açılmış (%).', coalesce(v_mevcut, '-') using errcode = '23505';
  end if;
  if not exists (select 1 from public.ic_musteriler m where m.id = p_musteri_id and m.company_id = v_sirket) then
    raise exception 'Müşteri bulunamadı.' using errcode = '23503';
  end if;
  if split_part(v_yol, '/', 1) <> v_sirket::text or split_part(v_yol, '/', 2) <> 'siparis'
     or v_yol !~ '\.pdf$' or position('..' in v_yol) > 0 then
    raise exception 'Sipariş formu dosyası geçersiz.' using errcode = '22023';
  end if;

  insert into public.ic_is_emirleri (
    company_id, musteri_id, urun, ambalaj, hedef_tur, hedef_kg, birim_fiyat, kdv_dahil, vade_gun, odeme, teslim,
    teslim_adresi, siparis_tarihi, nakliye, teslim_suresi_gun, urun_ozellikleri, siparis_formu_yolu, siparis_formu_adi,
    siparis_formu_id, notlar, olusturan_email)
  values (
    v_sirket, p_musteri_id, v_f.urun, v_f.ambalaj, 'kg', v_f.miktar_kg, v_f.birim_fiyat, v_f.kdv_dahil,
    case when v_f.odeme = 'pesin' then 0 else v_f.vade_gun end, null,
    case v_f.nakliye when 'alici' then 'Fabrika Teslim' when 'satici' then 'Adrese Teslim' else null end,
    nullif(btrim(coalesce(v_f.sevk_adresi, '')), ''), v_f.form_tarihi, v_f.nakliye, v_f.teslim_suresi_gun,
    case when jsonb_array_length(v_f.urun_ozellikleri) > 0 then v_f.urun_ozellikleri else null end,
    v_yol, coalesce(v_ad, v_f.form_no || '.pdf'), v_f.id,
    'Sipariş formu ' || v_f.form_no || case when p_imzali then ' (imzalı kopya eklendi)' else '' end, v_email)
  returning * into v_ie;

  perform set_config('ic.siparis_formu_onay', '1', true);
  update public.ic_siparis_formlari
     set durum = 'onaylandi', is_emri_id = v_ie.id, onay_zamani = now(), musteri_id = p_musteri_id,
         gonderim_zamani = coalesce(gonderim_zamani, now()),
         imzali_form_yolu = case when p_imzali then v_yol else imzali_form_yolu end,
         imzali_form_adi = case when p_imzali then coalesce(v_ad, imzali_form_adi) else imzali_form_adi end
   where id = v_f.id;
  perform set_config('ic.siparis_formu_onay', '', true);

  return jsonb_build_object('is_emri_id', v_ie.id, 'is_emri_no', v_ie.is_emri_no, 'form_no', v_f.form_no);
end;
$$;
revoke all on function public.ic_siparis_formu_is_emri_ac(uuid, uuid, text, text, boolean) from public, anon;
grant execute on function public.ic_siparis_formu_is_emri_ac(uuid, uuid, text, text, boolean) to authenticated;

-- Teslim kaydi degismez; TEK istisna (02.12.2026): PDF'siz girilmis teslime irsaliye PDF'i bir kez eklenir
-- (yalniz ic_alis_teslim_pdf_ekle; bos yol dolar, "PDF henuz eklenmedi" uyarisi kalkar, baska alan degismez).
create or replace function public.ic_alis_teslim_koru()
returns trigger
language plpgsql
as $$
begin
  if new.sevk_id is null and old.sevk_id is not null
     and (to_jsonb(new) - 'sevk_id') = (to_jsonb(old) - 'sevk_id') then
    return new;
  end if;
  if coalesce(current_setting('ic.alis_pdf_ekle', true), '') = '1'
     and old.irsaliye_dosya_yolu is null and new.irsaliye_dosya_yolu is not null
     and (to_jsonb(new) - 'irsaliye_dosya_yolu' - 'irsaliye_dosya_adi' - 'uyarilar')
       = (to_jsonb(old) - 'irsaliye_dosya_yolu' - 'irsaliye_dosya_adi' - 'uyarilar') then
    return new;
  end if;
  raise exception 'Teslim kaydı değiştirilemez; hatalıysa silip yeniden girin.' using errcode = '42501';
end;
$$;

create or replace function public.ic_alis_teslim_pdf_ekle(p_teslim_id uuid, p_yol text, p_ad text default null)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_sirket uuid := auth_company_id();
  v_t public.ic_alis_teslimler%rowtype;
  v_yol text := btrim(coalesce(p_yol, ''));
begin
  if auth.uid() is null or v_sirket is null or not ic_sayfa_yetkisi('ic_alis') then
    raise exception 'Alış yetkiniz yok.' using errcode = '42501';
  end if;
  select * into v_t from public.ic_alis_teslimler where id = p_teslim_id and company_id = v_sirket for update;
  if v_t.id is null then raise exception 'Teslim kaydı bulunamadı.' using errcode = 'P0002'; end if;
  if v_t.irsaliye_dosya_yolu is not null then
    raise exception 'Bu teslimin irsaliye PDF''i zaten var.' using errcode = '23505';
  end if;
  if v_t.sevk_id is not null then
    raise exception 'Doğrudan sevkte irsaliye satış kaydına aittir.' using errcode = '23514';
  end if;
  if v_yol not like v_sirket::text || '/alis/' || v_t.alis_id::text || '/%' or v_yol !~ '\.pdf$' or position('..' in v_yol) > 0 then
    raise exception 'İrsaliye dosyası bu alış siparişine ait değil.' using errcode = '22023';
  end if;
  perform set_config('ic.alis_pdf_ekle', '1', true);
  update public.ic_alis_teslimler
     set irsaliye_dosya_yolu = v_yol,
         irsaliye_dosya_adi = nullif(left(btrim(coalesce(p_ad, '')), 255), ''),
         uyarilar = array_remove(coalesce(uyarilar, '{}'), 'İrsaliye PDF henüz eklenmedi.')
   where id = v_t.id;
  perform set_config('ic.alis_pdf_ekle', '', true);
  return jsonb_build_object('teslim_id', v_t.id, 'irsaliye_no', v_t.irsaliye_no);
end;
$$;
revoke all on function public.ic_alis_teslim_pdf_ekle(uuid, text, text) from public, anon;
grant execute on function public.ic_alis_teslim_pdf_ekle(uuid, text, text) to authenticated;
