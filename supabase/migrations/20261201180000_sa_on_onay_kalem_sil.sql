-- ============================================================================
-- SATIN ALMA: ON ONAYDA KALEM SILME (01.12.2026)
-- ============================================================================
-- Kullanici: "On onayda urun silebilmeliyim. Mesela 07 uc kaldirilmali."
--  - YALNIZ durum 'on_onay' olan formun kalemi; sunulan / karar verilen form DEGISMEZ.
--  - Formun SON kalemi silinemez (bos form toplu listeye girmesin): o form toplu listeye eklenmez
--    (on onay ekraninda isaret kaldirilir).
--  - Yetki: sa_yetki_kontrol. Silinen kalemin tamami denetim_kayitlari'na duser (denetim tetigi).
-- ============================================================================

create or replace function public.sa_on_onay_kalem_sil(p_kalem_id uuid)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_sirket uuid := public.sa_yetki_kontrol();
  k public.satin_alma_kalemleri;
  v_durum text;
begin
  select x.* into k from public.satin_alma_kalemleri x where x.id = p_kalem_id and x.company_id = v_sirket for update;
  if k.id is null then
    raise exception 'Kalem bulunamadı (silinmiş olabilir). Sayfayı yenileyin.' using errcode = 'P0002';
  end if;
  select l.durum into v_durum from public.satin_alma_listeleri l where l.id = k.liste_id for update;
  if v_durum is distinct from 'on_onay' then
    raise exception 'Yalnız ön onaydaki formun kalemi silinebilir (form onaya sunulmuş olabilir). Sayfayı yenileyin.' using errcode = '23514';
  end if;
  if not exists (select 1 from public.satin_alma_kalemleri x where x.liste_id = k.liste_id and x.id <> k.id) then
    raise exception 'Formdaki son kalem silinemez. Bu formu toplu listeye eklemeyin (işaretini kaldırın).' using errcode = '23514';
  end if;
  delete from public.satin_alma_kalemleri where id = k.id;
  update public.satin_alma_listeleri set guncelleme = now() where id = k.liste_id;
  return public.sa_liste_json(k.liste_id);
end; $function$;
revoke all on function public.sa_on_onay_kalem_sil(uuid) from public, anon;
grant execute on function public.sa_on_onay_kalem_sil(uuid) to authenticated, service_role;
