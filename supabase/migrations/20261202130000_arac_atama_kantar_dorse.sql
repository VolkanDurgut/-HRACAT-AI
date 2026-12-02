-- ============================================================================
-- Arac Atama v2 ek (02.12.2026)
--  1) Kantar eslesmesi: kantar bazi tartimlarda cekici yerine DORSE plakasini
--     yaziyor (30.11 / 01.12 e-irsaliyeleriyle dogrulandi). Filo kartindaki
--     "bugun kantar" sayisi cekici VEYA dorse plakasiyla eslesir.
--  2) Sofor ekrani: "Arac N" yerine plaka (ekipman_token_bilgi -> 'plaka').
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
      from public.arac_filosu f
      left join lateral (select sum(k2.adet)::int adet, sum(k2.kg) kg from kantar k2
                          where k2.plaka = f.plaka or (f.dorse_plaka is not null and k2.plaka = f.dorse_plaka)) kt on true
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
    'booking_no', v_a.booking_no, 'tarih', v_a.tarih, 'kapasite', v_a.kapasite, 'depo', v_a.depo, 'arac_no', v_a.arac_no, 'plaka', v_a.plaka,
    'gecerli', now() < coalesce(v_a.token_son, now()),
    'kalan', public.arac_atama_kalan(v_a.company_id, v_a.booking_anahtar),
    'bildirimler', coalesce((select jsonb_agg(jsonb_build_object('id', b.id, 'sefer', b.sefer, 'sira', b.sira, 'durum', b.durum,
        'foto', cardinality(b.fotolar)) order by b.sefer, b.sira)
      from public.ekipman_bildirimleri b where b.atama_id = v_a.id and b.durum <> 'reddedildi'), '[]'::jsonb));
end;
$$;
