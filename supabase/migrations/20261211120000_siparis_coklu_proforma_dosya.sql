-- ============================================================================
-- SIPARIS LISTESI: IKI PROFORMAYI TASIYAN SISTEM DOSYASI + BIRLESTIRILIP KAPATILAN DOSYA (11.12.2026)
-- ============================================================================
-- Kullanici: iki proforma (her biri 10 konteyner) tek booking'le (20 konteyner) TEK IS olarak gidiyor; ikinci dosya
-- birincisine birlestirildi ("A / B" yazimi, lib/coklu-no.ts). Siparis Listesi bu yazimi sistem proformalarinda
-- parcalarina ayirmiyordu:
--   * birlestirilmis dosyanin on odemesi (proforma anahtari "A/B") bulunmuyordu,
--   * parcalari (A ve B) ayri "on odeme alindi / dosyasiz" satir olarak tekrar gorunuyordu,
--   * birlestirilip kapatilan, miktari 0 ve rezervasyonu olmayan dosya "on odeme alindi" satiri olarak kaliyordu.
-- Degisiklik (yalniz okuma gorunumleri; hicbir kayit degismez):
--   1) siparis_parca_anahtarlari(proforma_no, varsayilan): "A / B" -> {A, B} siparis anahtarlari (tek numarada {A}).
--   2) siparis_listesi_veri: dosya satirinin on odemesi parcalarin TOPLAMI (hepsi alindiysa alindi; ilk tarih);
--      bir dosyanin parcasi olan sistem proformasi ayrica listelenmez. Tek proformali dosyada sonuc ayni.
--   3) siparis_dosya_ozeti: Kapali + miktari 0 + rezervasyonsuz dosya (birlestirilip kapatilmis) listeye girmez.
-- Kuru calistirma (11.12.2026 canli veri, birlestirme oncesi): 216 -> 215 satir; tek fark birlestirilip kapatilmis 0 tonluk
-- dosya satirinin dusmesi. Diger hicbir satirin durumu / on odemesi / booking'i degismedi.
-- Uygulama: canli tanim uzerinde metin degisimi; beklenen metin yoksa hata verir (yanlis tanimi ezmez). Idempotent:
-- degisiklik zaten varsa o fonksiyon atlanir.
-- ============================================================================

create or replace function public.siparis_parca_anahtarlari(p text, p_varsayilan text)
returns text[]
language sql immutable set search_path = public as
$f$ select coalesce(nullif(array(select siparis_anahtar(t) from regexp_split_to_table(coalesce(p, ''), '\s*/\s*') t where siparis_anahtar(t) is not null), '{}'::text[]), array[p_varsayilan]) $f$;

comment on function public.siparis_parca_anahtarlari(text, text) is
  'Coklu proforma no ("A / B") -> parcalarin siparis anahtarlari; bos ise {varsayilan} (11.12.2026).';

do $$
declare
  d text;
  n text;
begin
  d := pg_get_functiondef('public.siparis_listesi_veri'::regproc);
  if position('siparis_parca_anahtarlari' in d) = 0 then
    n := replace(d, '    from dos d left join oo on oo.proforma_anahtar = d.pk' || chr(10),
      '    from dos d left join lateral (select bool_and(o.alindi) alindi, min(o.tarih) tarih, sum(o.tutar) tutar, min(o.para_birimi) para_birimi' || chr(10) ||
      '      from oo o where o.proforma_anahtar = any(siparis_parca_anahtarlari(d.proforma_no, d.pk)) having count(*) > 0) oo on true' || chr(10));
    if n = d then raise exception 'siparis_listesi_veri: dosya on odeme baglantisi beklenen metinde degil'; end if;
    d := n;
    n := replace(d, '      and not exists (select 1 from dos d where d.pk = siparis_anahtar(p.proforma_no))' || chr(10),
      '      and not exists (select 1 from dos d where d.pk = siparis_anahtar(p.proforma_no) or siparis_anahtar(p.proforma_no) = any(siparis_parca_anahtarlari(d.proforma_no, d.pk)))' || chr(10));
    if n = d then raise exception 'siparis_listesi_veri: proforma dislama kosulu beklenen metinde degil'; end if;
    execute n;
  end if;

  d := pg_get_functiondef('public.siparis_dosya_ozeti'::regproc);
  if position('d.durum = ''Kapalı''' in d) = 0 then
    n := replace(d, '  where d.company_id = p_company' || chr(10), '  where d.company_id = p_company' || chr(10) ||
      '    and not (d.durum = ''Kapalı'' and coalesce(nullif(regexp_replace(coalesce(d.miktar, ''''), ''[^0-9.]'', '''', ''g''), '''')::numeric, 0) = 0 and r.adet = 0)' || chr(10));
    if n = d then raise exception 'siparis_dosya_ozeti: where kosulu beklenen metinde degil'; end if;
    execute n;
  end if;
end $$;
