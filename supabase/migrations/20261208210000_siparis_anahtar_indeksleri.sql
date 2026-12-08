-- 08.12.2026 Ana Panel hizlandirma (kullanici onayi): siparis_listesi_veri / yukleme_plani_veri / panel_is_emirleri /
-- panel_odeme_bekleyenleri / veri_tutarsizliklari proforma ve booking anahtarini her satirda tum tabloyu tarayarak
-- hesapliyordu. Yalniz INDEKS eklenir; fonksiyon ve veri degismez (5 fonksiyonun ciktisi oncesi/sonrasi md5 esit).
create index if not exists siparis_defteri_anahtar_idx on public.siparis_defteri (company_id, public.siparis_anahtar(proforma_no));
create index if not exists proformalar_anahtar_idx on public.proformalar (company_id, public.siparis_anahtar(proforma_no));
create index if not exists rezervasyonlar_booking_anahtar_idx on public.rezervasyonlar (company_id, public.booking_anahtar(booking_no));
create index if not exists sevkiyat_plani_booking_anahtar_idx on public.sevkiyat_plani (company_id, public.booking_anahtar(booking_no));
analyze public.siparis_defteri;
analyze public.proformalar;
analyze public.rezervasyonlar;
analyze public.sevkiyat_plani;
