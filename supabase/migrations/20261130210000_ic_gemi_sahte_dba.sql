-- 30.11.2026: Gemi tahliye eslestirici "sahte DBA" yuzunden HIMALAYA tartimlarini baglamiyordu.
--
-- Bulgu: Solas (BAYKON Truck Scale) 27.11.2026 16:28'den beri SIRADAN tartimlara da SOLAS_02 (dba_belge_no) alanina
-- onceki bir numarayi tasiyor (258720262736 -> 34 tartim, 258720262730 -> 49 tartim ...). Bu kayitlarda SolasStatu
-- (dba_durum) = 0 ve konteyner yok: DBA GONDERILMEMIS. Gercek DBA'larda dba_durum 2 / 11 ve konteyner numarasi var
-- (dba_otomatik_kayitlari ile birebir; sahte numaralarla hicbir resmi yukleme yapilmadi).
-- ic_gemi_tartim_uygun "dba_belge_no is null" sartiyla bu tartimlari "ihracat konteyner tartimi" sayip disarida
-- birakiyordu -> MV HIMALAYA 27.11 16:28 sonrasi 85 tartim gemiye baglanmadi.
--
-- Duzeltme: tartim YALNIZ gercek DBA ise disarida kalir: dba_durum <> 0 YA DA dba_konteyner bir konteyner numarasi
-- (ISO 6346: 4 harf + 7 rakam; gonderilmeden once durum 0 olabilir). Durum 0 + bos / plaka yazilmis konteyner alani
-- = siradan tartim. Diger kurallar AYNEN korunur. Eslestirici (pg_cron 2 dk) bir sonraki calismada bagli olmayan
-- uygun tartimlari otomatik UNEX araci olarak ekler.
create or replace function public.ic_gemi_tartim_uygun(t kantar_tartimlari)
 returns boolean
 language sql
 stable security definer
 set search_path to 'public'
as $function$
  select coalesce(t.net_kg, 0) > 0 and t.cikis is not null
     and not (coalesce(t.dba_durum, 0) <> 0
              or upper(regexp_replace(coalesce(t.dba_konteyner, ''), '\s', '', 'g')) ~ '^[A-Z]{4}[0-9]{7}$')
     and not exists (select 1 from public.ic_gemi_araclari x where x.kantar_tartim_id = t.id)
     and (nullif(btrim(coalesce(t.irsaliye_no, '')), '') is null or not (
           exists (select 1 from public.ic_alis_teslimler s where s.company_id = t.company_id and ic_gemi_duz(s.irsaliye_no) <> ''
                   and position(ic_gemi_duz(s.irsaliye_no) in ic_gemi_duz(t.irsaliye_no)) > 0)
        or exists (select 1 from public.ic_sevkler v where v.company_id = t.company_id and ic_gemi_duz(v.irsaliye_no) <> ''
                   and position(ic_gemi_duz(v.irsaliye_no) in ic_gemi_duz(t.irsaliye_no)) > 0)));
$function$;
