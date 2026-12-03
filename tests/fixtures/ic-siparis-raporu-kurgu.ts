/**
 * Ic piyasa siparis raporu testleri icin KURGU veri (03.12.2026). Gercek musteri / tedarikci adi YOK; yapi ve olcek canli
 * veriye benzer: 3 acik satis (biri arac hedefli), son 7 gunde tamamlanan 3 satis + 1 eski tamamlanan, 1 acik alis (cok
 * sayida arac + gecmis parti), 1 alis teslimi bir satis aracina bagli (dogrudan sevk -> "TMO").
 */
import type { HamAlis, HamIsEmri, HamSevk, HamTeslim } from "@/supabase/functions/_shared/ic-siparis-raporu";

const ie = (no: number, p: Partial<HamIsEmri>): HamIsEmri => ({
  id: `00000000-0000-4000-8000-0000000000${String(no).padStart(2, "0")}`,
  is_emri_no: `IE-2026-00${String(no).padStart(2, "0")}`,
  durum: "acik",
  kapanis_zamani: null,
  olusturma: "2026-11-20T09:00:00+00:00",
  siparis_tarihi: "2026-11-20",
  musteri_siparis_no: null,
  urun: "Razmol",
  ambalaj: "Dökme",
  hedef_tur: "kg",
  hedef_kg: 50000,
  hedef_arac: null,
  birim_fiyat: 13.5,
  vade_gun: 30,
  teslim: "Fabrika Teslim",
  teslim_suresi_gun: 7,
  devir_kg: 0,
  ic_musteriler: { unvan: "ÖRNEK YEM SAN. VE TİC. A.Ş." },
  ...p,
});

export const KURGU_BUGUN = "2026-12-03";

export const KURGU_EMIRLER: HamIsEmri[] = [
  ie(1, { durum: "tamamlandi", kapanis_zamani: "2026-11-10T09:00:00+00:00", siparis_tarihi: "2026-11-02", urun: "Kepek", hedef_kg: 60000 }),
  ie(2, { durum: "tamamlandi", kapanis_zamani: "2026-12-02T08:56:00+00:00", siparis_tarihi: "2026-11-09", urun: "KEPEK", hedef_kg: 80000, birim_fiyat: 13.1, vade_gun: 7, ic_musteriler: { unvan: "DENEME TARIM SAN. VE TİC. LTD. ŞTİ." } }),
  ie(3, { durum: "tamamlandi", kapanis_zamani: "2026-12-01T08:44:00+00:00", siparis_tarihi: "2026-11-26", urun: "Buğday", hedef_kg: 50000, birim_fiyat: 18.5, vade_gun: 34, teslim: "Liman Teslim (Supalan)", teslim_suresi_gun: null, ic_musteriler: { unvan: "KURGU UN GIDA SAN. TİC. LTD. ŞTİ." } }),
  ie(4, { durum: "tamamlandi", kapanis_zamani: "2026-11-28T12:40:00+00:00", siparis_tarihi: "2026-11-25", urun: "Buğday", hedef_kg: 100000, birim_fiyat: 18, teslim: "Liman Teslim (Supalan)", ic_musteriler: { unvan: "ÇOK UZUN ÜNVANLI ÖRNEK TARIM ÜRÜNLERİ İNŞAAT TURİZM GIDA OTO İÇ VE DIŞ TİCARET LİMİTED ŞİRKETİ" } }),
  ie(5, { siparis_tarihi: "2026-11-30", urun: "KEPEK", hedef_kg: 40000, birim_fiyat: 12.2, vade_gun: 7, teslim_suresi_gun: 5, ic_musteriler: { unvan: "DENEME TARIM SAN. VE TİC. LTD. ŞTİ." } }),
  ie(6, { siparis_tarihi: "2026-12-01", urun: "Razmol", hedef_kg: 25000, ic_musteriler: { unvan: "ÖRNEK MİMARLIK KİMYA VE TARIM ÜRÜN. TİC. LTD. ŞTİ." } }),
  ie(7, { siparis_tarihi: "2026-12-01", urun: "Razmol", hedef_tur: "arac", hedef_kg: null, hedef_arac: 3, ic_musteriler: { unvan: "DEMO ZAHİRE İNŞ. ENJ. SAN. VE TİC. A.Ş." } }),
];

export const KURGU_SEVKLER: HamSevk[] = [
  { id: "s1", is_emri_id: KURGU_EMIRLER[0].id, net_kg: 60140 },
  { id: "s2", is_emri_id: KURGU_EMIRLER[1].id, net_kg: 40000 },
  { id: "s3", is_emri_id: KURGU_EMIRLER[1].id, net_kg: 38520 },
  { id: "s4", is_emri_id: KURGU_EMIRLER[2].id, net_kg: 54360 },
  { id: "s5", is_emri_id: KURGU_EMIRLER[3].id, net_kg: 95440 },
  { id: "s6", is_emri_id: KURGU_EMIRLER[4].id, net_kg: 18720 },
  { id: "s7", is_emri_id: KURGU_EMIRLER[6].id, net_kg: 24160 },
  // baska sirketin / listede olmayan is emrinin sevki: sayilmaz
  { id: "s8", is_emri_id: "ffffffff-ffff-4fff-8fff-ffffffffffff", net_kg: 99999 },
];

const al = (no: number, p: Partial<HamAlis>): HamAlis => ({
  id: `a0000000-0000-4000-8000-0000000000${String(no).padStart(2, "0")}`,
  alis_no: `AS-2026-00${String(no).padStart(2, "0")}`,
  durum: "acik",
  kapanis_zamani: null,
  olusturma: "2026-11-25T12:00:00+00:00",
  siparis_tarihi: "2026-11-25",
  depo: "KAPALI DEPO",
  tedarikci_siparis_no: null,
  urun: "Buğday",
  urun_kodu: "1223",
  miktar_kg: 1668580,
  birim_fiyat: null,
  para_birimi: "TRY",
  vade_gun: null,
  termin: null,
  teslim: "adresten",
  ic_tedarikciler: { unvan: "KURGU TMO" },
  ...p,
});

export const KURGU_ALISLAR: HamAlis[] = [
  al(1, { durum: "tamamlandi", kapanis_zamani: "2026-11-25T12:34:00+00:00", siparis_tarihi: "2026-10-30", miktar_kg: 586600, ic_tedarikciler: { unvan: "ÖRNEK AJANS" } }),
  al(2, {}),
  al(3, { siparis_tarihi: "2026-12-01", miktar_kg: 100000, birim_fiyat: 0.242, para_birimi: "USD", vade_gun: 0, teslim: "fabrika", ic_tedarikciler: { unvan: "DENEME TEDARİK A.Ş." } }),
];

export const KURGU_TESLIMLER: HamTeslim[] = [
  { alis_id: KURGU_ALISLAR[0].id, net_kg: 586600, gecmis: true, sevk_id: null },
  { alis_id: KURGU_ALISLAR[1].id, net_kg: 300000, gecmis: true, sevk_id: null },
  { alis_id: KURGU_ALISLAR[1].id, net_kg: 26940, gecmis: false, sevk_id: null },
  { alis_id: KURGU_ALISLAR[1].id, net_kg: 27340, gecmis: false, sevk_id: null },
  // dogrudan sevk: IE-2026-0007'nin araci TMO'dan
  { alis_id: KURGU_ALISLAR[1].id, net_kg: 24160, gecmis: false, sevk_id: "s7" },
];
