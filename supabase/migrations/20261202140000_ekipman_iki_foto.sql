-- ============================================================================
-- Sofor ekrani: 2 fotograf (02.12.2026)
-- Kullanici: "Sofor baglantisinda 3 gorsele gerek yok. Sadece konteyner ve muhur gorselleri eklenmeli."
--  - ekipman_token_bitir: en az 2 fotograf (konteyner numarasi + muhur).
--  - ekipman_token_foto: ust sinir 3 olarak KALIR (yalniz yedek emniyet). Asil kapi edge 'yukle_url' (en fazla 2,
--    _shared/ekipman-okuma.ts EKIPMAN_FOTO_SAYISI). Boylece yayin sirasinda eski (3 fotografli) ekran da kirilmaz.
-- ============================================================================

create or replace function public.ekipman_token_foto(p_token text, p_bildirim uuid, p_yol text)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_a public.arac_atamalari;
  v_b public.ekipman_bildirimleri%rowtype;
begin
  v_a := public.ekipman_token_atama(p_token);
  if v_a.id is null then raise exception 'Bağlantı geçersiz.'; end if;
  select * into v_b from public.ekipman_bildirimleri where id = p_bildirim and atama_id = v_a.id for update;
  if not found or v_b.durum <> 'yukleniyor' then raise exception 'Bu konteyner için fotoğraf alınmıyor.'; end if;
  if p_yol !~ ('^' || v_a.company_id::text || '/' || v_a.id::text || '/' || v_b.id::text || '/[0-9a-z_-]{1,40}\.jpg$') then
    raise exception 'Geçersiz dosya yolu.';
  end if;
  if p_yol = any(v_b.fotolar) then return jsonb_build_object('foto', cardinality(v_b.fotolar)); end if;
  if cardinality(v_b.fotolar) >= 3 then raise exception 'Bu konteynerin fotoğrafları tamam.'; end if;
  update public.ekipman_bildirimleri set fotolar = fotolar || p_yol, updated_at = now() where id = v_b.id;
  return jsonb_build_object('foto', cardinality(v_b.fotolar) + 1);
end;
$$;

create or replace function public.ekipman_token_bitir(p_token text, p_bildirim uuid)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_a public.arac_atamalari;
  v_b public.ekipman_bildirimleri%rowtype;
begin
  v_a := public.ekipman_token_atama(p_token);
  if v_a.id is null then raise exception 'Bağlantı geçersiz.'; end if;
  select * into v_b from public.ekipman_bildirimleri where id = p_bildirim and atama_id = v_a.id for update;
  if not found then raise exception 'Kayıt bulunamadı.'; end if;
  if v_b.durum <> 'yukleniyor' then return jsonb_build_object('ok', true, 'zaten', true); end if;
  if cardinality(v_b.fotolar) < 2 then raise exception 'İki fotoğraf gerekli (konteyner numarası ve mühür).'; end if;
  update public.ekipman_bildirimleri set durum = 'onay_bekliyor', updated_at = now() where id = v_b.id;
  return jsonb_build_object('ok', true);
end;
$$;
