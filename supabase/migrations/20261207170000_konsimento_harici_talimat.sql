-- 07.12.2026 Konsimento talimati acente sisteminden (web) verildi isareti.
-- Kullanici: "IHR-2026-0140 konsimento talimati OCL sistem uzerinden gecildi." Talimat belgesi yuklenmedigi icin
-- cut-off uyarisi ve "Konsimento talimati verilmedi" eksigi dusmuyordu. Karar: dosyada isaret dugmesi (her acente).
-- Talimat tamam kurali (uygulama + gunluk rapor): konsimento_dosya_url VEYA draft_bl_dosya_url VEYA konsimento_harici_tarihi.
-- Veritabani fonksiyonlari (otomatik kapanis, kh_*) DEGISMEZ: kapanis zaten Draft BL sartli.
alter table public.ihracat_dosyalari
  add column if not exists konsimento_harici_tarihi timestamptz,
  add column if not exists konsimento_harici_isaretleyen text;

comment on column public.ihracat_dosyalari.konsimento_harici_tarihi is
  'Konsimento talimati acente sisteminden (web) verildi olarak isaretlendigi an; null = isaret yok. Belge yuklemesi yerine gecer.';
comment on column public.ihracat_dosyalari.konsimento_harici_isaretleyen is
  'Isaretleyen kullanicinin e-postasi.';
