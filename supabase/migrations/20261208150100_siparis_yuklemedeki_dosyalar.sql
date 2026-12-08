-- 08.12.2026 Siparis listesi: Ana Panel'de "Yukleme basladi" (sari) olan sevkiyatlar Excel'de / listede rezervasyonlu (mavi)
-- bolumde SARI gorunur (kullanici: "Ana panelde yuklemesi devam edenler siparis listesinde rezervasyonlu kisimda yani mavi
-- kisimda sari boyali sekilde gozukmeli"). Kural Ana Panel ile AYNI (lib/panel/is-listesi.ts yuklemeBasladi): acik dosya,
-- rezervasyon adedi > 0, en az 1 konteyner alinmis (numarasi girilmis) ve dolu (DBA'li) konteyner rezervasyon adedinden az.
create or replace function public.siparis_yuklemedeki_dosyalar()
returns table(dosya_no text, toplam integer, alinan integer, dolu integer)
language plpgsql stable security definer set search_path to 'public' as $$
begin
  if auth.uid() is null or auth_company_id() is null or not (ic_sayfa_yetkisi('proformalar') or ic_sayfa_yetkisi('analiz')) then
    raise exception 'Yetkiniz yok.';
  end if;
  return query
  select y.dosya_no, y.toplam, y.alinan, y.dolu from (
    select d.dosya_no,
      (select coalesce(sum(r.konteyner_adedi), 0) from rezervasyonlar r where r.dosya_id = d.id)::int toplam,
      (select count(*) from konteynerler k where k.dosya_id = d.id)::int alinan,
      (select count(*) from konteynerler k where k.dosya_id = d.id and k.dba_dosya_url is not null)::int dolu
    from ihracat_dosyalari d
    where d.company_id = auth_company_id() and d.durum in ('Açık', 'Acik') and d.dosya_no is not null
  ) y
  where y.toplam > 0 and y.alinan > 0 and y.dolu < y.toplam;
end;
$$;
revoke all on function public.siparis_yuklemedeki_dosyalar() from public, anon;
grant execute on function public.siparis_yuklemedeki_dosyalar() to authenticated;
