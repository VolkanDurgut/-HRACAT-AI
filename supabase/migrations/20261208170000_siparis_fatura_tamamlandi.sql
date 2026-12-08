-- 08.12.2026 Siparis listesi: sevkiyatin tamamlandi (yesil) sayilmasi BEYANNAME yerine FATURA yuklenmesine baglandi
-- (kullanici: "Beyanname yerine fatura dosyaya yuklendiginde siparis listesi excelindeki yukleme yesile donecek ve yesillerin
-- bitisine, en alttan devam edecek"). Kural: fatura VEYA gecmis ETD -> BL / draft BL varsa "sevk edildi", yoksa "BL eksik".
-- Yesillerin sonuna eklenme: _shared/siparis-liste.ts sevkOnce (rezervasyon bolumunde sevk satirlari once, ETD sirasiyla).
-- Imza ayni; kullananlar: siparis_listesi_veri, siparis_eslesmeyen_veri. Onceki: 20261208160000.
create or replace function public.siparis_dosya_ozeti(p_company uuid)
returns table(dosya_id uuid, dosya_no text, pk text, proforma_no text, proforma_tarihi date, alici text, urun text, miktar_mt numeric, tutar numeric, para_birimi text, liman text, marka text, ambalaj text, bl_no text, konteyner integer, etd date, booking text, durum text, olusturma timestamp with time zone)
language sql stable security definer set search_path to 'public' as $function$
  select d.id, d.dosya_no, coalesce(siparis_anahtar(d.proforma_no), siparis_anahtar(d.dosya_no)), d.proforma_no,
    d.proforma_tarihi, d.alici_firma, d.urun_tanimi,
    nullif(regexp_replace(coalesce(d.miktar, ''), '[^0-9.]', '', 'g'), '')::numeric,
    d.toplam_tutar, coalesce(d.para_birimi, 'USD'), d.varis_limani, d.marka, d.ambalaj, d.bl_no,
    coalesce(r.kont, d.toplam_konteyner), r.etd, r.booking,
    case
      when d.fatura_dosya_url is not null
        or (r.etd is not null and r.etd < (now() at time zone 'Europe/Istanbul')::date) then
        case when nullif(btrim(coalesce(d.bl_no, '')), '') is not null or d.draft_bl_dosya_url is not null then 'sevk_edildi' else 'bl_eksik' end
      when r.adet > 0 then 'rezervasyonlu'
    end,
    d.olusturma_tarihi
  from ihracat_dosyalari d
  left join lateral (
    select count(*) adet, sum(x.konteyner_adedi)::int kont, min(x.gemi_kalkis_tarihi) etd,
           string_agg(x.booking_no, ', ' order by x.gemi_kalkis_tarihi) booking
    from rezervasyonlar x where x.dosya_id = d.id
  ) r on true
  where d.company_id = p_company
$function$;
