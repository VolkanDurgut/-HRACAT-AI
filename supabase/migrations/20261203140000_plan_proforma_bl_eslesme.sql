-- 03.12.2026 (ek): yukleme planinda siparis_id'si olmayan Excel booking'inin proformasi, Excel siparis listesinde BL NO'su bu
-- booking olan siparisten (Ana Panel is emirleri liste_pf ile ayni kural; iptal haric, sevk edilmemis once). Canli etki: 4 guncel
-- booking (Siparis Listesi yukleme planinda aksiyonsuz kaliyordu). Sure etkisi olculdu: 1,28 sn -> 1,33 sn (258 satir).

create or replace function public.yukleme_plani_veri(p_company uuid)
returns table(anahtar text, kaynak text, hafta integer, yil integer, etd date, booking_no text, musteri text, cinsi text,
  konteyner integer, varis_limani text, cuval_markasi text, ambalaj text, acente text, liman text, ekipman text,
  bos_ekipman_tarihi date, ekipman_alim_yeri text, ardiyesiz_giris date, talimat_cutoff timestamptz, beyan_cutoff timestamptz,
  gemi text, sefer text, navlun numeric, lokal numeric, navlun_para text, dosya_no text, proforma_no text,
  kalemler jsonb, hafta_baslik text, sira integer,
  plan_id uuid, plan_kaynak text, rezervasyon_id uuid, dosya_id uuid, free_time_gun integer, transit_gun integer)
language sql stable security definer set search_path = public as $$
  with rez as (
    select r.*, d.dosya_no, d.alici_firma, d.urun_tanimi, d.varis_limani, d.marka, d.ambalaj, d.navlun_tutari,
           d.lokal_masraf_tutari, d.para_birimi, d.proforma_no
    from rezervasyonlar r left join ihracat_dosyalari d on d.id = r.dosya_id
    where r.company_id = p_company
  ),
  gecmis as (
    select 'excel:' || p.id anahtar, 'excel'::text kaynak,
      coalesce(p.hafta, extract(week from r.gemi_kalkis_tarihi)::int) hafta,
      coalesce(p.yil, extract(isoyear from r.gemi_kalkis_tarihi)::int) yil,
      -- 16.11.2026: guncel yukleme plani (Excel) ETD'si esastir; bossa rezervasyondaki tarih
      coalesce(p.etd, r.gemi_kalkis_tarihi) etd, coalesce(r.booking_no, p.booking_no) booking_no,
      p.musteri, p.cinsi, coalesce(r.konteyner_adedi, p.konteyner) konteyner, coalesce(p.varis_limani, r.varis_limani) varis_limani,
      coalesce(p.cuval_markasi, r.marka) cuval_markasi, coalesce(p.ambalaj, r.ambalaj) ambalaj,
      coalesce(nullif(r.acente_ismi, ''), p.acente) acente, coalesce(nullif(r.yuklenme_limani, ''), p.liman) liman, p.ekipman,
      coalesce(r.ekipman_alim_tarihi, p.bos_ekipman_tarihi) bos_ekipman_tarihi, r.ekipman_alim_yeri,
      coalesce(r.ardiyesiz_giris, p.ardiyesiz_giris) ardiyesiz_giris, coalesce(r.talimat_cutoff, p.talimat_cutoff) talimat_cutoff,
      coalesce(r.beyanname_cutoff, p.beyan_cutoff) beyan_cutoff, coalesce(nullif(r.gemi_adi, ''), p.gemi) gemi,
      coalesce(nullif(r.sefer_no, ''), p.sefer) sefer,
      coalesce(r.navlun_tutari, p.navlun_kont) navlun, coalesce(r.lokal_masraf_tutari, p.lokal_kont) lokal,
      -- 03.12.2026: dosyasi acilmamis Excel booking'inde proforma, bagli oldugu siparis satirindan (siparis_id); Siparis Listesi /
      -- Ana Panel "Sevkiyat ac" bu proformadan siparis takibini bulur (eskiden bos kalip "Proforma yukle" oneriliyordu)
      coalesce(p.navlun_para, r.para_birimi, 'USD') navlun_para, r.dosya_no,
      coalesce(r.proforma_no, (select s.proforma_no from siparis_defteri s where s.id = p.siparis_id and s.company_id = p_company),
        -- siparis_id yoksa: Excel siparis listesinde BL NO'su bu booking olan siparis (Ana Panel is emirleriyle ayni kural)
        (select s.proforma_no from siparis_defteri s where s.company_id = p_company and p.siparis_id is null and s.durum <> 'iptal'
           and booking_anahtar(p.booking_no) is not null and s.bl_no is not null
           and exists (select 1 from regexp_split_to_table(s.bl_no, '\s*[,/;]\s*') t where booking_anahtar(t) = booking_anahtar(p.booking_no))
         order by (s.durum <> 'sevk_edildi') desc, s.updated_at desc limit 1)) proforma_no,
      p.kalemler, p.hafta_baslik, p.sira,
      -- 02.12.2026: duzenleme icin
      p.id plan_id, p.kaynak plan_kaynak, p.rezervasyon_id, coalesce(p.dosya_id, r.dosya_id) dosya_id, p.free_time_gun, p.transit_gun
    from sevkiyat_plani p left join rez r on r.id = p.rezervasyon_id
    where p.company_id = p_company
  ),
  yeni as (
    select 'rez:' || r.id, 'sistem'::text, null::int, extract(year from r.gemi_kalkis_tarihi)::int,
      r.gemi_kalkis_tarihi, r.booking_no, r.alici_firma, r.urun_tanimi, r.konteyner_adedi, r.varis_limani, r.marka, r.ambalaj,
      r.acente_ismi, r.yuklenme_limani, null::text, r.ekipman_alim_tarihi, r.ekipman_alim_yeri, r.ardiyesiz_giris,
      r.talimat_cutoff, r.beyanname_cutoff, r.gemi_adi, r.sefer_no, r.navlun_tutari, r.lokal_masraf_tutari,
      coalesce(r.para_birimi, 'USD'), r.dosya_no, r.proforma_no, null::jsonb, null::text, null::int,
      null::uuid, null::text, r.id, r.dosya_id, null::int, null::int
    from rez r
    where not exists (select 1 from sevkiyat_plani p where p.company_id = p_company
                      and (p.rezervasyon_id = r.id or booking_anahtar(p.booking_no) = booking_anahtar(r.booking_no)))
  ),
  bekleyen as (
    -- on odemesi alinmis, henuz rezervasyonu olmayan siparis (kismi booking'de kalan adet): planda "rezervasyon alinmadi"
    select 'siparis:' || s.anahtar, 'siparis'::text, null::int, extract(year from coalesce(s.on_odeme_tarihi, s.proforma_tarihi))::int,
      null::date, null::text, s.firma, s.urun, coalesce(s.bekleyen_konteyner, s.konteyner), s.liman, s.marka, s.paketleme,
      null::text, null::text, null::text, null::date, null::text, null::date, null::timestamptz, null::timestamptz,
      null::text, null::text, null::numeric, null::numeric, s.para_birimi, s.dosya_no, s.proforma_no, null::jsonb, null::text, s.sira,
      null::uuid, null::text, null::uuid,
      (select d.id from ihracat_dosyalari d where d.company_id = p_company and s.dosya_no is not null and d.dosya_no = s.dosya_no limit 1),
      null::int, null::int
    from siparis_listesi_veri(p_company) s
    where s.durum = 'on_odeme_alindi'
  )
  select * from gecmis union all select * from yeni union all select * from bekleyen
$$;
revoke all on function public.yukleme_plani_veri(uuid) from public, anon, authenticated;
grant execute on function public.yukleme_plani_veri(uuid) to service_role;
