/**
 * SIPARIS LISTESI + YUKLEME PLANI - tipler ve saf yardimcilar (11.11.2026). Veri yok.
 * Kaynak: siparis_listesi() / yukleme_plani() RPC (migration 20261110160000 + 20261110170000 + 20261111090000).
 * Liste ve plan veritabaninda KOPYALANMAZ, her okumada proforma / dosya / rezervasyondan canli hesaplanir.
 */

export type SiparisDurum = "onay_bekliyor" | "on_odeme_alindi" | "rezervasyonlu" | "sevk_edildi" | "bl_eksik" | "iptal";

export type SiparisSatiri = {
  anahtar: string;
  kaynak: "excel" | "sistem";
  sira: number | null;
  proforma_no: string | null;
  proforma_tarihi: string | null;
  firma: string | null;
  urun: string | null;
  birim_fiyat: number | null;
  miktar_mt: number | null;
  tutar: number | null;
  para_birimi: string | null;
  konteyner: number | null;
  liman: string | null;
  bl_no: string | null;
  marka: string | null;
  paketleme: string | null;
  durum: SiparisDurum;
  on_odeme: boolean;
  on_odeme_tarihi: string | null;
  /** Export'un girdigi on odeme tutari (Excel'den gelen eski siparislerde yok) */
  on_odeme_tutar: number | null;
  /** 16.11.2026: bu Excel satirina "ayni siparis" diye baglanmis sistem proformasi (yoksa null) */
  eslesik_proforma?: string | null;
  on_odeme_para: string | null;
  dosya_no: string | null;
  booking_no: string | null;
  etd: string | null;
  benzer: string | null;
  /** 03.12.2026: on odeme alindi satirinda rezervasyon bekleyen adet (kismi booking'de kalan; yoksa siparisin tamami) */
  bekleyen_konteyner?: number | null;
  /** 08.12.2026 Excel'de birden cok fiyatli proformanin fiyat kalemi satiri (fiyatKalemlerineBol) */
  fiyat_kalemi?: boolean;
};

export type PlanKalemi = { cinsi: string | null; konteyner: number | null; cuval_markasi: string | null; ambalaj: string | null };

export type PlanSatiri = {
  anahtar: string;
  /** excel: operasyonun plani; sistem: Excel'de olmayan rezervasyon; siparis: on odemesi alinmis, rezervasyonu yok */
  kaynak: "excel" | "sistem" | "siparis";
  hafta: number | null;
  yil: number | null;
  etd: string | null;
  booking_no: string | null;
  musteri: string | null;
  cinsi: string | null;
  konteyner: number | null;
  varis_limani: string | null;
  cuval_markasi: string | null;
  ambalaj: string | null;
  acente: string | null;
  liman: string | null;
  ekipman: string | null;
  bos_ekipman_tarihi: string | null;
  ekipman_alim_yeri: string | null;
  ardiyesiz_giris: string | null;
  talimat_cutoff: string | null;
  beyan_cutoff: string | null;
  gemi: string | null;
  sefer: string | null;
  navlun: number | null;
  lokal: number | null;
  navlun_para: string | null;
  dosya_no: string | null;
  proforma_no: string | null;
  /** Urun kalemleri (Excel'de booking altindaki ikinci urun satiri); KON.AD. = toplam */
  kalemler: PlanKalemi[] | null;
  /** Excel'deki hafta basligi aynen: "46.HAFTA (08 KASIM - 14 KASIM)" */
  hafta_baslik: string | null;
  sira: number | null;
  /**
   * 02.12.2026 (Rezervasyon gir / Duzenle): plan satiri kimligi ve kaynagi ('excel' = Excel aktarimi, 'elle' = ekrandan
   * girilen), bagli dosya rezervasyonu / dosya, free time ve transit (gun). Eski surumde gelmeyebilir -> null.
   */
  plan_id?: string | null;
  plan_kaynak?: string | null;
  rezervasyon_id?: string | null;
  dosya_id?: string | null;
  free_time_gun?: number | null;
  transit_gun?: number | null;
};

/**
 * 08.12.2026 KISMI REZERVASYON IKI SATIR (siparis_listesi_veri r1 / r2; migration 20261208120000). Sunucu kismi rezervasyonlu
 * siparisi iki satira boler: ana satir (ayni anahtar) + turetilmis satir '<anahtar>#rez' (booking'li kisim) ya da '#kalan'
 * (rezervasyonu alinmamis kalan). Turetilmis satirda islem dugmesi yok (silme / on odeme / tamamla ana satirdan).
 * Excel'de isaret: Durum sutununa "· kısmi" (ana) / "· bölünmüş" (turetilmis) eklenir; "Excel'den içeri aktar" turetilmis
 * satiri atlar, ana satirin miktar / tutar / konteynerini degistirmez (siparis_defteri'nde siparisin tamami kalir).
 */
export const KISMI_ISARET = "kısmi";
export const BOLUNMUS_ISARET = "bölünmüş";
/** 08.12.2026 Excel'de ayni proforma + musteri + urun + birim fiyatli bekleyen satirlar tek satir (geri aktarimda adet yazilmaz) */
export const BIRLESIK_ISARET = "birleşik";
export const turetilmisSatir = (anahtar: string) => anahtar.includes("#");
/** 08.12.2026 Excel'de fiyat kalemlerine bolunmus sistem satiri (geri aktarimda atlanir; kaynak sistem) */
export const FIYAT_KALEMI_ISARETI = "fiyat kalemi";
/** SQL siparis_anahtar ile ayni: bosluksuz, buyuk harf, GGAAYY sonrasindaki revize eki (R, R1) yok */
export const siparisAnahtari = (no: string | null | undefined) =>
  (no || "").replace(/\s/g, "").toUpperCase().replace(/([0-9]{6})R[0-9]?$/, "$1") || null;
export type FiyatKalemi = { proforma_anahtar: string; urun: string | null; fiyat: number; mts: number };
/** siparis_fiyat_kalemleri(_veri) cevabi -> FiyatKalemi[] (12.12.2026: sayfa ve siparis-rapor maili ayni cozum) */
export function fiyatKalemleriCoz(data: unknown): FiyatKalemi[] {
  return ((Array.isArray(data) ? data : []) as { proforma_anahtar: string; urun: string | null; fiyat: number | string; mts: number | string }[])
    .map((r) => ({ proforma_anahtar: r.proforma_anahtar, urun: r.urun, fiyat: Number(r.fiyat), mts: Number(r.mts) }))
    .filter((r) => r.proforma_anahtar && Number.isFinite(r.fiyat) && Number.isFinite(r.mts) && r.mts > 0);
}

/**
 * 08.12.2026 (kullanici: "Fiyata gore 2 satir"): birden cok birim fiyatli proformanin HENUZ REZERVASYONU OLMAYAN sistem
 * satiri (dosya / proforma; listede ortalama fiyatla) fiyat kalemlerine bolunur: her fiyat icin urun, MT, fiyat, tutar;
 * konteyner MT oraninda (yuvarlama farki son kaleme). Yalniz satirin miktari ve tutari kalemlerin toplamina esitse
 * (proformanin tamami bu satirdaysa) bolunur; kismi / booking'li / Excel satirlari degismez.
 */
export function fiyatKalemlerineBol(liste: SiparisSatiri[], kalemler: FiyatKalemi[]): SiparisSatiri[] {
  if (!kalemler.length) return liste;
  const grup = new Map<string, FiyatKalemi[]>();
  for (const k of kalemler) grup.set(k.proforma_anahtar, [...(grup.get(k.proforma_anahtar) || []), k]);
  const yuvarla2 = (n: number) => Math.round(n * 100) / 100;
  const pay = (toplam: number | null | undefined, oranlar: number[]): (number | null)[] => {
    if (toplam === null || toplam === undefined) return oranlar.map(() => null);
    let kalan = toplam;
    return oranlar.map((o, i) => { if (i === oranlar.length - 1) return kalan; const v = Math.round(toplam * o); kalan -= v; return v; });
  };
  const sonuc: SiparisSatiri[] = [];
  for (const s of liste) {
    const k = grup.get(siparisAnahtari(s.proforma_no) || "");
    const mt = k ? k.reduce((a, x) => a + x.mts, 0) : 0;
    const tt = k ? k.reduce((a, x) => a + x.mts * x.fiyat, 0) : 0;
    const uygun = !!k && k.length > 1 && s.kaynak === "sistem" && !s.booking_no && !turetilmisSatir(s.anahtar)
      && (s.durum === "on_odeme_alindi" || s.durum === "onay_bekliyor")
      && s.miktar_mt !== null && Math.abs(s.miktar_mt - mt) < 0.01 && s.tutar !== null && Math.abs(s.tutar - tt) < 1;
    if (!uygun || !k) { sonuc.push(s); continue; }
    const oran = k.map((x) => x.mts / mt);
    const kont = pay(s.konteyner, oran);
    const bek = pay(s.bekleyen_konteyner, oran);
    k.forEach((x, i) => sonuc.push({
      ...s, anahtar: `${s.anahtar}#fiyat${i + 1}`, urun: x.urun || s.urun, birim_fiyat: x.fiyat, miktar_mt: x.mts,
      tutar: yuvarla2(x.mts * x.fiyat), konteyner: kont[i], ...(s.bekleyen_konteyner !== undefined ? { bekleyen_konteyner: bek[i] } : {}),
      fiyat_kalemi: true,
    }));
  }
  return sonuc;
}
/** "rez" booking'li kisim, "kalan" rezervasyonsuz kalan, "ana" bolunmus siparisin ana satiri, null bolunmemis */
export function bolumTuru(anahtar: string, anahtarlar: ReadonlySet<string>): "rez" | "kalan" | "ana" | null {
  if (anahtar.endsWith("#rez")) return "rez";
  if (anahtar.endsWith("#kalan")) return "kalan";
  return anahtarlar.has(`${anahtar}#rez`) || anahtarlar.has(`${anahtar}#kalan`) ? "ana" : null;
}
export const BOLUM_ETIKETI: Record<"rez" | "kalan" | "ana", string> = {
  rez: "Booking'li kısım", kalan: "Rezervasyonu alınmamış kalan", ana: "Kısmi rezervasyon",
};

/**
 * 08.12.2026 BL NO hucresi (liste + Excel): BL yoksa rezervasyonlu satirda booking (kullanici: "BAKEBS ve MOHAMED ILMI
 * KOUMANE icin booking satirlari bos"; Excel'de rezervasyonlu satirlarin BL NO sutunu booking'le tutulur, sistem dosyasindan
 * / bolunmus kisimdan gelen satirlarda bos kaliyordu). BL eksik (sevk edilmis, BL'siz) satira booking YAZILMAZ.
 */
export function blNoGosterimi(s: Pick<SiparisSatiri, "bl_no" | "booking_no" | "durum">): string | null {
  const bl = (s.bl_no || "").trim();
  if (bl) return bl;
  return s.durum === "rezervasyonlu" ? (s.booking_no || "").trim() || null : null;
}

/** 08.12.2026 Ana Panel'de "Yukleme basladi" (sari) olan sevkiyatin rezervasyonlu satiri: listede / Excel'de mavi bolumde SARI */
export function yuklemeDevamMi(s: Pick<SiparisSatiri, "durum" | "dosya_no">, yuklemede?: ReadonlySet<string>): boolean {
  return s.durum === "rezervasyonlu" && !!s.dosya_no && !!yuklemede?.has(s.dosya_no);
}

export const DURUM_ADI: Record<SiparisDurum, string> = {
  onay_bekliyor: "Onay bekliyor",
  on_odeme_alindi: "Ön ödeme alındı",
  rezervasyonlu: "Rezervasyonlu",
  sevk_edildi: "Sevk edildi",
  bl_eksik: "BL eksik",
  iptal: "İptal",
};

/** Acik = henuz sevk edilmemis ya da BL'i eksik (takip gerektiren). */
export const ACIK_DURUMLAR: SiparisDurum[] = ["onay_bekliyor", "on_odeme_alindi", "rezervasyonlu", "bl_eksik"];
/** On odeme yalniz rezervasyon oncesi asamada degistirilebilir (sonrasi zaten odeme alinmis kabul). */
export const ON_ODEME_DEGISIR: SiparisDurum[] = ["onay_bekliyor", "on_odeme_alindi"];

const sayi = (v: unknown): number | null => (v === null || v === undefined || v === "" ? null : Number.isFinite(Number(v)) ? Number(v) : null);

export function siparisNormalize(r: Record<string, unknown>): SiparisSatiri {
  return {
    ...(r as unknown as SiparisSatiri),
    sira: sayi(r.sira), birim_fiyat: sayi(r.birim_fiyat), miktar_mt: sayi(r.miktar_mt), tutar: sayi(r.tutar), konteyner: sayi(r.konteyner),
    on_odeme: r.on_odeme === true, on_odeme_tutar: sayi(r.on_odeme_tutar), on_odeme_para: typeof r.on_odeme_para === "string" ? r.on_odeme_para : null,
    eslesik_proforma: typeof r.eslesik_proforma === "string" && r.eslesik_proforma ? r.eslesik_proforma : null,
    bekleyen_konteyner: sayi(r.bekleyen_konteyner),
  };
}

/**
 * Siparis listesi BOLUMLERI - export'un Excel'indeki duzen ve basliklar (11.11.2026, kullanici):
 *   1) rezervasyonu alinan / sevk edilen (ust bolum; sevk edilen satir yesil)
 *   2) "ÖN ÖDEMESİ ALINMIŞ- ONAYLI PROFORMA FAKAT HENÜZ REZERVASYON ALINMAMIŞ. MÜŞTERİ SİPARİŞ VERDİĞİNDE HAREKETE GEÇİLECEKTİR."
 *   3) "ÖN ÖDEMESİ VEYA ONAYI ALINMAMIŞ"  (yeni kesilen proforma buraya duser; durumu bos)
 * Her bolumde en guncel EN ALTTA.
 */
export type SiparisBolumu = "rezervasyon" | "on_odeme" | "bekleyen" | "iptal";
export const BOLUM_BASLIGI: Record<SiparisBolumu, string> = {
  rezervasyon: "REZERVASYONU ALINAN VE SEVK EDİLEN SİPARİŞLER",
  on_odeme: "ÖN ÖDEMESİ ALINMIŞ- ONAYLI PROFORMA FAKAT HENÜZ REZERVASYON ALINMAMIŞ. MÜŞTERİ SİPARİŞ VERDİĞİNDE HAREKETE GEÇİLECEKTİR.",
  bekleyen: "ÖN ÖDEMESİ VEYA ONAYI ALINMAMIŞ",
  iptal: "İPTAL EDİLEN SİPARİŞLER",
};
export const BOLUM_SIRASI: SiparisBolumu[] = ["rezervasyon", "on_odeme", "bekleyen", "iptal"];

export function siparisBolumu(d: SiparisDurum): SiparisBolumu {
  if (d === "on_odeme_alindi") return "on_odeme";
  if (d === "onay_bekliyor") return "bekleyen";
  if (d === "iptal") return "iptal";
  return "rezervasyon";
}

export type BolumOzeti = { bolum: SiparisBolumu; satirlar: SiparisSatiri[]; adet: number; mt: number; konteyner: number; tutar: Record<string, number> };

/**
 * 02.12.2026 (kullanici: "eski bir yukleme orada ne isi var?"): rezervasyon / sevk bolumunde Excel'de satiri OLMAYAN
 * sistem satirlari (sira yok) listenin SONUNA degil, ETD'lerine gore yerlerine girer: Excel sirasi aynen korunur, sistem
 * satiri ETD'si kendisinden SONRA olan ilk Excel satirinin onune yerlesir. ETD'si olmayan sistem satiri sonda kalir.
 */
export function etdIleYerlestir(liste: SiparisSatiri[]): SiparisSatiri[] {
  const sirali = siparisSirala(liste);
  const taban = sirali.filter((s) => s.sira !== null);
  const ekler = sirali.filter((s) => s.sira === null)
    .sort((a, b) => (a.etd || "9999").localeCompare(b.etd || "9999") || (a.proforma_tarihi || "").localeCompare(b.proforma_tarihi || ""));
  if (!ekler.length || !taban.length) return sirali;
  const sonuc = [...taban];
  for (const e of ekler) {
    if (!e.etd) { sonuc.push(e); continue; }
    const i = sonuc.findIndex((x) => x.sira !== null && !!x.etd && x.etd > (e.etd as string));
    if (i < 0) sonuc.push(e); else sonuc.splice(i, 0, e);
  }
  return sonuc;
}

const sevkEdildiMi = (s: SiparisSatiri) => s.durum === "sevk_edildi" || s.durum === "bl_eksik";
/** Siralamayi bozmadan: sevk edilenler (yesil) once, rezervasyonlular sonra */
export const sevkOnce = (l: SiparisSatiri[]) => [...l.filter(sevkEdildiMi), ...l.filter((s) => !sevkEdildiMi(s))];

const bookingAnahtari = (b: string) => b.replace(/\s/g, "").toUpperCase();
/**
 * 08.12.2026 (kullanici: "Excel indirdigimizde yukleme plani kismi da fatura sisteme yuklendiyse yesil olarak
 * isaretlenmeli"): siparis listesinde sevk edilmis (siparis_dosya_ozeti: FATURA yuklendi ya da ETD gecti) satirlarin
 * dosya numaralari ("D:") ve booking'leri ("B:"). Yukleme plani bu kumeyle siparis listesiyle AYNI kurala baglanir.
 */
export function tamamlananSevkiyatlar(siparisler: SiparisSatiri[]): Set<string> {
  const k = new Set<string>();
  for (const s of siparisler) {
    if (!sevkEdildiMi(s)) continue;
    if (s.dosya_no) k.add(`D:${s.dosya_no.trim().toUpperCase()}`);
    for (const b of (s.booking_no || "").split(/[,;/]/)) if (b.trim()) k.add(`B:${bookingAnahtari(b)}`);
  }
  return k;
}
/** Yukleme plani satiri yesil mi: ETD gecti YA DA bagli dosyasi / booking'i siparis listesinde sevk edildi (faturali). */
export function planTamamlandiMi(p: Pick<PlanSatiri, "kaynak" | "etd" | "dosya_no" | "booking_no">, tamamlanan?: ReadonlySet<string>, bugun?: string): boolean {
  if (p.kaynak === "siparis") return false;
  if (bugun && p.etd && p.etd.slice(0, 10) < bugun) return true;
  if (!tamamlanan) return false;
  if (p.dosya_no && tamamlanan.has(`D:${p.dosya_no.trim().toUpperCase()}`)) return true;
  return !!p.booking_no && tamamlanan.has(`B:${bookingAnahtari(p.booking_no)}`);
}

/** Bolumlere ayir (her bolum siparisSirala ile: eski -> yeni, en guncel en altta; rezervasyon bolumunde etdIleYerlestir). */
export function siparisBolumleri(liste: SiparisSatiri[]): BolumOzeti[] {
  return BOLUM_SIRASI.map((bolum) => {
    const bolumun = liste.filter((s) => siparisBolumu(s.durum) === bolum);
    // 08.12.2026 (kullanici: "fatura dosyaya yuklendiginde yukleme yesile donecek ve yesillerin bitisine, en alttan devam
    // edecek"): rezervasyon / sevk bolumunde once sevk edilenler (yesil; kendi sirasi), sonra rezervasyonlular
    const satirlar = bolum === "rezervasyon" ? sevkOnce(etdIleYerlestir(bolumun)) : siparisSirala(bolumun);
    const tutar: Record<string, number> = {};
    for (const s of satirlar) if (s.tutar !== null) tutar[s.para_birimi || "USD"] = (tutar[s.para_birimi || "USD"] || 0) + s.tutar;
    return {
      bolum, satirlar, adet: satirlar.length, tutar,
      mt: Math.round(satirlar.reduce((t, s) => t + (s.miktar_mt || 0), 0) * 100) / 100,
      konteyner: satirlar.reduce((t, s) => t + (s.konteyner || 0), 0),
    };
  });
}

export function planNormalize(r: Record<string, unknown>): PlanSatiri {
  return {
    ...(r as unknown as PlanSatiri), hafta: sayi(r.hafta), yil: sayi(r.yil), konteyner: sayi(r.konteyner), navlun: sayi(r.navlun), lokal: sayi(r.lokal),
    free_time_gun: sayi(r.free_time_gun), transit_gun: sayi(r.transit_gun),
    sira: sayi(r.sira), hafta_baslik: typeof r.hafta_baslik === "string" && r.hafta_baslik.trim() ? r.hafta_baslik.replace(/\s+/g, " ").trim() : null,
    kalemler: Array.isArray(r.kalemler) ? (r.kalemler as PlanKalemi[]) : null,
  };
}

const AYLAR = ["OCAK", "ŞUBAT", "MART", "NİSAN", "MAYIS", "HAZİRAN", "TEMMUZ", "AĞUSTOS", "EYLÜL", "EKİM", "KASIM", "ARALIK"];

/**
 * Lojistigin hafta kurali (yukleme plani Excel'i): haftalar PAZAR baslar, 1. hafta 1 Ocak'i iceren haftadir
 * (Excel WEEKNUM(tarih;1)). Ornek 2026: 46. hafta = 08 - 14 Kasim.
 */
export function haftaNo(iso: string): { hafta: number; yil: number } | null {
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return null;
  const y = Number(m[1]);
  const gun = Math.round((Date.UTC(y, Number(m[2]) - 1, Number(m[3])) - Date.UTC(y, 0, 1)) / 86400000);
  const ocak1 = new Date(Date.UTC(y, 0, 1)).getUTCDay(); // 0 = Pazar
  return { hafta: Math.floor((gun + ocak1) / 7) + 1, yil: y };
}

/** "46.HAFTA (08 KASIM - 14 KASIM)" (Pazar - Cumartesi; yil sinirinda kirpilir) */
export function haftaEtiketi(hafta: number, yil: number): string {
  const ocak1 = new Date(Date.UTC(yil, 0, 1)).getUTCDay();
  const basGun = Math.max(0, (hafta - 1) * 7 - ocak1);
  const bitGun = Math.min((hafta - 1) * 7 - ocak1 + 6, (yil % 4 === 0 && (yil % 100 !== 0 || yil % 400 === 0) ? 365 : 364));
  const f = (g: number) => { const d = new Date(Date.UTC(yil, 0, 1 + g)); return `${String(d.getUTCDate()).padStart(2, "0")} ${AYLAR[d.getUTCMonth()]}`; };
  return `${hafta}.HAFTA (${f(basGun)} - ${f(bitGun)})`;
}

export type PlanHaftasi = { anahtar: string; hafta: number | null; yil: number | null; etiket: string | null };

/**
 * Satirin haftasi. Excel'den gelen satirda operasyonun koydugu hafta (ETD'den yeniden hesaplanmaz; ETD sonraki
 * haftada olsa bile yukleme o haftadadir). Sistemden gelen (Excel'de olmayan rezervasyon) satirda ETD'den.
 */
export const BEKLEYEN_BLOK = "REZERVASYON ALINMADI — ÖN ÖDEMESİ ALINMIŞ SİPARİŞLER";

export function planHaftasi(p: Pick<PlanSatiri, "kaynak" | "hafta" | "yil" | "etd" | "hafta_baslik">): PlanHaftasi {
  if (p.kaynak === "siparis") return { anahtar: "bekleyen", hafta: null, yil: null, etiket: BEKLEYEN_BLOK };
  if (p.kaynak === "excel" && p.hafta && p.yil) return { anahtar: `${p.yil}|${p.hafta}`, hafta: p.hafta, yil: p.yil, etiket: p.hafta_baslik };
  const h = p.etd ? haftaNo(p.etd) : null;
  if (h) return { anahtar: `${h.yil}|${h.hafta}`, hafta: h.hafta, yil: h.yil, etiket: null };
  if (p.hafta && p.yil) return { anahtar: `${p.yil}|${p.hafta}`, hafta: p.hafta, yil: p.yil, etiket: p.hafta_baslik };
  return { anahtar: "?", hafta: null, yil: null, etiket: null };
}

export type PlanBlogu = { anahtar: string; etiket: string; yil: number | null; hafta: number | null; satirlar: PlanSatiri[]; konteyner: number };

/** Hafta bloklari (eski -> yeni). Blok basligi: o haftanin Excel basligi, yoksa kurala gore hesaplanan. */
export function planBloklari(liste: PlanSatiri[]): PlanBlogu[] {
  const harita = new Map<string, PlanBlogu>();
  for (const p of liste) {
    const h = planHaftasi(p);
    let b = harita.get(h.anahtar);
    if (!b) { b = { anahtar: h.anahtar, etiket: "", yil: h.yil, hafta: h.hafta, satirlar: [], konteyner: 0 }; harita.set(h.anahtar, b); }
    if (!b.etiket && h.etiket) b.etiket = h.etiket;
    b.satirlar.push(p);
    b.konteyner += p.konteyner || 0;
  }
  const bloklar = Array.from(harita.values());
  for (const b of bloklar) {
    if (!b.etiket) b.etiket = b.hafta && b.yil ? haftaEtiketi(b.hafta, b.yil) : "HAFTA BELİRSİZ (ETD YOK)";
    b.satirlar = planSirala(b.satirlar);
  }
  // "Rezervasyon alinmadi" blogu en ustte (operasyonun yapacagi is), sonra haftalar eski -> yeni
  const oncelik = (b: PlanBlogu) => (b.anahtar === "bekleyen" ? 0 : 1);
  return bloklar.sort((a, b) => oncelik(a) - oncelik(b) || (a.yil ?? 9999) - (b.yil ?? 9999) || (a.hafta ?? 99) - (b.hafta ?? 99));
}

export function trTarih(iso: string | null): string {
  if (!iso) return "";
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${m[3]}.${m[2]}.${m[1]}` : iso;
}

/** Bugun (Istanbul) YYYY-MM-DD */
export function bugunIst(simdi = new Date()): string {
  return new Date(simdi.getTime() + 3 * 3600000).toISOString().slice(0, 10);
}

export type SiparisOzeti = { acikSiparis: number; acikMt: number; acikKont: number; onay: number; onOdeme: number; rezervasyonlu: number; blEksik: number; olasiTekrar: number };

export function siparisOzeti(liste: SiparisSatiri[]): SiparisOzeti {
  const acik = liste.filter((s) => ACIK_DURUMLAR.includes(s.durum));
  return {
    acikSiparis: acik.length,
    acikMt: Math.round(acik.reduce((t, s) => t + (s.miktar_mt || 0), 0)),
    acikKont: acik.reduce((t, s) => t + (s.konteyner || 0), 0),
    onay: liste.filter((s) => s.durum === "onay_bekliyor").length,
    onOdeme: liste.filter((s) => s.durum === "on_odeme_alindi").length,
    rezervasyonlu: liste.filter((s) => s.durum === "rezervasyonlu").length,
    blEksik: liste.filter((s) => s.durum === "bl_eksik").length,
    olasiTekrar: liste.filter((s) => s.benzer && s.kaynak === "sistem").length,
  };
}

/** Listeleme sirasi: Excel sirasi (eski -> yeni), ardindan sistemden gelenler proforma tarihine gore. */
export function siparisSirala(liste: SiparisSatiri[]): SiparisSatiri[] {
  return [...liste].sort((a, b) => {
    const ka = a.sira ?? 100000, kb = b.sira ?? 100000;
    if (ka !== kb) return ka - kb;
    return (a.proforma_tarihi || "").localeCompare(b.proforma_tarihi || "") || (a.proforma_no || "").localeCompare(b.proforma_no || "");
  });
}

/**
 * Hafta ici sira (02.12.2026, kullanici: "Rezervasyon bilgileri girildiginde ardiyesiz giris tarihi bilgisine gore
 * siralanmali"): ARDIYESIZ GIRIS (eski -> yeni; tarihsiz en sonda), ayni gunde Excel'deki sira, sonra ETD, booking.
 */
export function planSirala(liste: PlanSatiri[]): PlanSatiri[] {
  const gun = (x: string | null) => (x ? x.slice(0, 10) : "9999");
  return [...liste].sort((a, b) => gun(a.ardiyesiz_giris).localeCompare(gun(b.ardiyesiz_giris)) || (a.sira ?? 1e9) - (b.sira ?? 1e9)
    || gun(a.etd).localeCompare(gun(b.etd)) || (a.booking_no || "").localeCompare(b.booking_no || ""));
}

/** Saat "HH:MM" (cut-off; yerel saat UTC etiketiyle saklanir). 00:00 -> bos. */
export function saat(iso: string | null): string {
  const m = iso ? iso.match(/[T ](\d{2}):(\d{2})/) : null;
  return m && !(m[1] === "00" && m[2] === "00") ? `${m[1]}:${m[2]}` : "";
}

/** Satirin kalemleri (yoksa ana satirdan tek kalem) */
export function planKalemleri(p: PlanSatiri): PlanKalemi[] {
  if (p.kalemler && p.kalemler.length) return p.kalemler;
  return [{ cinsi: p.cinsi, konteyner: p.konteyner, cuval_markasi: p.cuval_markasi, ambalaj: p.ambalaj }];
}

/**
 * Yukleme plani "guncel" gorunumu (11.11.2026, kullanici: "Tamamlanan son 5 sevkiyat ve guncel kaldigimiz yeri ve
 * ilerisini gosteren bir sey olmali"):
 *   - bekleyen : on odemesi alinmis, rezervasyonu yok (kaynak 'siparis')
 *   - son5     : ETD'si GECMIS son 5 sevkiyat (eski -> yeni)
 *   - guncel   : ETD'si bugun / ileride olanlar + ETD'si bos olup haftasi bu hafta veya sonrasi olanlar
 * ETD'si bos ve haftasi gecmis satir (Excel'de tarihi okunamayan eski kayit) guncel gorunumde YOK; "Tum yil"da var.
 */
export function planGorunumu(liste: PlanSatiri[], bugun: string, sonKac = 5): { bekleyen: PlanSatiri[]; son: PlanSatiri[]; guncel: PlanSatiri[] } {
  const buHafta = haftaNo(bugun);
  const bekleyen: PlanSatiri[] = [], gecmis: PlanSatiri[] = [], guncel: PlanSatiri[] = [];
  for (const p of liste) {
    if (p.kaynak === "siparis") { bekleyen.push(p); continue; }
    const etd = p.etd ? p.etd.slice(0, 10) : null;
    if (etd) { (etd < bugun ? gecmis : guncel).push(p); continue; }
    const h = planHaftasi(p);
    if (buHafta && h.hafta && h.yil && (h.yil > buHafta.yil || (h.yil === buHafta.yil && h.hafta >= buHafta.hafta))) guncel.push(p);
  }
  const son = gecmis.sort((a, b) => (b.etd || "").localeCompare(a.etd || "")).slice(0, sonKac).reverse();
  return { bekleyen, son, guncel };
}
