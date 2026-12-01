-- ============================================================================
-- SATIN ALMA: ON ONAYDA KALEM DUZENLEME (01.12.2026)
-- ============================================================================
-- Kullanici: "on onay kisminda adet kismini ve urun kisimlarinda duzenleme yapilabilmeli."
-- Volkan Bey on onaydaki formun kalemini (urun adi, miktar, birim) Burak Bey'e sunmadan once duzeltir.
--  - YALNIZ durum 'on_onay' olan formun kalemi; sunulan / karar verilen form DEGISMEZ.
--  - Kurallar departman formuyla AYNI (sa_token_kalem_ekle): urun 2-200 karakter, miktar 0 < m <= 1.000.000
--    (2 basamak), birim listesi; ayni formda ayni urun + ayni tedarikci ikinci satir olamaz.
--  - Yetki: sa_yetki_kontrol ("satin_alma" sayfa yetkisi + sirket). Eski hali denetim_kayitlari'na duser
--    (satin_alma_kalemleri denetim tetigi).
-- ============================================================================

create or replace function public.sa_on_onay_kalem_duzenle(p_kalem_id uuid, p_urun text, p_miktar numeric, p_birim text)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_sirket uuid := public.sa_yetki_kontrol();
  k public.satin_alma_kalemleri;
  v_durum text;
  v_urun text := regexp_replace(btrim(coalesce(p_urun, '')), '\s+', ' ', 'g');
  v_miktar numeric := round(p_miktar, 2);
  v_var public.satin_alma_kalemleri;
begin
  select x.* into k from public.satin_alma_kalemleri x where x.id = p_kalem_id and x.company_id = v_sirket for update;
  if k.id is null then
    raise exception 'Kalem bulunamadı.' using errcode = 'P0002';
  end if;
  select l.durum into v_durum from public.satin_alma_listeleri l where l.id = k.liste_id for update;
  if v_durum is distinct from 'on_onay' then
    raise exception 'Yalnız ön onaydaki formun kalemi düzenlenebilir (form onaya sunulmuş olabilir). Sayfayı yenileyin.' using errcode = '23514';
  end if;
  if char_length(v_urun) not between 2 and 200 then
    raise exception 'Ürün adını yazın (2–200 karakter).' using errcode = '23514';
  end if;
  if v_miktar is null or v_miktar <= 0 or v_miktar > 1000000 then
    raise exception 'Miktar 0''dan büyük olmalı.' using errcode = '23514';
  end if;
  if coalesce(p_birim, '') not in ('adet', 'paket', 'koli', 'kutu', 'top', 'kg', 'gr', 'litre', 'metre', 'takim', 'kova', 'bidon', 'sise', 'kavanoz', 'diger') then
    raise exception 'Birim seçin.' using errcode = '23514';
  end if;
  select x.* into v_var from public.satin_alma_kalemleri x
   where x.liste_id = k.liste_id and x.id <> k.id
     and public.sa_urun_norm(x.urun) = public.sa_urun_norm(v_urun)
     and coalesce(public.sa_urun_norm(x.tedarikci), '') = coalesce(public.sa_urun_norm(k.tedarikci), '')
   limit 1;
  if v_var.id is not null then
    raise exception 'Bu formda aynı ürün zaten var: % (%). Diğer kalemin miktarını düzenleyin.', v_var.urun, v_var.talep_eden using errcode = '23505';
  end if;
  update public.satin_alma_kalemleri
     set urun = v_urun, miktar = v_miktar, birim = p_birim
   where id = k.id;
  update public.satin_alma_listeleri set guncelleme = now() where id = k.liste_id;
  return public.sa_liste_json(k.liste_id);
end; $function$;
revoke all on function public.sa_on_onay_kalem_duzenle(uuid, text, numeric, text) from public, anon;
grant execute on function public.sa_on_onay_kalem_duzenle(uuid, text, numeric, text) to authenticated, service_role;
