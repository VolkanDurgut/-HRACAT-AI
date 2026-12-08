-- 08.12.2026 Siparis listesi <-> yukleme plani eslesmesi (kullanici: "Centre Ville booking'i alinmasina ragmen Excel'de
-- rezervasyonlu mavi kisimda gozukmuyordu. Butun sorunlari tespit et; Excel'de en dogru bilgi olmali").
-- Kok neden: siparise / dosyaya baglanmamis plan booking'i, on odemesi alinmis siparise yalniz musteri ADI (es sozlugu) + varis
-- limani esitse baglaniyordu. Plan "BOULANGERIE CENTRE VILLE", proforma alicisi "MOHAMED ILMI KOUMANE" (UNEXMIK231126) ->
-- eslesmiyordu. Ayrica "MOMBASA" / "Mombasa Port" farkli sayiliyordu; birden fazla booking'li musteride booking no bos kaliyordu.
-- (1) siparis_musteri_kodu(company, ad): adin proforma musteri kodu (UNEX + 3 harf) gecmis kayitlardan (tek kod cikarsa).
-- (2) siparis_listesi_veri: musteri kimligi = proforma kodu (yoksa ad), liman sonundaki PORT yok sayilir, booking'ler ETD
--     sirasiyla siparislerin adedine gore dagitilir (her siparise kendi booking'i). Imza ayni.
create or replace function public.siparis_musteri_kodu(p_company uuid, p_firma text)
returns text language sql stable security definer set search_path to 'public' as $$
  with ad as (select siparis_firma_anahtar(p_firma) h, ad_esi(p_company, 'firma', siparis_firma_anahtar(p_firma)) e),
  kayit as (
    select siparis_firma_anahtar(s.firma) a, siparis_anahtar(s.proforma_no) p from siparis_defteri s where s.company_id = p_company and s.durum <> 'iptal'
    union all select siparis_firma_anahtar(p.alici_unvan), siparis_anahtar(p.proforma_no) from proformalar p where p.company_id = p_company
    union all select siparis_firma_anahtar(d.alici_firma), siparis_anahtar(d.proforma_no) from ihracat_dosyalari d where d.company_id = p_company
    union all select siparis_firma_anahtar(sp.musteri), siparis_anahtar(s.proforma_no)
      from sevkiyat_plani sp join siparis_defteri s on s.id = sp.siparis_id where sp.company_id = p_company
    union all select siparis_firma_anahtar(sp.musteri), siparis_anahtar(d.proforma_no)
      from sevkiyat_plani sp join ihracat_dosyalari d on d.id = sp.dosya_id where sp.company_id = p_company
  ),
  k as (
    select distinct x.a, ad_esi(p_company, 'firma', x.a) ae, substring(x.p from '^UNEX([A-Z]{3})') kod
    from kayit x where coalesce(x.a, '') <> '' and substring(x.p from '^UNEX([A-Z]{3})') is not null
  ),
  tam as (select distinct k.kod from k, ad where k.a in (ad.h, ad.e) or k.ae in (ad.h, ad.e)),
  bas as (select distinct k.kod from k, ad where length(ad.h) >= 6 and length(k.a) >= 6 and (k.a like ad.h || '%' or ad.h like k.a || '%'))
  select case when (select count(*) from tam) = 1 then (select kod from tam)
              when (select count(*) from tam) = 0 and (select count(*) from bas) = 1 then (select kod from bas) end
  from ad where coalesce(ad.h, '') <> ''
$$;
revoke all on function public.siparis_musteri_kodu(uuid, text) from public, anon, authenticated;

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
  -- 13.11.2026 (2) baglantisiz guncel booking'ler: musteri + varis limani basina (16.11.2026: es sozlugu)
  -- 08.12.2026 (kullanici: "Centre Ville booking'i alinmasina ragmen rezervasyonlu kisimda gozukmuyordu"): musteri KIMLIGI
  -- once proforma musteri kodu (UNEX + 3 harf; plan musterisinin kodu siparis_musteri_kodu ile gecmis kayitlardan), yoksa ad
  -- anahtari; liman sonundaki "PORT" yok sayilir (MOMBASA = Mombasa Port). Booking'ler ETD sirasiyla siparislere dagitilir:
  -- her siparise kendi adedine dusen booking(ler) yazilir (eskiden birden fazla booking varsa booking no bos kaliyordu).
  plan_b as (
    select coalesce(siparis_musteri_kodu(p_company, p.musteri), ad_esi(p_company, 'firma', siparis_firma_anahtar(p.musteri))) mk,
      regexp_replace(ad_esi(p_company, 'liman', siparis_liman_anahtar(p.varis_limani)), '\s+PORT$', '') lkey,
      p.booking_no, p.etd, coalesce(p.konteyner, 0) k
    from sevkiyat_plani p
    where p.company_id = p_company and booking_anahtar(p.booking_no) is not null
      and p.siparis_id is null and p.dosya_id is null and p.rezervasyon_id is null and p.proforma_id is null
      -- 02.12.2026: Excel'de bir siparisin BL NO'sunda yazan booking o siparisindir; havuza girmez (ayni booking iki siparise sayiliyordu)
      and not exists (select 1 from sd where sd.durum <> 'iptal' and sd.bl_no is not null
        and exists (select 1 from regexp_split_to_table(sd.bl_no, '\s*[,/;]\s*') bt where booking_anahtar(bt) = booking_anahtar(p.booking_no)))
      and (p.etd >= (now() at time zone 'Europe/Istanbul')::date
           or (p.etd is null and p.yil * 100 + p.hafta >= extract(isoyear from (now() at time zone 'Europe/Istanbul')::date) * 100
                                                         + extract(week from (now() at time zone 'Europe/Istanbul')::date)))
  ),
  plan_bc as (
    select b.*, sum(b.k) over (partition by b.mk, b.lkey order by b.etd nulls last, b.booking_no) pcum from plan_b b
  ),
  plan_aday as (
    select mk, lkey, sum(k) k from plan_b group by 1, 2
  ),
  -- 16.11.2026: konteyner adedi bos sistem proformasi MT'den (25 MT / konteyner) sayilir; booking siparisin bir kismini
  -- karsiliyorsa (ornek: 5 konteynerlik siparise 2 konteyner booking) siparis "on odeme alindi" kalir, kalan adet bekler.
  aday0 as (
    select t.anahtar,
      coalesce(substring(t.pk from '^UNEX([A-Z]{3})'), siparis_musteri_kodu(p_company, t.firma), ad_esi(p_company, 'firma', siparis_firma_anahtar(t.firma))) mk,
      regexp_replace(ad_esi(p_company, 'liman', siparis_liman_anahtar(t.liman)), '\s+PORT$', '') lkey, t.on_odeme_tarihi, t.proforma_no,
      coalesce(t.konteyner, case when t.kaynak = 'sistem' and t.miktar_mt > 0 then greatest(1, round(t.miktar_mt / 25))::int end, 0) keff
    from tum0 t
    where t.durum = 'on_odeme_alindi' and not exists (select 1 from bagli_plan b where b.anahtar = t.anahtar or (t.kaynak = 'sistem' and b.anahtar = 'pk:' || t.pk))
  ),
  aday as (
    select a.*, sum(a.keff) over (partition by a.mk, a.lkey order by a.on_odeme_tarihi nulls last, a.proforma_no, a.anahtar) cum
    from aday0 a
  ),
  eslesen as (
    select a.anahtar, x.bk, x.etd, a.cum <= pa.k tam,
      greatest(a.cum - pa.k, 0)::int kalan
    from aday a join plan_aday pa on pa.mk = a.mk and pa.lkey = a.lkey
      left join lateral (
        select string_agg(b.booking_no, ', ' order by b.pcum) bk, min(b.etd) etd
        from plan_bc b where b.mk = a.mk and b.lkey = a.lkey and b.pcum - b.k < a.cum and b.pcum > a.cum - a.keff
      ) x on true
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
  ),
  son as (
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
  ),
  -- 08.12.2026 KISMI REZERVASYON IKI SATIR (kullanici: "Siparisi kalanlar rezervasyon alindiginda alinan konteyner adeti kadar
  -- dusmeli ve sanki o sevkiyatta tamamlanmis gibi guncel durumda olmali"; karar "Iki satir"):
  --  r1: on odemesi alinmis siparisin bir kismina booking alinmis (bagli plan, kismi_kalan): siparis satiri KALAN adetle kalir
  --      (ayni anahtar; Rezervasyon gir ayni satira devam eder); booking'li kisim ayri satir '<anahtar>#rez' (rezervasyonlu).
  --      Booking zaten bir dosya satirinda gorunuyorsa ayri satir eklenmez (iki kez sayilmaz).
  --  r2: Excel satiri dosyaya bagli (rezervasyonlu / sevk) ama proformanin dosyalarindaki konteyner siparisten az; siparis
  --      takibi acik ve proformanin Excel'de TEK satiri var: satir kendi dosyasinin adediyle kalir, kalan ayri satir
  --      '<anahtar>#kalan' (on odeme alindi -> Rezervasyon Bekleyen / Ana Panel). Kapali / tamamlanmis siparise dokunulmaz.
  --  Tutar / miktar adede oranla bolunur (toplam degismez); on odeme tutari yalniz ana satirda.
  r1 as (
    select s.anahtar, s.konteyner - s.bekleyen_konteyner as rez_k,
      exists (select 1 from dos d, regexp_split_to_table(s.booking_no, '\s*,\s*') bt
              where d.booking is not null and exists (select 1 from regexp_split_to_table(d.booking, '\s*,\s*') dt where booking_anahtar(dt) = booking_anahtar(bt))) as dosyada,
      -- 08.12.2026 (kullanici: "booking no kisimlari bos geldi"): booking'in dosyasi siparise eslesmemis AYRI bir sistem dosya
      -- satiri olarak gorunuyorsa (proforma no farkli yazilmis) o satir siparisin '#rez' satirina tasinir (tek satir, booking dolu)
      (select y.anahtar from son y
        where y.kaynak = 'sistem' and y.anahtar like 'dosya:%' and nullif(btrim(y.booking_no), '') is not null
          and exists (select 1 from regexp_split_to_table(s.booking_no, '\s*,\s*') bt, regexp_split_to_table(y.booking_no, '\s*,\s*') yt
                      where booking_anahtar(bt) = booking_anahtar(yt))
        order by y.anahtar limit 1) as dos_satiri
    from son s
    where s.durum = 'on_odeme_alindi' and s.konteyner > 0 and s.bekleyen_konteyner is not null
      and s.bekleyen_konteyner > 0 and s.bekleyen_konteyner < s.konteyner and nullif(btrim(s.booking_no), '') is not null
  ),
  r2 as (
    select x.anahtar, x.kendi_k, x.konteyner - x.dos_k as kalan_k
    from (
      select s.anahtar, s.konteyner,
        (select coalesce(sum(d.konteyner), 0) from dos d where d.pk = siparis_anahtar(s.proforma_no))::int as dos_k,
        (select d.konteyner from dos d where d.dosya_no = s.dosya_no limit 1) as kendi_k
      from son s
      where s.kaynak = 'excel' and s.dosya_no is not null and s.durum in ('rezervasyonlu', 'sevk_edildi', 'bl_eksik') and s.konteyner > 0
        and (select count(*) from siparis_defteri x where x.company_id = p_company and x.durum <> 'iptal'
             and siparis_anahtar(x.proforma_no) = siparis_anahtar(s.proforma_no)) = 1
        and exists (select 1 from ana_siparisler a where a.company_id = p_company and not coalesce(a.tamamlandi, false)
                    and siparis_anahtar(a.proforma_no) = siparis_anahtar(s.proforma_no))
    ) x
    where x.dos_k > 0 and x.kendi_k > 0 and x.konteyner > x.dos_k
  )
  -- degismeyen satirlar
  select s.* from son s where not exists (select 1 from r1 where r1.anahtar = s.anahtar) and not exists (select 1 from r2 where r2.anahtar = s.anahtar)
    and not exists (select 1 from r1 where r1.dos_satiri = s.anahtar)
  union all
  -- r1: siparis satiri kalan adetle (booking ayri satirda)
  select s.anahtar, s.kaynak, s.sira, s.proforma_no, s.proforma_tarihi, s.firma, s.urun, s.birim_fiyat,
    round(s.miktar_mt * s.bekleyen_konteyner / s.konteyner, 2), round(s.tutar * s.bekleyen_konteyner / s.konteyner, 2), s.para_birimi,
    s.bekleyen_konteyner, s.liman, s.bl_no, s.marka, s.paketleme, s.durum, s.on_odeme, s.on_odeme_tarihi,
    s.dosya_no, null::text, null::date, s.benzer, s.on_odeme_tutar, s.on_odeme_para, s.bekleyen_konteyner, s.eslesik_proforma
  from son s join r1 on r1.anahtar = s.anahtar
  union all
  -- r1: booking'li kisim (dosya satirinda yoksa)
  select s.anahtar || '#rez', s.kaynak, s.sira, s.proforma_no, s.proforma_tarihi, s.firma, s.urun, s.birim_fiyat,
    round(s.miktar_mt * r1.rez_k / s.konteyner, 2), round(s.tutar * r1.rez_k / s.konteyner, 2), s.para_birimi,
    r1.rez_k, s.liman, null::text, s.marka, s.paketleme, 'rezervasyonlu'::text, s.on_odeme, s.on_odeme_tarihi,
    null::text, s.booking_no, s.etd, null::text, null::numeric, null::text, null::int, null::text
  from son s join r1 on r1.anahtar = s.anahtar where not r1.dosyada
  union all
  -- r1: booking'li kisim, ayri gorunen sistem dosya satirindan (dosya no / durum / BL / ETD o satirdan)
  select s.anahtar || '#rez', s.kaynak, s.sira, s.proforma_no, s.proforma_tarihi, s.firma, s.urun, s.birim_fiyat,
    round(s.miktar_mt * r1.rez_k / s.konteyner, 2), round(s.tutar * r1.rez_k / s.konteyner, 2), s.para_birimi,
    r1.rez_k, s.liman, y.bl_no, s.marka, s.paketleme, y.durum, s.on_odeme, s.on_odeme_tarihi,
    y.dosya_no, y.booking_no, y.etd, null::text, null::numeric, null::text, null::int, null::text
  from son s join r1 on r1.anahtar = s.anahtar join son y on y.anahtar = r1.dos_satiri
  union all
  -- r2: dosyali satir kendi dosyasinin adediyle
  select s.anahtar, s.kaynak, s.sira, s.proforma_no, s.proforma_tarihi, s.firma, s.urun, s.birim_fiyat,
    round(s.miktar_mt * r2.kendi_k / s.konteyner, 2), round(s.tutar * r2.kendi_k / s.konteyner, 2), s.para_birimi,
    r2.kendi_k, s.liman, s.bl_no, s.marka, s.paketleme, s.durum, s.on_odeme, s.on_odeme_tarihi,
    s.dosya_no, s.booking_no, s.etd, s.benzer, s.on_odeme_tutar, s.on_odeme_para, s.bekleyen_konteyner, s.eslesik_proforma
  from son s join r2 on r2.anahtar = s.anahtar
  union all
  -- r2: rezervasyonu alinmamis kalan
  select s.anahtar || '#kalan', s.kaynak, s.sira, s.proforma_no, s.proforma_tarihi, s.firma, s.urun, s.birim_fiyat,
    round(s.miktar_mt * r2.kalan_k / s.konteyner, 2), round(s.tutar * r2.kalan_k / s.konteyner, 2), s.para_birimi,
    r2.kalan_k, s.liman, null::text, s.marka, s.paketleme,
    case when s.on_odeme then 'on_odeme_alindi' else 'onay_bekliyor' end, s.on_odeme, s.on_odeme_tarihi,
    null::text, null::text, null::date, null::text, null::numeric, null::text,
    case when s.on_odeme then r2.kalan_k end, null::text
  from son s join r2 on r2.anahtar = s.anahtar
$$;
