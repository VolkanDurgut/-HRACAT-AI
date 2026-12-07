-- 08.12.2026 ANA PANEL: REZERVASYONU GIRILEN IS EMRI AKTIF + HAZIR SEVKIYAT
-- Kullanici: "Rezervasyonu girilen yani kaydedilen ana panelde is emri otomatik aktif hale gelmeli. Hazir sevkiyat acilabilir
-- halde olmalı." Karar: "Tek satir + hazir dugme" - booking girilince siparis "rezervasyon bekliyor"dan duser, "Rezervasyonlu"da
-- tek satir kalir; dosyasi yoksa "Sevkiyat ac" / "Dosya ac" (booking ve konteyner dolu), acik dosyasi varsa rezervasyon karta
-- otomatik yazilir.
--
--  1) plan_rez_hedefi_ic: ETD'siz (yalniz ardiyesiz giris / bos ekipman tarihi olan) booking de kart acabilir (tarih bugun / sonra).
--  2) plan_rezervasyonu_karta_yaz(dosya, booking): booking'le acilan dosyada (/dosya/<id>?booking=&fcl=) rezervasyon kartini yukleme
--     planindan yazar (kural plan_rez_hedefi_ic; yalniz KART ACMA, yalniz bu dosyaya). Dosya sayfasi kart yoksa once bunu dener;
--     olmazsa eski davranis (booking'li form acilir).
--  3) panel_is_emirleri: (a) ETD'siz booking de "Rezervasyonlu"da (ardiyesiz giris / bos ekipman tarihi son 7 gun ve sonrasi);
--     (b) "Rezervasyonlu" satirin acik (rezervasyonsuz) dosyasi "On odemesi alinmis - rezervasyon bekliyor"da ikinci kez gosterilmez.
-- Yazma yalniz kullanicinin acmasiyla (dosya sayfasi) ya da Excel aktarimiyla; bu migration kayit degistirmez.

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
  -- 08.12.2026: ETD'siz (yalniz ardiyesiz / bos ekipman tarihli) elle girilen rezervasyon da karta yazilir
  if coalesce(v_etd, nullif(p_plan->>'ardiyesiz_giris', '')::date, nullif(p_plan->>'bos_ekipman_tarihi', '')::date) is null
     or coalesce(v_etd, nullif(p_plan->>'ardiyesiz_giris', '')::date, nullif(p_plan->>'bos_ekipman_tarihi', '')::date) < v_bugun then
    return jsonb_build_object('tur', 'yok');
  end if;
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

create or replace function public.plan_rezervasyonu_karta_yaz(p_dosya_id uuid, p_booking text)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_sirket uuid := auth_company_id();
  v_plan jsonb;
  v_h jsonb;
  v_rid uuid;
begin
  if auth.uid() is null or v_sirket is null or not ic_sayfa_yetkisi('proformalar') then
    raise exception 'Yetkiniz yok.';
  end if;
  if booking_anahtar(p_booking) is null or p_dosya_id is null then
    return jsonb_build_object('yazildi', false, 'neden', 'Booking yok.');
  end if;
  perform 1 from ihracat_dosyalari d where d.id = p_dosya_id and d.company_id = v_sirket for update;
  if not found then return jsonb_build_object('yazildi', false, 'neden', 'Dosya bulunamadı.'); end if;
  select to_jsonb(p) into v_plan from sevkiyat_plani p
  where p.company_id = v_sirket and booking_anahtar(p.booking_no) = booking_anahtar(p_booking)
  order by p.created_at limit 1;
  if v_plan is null then return jsonb_build_object('yazildi', false, 'neden', 'Booking yükleme planında yok.'); end if;
  -- Bu dosya hedeflenir (kullanici dosyayi bu booking icin acti)
  v_h := plan_rez_hedefi_ic(v_sirket, v_plan || jsonb_build_object('dosya_id', p_dosya_id, 'rezervasyon_id', null));
  if v_h->>'tur' <> 'olustur' or nullif(v_h->>'dosya_id', '')::uuid is distinct from p_dosya_id then
    return jsonb_build_object('yazildi', false, 'neden', coalesce(v_h->>'neden', 'Kart yazılamadı (booking başka kartta ya da dosya rezervasyonlu).'));
  end if;
  v_rid := plan_rez_uygula_ic(v_sirket, v_h, v_plan);
  return jsonb_build_object('yazildi', v_rid is not null, 'rezervasyon_id', v_rid, 'dosya_no', v_h->>'dosya_no', 'alanlar', v_h->'alanlar');
end;
$$;
revoke all on function public.plan_rezervasyonu_karta_yaz(uuid, text) from public, anon;
grant execute on function public.plan_rezervasyonu_karta_yaz(uuid, text) to authenticated;

-- 3) Ana Panel is emirleri (canli tanim + iki degisiklik; isaretli) ----------------------------------------------------------------
create or replace function public.panel_is_emirleri()
returns jsonb
language plpgsql stable security definer set search_path = public as $function$
declare
  v_sirket uuid := auth_company_id();
  v_satirlar jsonb;
begin
  if auth.uid() is null or v_sirket is null or not (ic_sayfa_yetkisi('panel') or ic_sayfa_yetkisi('proformalar')) then
    raise exception 'Yetkiniz yok.';
  end if;

  with p as (
    select * from yukleme_plani_veri(v_sirket)
  ), r as (
    select p.*,
      (select s.proforma_no from siparis_defteri s
       where s.company_id = v_sirket and s.durum <> 'sevk_edildi'
         and exists (select 1 from regexp_split_to_table(coalesce(s.bl_no, ''), '\s*[,/;]\s*') t where booking_anahtar(t) = booking_anahtar(p.booking_no))
       order by s.updated_at desc limit 1) as liste_pf,
      exists (select 1 from siparis_defteri s
              where s.company_id = v_sirket and s.durum = 'sevk_edildi'
                and exists (select 1 from regexp_split_to_table(coalesce(s.bl_no, ''), '\s*[,/;]\s*') t where booking_anahtar(t) = booking_anahtar(p.booking_no))) as sevk
    from p
    where p.kaynak = 'excel' and p.dosya_no is null and nullif(btrim(p.booking_no), '') is not null
      -- 08.12.2026 (a): ETD'siz booking (yalniz ardiyesiz giris / bos ekipman tarihi girilmis) de is emri olur
      and coalesce(p.etd, p.ardiyesiz_giris, p.bos_ekipman_tarihi) >= current_date - 7
      and not exists (select 1 from rezervasyonlar x where x.company_id = v_sirket and booking_anahtar(x.booking_no) = booking_anahtar(p.booking_no))
  ), rez_dosyalari as (
    -- 08.12.2026 (b): Rezervasyonlu satirin acik, rezervasyonsuz dosyasi (Rezervasyon Bekleyen / Ana Panel ile ayni kural)
    select nullif(plan_bekleyen_aksiyonlari_ic(v_sirket, array[coalesce(nullif(btrim(r.proforma_no), ''), r.liste_pf)])->0->'dosya'->>'id', '')::uuid as dosya_id
    from r where not r.sevk and coalesce(nullif(btrim(r.proforma_no), ''), r.liste_pf) is not null
  ), birlesik as (
    select 'rezervasyonlu'::text as tur, r.anahtar, r.musteri, coalesce(nullif(btrim(r.proforma_no), ''), r.liste_pf) as proforma_no,
           r.booking_no, r.konteyner, r.cinsi, r.varis_limani, r.cuval_markasi, r.ambalaj, r.acente, r.liman, r.ekipman,
           r.bos_ekipman_tarihi, r.ardiyesiz_giris, r.talimat_cutoff, r.beyan_cutoff, r.etd, r.gemi, r.sefer
    from r where not r.sevk
    union all
    select 'on_odeme', p.anahtar, p.musteri, p.proforma_no, null, p.konteyner, p.cinsi, p.varis_limani, p.cuval_markasi, p.ambalaj,
           null, null, null, null, null, null, null, null, null, null
    from p where p.kaynak = 'siparis'
      and not (p.dosya_id is not null and p.dosya_id in (select z.dosya_id from rez_dosyalari z where z.dosya_id is not null))
  )
  select coalesce(jsonb_agg(jsonb_build_object(
      'tur', b.tur, 'anahtar', b.anahtar, 'musteri', b.musteri, 'proforma_no', b.proforma_no, 'booking_no', b.booking_no,
      'konteyner', b.konteyner, 'cinsi', b.cinsi, 'varis_limani', b.varis_limani, 'cuval_markasi', b.cuval_markasi, 'ambalaj', b.ambalaj,
      'acente', b.acente, 'liman', b.liman, 'ekipman', b.ekipman, 'bos_ekipman_tarihi', b.bos_ekipman_tarihi,
      'ardiyesiz_giris', b.ardiyesiz_giris, 'talimat_cutoff', b.talimat_cutoff, 'beyan_cutoff', b.beyan_cutoff,
      'etd', b.etd, 'gemi', b.gemi, 'sefer', b.sefer,
      -- on odeme: proformanin kendi anahtari, yoksa eslestirilmis sistem proformasininki (siparis_eslesmeleri)
      'on_odeme_tarihi', (select o.tarih from siparis_on_odemeler o
                          where o.company_id = v_sirket and o.alindi
                            and o.proforma_anahtar in (siparis_anahtar(b.proforma_no),
                              (select siparis_anahtar(e.proforma_anahtar) from siparis_eslesmeleri e join siparis_defteri s on s.id = e.defter_id
                               where e.company_id = v_sirket and s.company_id = v_sirket and siparis_anahtar(s.proforma_no) = siparis_anahtar(b.proforma_no)
                               order by e.created_at desc limit 1))
                          order by (o.proforma_anahtar = siparis_anahtar(b.proforma_no)) desc limit 1))
      order by b.tur desc, b.etd nulls last, b.musteri), '[]'::jsonb)
  into v_satirlar
  from birlesik b;

  return jsonb_build_object(
    'satirlar', v_satirlar,
    'aksiyonlar', public.plan_bekleyen_aksiyonlari_ic(v_sirket,
      array(select distinct e->>'proforma_no' from jsonb_array_elements(v_satirlar) e where nullif(e->>'proforma_no', '') is not null)));
end; $function$;
