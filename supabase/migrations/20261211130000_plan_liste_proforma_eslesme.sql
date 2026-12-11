-- ============================================================================
-- PLAN BOOKING'I -> SIPARIS (PROFORMA): SIPARIS LISTESI ESLESMESI YEDEK KURAL (11.12.2026)
-- ============================================================================
-- Kullanici: on odemesi girilmis proforma Ana Panel'de "Rezervasyon bekliyor" olarak durur; guncel yukleme plani
-- yuklenince rezervasyon karti otomatik dolmali, geriye yalniz navlun kalmali.
-- Sorun: Excel plan satirinda booking'in siparisi yalniz siparis_id / proforma_id / siparis listesinin BL NO hucresinden
-- bulunuyordu. Siparis Listesi ise booking'i on odemesi alinmis siparise musteri + varis limani + konteyner ile zaten
-- eslestiriyor (siparis_listesi_veri, "rezervasyonlu" satir). Bu eslesme plan tarafinda kullanilmadigi icin:
--   * plan yuklemesinde "Siparisi (proforma) bulunamadi; kart acilmadi." uyarisi ve kart acilmamasi,
--   * Ana Panel'de ayni booking icin "Proforma yukle" onerisi.
-- Degisiklik (yeni yedek kural, mevcut kurallar ONCE gelir; hicbir kayit degismez):
--   1) plan_liste_proformasi_ic(sirket, booking): Siparis Listesi'nde bu booking'le "rezervasyonlu" eslesen TEK proforma;
--      birden cok farkli proformaya eslesiyorsa NULL (yanlis siparise kart acilmaz; Dosya sayfasindan elle).
--   2) plan_rez_hedefi_ic: siparis_id / proforma_id / BL NO'dan proforma bulunamazsa 1) kullanilir
--      (yukleme_plani_aktar, yukleme_plani_rez_onizle, plan_rezervasyonu_karta_yaz bu fonksiyonu kullanir).
--   3) yukleme_plani_veri: kartsiz Excel booking'inin proformasi ayni kuralla; Siparis Listesi verisi fonksiyonda bir kez
--      hesaplanir (bekleyen satirlar zaten kullaniyordu). Ana Panel is emirleri bu veriden beslenir.
-- Kuru calistirma (11.12.2026 canli veri): yukleme_plani_veri 264 satirin yalniz 2'sinde proforma doldu (ikisi de Siparis
-- Listesi'nde "rezervasyonlu" eslesen kartsiz booking), baska hicbir satir degismedi; sure ~1,2 sn (degismedi).
-- Uygulama: canli tanim uzerinde metin degisimi; beklenen metin yoksa hata verir. Idempotent.
-- ============================================================================

create or replace function public.plan_liste_proformasi_ic(p_sirket uuid, p_booking text)
returns text
language sql stable security definer set search_path = public as
$f$
  select case when count(distinct siparis_anahtar(l.proforma_no)) = 1 then min(l.proforma_no) end
  from siparis_listesi_veri(p_sirket) l
  where booking_anahtar(p_booking) is not null and l.durum = 'rezervasyonlu'
    and nullif(btrim(l.proforma_no), '') is not null
    and booking_anahtar(l.booking_no) = booking_anahtar(p_booking)
$f$;

revoke all on function public.plan_liste_proformasi_ic(uuid, text) from public, anon, authenticated;

comment on function public.plan_liste_proformasi_ic(uuid, text) is
  'Siparis Listesi eslesmesinden booking''in tek proformasi; birden cok ise NULL (11.12.2026). Ic yardimci.';

do $$
declare
  d text;
  n text;
begin
  d := pg_get_functiondef('public.plan_rez_hedefi_ic'::regproc);
  if position('plan_liste_proformasi_ic' in d) = 0 then
    n := replace(d, '       order by (s.durum <> ''sevk_edildi'') desc, s.updated_at desc limit 1));' || chr(10) ||
                    '    if v_pf is null then' || chr(10),
                    '       order by (s.durum <> ''sevk_edildi'') desc, s.updated_at desc limit 1),' || chr(10) ||
                    '      -- 11.12.2026: Siparis Listesi''nin musteri + liman + konteyner eslesmesi (tek proforma ise)' || chr(10) ||
                    '      plan_liste_proformasi_ic(p_sirket, p_plan->>''booking_no''));' || chr(10) ||
                    '    if v_pf is null then' || chr(10));
    if n = d then raise exception 'plan_rez_hedefi_ic: proforma bulma blogu beklenen metinde degil'; end if;
    execute n;
  end if;

  d := pg_get_functiondef('public.yukleme_plani_veri'::regproc);
  if position('liste_pf_eslesme' in d) = 0 then
    n := replace(d, '  with rez as (' || chr(10),
      '  with liste as materialized (select * from siparis_listesi_veri(p_company)),' || chr(10) ||
      '  liste_pf_eslesme as (' || chr(10) ||
      '    -- 11.12.2026: Siparis Listesi''nin booking -> siparis eslesmesi; yalniz tek proformaya eslesen booking' || chr(10) ||
      '    select booking_anahtar(l.booking_no) bk, min(l.proforma_no) proforma_no from liste l' || chr(10) ||
      '    where l.durum = ''rezervasyonlu'' and nullif(btrim(l.proforma_no), '''') is not null and booking_anahtar(l.booking_no) is not null' || chr(10) ||
      '    group by booking_anahtar(l.booking_no) having count(distinct siparis_anahtar(l.proforma_no)) = 1' || chr(10) ||
      '  ),' || chr(10) ||
      '  rez as (' || chr(10));
    if n = d then raise exception 'yukleme_plani_veri: with rez beklenen metinde degil'; end if;
    d := n;
    n := replace(d, '         order by (s.durum <> ''sevk_edildi'') desc, s.updated_at desc limit 1)) proforma_no,' || chr(10),
      '         order by (s.durum <> ''sevk_edildi'') desc, s.updated_at desc limit 1),' || chr(10) ||
      '        (select e.proforma_no from liste_pf_eslesme e where r.id is null and e.bk = booking_anahtar(p.booking_no))) proforma_no,' || chr(10));
    if n = d then raise exception 'yukleme_plani_veri: proforma_no ifadesi beklenen metinde degil'; end if;
    d := n;
    n := replace(d, '    from siparis_listesi_veri(p_company) s' || chr(10), '    from liste s' || chr(10));
    if n = d then raise exception 'yukleme_plani_veri: bekleyen kaynagi beklenen metinde degil'; end if;
    execute n;
  end if;
end $$;
