-- ============================================================================
-- SATIN ALMA: ONAYLI KALEMI IPTAL ETME (05.12.2026)
-- ----------------------------------------------------------------------------
-- Kullanici: "Nevresim takimi icin onay gondermistik fakat gerek kalmadi. Bu boyle kalmamali. Iptal butonu
-- olsaydi mesela nevresim takimina iptal derdik ve teslim tamamlandi olarak gozukurdu."
--
-- Onaylanmis ama TESLIM EDILMEMIS bir kalem "Iptal" edilebilir (neden zorunlu). Iptal edilen kalem:
--   - teslim bekleyen sayilmaz; fisin geri kalani teslim edildiyse fis "tamamlandi" olur,
--   - teslim edildi olarak ISARETLENEMEZ (once iptal geri alinir),
--   - sepete "onceden onayli kalem" olarak eklenemez,
--   - geri alinabilir (iptal bilgisi silinir, kalem yeniden teslim bekler).
-- Karar (onaylandi) DEGISMEZ: Burak Bey'in onayi kayitta kalir; iptal ayri alanlarda tutulur.
-- Yetki: yalniz satin alma sayfa yetkisi olan kullanici (sa_yetki_kontrol). Departman fis sayfasi iptal edemez, gorur.
--
-- Mevcut fonksiyonlar (sa_cek_uygula, sa_liste_json, sa_token_bilgi, sa_sepet_duzelt) ELLE YENIDEN YAZILMAZ:
-- canlidaki tanim okunur, yalniz gereken satir degistirilir; degisiklik tutmazsa migration HATA verip durur.
-- ============================================================================

alter table public.satin_alma_kalemleri
  add column if not exists iptal_zamani timestamptz,
  add column if not exists iptal_eden text,
  add column if not exists iptal_nedeni text;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'satin_alma_kalemleri_iptal_chk') then
    alter table public.satin_alma_kalemleri add constraint satin_alma_kalemleri_iptal_chk
      check (iptal_zamani is null or (karar = 'onaylandi' and not alindi and iptal_nedeni is not null));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'satin_alma_kalemleri_iptal_nedeni_chk') then
    alter table public.satin_alma_kalemleri add constraint satin_alma_kalemleri_iptal_nedeni_chk
      check (iptal_nedeni is null or char_length(iptal_nedeni) between 2 and 300);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'satin_alma_kalemleri_iptal_eden_chk') then
    alter table public.satin_alma_kalemleri add constraint satin_alma_kalemleri_iptal_eden_chk
      check (iptal_eden is null or char_length(iptal_eden) <= 120);
  end if;
end $$;

comment on column public.satin_alma_kalemleri.iptal_zamani is
  'Onayli kalem iptal edildi (05.12.2026; gerek kalmadi vb.). Dolu = teslim beklemez. Yazma yalniz sa_kalem_iptal.';

-- Canlidaki fonksiyon tanimini okuyup tek yerini degistirir; eslesmezse durur.
create or replace function pg_temp.yamala(p_fonksiyon regprocedure, p_eski text, p_yeni text)
returns void language plpgsql as $$
declare
  v_tanim text := pg_get_functiondef(p_fonksiyon);
  v_sayi int := (length(v_tanim) - length(replace(v_tanim, p_eski, ''))) / greatest(length(p_eski), 1);
begin
  if v_sayi <> 1 then
    raise exception 'Yama uygulanamadi: % icinde aranan metin % kez bulundu (1 olmali).', p_fonksiyon, v_sayi;
  end if;
  execute replace(v_tanim, p_eski, p_yeni);
end $$;

-- 1) Teslim isaretleme: iptal edilmis kalem isaretlenemez; kalan sayiminda iptal sayilmaz
select pg_temp.yamala('public.sa_cek_uygula(uuid, uuid, boolean, text)'::regprocedure,
  'where id = p_kalem_id and liste_id = p_liste_id and karar = ''onaylandi'';',
  'where id = p_kalem_id and liste_id = p_liste_id and karar = ''onaylandi'' and iptal_zamani is null;');
select pg_temp.yamala('public.sa_cek_uygula(uuid, uuid, boolean, text)'::regprocedure,
  '''Kalem bulunamadı ya da onaylanmamış.''',
  '''Kalem bulunamadı, onaylanmamış ya da iptal edilmiş.''');
select pg_temp.yamala('public.sa_cek_uygula(uuid, uuid, boolean, text)'::regprocedure,
  'where k.liste_id = p_liste_id and k.karar = ''onaylandi'' and not k.alindi;',
  'where k.liste_id = p_liste_id and k.karar = ''onaylandi'' and not k.alindi and k.iptal_zamani is null;');

-- 2) Liste JSON'u (fis sayfasi, departman gecmisi): iptal alanlari
select pg_temp.yamala('public.sa_liste_json(uuid)'::regprocedure,
  '''onay_miktar'', k.onay_miktar, ''onay_notu'', k.onay_notu)',
  '''onay_miktar'', k.onay_miktar, ''onay_notu'', k.onay_notu,
        ''iptal_zamani'', k.iptal_zamani, ''iptal_eden'', k.iptal_eden, ''iptal_nedeni'', k.iptal_nedeni)');

-- 3) Departman talep sayfasi (onaylananlar): iptal alanlari
select pg_temp.yamala('public.sa_token_bilgi(text)'::regprocedure,
  '''onay_miktar'', k.onay_miktar, ''onay_notu'', k.onay_notu) as j',
  '''onay_miktar'', k.onay_miktar, ''onay_notu'', k.onay_notu,
                     ''iptal_zamani'', k.iptal_zamani, ''iptal_nedeni'', k.iptal_nedeni) as j');

-- 4) Sepet: iptal edilmis kalem "onceden onayli" eklenemez
select pg_temp.yamala('public.sa_sepet_duzelt(jsonb, uuid, boolean)'::regprocedure,
  'and coalesce(k.alindi, false) = false',
  'and coalesce(k.alindi, false) = false and k.iptal_zamani is null');

-- 5) Iptal / iptali geri al
create or replace function public.sa_kalem_iptal(p_kalem_id uuid, p_iptal boolean, p_neden text default null)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_sirket uuid := public.sa_yetki_kontrol();
  v_liste uuid;
  v_cek text;
  v_kalan int;
  v_neden text := nullif(left(regexp_replace(btrim(coalesce(p_neden, '')), '\s+', ' ', 'g'), 300), '');
  k public.satin_alma_kalemleri%rowtype;
begin
  select x.liste_id into v_liste from public.satin_alma_kalemleri x
   where x.id = p_kalem_id and x.company_id = v_sirket;
  if v_liste is null then
    raise exception 'Kalem bulunamadı.' using errcode = 'P0002';
  end if;
  select l.cek_durumu into v_cek from public.satin_alma_listeleri l where l.id = v_liste for update;
  select x.* into k from public.satin_alma_kalemleri x where x.id = p_kalem_id for update;
  if v_cek is null then
    raise exception 'Bu kalemin onaylı fişi yok.' using errcode = 'P0002';
  end if;
  if k.karar <> 'onaylandi' then
    raise exception 'Yalnız onaylanmış kalem iptal edilebilir.' using errcode = '23514';
  end if;

  if coalesce(p_iptal, false) then
    if k.alindi then
      raise exception 'Teslim edilmiş kalem iptal edilemez; önce teslimi geri alın.' using errcode = '23514';
    end if;
    if v_neden is null or char_length(v_neden) < 2 then
      raise exception 'İptal nedenini yazın.' using errcode = '23514';
    end if;
    update public.satin_alma_kalemleri
       set iptal_zamani = now(),
           iptal_eden = left(lower(nullif(coalesce(auth.jwt() ->> 'email', ''), '')), 120),
           iptal_nedeni = v_neden
     where id = p_kalem_id;
  else
    update public.satin_alma_kalemleri
       set iptal_zamani = null, iptal_eden = null, iptal_nedeni = null
     where id = p_kalem_id;
  end if;

  select count(*) into v_kalan from public.satin_alma_kalemleri x
   where x.liste_id = v_liste and x.karar = 'onaylandi' and not x.alindi and x.iptal_zamani is null;
  update public.satin_alma_listeleri
     set cek_durumu = case when v_kalan = 0 then 'tamamlandi' else 'aktif' end,
         cek_tamamlanma = case when v_kalan = 0 then coalesce(cek_tamamlanma, now()) end
   where id = v_liste;
  return public.sa_liste_json(v_liste);
end; $$;

revoke all on function public.sa_kalem_iptal(uuid, boolean, text) from public, anon;
grant execute on function public.sa_kalem_iptal(uuid, boolean, text) to authenticated, service_role;
