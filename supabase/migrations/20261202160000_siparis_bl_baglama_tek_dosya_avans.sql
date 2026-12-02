-- ============================================================================
-- SIPARIS LISTESI BL BAGLAMA KORUMASI + TEK DOSYA AVANSI (02.12.2026)
--
-- 1) siparis_listesi_veri: Excel satirinin BL NO'su BASKA bir proformanin dosyasini gosteriyorsa ve siparisin KENDI
--    dosyasi varsa BL'ye uyulmaz (kendi dosyasina proformadan baglanir). Excel'de yanlis yazilmis bir BL, bir
--    musterinin satirini baska musterinin dosyasina bagliyor; asil sevkiyat dosyasi listenin sonunda ayri satir
--    olarak gorunuyordu. Kuru calistirma farki: yalniz bu siparis (Excel satiri kendi dosyasina baglandi, ayri sistem
--    satiri kalkti); diger 208 satir birebir ayni.
-- 2) on_odeme_dagitim / on_odeme_dagit: siparis takibi OLMAYAN ve TEK dosyali proformada alinan on odemenin TAMAMI o
--    dosyanin avansidir (durum 'tek_dosya'). Onceden avans proformadaki yuzdeden kaliyordu (alinan 22.358 yerine
--    22.400). Kilitli dosyaya (avans elle girildi / fatura talimati gitti / kapali) dokunulmaz. Yazilmadan onceki
--    (proformadan gelen) avans saklanir: proformaya ikinci dosya acilinca ya da on odeme geri alininca geri yuklenir.
--    Kuru calistirma:
--    7 tek dosyali proformanin 7'si kilitli; hicbir dosya degismez (yeni acilan dosyalarda gecerli).
-- ============================================================================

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
        select b0.*, (not b0.elle or b0.k >= kf.keff) tam, greatest(kf.keff - b0.k, 0)::int kalan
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

create or replace function public.on_odeme_dagitim(p_sirket uuid, p_anahtar text)
returns jsonb
language plpgsql
stable
security definer
set search_path to 'public'
as $$
declare
  o public.siparis_on_odemeler%rowtype;
  d record;
  v_para text;
  v_havuz numeric;
  v_oran numeric;
  v_oran_kaynak text;
  v_kalan numeric;
  v_pay numeric;
  v_mevcut numeric;
  v_kilit text;
  v_satirlar jsonb := '[]'::jsonb;
  v_takip boolean := false;
  v_dosya_sayisi int := 0;
  v_para_sayisi int := 0;
  v_durum text := 'tamam';
  v_tek boolean := false;
begin
  if p_sirket is null or p_anahtar is null then return jsonb_build_object('durum', 'havuz_yok'); end if;
  select * into o from public.siparis_on_odemeler where company_id = p_sirket and proforma_anahtar = p_anahtar;

  select count(*), bool_or(d2.ana_siparis_id is not null), min(coalesce(d2.para_birimi, 'USD')), count(distinct coalesce(d2.para_birimi, 'USD'))
    into v_dosya_sayisi, v_takip, v_para, v_para_sayisi
  from public.ihracat_dosyalari d2
  left join public.ana_siparisler a on a.id = d2.ana_siparis_id
  where d2.company_id = p_sirket
    and (public.siparis_anahtar(d2.proforma_no) = p_anahtar or public.siparis_anahtar(a.proforma_no) = p_anahtar);

  -- 02.12.2026: siparis takibi olmayan TEK dosyali proformada alinan on odemenin tamami o dosyanin avansidir
  -- (onceden avans proformadaki yuzdeden kaliyordu: alinan 22.358 yerine 22.400)
  v_tek := not coalesce(v_takip, false) and v_dosya_sayisi = 1;
  if not coalesce(v_takip, false) and not v_tek then v_durum := 'takip_degil';
  elsif o.id is null or not coalesce(o.alindi, false) or coalesce(o.tutar, 0) <= 0 then v_durum := 'havuz_yok';
  elsif v_para_sayisi > 1 then v_durum := 'para_karisik';
  end if;

  if v_durum = 'tamam' then
    v_havuz := case when coalesce(o.para_birimi, 'USD') = v_para then o.tutar else o.karsilik_tutar end;
    if v_havuz is null then v_durum := 'kur_yok'; end if;
  end if;

  v_oran := o.oran;
  v_oran_kaynak := case when o.oran is not null then 'elle' end;
  if v_oran is null then
    select public.on_odeme_orani_oku(d2.odeme_sekli) into v_oran
    from public.ihracat_dosyalari d2
    left join public.ana_siparisler a on a.id = d2.ana_siparis_id
    where d2.company_id = p_sirket
      and (public.siparis_anahtar(d2.proforma_no) = p_anahtar or public.siparis_anahtar(a.proforma_no) = p_anahtar)
      and public.on_odeme_orani_oku(d2.odeme_sekli) is not null
    order by d2.olusturma_tarihi, d2.dosya_no
    limit 1;
    if v_oran is not null then v_oran_kaynak := 'odeme_sekli'; end if;
  end if;
  if v_oran is null then
    select public.on_odeme_orani_proforma(p.taslak ->> 'odeme', p.toplam) into v_oran
    from public.proformalar p
    where p.company_id = p_sirket
      and public.siparis_anahtar(p.proforma_no) = p_anahtar
      and public.on_odeme_orani_proforma(p.taslak ->> 'odeme', p.toplam) is not null
    order by p.updated_at desc nulls last
    limit 1;
    if v_oran is not null then v_oran_kaynak := 'proforma'; end if;
  end if;
  if v_durum = 'tamam' and v_oran is null and not v_tek then v_durum := 'oran_yok'; end if;

  v_kalan := coalesce(v_havuz, 0);
  for d in
    select d2.id, d2.dosya_no, d2.durum, d2.toplam_tutar, d2.fatura_talimati_gonderildi, d2.ham_veri
    from public.ihracat_dosyalari d2
    left join public.ana_siparisler a on a.id = d2.ana_siparis_id
    where d2.company_id = p_sirket
      and (public.siparis_anahtar(d2.proforma_no) = p_anahtar or public.siparis_anahtar(a.proforma_no) = p_anahtar)
    order by d2.olusturma_tarihi, d2.dosya_no
  loop
    v_mevcut := case when jsonb_typeof(d.ham_veri -> 'avans_tutari') = 'number' then (d.ham_veri ->> 'avans_tutari')::numeric end;
    v_kilit := case
      when coalesce(d.ham_veri ->> 'avans_elle', 'false') = 'true' then 'elle'
      when coalesce(d.fatura_talimati_gonderildi, false) then 'fatura_talimati'
      when d.durum ilike 'kapal%' then 'kapali'
    end;
    if v_durum <> 'tamam' then
      v_pay := null;
    elsif v_kilit is not null then
      v_pay := coalesce(v_mevcut, 0);
      v_kalan := v_kalan - v_pay;
    else
      v_pay := case when v_tek then greatest(round(v_kalan, 2), 0)
                    else least(round(coalesce(d.toplam_tutar, 0) * v_oran / 100, 2), greatest(round(v_kalan, 2), 0)) end;
      v_kalan := v_kalan - v_pay;
    end if;
    v_satirlar := v_satirlar || jsonb_build_object(
      'id', d.id, 'dosya_no', d.dosya_no, 'durum', d.durum, 'tutar', d.toplam_tutar,
      'mevcut', v_mevcut, 'pay', v_pay, 'kilit', v_kilit, 'dagitimli', coalesce(d.ham_veri ? 'avans_dagitim', false));
  end loop;

  return jsonb_build_object(
    'durum', case when v_tek and v_durum = 'tamam' then 'tek_dosya' else v_durum end, 'anahtar', p_anahtar, 'para', v_para,
    'havuz', v_havuz, 'havuz_tutar', o.tutar, 'havuz_para', o.para_birimi, 'karsilik', o.karsilik_tutar,
    'oran', v_oran, 'oran_kaynak', v_oran_kaynak,
    'dagitilan', case when v_durum = 'tamam' then round(v_havuz - v_kalan, 2) end,
    'kalan', case when v_durum = 'tamam' then round(v_kalan, 2) end,
    'dosyalar', v_satirlar);
end;
$$;

create or replace function public.on_odeme_dagit(p_sirket uuid, p_anahtar text)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v jsonb := public.on_odeme_dagitim(p_sirket, p_anahtar);
  r jsonb;
begin
  for r in select * from jsonb_array_elements(coalesce(v -> 'dosyalar', '[]'::jsonb)) loop
    continue when r ->> 'kilit' is not null;
    if v ->> 'durum' in ('tamam', 'tek_dosya') then
      if (r ->> 'pay')::numeric is distinct from (r ->> 'mevcut')::numeric or not (r ->> 'dagitimli')::boolean then
        update public.ihracat_dosyalari
        set ham_veri = coalesce(ham_veri, '{}'::jsonb)
          || jsonb_build_object('avans_tutari', (r ->> 'pay')::numeric,
                                'avans_dagitim', jsonb_build_object('proforma', p_anahtar, 'oran', (v ->> 'oran')::numeric,
                                  'havuz', (v ->> 'havuz')::numeric, 'para', v ->> 'para', 'tarih', now(),
                                  'tek', v ->> 'durum' = 'tek_dosya',
                                  -- tek dosyada yazilmadan onceki (proformadan gelen) avans saklanir; tek dosya olmaktan
                                  -- cikinca ya da on odeme geri alininca geri yuklenir
                                  'onceki', case when v ->> 'durum' = 'tek_dosya'
                                                 then coalesce(ham_veri -> 'avans_dagitim' -> 'onceki', ham_veri -> 'avans_tutari') end))
        where id = (r ->> 'id')::uuid and company_id = p_sirket;
      end if;
    elsif v ->> 'durum' in ('havuz_yok', 'takip_degil') and (r ->> 'dagitimli')::boolean then
      -- 02.12.2026: tek dosya yazimi geri alinir (onceki avans); siparis takibi dagitimi havuz yoksa temizlenir (eskisi gibi)
      update public.ihracat_dosyalari
      set ham_veri = (coalesce(ham_veri, '{}'::jsonb) - 'avans_dagitim')
        || jsonb_build_object('avans_tutari', case when coalesce((ham_veri -> 'avans_dagitim' ->> 'tek')::boolean, false)
                                                   then ham_veri -> 'avans_dagitim' -> 'onceki' end)
      where id = (r ->> 'id')::uuid and company_id = p_sirket
        and (v ->> 'durum' = 'havuz_yok' or coalesce((ham_veri -> 'avans_dagitim' ->> 'tek')::boolean, false));
    end if;
  end loop;
  return v;
end;
$$;

revoke all on function public.on_odeme_dagitim(uuid, text) from public, anon, authenticated;
revoke all on function public.on_odeme_dagit(uuid, text) from public, anon, authenticated;
grant execute on function public.on_odeme_dagitim(uuid, text) to service_role;
grant execute on function public.on_odeme_dagit(uuid, text) to service_role;
