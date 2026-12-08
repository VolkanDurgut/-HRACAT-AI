-- 08.12.2026 SIPARIS TAHSILAT DEFTERI (kullanici: "Kalan odemeler sistemde kendini guncellemiyor. Avans geldiginde avans
-- tutari giriliyor fakat gemi vardi, on odemeyi de aldik; onu da girebilmeliyiz").
-- Avans proforma basina siparis_on_odemeler'de kalir (degismez). Sonradan gelen odemeler (bakiye / ara odeme) bu deftere
-- satir satir yazilir: SEVKIYAT bazinda (dosya) ya da proforma geneli. Kayit silinmez; yanlis giris IPTAL edilir (kim / ne
-- zaman / neden). Kalan hesabi: _shared/siparis-odeme.ts kalanOdemeleri (sayfa + Excel ayni kural).
create table if not exists public.siparis_tahsilatlari (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id),
  proforma_anahtar text not null,
  dosya_id uuid references public.ihracat_dosyalari(id),
  tur text not null check (tur in ('bakiye', 'ara')),
  tarih date not null,
  tutar numeric not null check (tutar > 0 and tutar < 100000000),
  para_birimi text not null check (para_birimi in ('USD', 'EUR', 'TRY')),
  aciklama text check (aciklama is null or length(aciklama) <= 300),
  giren text,
  olusturma timestamptz not null default now(),
  iptal boolean not null default false,
  iptal_eden text,
  iptal_tarihi timestamptz,
  iptal_nedeni text check (iptal_nedeni is null or length(iptal_nedeni) <= 300)
);
create index if not exists siparis_tahsilatlari_pk on public.siparis_tahsilatlari (company_id, proforma_anahtar) where not iptal;
create index if not exists siparis_tahsilatlari_dosya on public.siparis_tahsilatlari (dosya_id) where dosya_id is not null;
alter table public.siparis_tahsilatlari enable row level security;
drop policy if exists siparis_tahsilatlari_oku on public.siparis_tahsilatlari;
create policy siparis_tahsilatlari_oku on public.siparis_tahsilatlari for select to authenticated
  using (company_id = auth_company_id() and (ic_sayfa_yetkisi('proformalar') or ic_sayfa_yetkisi('analiz')));
revoke all on public.siparis_tahsilatlari from anon;
-- authenticated yalniz okur (RLS); varsayilan TRUNCATE / REFERENCES / TRIGGER yetkileri de kaldirilir
revoke all on public.siparis_tahsilatlari from authenticated;
grant select on public.siparis_tahsilatlari to authenticated;
drop trigger if exists denetim_siparis_tahsilatlari on public.siparis_tahsilatlari;
create trigger denetim_siparis_tahsilatlari after insert or delete or update on public.siparis_tahsilatlari
  for each row execute function denetim_tetikleyici();

-- Odeme ekle: proforma no (ya da yalniz dosya no -> dosyanin proformasi), sevkiyat (dosya no; bos = proforma geneli)
create or replace function public.siparis_tahsilat_ekle(p_proforma_no text, p_dosya_no text, p_tur text, p_tutar numeric,
  p_para_birimi text, p_tarih date, p_aciklama text default null)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare
  v_sirket uuid := auth_company_id();
  v_dosya record;
  v_pk text := siparis_anahtar(p_proforma_no);
  v_kim text;
  v_bugun date := (now() at time zone 'Europe/Istanbul')::date;
  v_id uuid;
begin
  if auth.uid() is null or v_sirket is null or not ic_sayfa_yetkisi('proformalar') then raise exception 'Yetkiniz yok.'; end if;
  if nullif(btrim(coalesce(p_dosya_no, '')), '') is not null then
    select d.id, d.dosya_no, d.proforma_no into v_dosya from ihracat_dosyalari d
    where d.company_id = v_sirket and d.dosya_no = btrim(p_dosya_no);
    if v_dosya.id is null then raise exception 'Sevkiyat dosyası bulunamadı.'; end if;
    if v_pk is null then v_pk := siparis_anahtar(v_dosya.proforma_no); end if;
  end if;
  if v_pk is null then raise exception 'Proforma no gerekli.'; end if;
  if coalesce(p_tur, '') not in ('bakiye', 'ara') then raise exception 'Geçersiz ödeme türü.'; end if;
  if p_tutar is null or p_tutar <= 0 or p_tutar >= 100000000 then raise exception 'Ödeme tutarını girin.'; end if;
  if coalesce(p_para_birimi, '') not in ('USD', 'EUR', 'TRY') then raise exception 'Geçersiz para birimi.'; end if;
  if p_tarih is null or p_tarih > v_bugun or p_tarih < v_bugun - 730 then raise exception 'Geçersiz ödeme tarihi.'; end if;
  begin v_kim := lower(coalesce(auth.jwt() ->> 'email', '')); exception when others then v_kim := null; end;
  insert into siparis_tahsilatlari (company_id, proforma_anahtar, dosya_id, tur, tarih, tutar, para_birimi, aciklama, giren)
  values (v_sirket, v_pk, v_dosya.id, p_tur, p_tarih, round(p_tutar, 2), p_para_birimi, nullif(left(btrim(coalesce(p_aciklama, '')), 300), ''), left(v_kim, 120))
  returning id into v_id;
  return jsonb_build_object('ok', true, 'id', v_id, 'proforma_anahtar', v_pk);
end; $$;

create or replace function public.siparis_tahsilat_iptal(p_id uuid, p_neden text)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare
  v_sirket uuid := auth_company_id();
  v_kim text;
  v_n int;
begin
  if auth.uid() is null or v_sirket is null or not ic_sayfa_yetkisi('proformalar') then raise exception 'Yetkiniz yok.'; end if;
  if nullif(btrim(coalesce(p_neden, '')), '') is null then raise exception 'İptal nedenini yazın.'; end if;
  begin v_kim := lower(coalesce(auth.jwt() ->> 'email', '')); exception when others then v_kim := null; end;
  update siparis_tahsilatlari set iptal = true, iptal_eden = left(v_kim, 120), iptal_tarihi = now(), iptal_nedeni = left(btrim(p_neden), 300)
  where id = p_id and company_id = v_sirket and not iptal;
  get diagnostics v_n = row_count;
  if v_n = 0 then raise exception 'Ödeme kaydı bulunamadı ya da zaten iptal.'; end if;
  return jsonb_build_object('ok', true);
end; $$;

-- Odeme penceresi: proformanin siparis satirlari (siparis_listesi_veri, sayfa ile ayni), avans ve tahsilat defteri
create or replace function public.siparis_tahsilat_ozeti(p_proforma_no text, p_dosya_no text default null)
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare
  v_sirket uuid := auth_company_id();
  v_pk text := siparis_anahtar(p_proforma_no);
begin
  if auth.uid() is null or v_sirket is null or not (ic_sayfa_yetkisi('proformalar') or ic_sayfa_yetkisi('analiz')) then
    raise exception 'Yetkiniz yok.';
  end if;
  if v_pk is null and nullif(btrim(coalesce(p_dosya_no, '')), '') is not null then
    select siparis_anahtar(d.proforma_no) into v_pk from ihracat_dosyalari d where d.company_id = v_sirket and d.dosya_no = btrim(p_dosya_no);
  end if;
  if v_pk is null then raise exception 'Bu sevkiyatın proforma numarası yok.'; end if;
  return jsonb_build_object(
    'proforma_anahtar', v_pk,
    'satirlar', coalesce((select jsonb_agg(to_jsonb(v) order by v.etd nulls last, v.anahtar) from siparis_listesi_veri(v_sirket) v
                          where siparis_anahtar(v.proforma_no) = v_pk and v.durum <> 'iptal'), '[]'::jsonb),
    'avans', (select jsonb_build_object('alindi', o.alindi, 'tutar', o.tutar, 'para', o.para_birimi, 'tarih', o.tarih, 'giren', o.isaretleyen)
              from siparis_on_odemeler o where o.company_id = v_sirket and o.proforma_anahtar = v_pk),
    'tahsilatlar', coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'dosya_no', d.dosya_no, 'tur', t.tur, 'tarih', t.tarih, 'tutar', t.tutar,
                              'para', t.para_birimi, 'aciklama', t.aciklama, 'giren', t.giren, 'olusturma', t.olusturma, 'iptal', t.iptal,
                              'iptal_eden', t.iptal_eden, 'iptal_tarihi', t.iptal_tarihi, 'iptal_nedeni', t.iptal_nedeni)
                              order by t.tarih, t.olusturma)
                            from siparis_tahsilatlari t left join ihracat_dosyalari d on d.id = t.dosya_id
                            where t.company_id = v_sirket and t.proforma_anahtar = v_pk), '[]'::jsonb),
    'konsimento', coalesce((select jsonb_object_agg(d.dosya_no, (select jsonb_agg(r.konsimento_durumu) from rezervasyonlar r where r.dosya_id = d.id))
                            from ihracat_dosyalari d where d.company_id = v_sirket and siparis_anahtar(d.proforma_no) = v_pk and d.dosya_no is not null), '{}'::jsonb),
    -- Excel "Bakiye" sutunu (eski kayit; siparis_bakiye_durumu ile ayni)
    'defter', coalesce((select jsonb_agg(jsonb_build_object('anahtar', 'excel:' || s.id, 'odendi', s.bakiye_odendi, 'tutar', s.bakiye_tutar))
                        from siparis_defteri s where s.company_id = v_sirket and siparis_anahtar(s.proforma_no) = v_pk
                          and (s.bakiye_odendi is not null or s.bakiye_tutar is not null)), '[]'::jsonb));
end; $$;

-- Bakiye durumu: tahsilat defteri de doner (sayfa + Excel kalan hesabi)
create or replace function public.siparis_bakiye_durumu()
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare
  v_sirket uuid := auth_company_id();
begin
  if auth.uid() is null or v_sirket is null or not (ic_sayfa_yetkisi('proformalar') or ic_sayfa_yetkisi('analiz')) then
    raise exception 'Yetkiniz yok.';
  end if;
  return jsonb_build_object(
    'defter', coalesce((select jsonb_agg(jsonb_build_object('anahtar', 'excel:' || s.id, 'odendi', s.bakiye_odendi, 'tutar', s.bakiye_tutar))
                        from siparis_defteri s
                        where s.company_id = v_sirket and (s.bakiye_odendi is not null or s.bakiye_tutar is not null)), '[]'::jsonb),
    'dosyalar', coalesce((select jsonb_agg(jsonb_build_object('dosya_no', d.dosya_no,
                            'konsimento', (select jsonb_agg(r.konsimento_durumu) from rezervasyonlar r where r.dosya_id = d.id)))
                          from ihracat_dosyalari d
                          where d.company_id = v_sirket
                            and exists (select 1 from rezervasyonlar r where r.dosya_id = d.id and r.konsimento_durumu is not null)), '[]'::jsonb),
    'tahsilat', coalesce((select jsonb_agg(jsonb_build_object('proforma_anahtar', t.proforma_anahtar, 'dosya_no', d.dosya_no, 'tutar', t.tutar, 'para', t.para_birimi))
                          from siparis_tahsilatlari t left join ihracat_dosyalari d on d.id = t.dosya_id
                          where t.company_id = v_sirket and not t.iptal), '[]'::jsonb));
end; $$;

revoke all on function public.siparis_tahsilat_ekle(text, text, text, numeric, text, date, text) from public, anon;
revoke all on function public.siparis_tahsilat_iptal(uuid, text) from public, anon;
revoke all on function public.siparis_tahsilat_ozeti(text, text) from public, anon;
revoke all on function public.siparis_bakiye_durumu() from public, anon;
grant execute on function public.siparis_tahsilat_ekle(text, text, text, numeric, text, date, text) to authenticated;
grant execute on function public.siparis_tahsilat_iptal(uuid, text) to authenticated;
grant execute on function public.siparis_tahsilat_ozeti(text, text) to authenticated;
grant execute on function public.siparis_bakiye_durumu() to authenticated;
