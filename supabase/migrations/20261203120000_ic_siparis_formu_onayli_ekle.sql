-- ============================================================================
-- 03.12.2026 (kullanici): "Musteriden gelen onayli formu oraya ekleyebilmeliyiz."
-- Is emri onayli form olmadan acildiysa (iş emrine sistemin kase-imzali formu kondu) musterinin onayli / imzali kopyasi
-- SONRADAN eklenir: tek islemde formun imzali_form_yolu/adi ve is emrinin siparis_formu_yolu/adi bu belgeye baglanir.
-- Kurallar: yalniz ic_piyasa yetkilisi, kendi sirketi; form 'onaylandi' + is emri bagli; onayli form BIR KEZ eklenir
-- (mevcut imzali kopyanin ustune yazilmaz); yol <sirket>/siparis/*.pdf. Bildirim uretmez (is emri durumu degismez).
-- ============================================================================
create or replace function public.ic_siparis_formu_onayli_ekle(p_form_id uuid, p_yol text, p_ad text)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  f public.ic_siparis_formlari;
  v_sirket uuid := auth_company_id();
  v_ad text := left(nullif(btrim(coalesce(p_ad, '')), ''), 255);
  v_ie text;
begin
  if v_sirket is null or not ic_sayfa_yetkisi('ic_piyasa') then
    raise exception 'Bu işlem için iç piyasa yetkisi gerekli.' using errcode = '42501';
  end if;
  select * into f from public.ic_siparis_formlari where id = p_form_id and company_id = v_sirket for update;
  if f.id is null then
    raise exception 'Sipariş formu bulunamadı.' using errcode = 'P0002';
  end if;
  if f.durum <> 'onaylandi' or f.is_emri_id is null then
    raise exception 'Onaylı form yalnız iş emri açılmış formlara sonradan eklenir; onay bekleyen formda "Onay geldi" penceresinden ekleyin.' using errcode = '23514';
  end if;
  if f.imzali_form_yolu is not null then
    raise exception 'Bu formun onaylı kopyası zaten eklenmiş.' using errcode = '23505';
  end if;
  if p_yol is null or split_part(p_yol, '/', 1) <> v_sirket::text or split_part(p_yol, '/', 2) <> 'siparis'
     or p_yol !~ '\.pdf$' or position('..' in p_yol) > 0 then
    raise exception 'Belge yolu geçersiz.' using errcode = '23514';
  end if;
  update public.ic_siparis_formlari
     set imzali_form_yolu = p_yol, imzali_form_adi = coalesce(v_ad, 'Onaylı form.pdf')
   where id = f.id;
  update public.ic_is_emirleri
     set siparis_formu_yolu = p_yol, siparis_formu_adi = coalesce(v_ad, 'Onaylı form.pdf'), guncelleme = now()
   where id = f.is_emri_id and company_id = v_sirket
  returning is_emri_no into v_ie;
  if v_ie is null then
    raise exception 'Bağlı iş emri bulunamadı.' using errcode = 'P0002';
  end if;
  return jsonb_build_object('form_no', f.form_no, 'is_emri_no', v_ie);
end;
$$;
revoke all on function public.ic_siparis_formu_onayli_ekle(uuid, text, text) from public, anon;
grant execute on function public.ic_siparis_formu_onayli_ekle(uuid, text, text) to authenticated;
