-- ============================================================================
-- YUKLEME PLANI: REZERVASYON GIR / DUZENLE (02.12.2026)
-- Kullanici: "Rezervasyon bekleyen kisimda rezervasyon bilgisi girildiginde yukleme plani cikmali. Olay budur. Ama ilgili
-- bilgiler revize de edilebilmeli." / "Rezervasyon bilgileri girildiginde ardiyesiz giris tarihi bilgisine gore
-- siralanmali." / "Son navlun teklifleri kisminda navlun tutarlari revize edilebilmeli ve kaydedilebilmeli. Her yerde
-- kendini guncellemeli." / "yukleme planinda free time ve transit sure bilgisi revize edilebilmeli ve kaydedilebilmeli."
--
--  1) sevkiyat_plani: proforma_id (sistem proformasina bagli elle booking), free_time_gun, transit_gun.
--  2) plan_haftasi(date): lojistigin hafta kurali (Pazar baslar; _shared/siparis-liste.ts haftaNo ile ayni).
--  3) plan_rezervasyon_kaydet(hedef, veri, islem): plan tablosuna TEK yazma yolu (RLS yalniz okuma).
--       'siparis:excel:<defter>' / 'siparis:proforma:<proforma>' -> yeni plan satiri (kaynak 'elle'), siparise bagli
--       'rez:<rezervasyon>'  -> dosya rezervasyonunun plan satiri (free time / transit / plan alanlari icin); varsa guncellenir
--       'excel:<plan>'       -> duzenleme;  islem 'sil' -> yalniz buradan girilmis, rezervasyona bagli olmayan satir
--     Dosyasi olan sipariste rezervasyon dosyaya yazilir (istemci: rezervasyon kartiyla ayni kod), sonra 'rez:'.
--     Denetim: denetim_kayitlari (plan tablosunda tetikleyici yok; Excel aktarimi gurultu yapmasin).
--  4) rezervasyonlar -> plan baglantisi: ayni booking'li bagsiz plan satiri rezervasyona baglanir (Excel aktarimiyla ayni kural).
--  5) siparis_listesi_veri: elle booking siparise / proformaya baglanir (kismi adet bekler); Excel'de bir siparisin BL NO'sundaki
--     booking baska siparise sayilmaz. Kuru calistirma farki: 2 satir (ayni musterinin bir siparisi bekleyene duser, digerinin booking'i gorunur).
--  6) yukleme_plani_veri: sona plan_id, plan_kaynak, rezervasyon_id, dosya_id, free_time_gun, transit_gun (duzenleme icin).
--  7) navlun_teklif_duzelt: teklif tutari / free time / transit duzeltmesi (kaynak 'elle'; mail yeniden okununca ezilmez),
--     navlun_kontrol_islemleri kaydi, tutar degistiyse degerlendirme yeniden.
-- ============================================================================

-- 1)
alter table public.sevkiyat_plani
  add column if not exists proforma_id uuid references public.proformalar(id) on delete set null,
  add column if not exists free_time_gun integer,
  add column if not exists transit_gun integer;
alter table public.sevkiyat_plani
  add constraint sevkiyat_plani_free_time_gun_check check (free_time_gun is null or (free_time_gun >= 0 and free_time_gun <= 90)),
  add constraint sevkiyat_plani_transit_gun_check check (transit_gun is null or (transit_gun >= 0 and transit_gun <= 120));
create index if not exists sevkiyat_plani_proforma_idx on public.sevkiyat_plani (proforma_id) where proforma_id is not null;
create index if not exists sevkiyat_plani_siparis_idx on public.sevkiyat_plani (siparis_id) where siparis_id is not null;

-- 2)
create or replace function public.plan_haftasi(p_tarih date)
returns integer language sql immutable set search_path = public as $$
  select case when p_tarih is null then null
    else (extract(doy from p_tarih)::int - 1 + extract(dow from make_date(extract(year from p_tarih)::int, 1, 1))::int) / 7 + 1 end
$$;

-- 3)
create or replace function public.plan_rezervasyon_kaydet(p_hedef text, p_veri jsonb default '{}'::jsonb, p_islem text default 'kaydet')
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_sirket uuid := auth_company_id();
  v_kim text;
  v jsonb := coalesce(p_veri, '{}'::jsonb);
  v_tur text;
  v_id uuid;
  v_eski sevkiyat_plani%rowtype;
  v_yeni sevkiyat_plani%rowtype;
  s record;
  r record;
  v_bk text;
  v_kont int;
  v_etd date; v_ardiyesiz date; v_bos date;
  v_talimat timestamptz; v_beyan timestamptz;
  v_navlun numeric; v_lokal numeric; v_para text;
  v_ft int; v_tt int;
  v_cakisan text;
  v_ref date;
  v_mevcut uuid;
begin
  if auth.uid() is null or v_sirket is null or not ic_sayfa_yetkisi('proformalar') then
    raise exception 'Yetkiniz yok.';
  end if;
  begin v_kim := left(lower(coalesce(auth.jwt() ->> 'email', '')), 120); exception when others then v_kim := null; end;
  if p_islem is null or p_islem not in ('kaydet', 'sil') then raise exception 'Bilinmeyen işlem.'; end if;

  if p_hedef ~* '^siparis:excel:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    v_tur := 'siparis'; v_id := substr(p_hedef, 15)::uuid;
  elsif p_hedef ~* '^siparis:proforma:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    v_tur := 'proforma'; v_id := substr(p_hedef, 18)::uuid;
  elsif p_hedef ~* '^rez:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    v_tur := 'rez'; v_id := substr(p_hedef, 5)::uuid;
  elsif p_hedef ~* '^excel:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    v_tur := 'plan'; v_id := substr(p_hedef, 7)::uuid;
  else
    raise exception 'Bu satır buradan kaydedilemez.';
  end if;

  -- Rezervasyonun plan satiri zaten varsa (Excel'den gelip baglanmis ya da daha once acilmis) o satir guncellenir
  if v_tur = 'rez' then
    select p.id into v_mevcut from sevkiyat_plani p where p.company_id = v_sirket and p.rezervasyon_id = v_id limit 1;
    if v_mevcut is not null then v_tur := 'plan'; v_id := v_mevcut; end if;
  end if;

  if v_tur = 'plan' then
    select * into v_eski from sevkiyat_plani where id = v_id and company_id = v_sirket for update;
    if not found then raise exception 'Plan satırı bulunamadı (liste değişmiş olabilir; sayfayı yenileyin).'; end if;
  end if;

  -- Kaldirma: yalniz buradan girilmis, dosya rezervasyonuna bagli olmayan satir (siparis yeniden "rezervasyon bekleyen" olur)
  if p_islem = 'sil' then
    if v_tur <> 'plan' then raise exception 'Bu satır kaldırılamaz.'; end if;
    if v_eski.kaynak <> 'elle' then raise exception 'Excel''den gelen satır buradan kaldırılamaz; yükleme planı Excel''inden çıkarın.'; end if;
    if v_eski.rezervasyon_id is not null then raise exception 'Bu booking bir ihracat dosyasının rezervasyonu; dosyanın Rezervasyon kartından silinir.'; end if;
    delete from sevkiyat_plani where id = v_eski.id and company_id = v_sirket and kaynak = 'elle' and rezervasyon_id is null;
    insert into denetim_kayitlari (tablo_adi, islem, kayit_id, eski_veri, yeni_veri, degistiren_kullanici, degistiren_email, company_id)
    values ('sevkiyat_plani', 'DELETE', v_eski.id, to_jsonb(v_eski), null, auth.uid(), nullif(v_kim, ''), v_sirket);
    return jsonb_build_object('ok', true, 'silinen', v_eski.booking_no);
  end if;

  -- Alanlar (istemci de denetler; burada son kontrol)
  begin
    v_bk := btrim(coalesce(v ->> 'booking_no', ''));
    v_kont := nullif(btrim(coalesce(v ->> 'konteyner', '')), '')::int;
    v_etd := nullif(v ->> 'etd', '')::date;
    v_ardiyesiz := nullif(v ->> 'ardiyesiz_giris', '')::date;
    v_bos := nullif(v ->> 'bos_ekipman_tarihi', '')::date;
    -- cut-off: yerel saat UTC etiketiyle (lib/cutoff-utils.ts kurali)
    v_talimat := nullif(v ->> 'talimat_cutoff', '')::timestamp at time zone 'UTC';
    v_beyan := nullif(v ->> 'beyan_cutoff', '')::timestamp at time zone 'UTC';
    v_navlun := nullif(btrim(coalesce(v ->> 'navlun', '')), '')::numeric;
    v_lokal := nullif(btrim(coalesce(v ->> 'lokal', '')), '')::numeric;
    v_ft := nullif(btrim(coalesce(v ->> 'free_time_gun', '')), '')::int;
    v_tt := nullif(btrim(coalesce(v ->> 'transit_gun', '')), '')::int;
  exception when others then
    raise exception 'Girilen değerlerden biri geçersiz (tarih / sayı).';
  end;
  v_para := upper(coalesce(nullif(btrim(v ->> 'navlun_para'), ''), 'USD'));
  if char_length(v_bk) < 3 or char_length(v_bk) > 60 or booking_anahtar(v_bk) is null then raise exception 'Booking no girin (3-60 karakter).'; end if;
  if v_kont is null or v_kont < 1 or v_kont > 1000 then raise exception 'Konteyner adedini girin.'; end if;
  if nullif(btrim(coalesce(v ->> 'acente', '')), '') is null then raise exception 'Acente girin.'; end if;
  if v_ardiyesiz is null and v_etd is null then raise exception 'Ardiyesiz giriş ya da ETD girin.'; end if;
  if v_para not in ('USD', 'EUR') then raise exception 'Navlun para birimi USD ya da EUR olmalı.'; end if;
  if v_navlun is not null and (v_navlun < 0 or v_navlun >= 100000) then raise exception 'Navlun tutarı geçersiz.'; end if;
  if v_lokal is not null and (v_lokal < 0 or v_lokal >= 100000) then raise exception 'Lokal masraf geçersiz.'; end if;
  if v_ft is not null and (v_ft < 0 or v_ft > 90) then raise exception 'Free time 0-90 gün olmalı.'; end if;
  if v_tt is not null and (v_tt < 0 or v_tt > 120) then raise exception 'Transit süre 0-120 gün olmalı.'; end if;

  -- Ayni booking planda baska satirda olamaz
  select coalesce(p.musteri, p.booking_no) into v_cakisan from sevkiyat_plani p
  where p.company_id = v_sirket and booking_anahtar(p.booking_no) = booking_anahtar(v_bk) and p.id is distinct from v_eski.id limit 1;
  if v_cakisan is not null then raise exception 'Bu booking planda zaten var (%).', v_cakisan; end if;

  v_ref := coalesce(v_ardiyesiz, v_etd);

  if v_tur = 'plan' then
    v_yeni := v_eski;
  else
    v_yeni.id := gen_random_uuid();
    v_yeni.company_id := v_sirket;
    v_yeni.kaynak := 'elle';
    v_yeni.created_at := now();
    if v_tur in ('siparis', 'proforma') then
      select * into s from siparis_listesi_veri(v_sirket) x
      where x.anahtar = case when v_tur = 'siparis' then 'excel:' else 'proforma:' end || v_id::text and x.durum = 'on_odeme_alindi';
      if not found then raise exception 'Bu sipariş rezervasyon beklemiyor (liste değişmiş olabilir; sayfayı yenileyin).'; end if;
      if s.dosya_no is not null then raise exception 'Bu siparişin ihracat dosyası var (%); rezervasyon dosyaya girilir.', s.dosya_no; end if;
      if s.bekleyen_konteyner is not null and v_kont > s.bekleyen_konteyner then
        raise exception 'Bu siparişte rezervasyon bekleyen % konteyner var; daha fazlası girilemez.', s.bekleyen_konteyner;
      end if;
      if v_tur = 'siparis' then
        v_yeni.siparis_id := v_id;
      else
        perform 1 from proformalar where id = v_id and company_id = v_sirket;
        if not found then raise exception 'Proforma bulunamadı.'; end if;
        v_yeni.proforma_id := v_id;
      end if;
      v_yeni.musteri := s.firma; v_yeni.cinsi := s.urun; v_yeni.varis_limani := s.liman;
      v_yeni.cuval_markasi := s.marka; v_yeni.ambalaj := s.paketleme;
      -- ayni booking'li dosya rezervasyonu varsa bagla (Excel aktarimiyla ayni kural)
      select x.id, x.dosya_id into r from rezervasyonlar x
      where x.company_id = v_sirket and booking_anahtar(x.booking_no) = booking_anahtar(v_bk)
      order by x.olusturma_tarihi desc nulls last limit 1;
      if found then v_yeni.rezervasyon_id := r.id; v_yeni.dosya_id := r.dosya_id; end if;
    else
      select x.id, x.dosya_id, d.alici_firma, d.urun_tanimi, d.varis_limani, d.marka, d.ambalaj into r
      from rezervasyonlar x left join ihracat_dosyalari d on d.id = x.dosya_id and d.company_id = v_sirket
      where x.id = v_id and x.company_id = v_sirket;
      if not found then raise exception 'Rezervasyon bulunamadı.'; end if;
      v_yeni.rezervasyon_id := r.id; v_yeni.dosya_id := r.dosya_id;
      v_yeni.musteri := r.alici_firma; v_yeni.cinsi := r.urun_tanimi; v_yeni.varis_limani := r.varis_limani;
      v_yeni.cuval_markasi := r.marka; v_yeni.ambalaj := r.ambalaj;
    end if;
  end if;

  v_yeni.booking_no := v_bk;
  v_yeni.konteyner := v_kont;
  v_yeni.acente := left(btrim(v ->> 'acente'), 80);
  v_yeni.liman := nullif(left(btrim(coalesce(v ->> 'liman', '')), 80), '');
  v_yeni.ekipman := nullif(left(btrim(coalesce(v ->> 'ekipman', '')), 80), '');
  v_yeni.gemi := nullif(left(btrim(coalesce(v ->> 'gemi', '')), 80), '');
  v_yeni.sefer := nullif(left(btrim(coalesce(v ->> 'sefer', '')), 40), '');
  if nullif(btrim(coalesce(v ->> 'varis_limani', '')), '') is not null then v_yeni.varis_limani := left(btrim(v ->> 'varis_limani'), 80); end if;
  v_yeni.etd := v_etd;
  v_yeni.ardiyesiz_giris := v_ardiyesiz;
  v_yeni.bos_ekipman_tarihi := v_bos;
  v_yeni.talimat_cutoff := v_talimat;
  v_yeni.beyan_cutoff := v_beyan;
  v_yeni.free_time_gun := v_ft;
  v_yeni.transit_gun := v_tt;
  if v_eski.id is null or v_navlun is distinct from v_eski.navlun_kont or v_lokal is distinct from v_eski.lokal_kont or v_para is distinct from v_eski.navlun_para then
    v_yeni.navlun_kont := v_navlun;
    v_yeni.lokal_kont := v_lokal;
    v_yeni.navlun_para := v_para;
    v_yeni.navlun_kaynak := case when v_navlun is null and v_lokal is null then null else 'elle' end;
    v_yeni.navlun_giren := case when v_navlun is null and v_lokal is null then null else nullif(v_kim, '') end;
    v_yeni.navlun_tarihi := case when v_navlun is null and v_lokal is null then null else now() end;
  end if;
  -- Hafta: elle satirda ardiyesiz girisin (yoksa ETD) haftasi; Excel satirinda operasyonun haftasi kalir
  if v_yeni.kaynak = 'elle' then
    v_yeni.hafta := plan_haftasi(v_ref);
    v_yeni.yil := extract(year from v_ref)::int;
    v_yeni.hafta_baslik := null;
  end if;
  v_yeni.updated_at := now();

  if v_tur = 'plan' then
    update sevkiyat_plani set
      booking_no = v_yeni.booking_no, konteyner = v_yeni.konteyner, acente = v_yeni.acente, liman = v_yeni.liman, ekipman = v_yeni.ekipman,
      gemi = v_yeni.gemi, sefer = v_yeni.sefer, varis_limani = v_yeni.varis_limani, etd = v_yeni.etd, ardiyesiz_giris = v_yeni.ardiyesiz_giris,
      bos_ekipman_tarihi = v_yeni.bos_ekipman_tarihi, talimat_cutoff = v_yeni.talimat_cutoff, beyan_cutoff = v_yeni.beyan_cutoff,
      free_time_gun = v_yeni.free_time_gun, transit_gun = v_yeni.transit_gun, navlun_kont = v_yeni.navlun_kont, lokal_kont = v_yeni.lokal_kont,
      navlun_para = v_yeni.navlun_para, navlun_kaynak = v_yeni.navlun_kaynak, navlun_giren = v_yeni.navlun_giren, navlun_tarihi = v_yeni.navlun_tarihi,
      hafta = v_yeni.hafta, yil = v_yeni.yil, hafta_baslik = v_yeni.hafta_baslik, updated_at = v_yeni.updated_at
    where id = v_eski.id and company_id = v_sirket;
    insert into denetim_kayitlari (tablo_adi, islem, kayit_id, eski_veri, yeni_veri, degistiren_kullanici, degistiren_email, company_id)
    values ('sevkiyat_plani', 'UPDATE', v_eski.id, to_jsonb(v_eski), to_jsonb(v_yeni), auth.uid(), nullif(v_kim, ''), v_sirket);
  else
    insert into sevkiyat_plani select v_yeni.*;
    insert into denetim_kayitlari (tablo_adi, islem, kayit_id, eski_veri, yeni_veri, degistiren_kullanici, degistiren_email, company_id)
    values ('sevkiyat_plani', 'INSERT', v_yeni.id, null, to_jsonb(v_yeni), auth.uid(), nullif(v_kim, ''), v_sirket);
  end if;

  return jsonb_build_object('ok', true, 'plan_id', v_yeni.id, 'booking_no', v_yeni.booking_no, 'hafta', v_yeni.hafta, 'yil', v_yeni.yil);
end;
$$;
revoke all on function public.plan_rezervasyon_kaydet(text, jsonb, text) from public, anon;
grant execute on function public.plan_rezervasyon_kaydet(text, jsonb, text) to authenticated;

-- 4)
create or replace function public.rezervasyon_plan_bagla()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  begin
    if new.company_id is not null and booking_anahtar(new.booking_no) is not null then
      update sevkiyat_plani p set rezervasyon_id = new.id, dosya_id = coalesce(p.dosya_id, new.dosya_id), updated_at = now()
      where p.company_id = new.company_id and p.rezervasyon_id is null and booking_anahtar(p.booking_no) = booking_anahtar(new.booking_no);
    end if;
  exception when others then
    raise warning 'rezervasyon_plan_bagla: %', sqlerrm;
  end;
  return null;
end;
$$;
drop trigger if exists trg_rezervasyon_plan_bagla on public.rezervasyonlar;
create trigger trg_rezervasyon_plan_bagla after insert or update of booking_no on public.rezervasyonlar
  for each row execute function public.rezervasyon_plan_bagla();

-- 5)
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
        (select d.dosya_id from dos d where s.bl_no is not null and siparis_anahtar(d.bl_no) = siparis_anahtar(s.bl_no) limit 1),
        -- 18.11.2026: Excel BL NO = dosyanin rezervasyon booking'i
        (select d.dosya_id from dos d where booking_anahtar(s.bl_no) is not null and exists (select 1 from rezervasyonlar x
           where x.dosya_id = d.dosya_id and x.company_id = p_company and booking_anahtar(x.booking_no) = booking_anahtar(s.bl_no)) limit 1),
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

-- 6)
drop function if exists public.yukleme_plani_veri(uuid);
create function public.yukleme_plani_veri(p_company uuid)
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
      coalesce(p.navlun_para, r.para_birimi, 'USD') navlun_para, r.dosya_no, r.proforma_no,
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

-- 7)
create or replace function public.navlun_teklif_duzelt(p_id uuid, p_tutar numeric, p_free_time integer default null,
  p_transit text default null, p_gerekce text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_sirket uuid := auth_company_id();
  v_kim text;
  t navlun_teklifleri;
  v_tt text := nullif(btrim(coalesce(p_transit, '')), '');
  v_tetikle boolean;
begin
  if auth.uid() is null or v_sirket is null
     or not (ic_sayfa_yetkisi('proformalar') or ic_sayfa_yetkisi('analiz') or ic_sayfa_yetkisi('navlun')) then
    raise exception 'Yetkiniz yok.';
  end if;
  begin v_kim := left(lower(coalesce(auth.jwt() ->> 'email', '')), 120); exception when others then v_kim := null; end;
  select * into t from navlun_teklifleri where id = p_id and company_id = v_sirket for update;
  if not found then raise exception 'Teklif bulunamadı (liste değişmiş olabilir; sayfayı yenileyin).'; end if;
  if t.tur not in ('teklif', 'karsi_teklif') then raise exception 'Yalnız teklif / karşı teklif düzeltilebilir.'; end if;
  if p_tutar is null or p_tutar <= 0 or p_tutar >= 100000 then raise exception 'Navlun tutarı geçersiz.'; end if;
  if p_free_time is not null and (p_free_time < 0 or p_free_time > 90) then raise exception 'Free time 0-90 gün olmalı.'; end if;
  if v_tt is not null and v_tt !~ '^\d{1,3}(-\d{1,3})?$' then raise exception 'Transit süreyi 28 ya da 28-32 gibi yazın.'; end if;
  if row(t.tutar, t.free_time_gun, t.transit_gun) is not distinct from row(p_tutar, p_free_time, v_tt) then
    return jsonb_build_object('ok', true, 'degisti', false);
  end if;
  v_tetikle := t.tutar is distinct from p_tutar;
  -- kaynak 'elle': mail yeniden okununca bu teklif silinmez, ayni liman / ekipman icin mail satiri yeniden eklenmez (navlun_kaydet)
  update navlun_teklifleri set tutar = p_tutar, free_time_gun = p_free_time, transit_gun = v_tt, kaynak = 'elle'
  where id = t.id and company_id = v_sirket;
  insert into navlun_kontrol_islemleri (company_id, hedef_tur, hedef_id, islem, onceki, sonraki, gerekce, kullanici, kullanici_eposta)
  values (v_sirket, 'teklif', t.id::text, 'duzelt',
    jsonb_build_object('tutar', t.tutar, 'free_time_gun', t.free_time_gun, 'transit_gun', t.transit_gun, 'kaynak', t.kaynak),
    jsonb_build_object('tutar', p_tutar, 'free_time_gun', p_free_time, 'transit_gun', v_tt, 'kaynak', 'elle'),
    nullif(left(btrim(coalesce(p_gerekce, '')), 500), ''), auth.uid(), nullif(v_kim, ''));
  if v_tetikle then perform navlun_degerlendir_tetikle(); end if;
  return jsonb_build_object('ok', true, 'degisti', true, 'yeniden_hesap', v_tetikle);
end;
$$;
revoke all on function public.navlun_teklif_duzelt(uuid, numeric, integer, text, text) from public, anon;
grant execute on function public.navlun_teklif_duzelt(uuid, numeric, integer, text, text) to authenticated;
