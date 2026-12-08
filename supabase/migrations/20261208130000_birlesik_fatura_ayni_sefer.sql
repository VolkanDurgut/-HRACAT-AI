-- 08.12.2026 Birlesik fatura eslesmesi: gemi adi VE sefer numarasi ayni olmali (kullanici: "ETD +-7 gun kuralini kaldiralim,
-- gemi ismi ve sefer numarasi ayni olmali"). Musteri (onek kurali) + para birimi + (iki taraf da biliyorsa) varis limani
-- kosullari aynen. Sefer numarasi bos olan dosya otomatik baglanmaz. Otomatik grup tetikleri bu fonksiyonu kullanir.
create or replace function public.birlesik_fatura_eslesir(p_a uuid, p_b uuid)
returns boolean language sql stable security definer set search_path to 'public' as $$
  select coalesce((
    select a.company_id = b.company_id and a.acik and b.acik and not a.fatura_var and not b.fatura_var
       and length(a.musteri) >= 6 and length(b.musteri) >= 6
       and (a.musteri = b.musteri or a.musteri like b.musteri || '%' or b.musteri like a.musteri || '%')
       and a.gemi <> '' and a.gemi = b.gemi
       and a.sefer <> '' and a.sefer = b.sefer
       and a.para_birimi = b.para_birimi
       -- iki taraf da varis limanini biliyorsa ayni olmali
       and (a.liman = '' or b.liman = '' or a.liman = b.liman)
    from public.birlesik_fatura_bilgi(p_a) a, public.birlesik_fatura_bilgi(p_b) b
  ), false)
$$;
revoke all on function public.birlesik_fatura_eslesir(uuid, uuid) from public, anon, authenticated;
