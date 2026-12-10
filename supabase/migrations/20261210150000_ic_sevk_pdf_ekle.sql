-- ============================================================================
-- IC PIYASA - SATIS SEVKINE IRSALIYE PDF'I SONRADAN EKLEME (10.12.2026)
-- ============================================================================
-- Kullanici: alistaki "Irsaliye PDF'lerini ekle"nin satis karsiligi. PDF'siz girilmis satis sevkine (ornek: sohbetten /
-- e-postadan islenen arac, sistem oncesi kayit) irsaliye PDF'i SONRADAN, BIR KEZ eklenebilir.
--  * Yalniz bos irsaliye_dosya_yolu doldurulur (+ dosya adi); "PDF yuklenmedi" uyarilari silinir. Sevkin baska hicbir
--    alani (plaka, kg, irsaliye no, cikis, gecmis) DEGISMEZ. Dolu yol degistirilemez.
--  * Yol: <sirket>/irsaliye/<is_emri_id>/...pdf (mevcut depo politikasi ic_belge_insert ile ayni klasor).
--  * Yetki: oturum + sirket + ic_piyasa sayfa yetkisi. ic_sevkler'de UPDATE politikasi yok; yazma yalniz bu fonksiyonla.
--  * Bildirim uretmez (ic_bildirim_sevk yalniz INSERT'te calisir).
-- Mevcut kayitlara DOKUNULMAZ. Canliya once Supabase MCP ile uygulanir; bu dosya birebir repo kopyasidir. Idempotent.
-- ============================================================================

create or replace function public.ic_sevk_pdf_ekle(p_sevk_id uuid, p_yol text, p_ad text default null)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_sirket uuid := auth_company_id();
  v_s public.ic_sevkler%rowtype;
  v_yol text := btrim(coalesce(p_yol, ''));
begin
  if auth.uid() is null or v_sirket is null or not ic_sayfa_yetkisi('ic_piyasa') then
    raise exception 'İç piyasa yetkiniz yok.' using errcode = '42501';
  end if;
  select * into v_s from public.ic_sevkler where id = p_sevk_id and company_id = v_sirket for update;
  if v_s.id is null then raise exception 'Sevk kaydı bulunamadı.' using errcode = 'P0002'; end if;
  if v_s.irsaliye_dosya_yolu is not null then
    raise exception 'Bu aracın irsaliye PDF''i zaten var.' using errcode = '23505';
  end if;
  if v_yol not like v_sirket::text || '/irsaliye/' || v_s.is_emri_id::text || '/%' or v_yol !~ '\.pdf$' or position('..' in v_yol) > 0 then
    raise exception 'İrsaliye dosyası bu iş emrine ait değil.' using errcode = '22023';
  end if;
  update public.ic_sevkler
     set irsaliye_dosya_yolu = v_yol,
         irsaliye_dosya_adi = coalesce(nullif(left(btrim(coalesce(p_ad, '')), 255), ''), irsaliye_dosya_adi),
         uyarilar = array(select u from unnest(coalesce(uyarilar, '{}'::text[])) as u
                          where u not ilike '%dosya sisteme yüklenmedi%' and u <> 'İrsaliye PDF henüz eklenmedi.')
   where id = v_s.id;
  return jsonb_build_object('sevk_id', v_s.id, 'irsaliye_no', v_s.irsaliye_no);
end;
$$;

comment on function public.ic_sevk_pdf_ekle(uuid, text, text) is
  'Satis sevkine irsaliye PDF''i sonradan, bir kez ekler (10.12.2026). Yalniz bos yol dolar; sevkin baska alani degismez.';
revoke all on function public.ic_sevk_pdf_ekle(uuid, text, text) from public, anon;
grant execute on function public.ic_sevk_pdf_ekle(uuid, text, text) to authenticated;
