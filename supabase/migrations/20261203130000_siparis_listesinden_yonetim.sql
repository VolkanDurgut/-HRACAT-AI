-- 03.12.2026 SIPARIS LISTESINDEN YONETIM (kullanici: "ihracatlar sayfasinda kalan siparis olarak gozukuyor ... siparis
-- listesinden calisan bir mantik var. Oradan yonetebilir hale getirmek"):
--  1) siparis_listesi_veri: kismi booking Excel'den gelen (siparise bagli) booking'lerde de sayilir; kalan adet "Rezervasyon
--     bekleyen"e duser. Canli etki (03.12.2026): tek siparis (3 kont. siparis, 2 kont. booking -> 1 kont. bekler).
--  2) yukleme_plani_veri: dosyasi acilmamis Excel booking'inde proforma bagli siparis satirindan (siparis_id).
--  3) siparis_tamamla: kismi sevkiyatli siparisin kalani Siparis Listesi'nden kapatilir (satir "iptal" + aciklama; siparis
--     takibi ana_siparisler.tamamlandi). Kayit silinmez. Ihracatlar "Devam Eden Siparisler" bolumu kaldirildi.

create or replace function public.siparis_listesi_veri(p_company uuid)
returns table(anahtar text, kaynak text, sira integer, proforma_no text, proforma_tarihi date, firma text, urun text, birim_fiyat numeric, miktar_mt numeric, tutar numeric, para_birimi text, konteyner integer, liman text, bl_no text, marka text, paketleme text, durum text, on_odeme boolean, on_odeme_tarihi date, dosya_no text, booking_no text, etd date, benzer text, on_odeme_tutar numeric, on_odeme_para text, bekleyen_konteyner integer, eslesik_proforma text)
language sql stable security definer set search_path = public as $$
  with dos as (select * from siparis_dosya_ozeti(p_company)),
  oo as (select proforma_anahtar, alindi, tarih, tutar, para_birimi from siparis_on_odemeler where company_id = p_company),
  sd as (
    select s.*, siparis_anahtar(s.proforma_no) pk,
      -- 16.11.2026: "ayni siparis" diye baglanan sistem proformasi (on odemesi bu satira gecer, proforma satiri gizlenir)
      (select e.proforma_anahtar from siparis_eslesmeleri e where e.company_id = p_company and e.defter_id = s.id) epk,
      coalesce(
        (select d.dosya_id from dos d where d.dosya_id = s.dosya_id),
        -- 02.12.2026: BL / booking baska proformanin dosyasini gosteriyorsa ve bu proformanin kendi dosyasi varsa BL'ye uyulmaz
        -- (Excel'de yanlis yazilmis BL bir musterinin satirini baska musterinin dosyasina bagliyordu)
        (select d.dosya_id from dos d where s.bl_no is not null and siparis_anahtar(d.bl_no) = siparis_anahtar(s.bl_no)
           and (d.pk = siparis_anahtar(s.proforma_no) or not exists (select 1 from dos d9 where d9.pk = siparis_anahtar(s.proforma_no))) limit 1),
        -- 18.11.2026: Excel BL NO = dosyanin rezervasyon booking'i
        (select d.dosya_id from dos d where booking_anahtar(s.bl_no) is not null and exists (select 1 from rezervasyonlar x
           where x.dosya_id = d.dosya_id and x.company_id = p_company and booking_anahtar(x.booking_no) = booking_anahtar(s.bl_no))
           and (d.pk = siparis_anahtar(s.proforma_no) or not exists (select 1 from dos d9 where d9.pk = siparis_anahtar(s.proforma_no))) limit 1),
        -- yalniz proforma ile baglama: proformanin Excel'de TEK satiri ve sistemde TEK dosyasi varsa (bolunmus sevkiyat degil)
        (select min(d.dosya_id::text)::uuid from dos d where d.pk = siparis_anahtar(s.proforma_no)
           and (select count(*) from siparis_defteri s2 where s2.company_id = p_company and siparis_anahtar(s2.proforma_no) = siparis_anahtar(s.proforma_no)) = 1
           having count(*) = 1)
      ) bagli
    from siparis_defteri s where s.company_id = p_company
  ),
  gecmis as (
    select 'excel:' || sd.id anahtar, 'excel'::text kaynak, sd.sira, sd.proforma_no, sd.proforma_tarihi, sd.firma, coalesce(sd.urun, d.urun) urun,
      coalesce(sd.birim_fiyat, case when d.miktar_mt > 0 then round(d.tutar / d.miktar_mt, 2) end) birim_fiyat, sd.miktar_mt,
      coalesce(sd.tutar, round(sd.miktar_mt * case when d.miktar_mt > 0 then d.tutar / d.miktar_mt end, 2)) tutar,
      sd.para_birimi, coalesce(sd.konteyner, d.konteyner) konteyner, sd.liman,
      coalesce(sd.bl_no, nullif(d.bl_no, '')) bl_no, sd.marka, sd.paketleme,
      case
        when sd.durum = 'iptal' then 'iptal'
        when d.durum is not null then d.durum
        when d.dosya_id is null and sd.durum in ('rezervasyonlu', 'sevk_edildi', 'bl_eksik') then sd.durum
        when oo.alindi is not null then case when oo.alindi then 'on_odeme_alindi' else 'onay_bekliyor' end
        else sd.durum
      end durum,
      coalesce(oo.alindi, sd.durum in ('on_odeme_alindi', 'rezervasyonlu', 'sevk_edildi', 'bl_eksik')) on_odeme, oo.tarih on_odeme_tarihi,
      d.dosya_no, d.booking booking_no, d.etd, sd.pk, case when oo.alindi then oo.tutar end on_odeme_tutar, case when oo.alindi then oo.para_birimi end on_odeme_para,
      sd.epk
    from sd left join dos d on d.dosya_id = sd.bagli
      left join oo on oo.proforma_anahtar = coalesce((select o2.proforma_anahtar from oo o2 where o2.proforma_anahtar = sd.pk), sd.epk)
    -- 21.11.2026 sistem esas: dosyalari miktari karsilayan, bagsiz aktif Excel satiri eski asama kopyasidir
    where not (sd.bagli is null and sd.durum not in ('sevk_edildi', 'iptal') and exists (select 1 from dos d2 where d2.pk = sd.pk)
      and coalesce(sd.miktar_mt, 0) <= (select coalesce(sum(d3.miktar_mt), 0) from dos d3 where d3.pk = sd.pk and not exists (select 1 from sd s4 where s4.bagli = d3.dosya_id)))
  ),
  dosyadan as (
    select 'dosya:' || d.dosya_id, 'sistem'::text, null::int, d.proforma_no, d.proforma_tarihi, d.alici, d.urun,
      case when d.miktar_mt > 0 then round(d.tutar / d.miktar_mt, 2) end, d.miktar_mt, d.tutar, d.para_birimi, d.konteyner,
      d.liman, nullif(d.bl_no, ''), d.marka, d.ambalaj,
      coalesce(d.durum, case when oo.alindi then 'on_odeme_alindi' else 'onay_bekliyor' end),
      coalesce(oo.alindi, d.durum is not null), oo.tarih, d.dosya_no, d.booking, d.etd, d.pk,
      case when oo.alindi then oo.tutar end, case when oo.alindi then oo.para_birimi end, null::text
    from dos d left join oo on oo.proforma_anahtar = d.pk
    where not exists (select 1 from sd where sd.bagli = d.dosya_id
      or (sd.bagli is null and sd.pk = d.pk and sd.durum = 'sevk_edildi' and abs(coalesce(sd.miktar_mt, -1) - coalesce(d.miktar_mt, -2)) < 0.5))
  ),
  proformadan as (
    select 'proforma:' || p.id, 'sistem'::text, null::int, p.proforma_no, p.tarih, p.alici_unvan,
      (select string_agg(k->>'urun', ' + ') from jsonb_array_elements(coalesce(p.taslak->'kalemler', '[]'::jsonb)) k),
      case when p.toplam_mts > 0 then round(p.toplam / p.toplam_mts, 2) end, p.toplam_mts, p.toplam, coalesce(p.para_birimi, 'USD'),
      null::int,
      nullif(btrim(split_part(regexp_replace(regexp_replace(coalesce(p.taslak->>'teslimIfadesi', ''),
        '^\s*(CFR|CIF|FOB|CPT|CIP|DAP|DDP|EXW|FCA|FAS|CNF|C&F)\s+', '', 'i'), '\s+BASIS\s*$', '', 'i'), ' PORT', 1)), ''),
      null::text,
      (select string_agg(distinct k->>'marka', ' / ') from jsonb_array_elements(coalesce(p.taslak->'kalemler', '[]'::jsonb)) k),
      nullif(p.taslak->>'paketleme', ''),
      case when oo.alindi then 'on_odeme_alindi' else 'onay_bekliyor' end,
      coalesce(oo.alindi, false), oo.tarih, null::text, null::text, null::date, siparis_anahtar(p.proforma_no),
      case when oo.alindi then oo.tutar end, case when oo.alindi then oo.para_birimi end, null::text
    from proformalar p left join oo on oo.proforma_anahtar = siparis_anahtar(p.proforma_no)
    where p.company_id = p_company
      and not exists (select 1 from sd where sd.pk = siparis_anahtar(p.proforma_no))
      and not exists (select 1 from dos d where d.pk = siparis_anahtar(p.proforma_no))
      and not exists (select 1 from siparis_eslesmeleri e where e.company_id = p_company and e.proforma_anahtar = siparis_anahtar(p.proforma_no))
  ),
  tum0 as (select * from gecmis union all select * from dosyadan union all select * from proformadan),
  -- 13.11.2026 (1) plana BAGLI siparis: booking'i varsa rezervasyonlu
  -- 02.12.2026: Rezervasyon Bekleyen'den girilen booking (kaynak 'elle') siparise (siparis_id) ya da sistem proformasina
  -- (proforma_id -> 'pk:<proforma anahtari>'; dosya acilinca da gecerli) baglanir. Yalniz elle satirlarda kismi booking:
  -- toplam adet siparisin adedinden azsa siparis "on odeme alindi" kalir, kalan adet bekler.
  bagli_plan as (
    select x.anahtar, string_agg(x.booking_no, ', ' order by x.etd nulls last, x.booking_no) bk, min(x.etd) etd,
      sum(coalesce(x.konteyner, 0))::int k, bool_and(x.elle) elle
    from (
      select 'excel:' || p.siparis_id anahtar, p.booking_no, p.etd, p.konteyner, p.kaynak = 'elle' elle
      from sevkiyat_plani p
      where p.company_id = p_company and p.siparis_id is not null and booking_anahtar(p.booking_no) is not null
      union all
      select 'pk:' || siparis_anahtar(pf.proforma_no), p.booking_no, p.etd, p.konteyner, true
      from sevkiyat_plani p join proformalar pf on pf.id = p.proforma_id and pf.company_id = p_company
      where p.company_id = p_company and p.siparis_id is null and booking_anahtar(p.booking_no) is not null
    ) x
    group by x.anahtar
  ),
  -- 13.11.2026 (2) baglantisiz guncel booking'ler: musteri + varis limani basina konteyner toplami (16.11.2026: es sozlugu)
  plan_aday as (
    select ad_esi(p_company, 'firma', siparis_firma_anahtar(p.musteri)) fkey, ad_esi(p_company, 'liman', siparis_liman_anahtar(p.varis_limani)) lkey,
      sum(coalesce(p.konteyner, 0)) k, min(p.etd) etd, count(*) n, min(p.booking_no) bk
    from sevkiyat_plani p
    where p.company_id = p_company and booking_anahtar(p.booking_no) is not null
      and p.siparis_id is null and p.dosya_id is null and p.rezervasyon_id is null and p.proforma_id is null
      -- 02.12.2026: Excel'de bir siparisin BL NO'sunda yazan booking o siparisindir; havuza girmez (ayni booking iki siparise sayiliyordu)
      and not exists (select 1 from sd where sd.durum <> 'iptal' and sd.bl_no is not null
        and exists (select 1 from regexp_split_to_table(sd.bl_no, '\s*[,/;]\s*') bt where booking_anahtar(bt) = booking_anahtar(p.booking_no)))
      and (p.etd >= (now() at time zone 'Europe/Istanbul')::date
           or (p.etd is null and p.yil * 100 + p.hafta >= extract(isoyear from (now() at time zone 'Europe/Istanbul')::date) * 100
                                                         + extract(week from (now() at time zone 'Europe/Istanbul')::date)))
    group by 1, 2
  ),
  -- 16.11.2026: konteyner adedi bos sistem proformasi MT'den (25 MT / konteyner) sayilir; booking siparisin bir kismini
  -- karsiliyorsa (ornek: 5 konteynerlik siparise 2 konteyner booking) siparis "on odeme alindi" kalir, kalan adet bekler.
  aday0 as (
    select t.anahtar, ad_esi(p_company, 'firma', siparis_firma_anahtar(t.firma)) fkey, ad_esi(p_company, 'liman', siparis_liman_anahtar(t.liman)) lkey, t.on_odeme_tarihi, t.proforma_no,
      coalesce(t.konteyner, case when t.kaynak = 'sistem' and t.miktar_mt > 0 then greatest(1, round(t.miktar_mt / 25))::int end, 0) keff
    from tum0 t
    where t.durum = 'on_odeme_alindi' and not exists (select 1 from bagli_plan b where b.anahtar = t.anahtar or (t.kaynak = 'sistem' and b.anahtar = 'pk:' || t.pk))
  ),
  aday as (
    select a.*, sum(a.keff) over (partition by a.fkey, a.lkey order by a.on_odeme_tarihi nulls last, a.proforma_no, a.anahtar) cum
    from aday0 a
  ),
  eslesen as (
    select a.anahtar, case when pa.n = 1 then pa.bk end bk, pa.etd, a.cum <= pa.k tam,
      greatest(a.cum - pa.k, 0)::int kalan
    from aday a join plan_aday pa on pa.fkey = a.fkey and pa.lkey = a.lkey
    where pa.k > 0 and a.cum - a.keff < pa.k
  ),
  tum as (
    select t.anahtar, t.kaynak, t.sira, t.proforma_no, t.proforma_tarihi, t.firma, t.urun, t.birim_fiyat, t.miktar_mt, t.tutar,
      t.para_birimi, t.konteyner, t.liman, t.bl_no, t.marka, t.paketleme,
      case when t.durum = 'on_odeme_alindi' and (b.tam or e.tam) then 'rezervasyonlu' else t.durum end durum,
      t.on_odeme, t.on_odeme_tarihi, t.dosya_no,
      coalesce(t.booking_no, b.bk, case when t.durum = 'on_odeme_alindi' then e.bk end) booking_no,
      coalesce(t.etd, b.etd, case when t.durum = 'on_odeme_alindi' then e.etd end) etd,
      t.pk, t.on_odeme_tutar, t.on_odeme_para, t.epk,
      case when t.durum = 'on_odeme_alindi' and b.anahtar is not null and not b.tam then b.kalan
           when t.durum = 'on_odeme_alindi' and b.anahtar is null and e.anahtar is not null and not e.tam then e.kalan end kismi_kalan
    from tum0 t
      left join lateral (
        -- 03.12.2026: kismi booking Excel'den gelen (siparise bagli) booking'lerde de sayilir (eskiden yalniz elle girilende;
        -- 3 konteynerlik siparise 2 konteynerlik Excel booking'i siparisi tamamen "rezervasyonlu" yapiyordu, kalan 1 kayboluyordu)
        select b0.*, (b0.k >= kf.keff) tam, greatest(kf.keff - b0.k, 0)::int kalan
        from bagli_plan b0,
          lateral (select coalesce(t.konteyner, case when t.kaynak = 'sistem' and t.miktar_mt > 0 then greatest(1, round(t.miktar_mt / 25))::int end, 0) keff) kf
        where b0.anahtar = t.anahtar or (t.kaynak = 'sistem' and b0.anahtar = 'pk:' || t.pk)
        limit 1
      ) b on true
      left join eslesen e on e.anahtar = t.anahtar
  )
  select t.anahtar, t.kaynak, t.sira, t.proforma_no, t.proforma_tarihi, t.firma, t.urun, t.birim_fiyat, t.miktar_mt, t.tutar,
    t.para_birimi,
    -- 16.11.2026: sistem proformasinda konteyner yok -> MT'den (25 MT / konteyner; 48 MT -> 2). Eslesme (cum) bilinen adetle kalir.
    coalesce(t.konteyner, case when t.kaynak = 'sistem' and t.miktar_mt > 0 then greatest(1, round(t.miktar_mt / 25))::int end) konteyner,
    t.liman, t.bl_no, t.marka, t.paketleme, t.durum, t.on_odeme, t.on_odeme_tarihi,
    t.dosya_no, t.booking_no, t.etd,
    (select string_agg(distinct u.proforma_no, ', ') from tum u
      where u.pk <> t.pk and u.kaynak <> t.kaynak and t.durum in ('onay_bekliyor', 'on_odeme_alindi') and u.durum in ('onay_bekliyor', 'on_odeme_alindi')
        and substring(u.pk from '^UNEX([A-Z]{3})') = substring(t.pk from '^UNEX([A-Z]{3})')
        and u.miktar_mt is not null and abs(u.miktar_mt - t.miktar_mt) < 0.5) benzer,
    t.on_odeme_tutar, t.on_odeme_para,
    -- Rezervasyon bekleyen adet: kismi booking'de kalan, yoksa siparisin tamami (yalniz "on odeme alindi")
    case when t.durum = 'on_odeme_alindi' then coalesce(t.kismi_kalan,
      coalesce(t.konteyner, case when t.kaynak = 'sistem' and t.miktar_mt > 0 then greatest(1, round(t.miktar_mt / 25))::int end)) end bekleyen_konteyner,
    (select p.proforma_no from proformalar p where p.company_id = p_company and siparis_anahtar(p.proforma_no) = t.epk limit 1) eslesik_proforma
  from tum t
$$;
revoke all on function public.siparis_listesi_veri(uuid) from public, anon, authenticated;
grant execute on function public.siparis_listesi_veri(uuid) to service_role;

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
      coalesce(r.proforma_no, (select s.proforma_no from siparis_defteri s where s.id = p.siparis_id and s.company_id = p_company)) proforma_no,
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

create or replace function public.siparis_tamamla(p_anahtar text)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_sirket uuid := auth_company_id();
  v_eposta text := lower(coalesce(auth.jwt() ->> 'email', ''));
  v_id uuid;
  v_s siparis_defteri%rowtype;
  v_pk text;
  v_ek text;
  v_bk text;
  v_kapanan int;
begin
  if auth.uid() is null or v_sirket is null or not ic_sayfa_yetkisi('proformalar') then
    raise exception 'Yetkiniz yok.';
  end if;
  if split_part(coalesce(p_anahtar, ''), ':', 1) <> 'excel' then
    raise exception 'Yalnız sipariş listesindeki (Excel) satır tamamlanır.';
  end if;
  begin
    v_id := split_part(p_anahtar, ':', 2)::uuid;
  exception when others then
    raise exception 'Geçersiz kayıt.';
  end;

  select * into v_s from siparis_defteri where id = v_id and company_id = v_sirket for update;
  if not found then raise exception 'Kayıt bulunamadı.'; end if;
  if v_s.durum in ('sevk_edildi', 'iptal') then raise exception 'Bu satır zaten kapalı.'; end if;

  v_pk := siparis_anahtar(v_s.proforma_no);
  v_ek := (select siparis_anahtar(e.proforma_anahtar) from siparis_eslesmeleri e
           where e.company_id = v_sirket and e.defter_id = v_s.id order by e.created_at desc limit 1);
  -- Yalniz kismi sevkiyatli siparisin KALANI: ayni proformanin sevk edilmis satiri ya da acik siparis takibi olmali
  if not exists (select 1 from siparis_defteri s2 where s2.company_id = v_sirket and s2.id <> v_s.id
                   and s2.durum = 'sevk_edildi' and siparis_anahtar(s2.proforma_no) = v_pk)
     and not exists (select 1 from ana_siparisler a where a.company_id = v_sirket and not coalesce(a.tamamlandi, false)
                       and siparis_anahtar(a.proforma_no) in (v_pk, v_ek)) then
    raise exception 'Bu siparişin sevk edilmiş kısmı yok; sevk edilmeyecekse satırı silin.';
  end if;
  -- Kalana booking alinmissa once yukleme planindan cikarilir (booking sahipsiz kalmasin)
  select string_agg(p.booking_no, ', ') into v_bk from sevkiyat_plani p
  where p.company_id = v_sirket and p.siparis_id = v_s.id and booking_anahtar(p.booking_no) is not null and p.dosya_id is null;
  if v_bk is not null then
    raise exception 'Bu siparişin booking''i var (%); önce yükleme planında booking''i düzenleyin.', v_bk;
  end if;

  update siparis_defteri
     set durum = 'iptal',
         aciklama = left(concat_ws(' · ', nullif(btrim(aciklama), ''),
           'Sipariş tamamlandı, kalan sevk edilmeyecek (' || to_char((now() at time zone 'Europe/Istanbul')::date, 'DD.MM.YYYY')
           || coalesce(', ' || nullif(v_eposta, ''), '') || ')'), 1000),
         guncelleyen = nullif(v_eposta, ''),
         updated_at = now()
   where id = v_s.id and company_id = v_sirket;

  update ana_siparisler
     set tamamlandi = true, tamamlanma_tarihi = now(), tamamlayan = nullif(v_eposta, '')
   where company_id = v_sirket and not coalesce(tamamlandi, false)
     and siparis_anahtar(proforma_no) in (v_pk, v_ek);
  get diagnostics v_kapanan = row_count;

  return jsonb_build_object('ok', true, 'proforma_no', v_s.proforma_no, 'konteyner', v_s.konteyner, 'takip_kapandi', v_kapanan);
end;
$$;
revoke all on function public.siparis_tamamla(text) from public, anon;
grant execute on function public.siparis_tamamla(text) to authenticated;
