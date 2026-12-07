-- 08.12.2026 YUKLEME PLANI -> REZERVASYON + NAVLUN GIRISI
-- Kullanici: "Yukleme plani eklendiginde rezervasyonlar otomatik girilsin. Daha sonrasinda ilgili acentelerin navlun tutarlarinin
-- girilebilmesi icin operation@unex.com.tr adresine mail gonderilsin ... Lokaller otomatik olarak 400 gelsin. Manuel olarak da
-- degistirilebilsin. Bos ekipman alim yeri bilgisi (Excel 'EKIPMAN / BOS EKIPMAN') ... yukleme plani eklendiginde ihracat dosyalari
-- ile eslesecek ve kalan siparisler varsa o sekilde guncellenecek."
-- Kararlar (kullanici): "Plan esas, onizlemede goster" (eksik kart olusturulur; mevcut kartta farkli alanlar eski -> yeni gosterilir,
-- "Aktar" karta yazar; satir basina kaldirilabilir); navlunu operation@ girer; ekran: Yukleme Plani'nin ustunde panel.
--
--  1) plan_rez_hedefi_ic(sirket, plan jsonb): plan satirinin rezervasyon karsiligi (salt okuma). Tek kural; onizleme ve aktarim
--     ayni fonksiyonu kullanir.
--       guncelle: ayni booking'li kart var -> plandaki DOLU ve karttan FARKLI alanlar (bos plan alani karti silmez).
--                 Konteyner adedi yalniz o booking'in TEK karti varsa. ETD'ye dokunulmaz (trg_plan_etd zaten esitler; ETA kaydirir).
--       olustur : kart yok, ETD bugun ya da sonra, konteyner adedi var, proformanin ACIK ve booking'siz dosyasi var
--                 (plan_bekleyen_aksiyonlari_ic: Siparis Listesi / Ana Panel "Rezervasyon ekle" ile ayni kural) -> kart acilir.
--       Gemisi kalkmis (ETD dunden once) karta dokunulmaz (eski haftalarin farklari tasinmaz).
--       Dosyanin navlunu bossa ve planda navlun varsa dosyaya yazilir (kartin navlun alaniyla ayni yer).
--  2) plan_rez_uygula_ic: hedefi yazar (kart + dosya navlunu). Yalniz yukleme_plani_aktar cagirir.
--  3) yukleme_plani_rez_onizle(satirlar): onizleme (yazmaz).
--  4) yukleme_plani_aktar(+p_rez_haric; eski 2 parametreli imza yonlendirici olarak kalir): plan yazildiktan sonra her satir icin 1) uygulanir (onizlemede kaldirilan booking'ler
--     haric). Doner: rez_guncellenen / rez_eklenen / rez_dosyalar (siparis takibi tutar senkronu icin; ekran cagirir).
--  5) plan_navlun_bekleyenler / plan_navlun_kaydet: navlun girisi bekleyen plan satirlari (ETD son 7 gun ve sonrasi) ve kayit
--     (plan + varsa dosyanin navlun / lokal masrafi). Lokal varsayilani (400) ekranda.
--  6) navlun_bildirimleri + sevkiyat_plani.navlun_bildirim_tarihi: edge navlun-giris-bildirim kaydi.
--  7) rapor_alicilari 'navlun_giris': ayri migration 20261208090100 (kisit degisikligi onay ister).
-- Canli etki (07.12.2026 verisiyle): guncel 9 kartta 6 alan farki (onizlemede gorunur); 2 booking icin kart olusur
-- (IHR-2026-0149, IHR-2026-0150); navlun bekleyen 3 booking.

-- 1) kolon + kayit tablosu --------------------------------------------------------------------------------------------------------
alter table public.sevkiyat_plani add column if not exists navlun_bildirim_tarihi timestamptz;

create table if not exists public.navlun_bildirimleri (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null,
  olusturma timestamptz not null default now(),
  test boolean not null,
  alicilar text,
  satir integer not null default 0,
  yeni integer not null default 0,
  tetikleyen text
);
alter table public.navlun_bildirimleri enable row level security;
revoke all on public.navlun_bildirimleri from public, anon, authenticated;
create index if not exists navlun_bildirimleri_sirket_idx on public.navlun_bildirimleri (company_id, olusturma desc);

-- 2) hedef (salt okuma) ------------------------------------------------------------------------------------------------------------
create or replace function public.plan_rez_hedefi_ic(p_sirket uuid, p_plan jsonb)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v_bk text := booking_anahtar(p_plan->>'booking_no');
  v_etd date := nullif(p_plan->>'etd', '')::date;
  v_bugun date := (now() at time zone 'Europe/Istanbul')::date;
  v_rid uuid := nullif(p_plan->>'rezervasyon_id', '')::uuid;
  v_kont integer := nullif(p_plan->>'konteyner', '')::integer;
  v_navlun numeric := nullif(p_plan->>'navlun_kont', '')::numeric;
  v_lokal numeric := nullif(p_plan->>'lokal_kont', '')::numeric;
  r public.rezervasyonlar%rowtype;
  d public.ihracat_dosyalari%rowtype;
  v_var boolean;
  v_say integer;
  v_pf text;
  v_did uuid;
  v_alanlar jsonb;
  v_tur text;
begin
  if v_bk is null then return jsonb_build_object('tur', 'yok'); end if;

  select x.* into r from rezervasyonlar x
  where x.company_id = p_sirket and (x.id = v_rid or booking_anahtar(x.booking_no) = v_bk)
  order by (x.id = v_rid) desc nulls last, x.olusturma_tarihi desc nulls last limit 1;
  v_var := found;

  if v_var then
    if coalesce(r.gemi_kalkis_tarihi, v_etd) < v_bugun - 1 then
      return jsonb_build_object('tur', 'yok', 'rezervasyon_id', r.id);
    end if;
    select count(*) into v_say from rezervasyonlar x where x.company_id = p_sirket and booking_anahtar(x.booking_no) = v_bk;
    select a.* into d from ihracat_dosyalari a where a.id = r.dosya_id and a.company_id = p_sirket;
    select coalesce(jsonb_agg(jsonb_build_object('alan', a.alan, 'kolon', a.kolon, 'eski', a.eski, 'yeni', a.yeni) order by a.sira), '[]'::jsonb)
      into v_alanlar
    from (values
      (1, 'Acente', 'acente_ismi', nullif(btrim(r.acente_ismi), ''), nullif(btrim(p_plan->>'acente'), '')),
      (2, 'Gemi', 'gemi_adi', nullif(btrim(r.gemi_adi), ''), nullif(btrim(p_plan->>'gemi'), '')),
      (3, 'Sefer', 'sefer_no', nullif(btrim(r.sefer_no), ''), nullif(btrim(p_plan->>'sefer'), '')),
      (4, 'Yükleme limanı', 'yuklenme_limani', nullif(btrim(r.yuklenme_limani), ''), nullif(btrim(p_plan->>'liman'), '')),
      (5, 'Boş ekipman alım yeri', 'ekipman_alim_yeri', nullif(btrim(r.ekipman_alim_yeri), ''), nullif(btrim(p_plan->>'ekipman'), '')),
      (6, 'Boş ekipman alım tarihi', 'ekipman_alim_tarihi', r.ekipman_alim_tarihi::text, nullif(p_plan->>'bos_ekipman_tarihi', '')::date::text),
      (7, 'Ardiyesiz giriş', 'ardiyesiz_giris', r.ardiyesiz_giris::text, nullif(p_plan->>'ardiyesiz_giris', '')::date::text),
      -- cut-off yerel saattir, UTC etiketiyle saklanir: UTC'de karsilastirilir
      (8, 'Talimat cut-off', 'talimat_cutoff', to_char(r.talimat_cutoff at time zone 'UTC', 'YYYY-MM-DD HH24:MI'),
          to_char(nullif(p_plan->>'talimat_cutoff', '')::timestamptz at time zone 'UTC', 'YYYY-MM-DD HH24:MI')),
      (9, 'Beyan cut-off', 'beyanname_cutoff', to_char(r.beyanname_cutoff at time zone 'UTC', 'YYYY-MM-DD HH24:MI'),
          to_char(nullif(p_plan->>'beyan_cutoff', '')::timestamptz at time zone 'UTC', 'YYYY-MM-DD HH24:MI')),
      (10, 'Konteyner adedi', 'konteyner_adedi', r.konteyner_adedi::text, case when v_say = 1 and v_kont > 0 then v_kont::text end),
      (11, 'Navlun (dosya)', 'dosya_navlun', d.navlun_tutari::text,
          case when d.id is not null and d.navlun_tutari is null and v_navlun > 0 then v_navlun::text end),
      (12, 'Lokal masraf (dosya)', 'dosya_lokal', d.lokal_masraf_tutari::text,
          case when d.id is not null and d.lokal_masraf_tutari is null and v_navlun > 0 and v_lokal >= 0 then v_lokal::text end)
    ) a(sira, alan, kolon, eski, yeni)
    where a.yeni is not null and a.yeni is distinct from a.eski;
    return jsonb_build_object('tur', case when jsonb_array_length(v_alanlar) > 0 then 'guncelle' else 'ayni' end,
      'rezervasyon_id', r.id, 'dosya_id', r.dosya_id, 'dosya_no', d.dosya_no, 'alanlar', v_alanlar);
  end if;

  -- Kart yok: olusturma adayi mi
  if v_etd is null or v_etd < v_bugun then return jsonb_build_object('tur', 'yok'); end if;
  if v_kont is null or v_kont < 1 then
    return jsonb_build_object('tur', 'yok', 'neden', 'Planda konteyner adedi yok; kart açılmadı.');
  end if;
  v_did := nullif(p_plan->>'dosya_id', '')::uuid;
  if v_did is not null then
    select a.* into d from ihracat_dosyalari a
    where a.id = v_did and a.company_id = p_sirket and a.durum = 'Açık'
      and not exists (select 1 from rezervasyonlar x where x.dosya_id = a.id and nullif(btrim(x.booking_no), '') is not null);
  end if;
  if d.id is null then
    v_pf := coalesce(
      (select s.proforma_no from siparis_defteri s where s.id = nullif(p_plan->>'siparis_id', '')::uuid and s.company_id = p_sirket),
      (select pf.proforma_no from proformalar pf where pf.id = nullif(p_plan->>'proforma_id', '')::uuid and pf.company_id = p_sirket),
      -- Excel siparis listesinde BL NO'su bu booking olan siparis (yukleme_plani_veri / Ana Panel ile ayni kural)
      (select s.proforma_no from siparis_defteri s where s.company_id = p_sirket and s.durum <> 'iptal' and s.bl_no is not null
         and exists (select 1 from regexp_split_to_table(s.bl_no, '\s*[,/;]\s*') t where booking_anahtar(t) = v_bk)
       order by (s.durum <> 'sevk_edildi') desc, s.updated_at desc limit 1));
    if v_pf is null then
      return jsonb_build_object('tur', 'yok', 'neden', 'Siparişi (proforma) bulunamadı; kart açılmadı.');
    end if;
    v_did := nullif(plan_bekleyen_aksiyonlari_ic(p_sirket, array[v_pf])->0->'dosya'->>'id', '')::uuid;
    if v_did is null then
      return jsonb_build_object('tur', 'yok', 'proforma_no', v_pf, 'neden', v_pf || ': açık ve rezervasyonsuz ihracat dosyası yok; kart açılmadı.');
    end if;
    select a.* into d from ihracat_dosyalari a where a.id = v_did and a.company_id = p_sirket;
  end if;

  select coalesce(jsonb_agg(jsonb_build_object('alan', a.alan, 'kolon', a.kolon, 'eski', null, 'yeni', a.yeni) order by a.sira), '[]'::jsonb)
    into v_alanlar
  from (values
    (0, 'Booking', 'booking_no', btrim(p_plan->>'booking_no')),
    (1, 'Acente', 'acente_ismi', nullif(btrim(p_plan->>'acente'), '')),
    (2, 'Gemi', 'gemi_adi', nullif(btrim(p_plan->>'gemi'), '')),
    (3, 'Sefer', 'sefer_no', nullif(btrim(p_plan->>'sefer'), '')),
    (4, 'Yükleme limanı', 'yuklenme_limani', nullif(btrim(p_plan->>'liman'), '')),
    (5, 'Boş ekipman alım yeri', 'ekipman_alim_yeri', nullif(btrim(p_plan->>'ekipman'), '')),
    (6, 'Boş ekipman alım tarihi', 'ekipman_alim_tarihi', nullif(p_plan->>'bos_ekipman_tarihi', '')::date::text),
    (7, 'Ardiyesiz giriş', 'ardiyesiz_giris', nullif(p_plan->>'ardiyesiz_giris', '')::date::text),
    (8, 'Talimat cut-off', 'talimat_cutoff', to_char(nullif(p_plan->>'talimat_cutoff', '')::timestamptz at time zone 'UTC', 'YYYY-MM-DD HH24:MI')),
    (9, 'Beyan cut-off', 'beyanname_cutoff', to_char(nullif(p_plan->>'beyan_cutoff', '')::timestamptz at time zone 'UTC', 'YYYY-MM-DD HH24:MI')),
    (10, 'Konteyner adedi', 'konteyner_adedi', v_kont::text),
    (11, 'ETD', 'gemi_kalkis_tarihi', v_etd::text),
    (12, 'Navlun (dosya)', 'dosya_navlun', case when d.navlun_tutari is null and v_navlun > 0 then v_navlun::text end),
    (13, 'Lokal masraf (dosya)', 'dosya_lokal', case when d.lokal_masraf_tutari is null and v_navlun > 0 and v_lokal >= 0 then v_lokal::text end)
  ) a(sira, alan, kolon, yeni)
  where a.yeni is not null;
  return jsonb_build_object('tur', 'olustur', 'dosya_id', d.id, 'dosya_no', d.dosya_no, 'proforma_no', coalesce(v_pf, d.proforma_no), 'alanlar', v_alanlar);
end;
$$;
revoke all on function public.plan_rez_hedefi_ic(uuid, jsonb) from public, anon, authenticated;

-- 3) uygula (yalniz aktarim) ------------------------------------------------------------------------------------------------------
create or replace function public.plan_rez_uygula_ic(p_sirket uuid, p_hedef jsonb, p_plan jsonb)
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_k jsonb := (select coalesce(jsonb_object_agg(a->>'kolon', a->>'yeni'), '{}'::jsonb) from jsonb_array_elements(coalesce(p_hedef->'alanlar', '[]'::jsonb)) a);
  v_did uuid := nullif(p_hedef->>'dosya_id', '')::uuid;
  v_rid uuid := nullif(p_hedef->>'rezervasyon_id', '')::uuid;
begin
  if p_hedef->>'tur' = 'guncelle' and v_rid is not null then
    update rezervasyonlar set
      acente_ismi = case when v_k ? 'acente_ismi' then btrim(p_plan->>'acente') else acente_ismi end,
      gemi_adi = case when v_k ? 'gemi_adi' then btrim(p_plan->>'gemi') else gemi_adi end,
      sefer_no = case when v_k ? 'sefer_no' then btrim(p_plan->>'sefer') else sefer_no end,
      yuklenme_limani = case when v_k ? 'yuklenme_limani' then btrim(p_plan->>'liman') else yuklenme_limani end,
      ekipman_alim_yeri = case when v_k ? 'ekipman_alim_yeri' then btrim(p_plan->>'ekipman') else ekipman_alim_yeri end,
      ekipman_alim_tarihi = case when v_k ? 'ekipman_alim_tarihi' then (p_plan->>'bos_ekipman_tarihi')::date else ekipman_alim_tarihi end,
      ardiyesiz_giris = case when v_k ? 'ardiyesiz_giris' then (p_plan->>'ardiyesiz_giris')::date else ardiyesiz_giris end,
      talimat_cutoff = case when v_k ? 'talimat_cutoff' then (p_plan->>'talimat_cutoff')::timestamptz else talimat_cutoff end,
      beyanname_cutoff = case when v_k ? 'beyanname_cutoff' then (p_plan->>'beyan_cutoff')::timestamptz else beyanname_cutoff end,
      konteyner_adedi = case when v_k ? 'konteyner_adedi' then (p_plan->>'konteyner')::integer else konteyner_adedi end,
      updated_by = auth.uid()
    where id = v_rid and company_id = p_sirket;
  elsif p_hedef->>'tur' = 'olustur' and v_did is not null then
    insert into rezervasyonlar (company_id, dosya_id, booking_no, gemi_adi, sefer_no, acente_ismi, gemi_kalkis_tarihi, talimat_cutoff,
      beyanname_cutoff, ekipman_alim_yeri, ekipman_alim_tarihi, yuklenme_limani, konteyner_adedi, ardiyesiz_giris)
    values (p_sirket, v_did, btrim(p_plan->>'booking_no'), nullif(btrim(p_plan->>'gemi'), ''), nullif(btrim(p_plan->>'sefer'), ''),
      nullif(btrim(p_plan->>'acente'), ''), nullif(p_plan->>'etd', '')::date, nullif(p_plan->>'talimat_cutoff', '')::timestamptz,
      nullif(p_plan->>'beyan_cutoff', '')::timestamptz, nullif(btrim(p_plan->>'ekipman'), ''), nullif(p_plan->>'bos_ekipman_tarihi', '')::date,
      nullif(btrim(p_plan->>'liman'), ''), (p_plan->>'konteyner')::integer, nullif(p_plan->>'ardiyesiz_giris', '')::date)
    returning id into v_rid;
  else
    return null;
  end if;
  if v_did is not null and (v_k ? 'dosya_navlun' or v_k ? 'dosya_lokal') then
    update ihracat_dosyalari set
      navlun_tutari = case when v_k ? 'dosya_navlun' and navlun_tutari is null then (v_k->>'dosya_navlun')::numeric else navlun_tutari end,
      lokal_masraf_tutari = case when v_k ? 'dosya_lokal' and lokal_masraf_tutari is null then (v_k->>'dosya_lokal')::numeric else lokal_masraf_tutari end
    where id = v_did and company_id = p_sirket;
  end if;
  return v_rid;
end;
$$;
revoke all on function public.plan_rez_uygula_ic(uuid, jsonb, jsonb) from public, anon, authenticated;

-- 4) onizleme -----------------------------------------------------------------------------------------------------------------------
create or replace function public.yukleme_plani_rez_onizle(p_satirlar jsonb)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v_sirket uuid := auth_company_id();
  v_satir jsonb;
  v_mevcut jsonb;
  v_plan jsonb;
  v_h jsonb;
  v_sonuc jsonb := '[]'::jsonb;
begin
  if auth.uid() is null or v_sirket is null or not ic_sayfa_yetkisi('proformalar') then
    raise exception 'Yetkiniz yok.';
  end if;
  if p_satirlar is null or jsonb_typeof(p_satirlar) <> 'array' or jsonb_array_length(p_satirlar) > 2000 then
    raise exception 'Geçersiz veri.';
  end if;
  for v_satir in select * from jsonb_array_elements(p_satirlar) loop
    continue when booking_anahtar(v_satir->>'booking_no') is null;
    select to_jsonb(p) into v_mevcut from sevkiyat_plani p
    where p.company_id = v_sirket and booking_anahtar(p.booking_no) = booking_anahtar(v_satir->>'booking_no')
    order by p.created_at limit 1;
    -- yukleme_plani_aktar kurali: Excel'de bos alan sistemdeki degeri silmez
    v_plan := coalesce(v_mevcut, '{}'::jsonb) || jsonb_strip_nulls(v_satir - 'kalemler' - 'satir');
    v_h := plan_rez_hedefi_ic(v_sirket, v_plan);
    if v_h->>'tur' in ('guncelle', 'olustur') or v_h ? 'neden' then
      v_sonuc := v_sonuc || jsonb_build_array(v_h || jsonb_build_object('booking_no', btrim(v_satir->>'booking_no'),
        'musteri', v_plan->>'musteri', 'konteyner', v_plan->'konteyner', 'etd', v_plan->>'etd'));
    end if;
  end loop;
  return v_sonuc;
end;
$$;
revoke all on function public.yukleme_plani_rez_onizle(jsonb) from public, anon;
grant execute on function public.yukleme_plani_rez_onizle(jsonb) to authenticated;

-- 5) aktarim (+ rezervasyon) --------------------------------------------------------------------------------------------------------
create or replace function public.yukleme_plani_aktar(p_dosya_adi text, p_satirlar jsonb, p_rez_haric text[])
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_sirket uuid := auth_company_id();
  v_satir jsonb;
  v_bk text;
  v_mevcut public.sevkiyat_plani%rowtype;
  v_eklenen int := 0;
  v_guncellenen int := 0;
  v_ayni int := 0;
  v_gorulen text[] := '{}';
  v_kalem jsonb;
  v_rez uuid;
  v_dosya uuid;
  v_yeni public.sevkiyat_plani%rowtype;
  -- 08.12.2026 rezervasyon
  v_haric text[] := array(select booking_anahtar(x) from unnest(coalesce(p_rez_haric, '{}'::text[])) x where booking_anahtar(x) is not null);
  v_pid uuid;
  v_plan jsonb;
  v_h jsonb;
  v_rez_guncellenen int := 0;
  v_rez_eklenen int := 0;
  v_rez_dosyalar uuid[] := '{}';
  v_rez_liste jsonb := '[]'::jsonb;
begin
  if auth.uid() is null or v_sirket is null or not ic_sayfa_yetkisi('proformalar') then
    raise exception 'Yetkiniz yok.';
  end if;
  if p_satirlar is null or jsonb_typeof(p_satirlar) <> 'array' then
    raise exception 'Geçersiz veri.';
  end if;
  if jsonb_array_length(p_satirlar) = 0 then
    raise exception 'Aktarılacak satır yok.';
  end if;
  if jsonb_array_length(p_satirlar) > 2000 then
    raise exception 'Bir seferde en fazla 2000 satır aktarılabilir.';
  end if;

  for v_satir in select * from jsonb_array_elements(p_satirlar) loop
    v_bk := btrim(coalesce(v_satir->>'booking_no', ''));
    if char_length(v_bk) < 3 or char_length(v_bk) > 60 then
      raise exception 'Geçersiz booking no: %', left(v_bk, 60);
    end if;
    if booking_anahtar(v_bk) = any(v_gorulen) then
      raise exception 'Aynı booking iki kez gönderildi: %', v_bk;
    end if;
    v_gorulen := v_gorulen || booking_anahtar(v_bk);
    if (v_satir ? 'hafta') and v_satir->>'hafta' is not null and ((v_satir->>'hafta')::int < 1 or (v_satir->>'hafta')::int > 53) then
      raise exception 'Geçersiz hafta: % (%)', v_satir->>'hafta', v_bk;
    end if;
    if (v_satir->>'konteyner') is not null and ((v_satir->>'konteyner')::int < 0 or (v_satir->>'konteyner')::int > 1000) then
      raise exception 'Geçersiz konteyner adedi (%)', v_bk;
    end if;
    v_kalem := case when jsonb_typeof(v_satir->'kalemler') = 'array' and jsonb_array_length(v_satir->'kalemler') between 1 and 20
                    then v_satir->'kalemler' else null end;

    select * into v_mevcut from sevkiyat_plani
      where company_id = v_sirket and booking_anahtar(booking_no) = booking_anahtar(v_bk)
      order by created_at limit 1 for update;

    if not found then
      -- ayni booking'li rezervasyon varsa bagla
      select r.id, r.dosya_id into v_rez, v_dosya from rezervasyonlar r
        where r.company_id = v_sirket and booking_anahtar(r.booking_no) = booking_anahtar(v_bk)
        order by r.olusturma_tarihi desc nulls last limit 1;
      insert into sevkiyat_plani (company_id, booking_no, hafta, hafta_baslik, yil, sira, musteri, cinsi, konteyner, varis_limani,
        cuval_markasi, ambalaj, acente, liman, ekipman, bos_ekipman_tarihi, ardiyesiz_giris, talimat_cutoff, beyan_cutoff,
        etd, gemi, sefer, kalemler, rezervasyon_id, dosya_id, kaynak)
      values (v_sirket, v_bk, (v_satir->>'hafta')::int, nullif(btrim(v_satir->>'hafta_baslik'), ''),
        coalesce((v_satir->>'yil')::int, extract(year from now())::int), (v_satir->>'sira')::int,
        nullif(btrim(v_satir->>'musteri'), ''), nullif(btrim(v_satir->>'cinsi'), ''), (v_satir->>'konteyner')::int,
        nullif(btrim(v_satir->>'varis_limani'), ''), nullif(btrim(v_satir->>'cuval_markasi'), ''), nullif(btrim(v_satir->>'ambalaj'), ''),
        nullif(btrim(v_satir->>'acente'), ''), nullif(btrim(v_satir->>'liman'), ''), nullif(btrim(v_satir->>'ekipman'), ''),
        (v_satir->>'bos_ekipman_tarihi')::date, (v_satir->>'ardiyesiz_giris')::date,
        (v_satir->>'talimat_cutoff')::timestamptz, (v_satir->>'beyan_cutoff')::timestamptz, (v_satir->>'etd')::date,
        nullif(btrim(v_satir->>'gemi'), ''), nullif(btrim(v_satir->>'sefer'), ''), v_kalem, v_rez, v_dosya, 'excel')
      returning id into v_pid;
      v_eklenen := v_eklenen + 1;
      v_rez := null; v_dosya := null;
    else
      v_pid := v_mevcut.id;
      v_yeni := v_mevcut;
      -- Excel'de bos hucre sistemdeki degeri silmez
      v_yeni.hafta := coalesce((v_satir->>'hafta')::int, v_mevcut.hafta);
      v_yeni.hafta_baslik := coalesce(nullif(btrim(v_satir->>'hafta_baslik'), ''), v_mevcut.hafta_baslik);
      v_yeni.yil := coalesce((v_satir->>'yil')::int, v_mevcut.yil);
      v_yeni.sira := coalesce((v_satir->>'sira')::int, v_mevcut.sira);
      v_yeni.musteri := coalesce(nullif(btrim(v_satir->>'musteri'), ''), v_mevcut.musteri);
      v_yeni.cinsi := coalesce(nullif(btrim(v_satir->>'cinsi'), ''), v_mevcut.cinsi);
      v_yeni.konteyner := coalesce((v_satir->>'konteyner')::int, v_mevcut.konteyner);
      v_yeni.varis_limani := coalesce(nullif(btrim(v_satir->>'varis_limani'), ''), v_mevcut.varis_limani);
      v_yeni.cuval_markasi := coalesce(nullif(btrim(v_satir->>'cuval_markasi'), ''), v_mevcut.cuval_markasi);
      v_yeni.ambalaj := coalesce(nullif(btrim(v_satir->>'ambalaj'), ''), v_mevcut.ambalaj);
      v_yeni.acente := coalesce(nullif(btrim(v_satir->>'acente'), ''), v_mevcut.acente);
      v_yeni.liman := coalesce(nullif(btrim(v_satir->>'liman'), ''), v_mevcut.liman);
      v_yeni.ekipman := coalesce(nullif(btrim(v_satir->>'ekipman'), ''), v_mevcut.ekipman);
      v_yeni.bos_ekipman_tarihi := coalesce((v_satir->>'bos_ekipman_tarihi')::date, v_mevcut.bos_ekipman_tarihi);
      v_yeni.ardiyesiz_giris := coalesce((v_satir->>'ardiyesiz_giris')::date, v_mevcut.ardiyesiz_giris);
      v_yeni.talimat_cutoff := coalesce((v_satir->>'talimat_cutoff')::timestamptz, v_mevcut.talimat_cutoff);
      v_yeni.beyan_cutoff := coalesce((v_satir->>'beyan_cutoff')::timestamptz, v_mevcut.beyan_cutoff);
      v_yeni.etd := coalesce((v_satir->>'etd')::date, v_mevcut.etd);
      v_yeni.gemi := coalesce(nullif(btrim(v_satir->>'gemi'), ''), v_mevcut.gemi);
      v_yeni.sefer := coalesce(nullif(btrim(v_satir->>'sefer'), ''), v_mevcut.sefer);
      v_yeni.kalemler := coalesce(v_kalem, v_mevcut.kalemler);
      if v_mevcut.rezervasyon_id is null then
        select r.id, r.dosya_id into v_rez, v_dosya from rezervasyonlar r
          where r.company_id = v_sirket and booking_anahtar(r.booking_no) = booking_anahtar(v_bk)
          order by r.olusturma_tarihi desc nulls last limit 1;
        v_yeni.rezervasyon_id := v_rez;
        v_yeni.dosya_id := coalesce(v_mevcut.dosya_id, v_dosya);
        v_rez := null; v_dosya := null;
      end if;

      if row(v_yeni.hafta, v_yeni.hafta_baslik, v_yeni.yil, v_yeni.sira, v_yeni.musteri, v_yeni.cinsi, v_yeni.konteyner, v_yeni.varis_limani,
             v_yeni.cuval_markasi, v_yeni.ambalaj, v_yeni.acente, v_yeni.liman, v_yeni.ekipman, v_yeni.bos_ekipman_tarihi, v_yeni.ardiyesiz_giris,
             v_yeni.talimat_cutoff, v_yeni.beyan_cutoff, v_yeni.etd, v_yeni.gemi, v_yeni.sefer, v_yeni.kalemler, v_yeni.rezervasyon_id, v_yeni.dosya_id)
         is not distinct from
         row(v_mevcut.hafta, v_mevcut.hafta_baslik, v_mevcut.yil, v_mevcut.sira, v_mevcut.musteri, v_mevcut.cinsi, v_mevcut.konteyner, v_mevcut.varis_limani,
             v_mevcut.cuval_markasi, v_mevcut.ambalaj, v_mevcut.acente, v_mevcut.liman, v_mevcut.ekipman, v_mevcut.bos_ekipman_tarihi, v_mevcut.ardiyesiz_giris,
             v_mevcut.talimat_cutoff, v_mevcut.beyan_cutoff, v_mevcut.etd, v_mevcut.gemi, v_mevcut.sefer, v_mevcut.kalemler, v_mevcut.rezervasyon_id, v_mevcut.dosya_id) then
        v_ayni := v_ayni + 1;
      else
        update sevkiyat_plani set
          hafta = v_yeni.hafta, hafta_baslik = v_yeni.hafta_baslik, yil = v_yeni.yil, sira = v_yeni.sira, musteri = v_yeni.musteri,
          cinsi = v_yeni.cinsi, konteyner = v_yeni.konteyner, varis_limani = v_yeni.varis_limani, cuval_markasi = v_yeni.cuval_markasi,
          ambalaj = v_yeni.ambalaj, acente = v_yeni.acente, liman = v_yeni.liman, ekipman = v_yeni.ekipman,
          bos_ekipman_tarihi = v_yeni.bos_ekipman_tarihi, ardiyesiz_giris = v_yeni.ardiyesiz_giris, talimat_cutoff = v_yeni.talimat_cutoff,
          beyan_cutoff = v_yeni.beyan_cutoff, etd = v_yeni.etd, gemi = v_yeni.gemi, sefer = v_yeni.sefer, kalemler = v_yeni.kalemler,
          rezervasyon_id = v_yeni.rezervasyon_id, dosya_id = v_yeni.dosya_id, updated_at = now()
        where id = v_mevcut.id;
        v_guncellenen := v_guncellenen + 1;
      end if;
    end if;

    -- 08.12.2026: plan esas -> rezervasyon karti (onizlemede kaldirilan booking'ler haric)
    if not (booking_anahtar(v_bk) = any(v_haric)) then
      select to_jsonb(p) into v_plan from sevkiyat_plani p where p.id = v_pid;
      v_h := plan_rez_hedefi_ic(v_sirket, v_plan);
      if v_h->>'tur' in ('guncelle', 'olustur') and plan_rez_uygula_ic(v_sirket, v_h, v_plan) is not null then
        if v_h->>'tur' = 'olustur' then v_rez_eklenen := v_rez_eklenen + 1; else v_rez_guncellenen := v_rez_guncellenen + 1; end if;
        if (v_h->>'tur' = 'olustur' or exists (select 1 from jsonb_array_elements(v_h->'alanlar') a where a->>'kolon' = 'konteyner_adedi'))
           and nullif(v_h->>'dosya_id', '') is not null then
          v_rez_dosyalar := v_rez_dosyalar || (v_h->>'dosya_id')::uuid;
        end if;
        v_rez_liste := v_rez_liste || jsonb_build_array(jsonb_build_object('booking_no', v_bk, 'tur', v_h->>'tur', 'dosya_no', v_h->>'dosya_no'));
      end if;
    end if;
  end loop;

  insert into sevkiyat_plani_aktarimlari (company_id, dosya_adi, yukleyen, yukleyen_id, eklenen, guncellenen, ayni, ozet)
  values (v_sirket, left(p_dosya_adi, 200), auth.jwt()->>'email', auth.uid(), v_eklenen, v_guncellenen, v_ayni,
          jsonb_build_object('satir', jsonb_array_length(p_satirlar), 'rez_guncellenen', v_rez_guncellenen, 'rez_eklenen', v_rez_eklenen,
                             'rez', v_rez_liste));

  return jsonb_build_object('eklenen', v_eklenen, 'guncellenen', v_guncellenen, 'ayni', v_ayni,
    'rez_guncellenen', v_rez_guncellenen, 'rez_eklenen', v_rez_eklenen,
    'rez_dosyalar', to_jsonb(array(select distinct x from unnest(v_rez_dosyalar) x)), 'rez', v_rez_liste);
end;
$$;
revoke all on function public.yukleme_plani_aktar(text, jsonb, text[]) from public, anon;
grant execute on function public.yukleme_plani_aktar(text, jsonb, text[]) to authenticated;

-- Eski 2 parametreli cagri (yayindaki ekran) ayni isi yapar: silinmez, yeni fonksiyona yonlendirilir (onizlemede kaldirilan yok)
create or replace function public.yukleme_plani_aktar(p_dosya_adi text, p_satirlar jsonb)
returns jsonb
language sql security definer set search_path = public as $$
  select public.yukleme_plani_aktar(p_dosya_adi, p_satirlar, null::text[]);
$$;
revoke all on function public.yukleme_plani_aktar(text, jsonb) from public, anon;
grant execute on function public.yukleme_plani_aktar(text, jsonb) to authenticated;

-- 6) navlun bekleyenler + kayit -----------------------------------------------------------------------------------------------------
create or replace function public.plan_navlun_bekleyenler()
returns table(plan_id uuid, booking_no text, musteri text, varis_limani text, acente text, konteyner integer, etd date,
  dosya_id uuid, dosya_no text, para text, lokal numeric, bildirim_tarihi timestamptz)
language plpgsql stable security definer set search_path = public as $$
declare
  v_sirket uuid := auth_company_id();
  v_bugun date := (now() at time zone 'Europe/Istanbul')::date;
begin
  if auth.uid() is null or v_sirket is null or not ic_sayfa_yetkisi('proformalar') then
    raise exception 'Yetkiniz yok.';
  end if;
  return query
    select p.id, p.booking_no, p.musteri, coalesce(p.varis_limani, d.varis_limani), coalesce(nullif(btrim(r.acente_ismi), ''), p.acente),
      coalesce(r.konteyner_adedi, p.konteyner), coalesce(r.gemi_kalkis_tarihi, p.etd), d.id, d.dosya_no,
      case when d.id is not null then coalesce(nullif(d.para_birimi, ''), 'USD') else coalesce(nullif(p.navlun_para, ''), 'USD') end,
      case when d.id is not null then d.lokal_masraf_tutari else p.lokal_kont end,
      p.navlun_bildirim_tarihi
    from sevkiyat_plani p
      left join rezervasyonlar r on r.id = p.rezervasyon_id and r.company_id = v_sirket
      left join ihracat_dosyalari d on d.id = coalesce(r.dosya_id, p.dosya_id) and d.company_id = v_sirket
    where p.company_id = v_sirket and booking_anahtar(p.booking_no) is not null
      and coalesce(r.gemi_kalkis_tarihi, p.etd) >= v_bugun - 7
      -- FOB / FCA / FAS / EXW: navlunu alici oder (lib/teslim-sekli.ts ile ayni kural)
      and case when d.id is not null
               then d.navlun_tutari is null and coalesce(upper(d.teslim_sekli), '') !~ '\m(FOB|FCA|FAS|EXW)\M'
               else p.navlun_kont is null end
    order by coalesce(r.gemi_kalkis_tarihi, p.etd), p.musteri, p.booking_no;
end;
$$;
revoke all on function public.plan_navlun_bekleyenler() from public, anon;
grant execute on function public.plan_navlun_bekleyenler() to authenticated;

create or replace function public.plan_navlun_kaydet(p_plan_id uuid, p_navlun numeric, p_lokal numeric, p_para text default 'USD')
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_sirket uuid := auth_company_id();
  p public.sevkiyat_plani%rowtype;
  d public.ihracat_dosyalari%rowtype;
  v_para text := upper(btrim(coalesce(p_para, 'USD')));
begin
  if auth.uid() is null or v_sirket is null or not ic_sayfa_yetkisi('proformalar') then
    raise exception 'Yetkiniz yok.';
  end if;
  if p_navlun is null or p_navlun <= 0 or p_navlun >= 100000 then raise exception 'Navlun tutarı geçersiz.'; end if;
  if p_lokal is null or p_lokal < 0 or p_lokal >= 100000 then raise exception 'Lokal masraf geçersiz.'; end if;
  select * into p from sevkiyat_plani where id = p_plan_id and company_id = v_sirket for update;
  if not found then raise exception 'Plan satırı bulunamadı.'; end if;
  select a.* into d from ihracat_dosyalari a
  where a.company_id = v_sirket and a.id = coalesce((select r.dosya_id from rezervasyonlar r where r.id = p.rezervasyon_id and r.company_id = v_sirket), p.dosya_id);
  if d.id is not null then
    v_para := coalesce(nullif(d.para_birimi, ''), 'USD');
    update ihracat_dosyalari set navlun_tutari = p_navlun, lokal_masraf_tutari = p_lokal where id = d.id;
  elsif v_para not in ('USD', 'EUR') then
    raise exception 'Para birimi USD ya da EUR olmalı.';
  end if;
  update sevkiyat_plani set navlun_kont = p_navlun, lokal_kont = p_lokal, navlun_para = v_para, navlun_kaynak = 'elle',
    navlun_giren = lower(coalesce(auth.jwt()->>'email', '')), navlun_tarihi = now(), updated_at = now()
  where id = p.id;
  return jsonb_build_object('booking_no', p.booking_no, 'dosya_no', d.dosya_no, 'para', v_para);
end;
$$;
revoke all on function public.plan_navlun_kaydet(uuid, numeric, numeric, text) from public, anon;
grant execute on function public.plan_navlun_kaydet(uuid, numeric, numeric, text) to authenticated;

