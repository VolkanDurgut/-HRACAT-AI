-- ============================================================================
-- ARAC ATAMA: urun adi proformadan (02.12.2026, ayni gun ikinci adim)
-- ============================================================================
-- Kullanici: "Urun isimleri onemli rol oynuyor. Kesin dogru oldugundan emin oldugumuz proformalardan cekilebilir."
-- Kesin eslesme sirasi: (1) plan satiri Siparis Listesi satirina BAGLI (sevkiyat_plani.siparis_id) -> o proformanin urunu;
-- (2) Siparis Listesi'nde BL sutunu bu booking'i BIREBIR iceren satir(lar) ve hepsinde AYNI urun -> o urun;
-- (3) rezervasyonlu dosyanin urun tanimi; (4) plandaki cinsi. 'plan_cinsi' her zaman doner: panel farki gosterir
-- (or. plan "Baker Plus", proforma "PREMIUM QUALITY WHEAT FLOUR"). Yalniz fonksiyon; kayit degismez.
-- ============================================================================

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
      public.arac_atama_kalan(v_sirket, p.ba) as kalan
    from plan p
  )
  select jsonb_build_object(
    'tarih', p_tarih,
    'onay_yetkisi', ic_sayfa_yetkisi('ihracatlar'),
    'is_emirleri', coalesce((select jsonb_agg(jsonb_build_object(
        'anahtar', z.ba, 'booking_no', z.booking_no, 'musteri', z.musteri, 'varis', z.varis_limani, 'adet', z.konteyner,
        'urun', coalesce(z.urun_proforma, z.urun_bl, z.urun_dosya, z.cinsi),
        'urun_kaynak', case when coalesce(z.urun_proforma, z.urun_bl) is not null then 'proforma' when z.urun_dosya is not null then 'dosya' else 'plan' end,
        'plan_cinsi', z.cinsi,
        'proforma_no', coalesce(z.proforma_bagli, z.proforma_bl, z.proforma_no),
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
