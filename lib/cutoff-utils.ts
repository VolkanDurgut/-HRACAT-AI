import { navlunAliciyaAitMi } from "@/lib/teslim-sekli";

/**
 * Tarih/saat metninden (hem duz "YYYY-MM-DD" tarih hem "YYYY-MM-DDTHH:MM:SS+TZ"
 * bicimini destekler) sadece takvim tarihini HAM olarak cikartir - herhangi bir
 * saat dilimi donusumu YAPMADAN.
 *
 * Neden gerekli: talimat_cutoff / beyanname_cutoff veritabaninda timestamptz
 * olarak saklaniyor ama kaydedilirken saat dilimi belirtilmiyor (bkz.
 * rezervasyon-tab.tsx). Postgres bu durumda degeri UTC sanip "+00" etiketiyle
 * kaydediyor - ama deger aslinda kullanicinin girdigi YEREL (Turkiye) saatidir.
 * new Date(...) ile ayristirmak bu degeri yanlislikla tekrar yerel saate CEVIRIR
 * (3 saat ileri kayar) - ozellikle gec saatlerde (ör. 22:00+) takvim gununu bile
 * bir sonraki gune kaydirabilir. Bu fonksiyon metinden dogrudan okuyarak bu
 * riski tamamen ortadan kaldirir; duz "date" alanlari icin de zararsizdir.
 */
function ayristirHamTarih(dateStr: string): { yil: number; ay: number; gun: number } | null {
  const m = dateStr.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return null;
  return { yil: parseInt(m[1], 10), ay: parseInt(m[2], 10), gun: parseInt(m[3], 10) };
}

/**
 * talimat_cutoff / beyanname_cutoff gibi "yanlislikla UTC etiketli ama aslinda
 * yerel" timestamptz alanlarindan saat:dakika kismini DOGRUDAN metinden okur -
 * new Date(...) ile ayristirip yerel saate CEVIRMEZ. Bu, 16:00 girilen bir
 * cutoff saatinin ekranda 19:00 olarak gorunmesine neden olan hatanin duzeltmesidir.
 */
export function formatCutoffSaat(dateStr: string | null): string {
  if (!dateStr) return "-";
  const m = dateStr.match(/T(\d{2}):(\d{2})/);
  if (!m) return "-";
  return `${m[1]}:${m[2]}`;
}

/**
 * talimat_cutoff / beyanname_cutoff icin TARIH kismini "05.10.2026" biciminde
 * gosterir - formatCutoffSaat'in tarih karsiligi.
 *
 * Neden ayri fonksiyon (kok neden incelemesi: 01.10.2026): formatDateTR /
 * formatDateTimeTR new Date(...) ile ayristirir ve "yanlislikla UTC etiketli
 * ama aslinda yerel" cutoff degerini Turkiye saatine (+3) CEVIRIR. 21:00 ve
 * sonrasi girilen bir cut-off (ör. 05.10 22:00) bu yuzden ekranda ve Fatura
 * Talimati PDF'inde bir sonraki gun (06.10) olarak gorunuyordu; saat ise
 * dogru (22:00) cikiyordu. Bu fonksiyon takvim tarihini metinden HAM okur,
 * hicbir saat dilimi donusumu yapmaz. Bicim formatDateTR ile birebir aynidir.
 * Metin taninmazsa (beklenmedik bicim) eski davranisa guvenli sekilde doner.
 */
export function formatCutoffTarih(dateStr: string | null): string {
  if (!dateStr) return "-";
  const p = ayristirHamTarih(dateStr);
  if (!p) return formatDateTR(dateStr);
  return new Date(p.yil, p.ay - 1, p.gun).toLocaleDateString("tr-TR");
}

/**
 * formatCutoffTarih'in uzun bicimi ("5 Ekim 2026") - formatDateTimeTR ile
 * birebir ayni gorunum, ama saat dilimi kaymasi olmadan (bkz. yukaridaki not).
 * Panel ve Fatura Talimati (ekran + PDF) bunu kullanir.
 */
export function formatCutoffTarihUzun(dateStr: string | null): string {
  if (!dateStr) return "-";
  const p = ayristirHamTarih(dateStr);
  if (!p) return formatDateTimeTR(dateStr);
  return new Date(p.yil, p.ay - 1, p.gun).toLocaleDateString("tr-TR", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });
}

/**
 * Cut-off anini GERCEK zaman damgasi (epoch ms) olarak dondurur - canli geri
 * sayim ve "son 10 saat" bildirimi icin (talep: 01.10.2026).
 *
 * Deger metinden HAM okunur ve TURKIYE yerel saati kabul edilir (bkz. dosya
 * basindaki not: "+00" etiketi yanlistir, deger aslinda yereldir). Turkiye
 * 2016'dan beri sabit UTC+3 (yaz saati yok), bu yuzden donusum sabit 3 saattir
 * ve kullanicinin bilgisayar saat dilimine BAGLI DEGILDIR. Saat kismi yoksa
 * gun sonu (23:59) kabul edilir. Taninmayan bicimde null doner.
 */
export const TURKIYE_UTC_OFSET_MS = 3 * 60 * 60 * 1000;

export function cutoffZamanMs(dateStr: string | null): number | null {
  if (!dateStr) return null;
  const p = ayristirHamTarih(dateStr);
  if (!p) return null;
  const s = dateStr.match(/T(\d{2}):(\d{2})(?::(\d{2}))?/);
  const saat = s ? parseInt(s[1], 10) : 23;
  const dakika = s ? parseInt(s[2], 10) : 59;
  const saniye = s && s[3] ? parseInt(s[3], 10) : 0;
  return Date.UTC(p.yil, p.ay - 1, p.gun, saat, dakika, saniye) - TURKIYE_UTC_OFSET_MS;
}

/** Cut-off'a kalan sure (ms). Gecmisse negatif, deger yoksa null. */
export function cutoffKalanMs(dateStr: string | null, simdi: number = Date.now()): number | null {
  const hedef = cutoffZamanMs(dateStr);
  return hedef === null ? null : hedef - simdi;
}

/** Bildirim esigi: cut-off'a bu kadar (ve daha az) kala uyari verilir. */
export const CUTOFF_UYARI_ESIGI_MS = 10 * 60 * 60 * 1000;
/** Cut-off UYARISI (17.11.2026, kullanici: "24 saat kala uyari"): son 24 saat amber + Ana Panel seridi + gunluk rapor
 * uyari kutusu. TEK KAYNAK (uygulama); gunluk rapor ayni degeri _shared/gunluk-rapor.ts CUTOFF_YAKLASIYOR_SAAT'te tutar. */
export const CUTOFF_YAKLASIYOR_MS = 24 * 60 * 60 * 1000;

/** Kalan sureyi "4g 01:36:12" / "09:59:59" bicimine cevirir (negatifse mutlak deger). */
export function formatKalanSure(ms: number): string {
  const toplamSn = Math.floor(Math.abs(ms) / 1000);
  const gun = Math.floor(toplamSn / 86400);
  const saat = Math.floor((toplamSn % 86400) / 3600);
  const dk = Math.floor((toplamSn % 3600) / 60);
  const sn = toplamSn % 60;
  const iki = (n: number) => String(n).padStart(2, "0");
  const hms = `${iki(saat)}:${iki(dk)}:${iki(sn)}`;
  return gun > 0 ? `${gun}g ${hms}` : hms;
}

export function getCutOffDays(dateStr: string | null): number | null {
  if (!dateStr) return null;
  const p = ayristirHamTarih(dateStr);
  if (!p) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const cutoff = new Date(p.yil, p.ay - 1, p.gun);
  cutoff.setHours(0, 0, 0, 0);
  return Math.ceil((cutoff.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
}

export type CutOffStyle = { text: string; color: string; icon: string };

export function getCutOffLabel(dateStr: string | null): CutOffStyle {
  // Renkler koyu tema icin (600 degil 400 tonu) secilmistir - bkz. lib/theme.ts
  // CARD_BG (#12161F). "600" tonlari (orn. text-blue-600) acik arka planlar
  // icin tasarlanmistir ve bu koyu kartlarda neredeyse gorunmez/soluk kalir
  // (talep: 01.10.2026 - "Gemi Kalkis" tarihi rezervasyon kartinda gozukmuyordu).
  if (!dateStr) return { text: "-", color: "text-slate-400", icon: "" };
  const days = getCutOffDays(dateStr);
  if (days === null) return { text: "-", color: "text-slate-400", icon: "" };
  if (days < 0) return { text: "Geçti", color: "text-red-400 font-semibold", icon: "" };
  if (days === 0) return { text: "Bugün!", color: "text-red-400 font-semibold", icon: "" };
  if (days <= 2) return { text: `${days} Gün`, color: "text-orange-400 font-semibold", icon: "" };
  return { text: `${days} Gün`, color: "text-blue-400", icon: "" };
}

/**
 * Cut-off "tamamlandi" kurallari (16.10.2026, kullanici istegi) - TEK YER.
 * Tamamlanan cut-off'ta geri sayim / uyari yoktur; tarih yine gosterilir.
 *   Talimat   -> konsimento talimati yuklendi (Draft BL geldiyse talimat zaten
 *                verilmistir; Kontrol Merkezi ile ayni kural)
 *   Beyanname -> beyanname dosyasi yuklendi (Sevkiyat Evraklari)
 * Alanlar listede cekilmemisse (undefined) "tamamlanmadi" sayilir - eski davranis.
 */
export type CutoffTamamAlanlari = {
  konsimento_dosya_url?: string | null;
  /** 07.12.2026: talimat acente sisteminden (web) verildi isareti */
  konsimento_harici_tarihi?: string | null;
  draft_bl_dosya_url?: string | null;
  beyanname_dosya_url?: string | null;
};

export function talimatCutoffTamamMi(d: CutoffTamamAlanlari | null | undefined): boolean {
  return !!(d?.konsimento_dosya_url || d?.draft_bl_dosya_url || d?.konsimento_harici_tarihi);
}

export function beyannameCutoffTamamMi(d: CutoffTamamAlanlari | null | undefined): boolean {
  return !!d?.beyanname_dosya_url;
}

/** Ust uyari bandini hemen yeniler (belge yuklenince/kaldirilinca 60 sn beklemesin). */
export const CUTOFF_UYARI_YENILE_OLAYI = "cutoff-uyari-yenile";
export function cutoffUyarilariniYenile(): void {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(CUTOFF_UYARI_YENILE_OLAYI));
}

export function isCutoffApproaching(
  talimatCutoff: string | null,
  beyannameCutoff: string | null,
  tamam?: { talimat?: boolean; beyanname?: boolean }
): boolean {
  const tDays = tamam?.talimat ? null : getCutOffDays(talimatCutoff);
  const bDays = tamam?.beyanname ? null : getCutOffDays(beyannameCutoff);
  const days: number[] = [];
  if (tDays !== null) days.push(tDays);
  if (bDays !== null) days.push(bDays);
  if (days.length === 0) return false;
  return days.some((d) => d >= 0 && d <= 3);
}

export function formatDateTR(dateStr: string | null): string {
  if (!dateStr) return "-";
  return new Date(dateStr).toLocaleDateString("tr-TR");
}

export function formatDateTimeShortTR(dateStr: string | null): string {
  if (!dateStr) return "-";
  const d = new Date(dateStr);
  const datePart = d.toLocaleDateString("tr-TR");
  const timePart = d.toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" });
  return `${datePart} ${timePart}`;
}

export function formatDateTimeTR(dateStr: string | null): string {
  if (!dateStr) return "-";
  return new Date(dateStr).toLocaleDateString("tr-TR", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });
}

export function formatCurrency(amount: number | null, currency: string | null): string {
  if (amount === null || amount === undefined) return "-";
  const cur = currency || "USD";
  return new Intl.NumberFormat("tr-TR", {
    style: "currency",
    currency: cur,
    minimumFractionDigits: 2,
  }).format(amount);
}

/**
 * Sistemde urun birim fiyatlari TON (MT) basina tutulur (orn. $460/MT). Fatura
 * Talimatinda muhasebe KG basina, 3 ondalikli, virgullu ve para birimi
 * sembolsuz format bekliyor (orn. "0,460"). Bu fonksiyon SADECE goruntuleme
 * icindir - veritabanindaki MT bazli deger degismez, hicbir hesaplamada
 * kullanilmaz.
 */
/**
 * Kalem bazinda FOB birim fiyati (MT basina).
 * 16.11.2026 (kullanici onayi: "Lutfen gorseldeki yonteme gecelim"): TON BASINA ESIT DUSUM.
 *   Net navlun (navlun - lokal masraf, konteyner basi) tonlara esit dagilir; her kalemin CIF
 *   biriminden AYNI tutar dusulur: FOB = CIF - (toplam CIF - toplam FOB) / toplam MT.
 *   Ornek IHR-2026-0115: navlun 1.850 - lokal 400 = 1.450 / 25 t = 58 $/t ->
 *   490 CIF -> 432 FOB, 470 CIF -> 412 FOB (ekibin elle hesabi: 490 - 74 + 16). Toplam MT'ye
 *   bolundugu icin 25 t'dan az yuklenen konteynerde de dogru; kalemler x miktar = toplam FOB.
 * ONCEKI (03.11-16.11.2026): oransal dusum FOB = CIF x (toplam FOB / toplam CIF) - Logo navlunu
 *   tutarla orantili dagittigi icin seciliydi. Ton basi yontemde Logo'da navlun MIKTARA (kg) gore
 *   dagitilmali; yoksa faturadaki CIF birimler proformadan sapar (docs/claude/ihracat.md).
 * toplamMiktarMt yoksa (0) eski oransal hesaba duser (miktarsiz kalem olmasin diye).
 */
export function fobBirimFiyati(cifBirimPerMt: number, toplamCif: number, toplamFob: number | null, toplamMiktarMt = 0): number | null {
  if (toplamFob === null || !(toplamCif > 0) || !Number.isFinite(cifBirimPerMt)) return null;
  if (toplamMiktarMt > 0) return cifBirimPerMt - (toplamCif - toplamFob) / toplamMiktarMt;
  return cifBirimPerMt * (toplamFob / toplamCif);
}

/** Ton basina dusulen net navlun (USD/MT): (toplam CIF - toplam FOB) / toplam MT. Yoksa null. */
export function tonBasiNetNavlun(toplamCif: number, toplamFob: number | null, toplamMiktarMt: number): number | null {
  if (toplamFob === null || !(toplamMiktarMt > 0)) return null;
  return (toplamCif - toplamFob) / toplamMiktarMt;
}

/**
 * FOB birim fiyat KG basina 8 ondalikli (orn. "0,43404939"). 3 ondalik yetmiyor: Logo'ya
 * yuvarlanmis birim girilince satir toplamlari ve CIF birimler kayiyordu. 8 ondalikla
 * satir toplamlari (kurus) toplam FOB'u tam verir. Sadece goruntuleme.
 */
export function formatFobBirimFiyatKg(tutarPerMt: number | null | undefined): string {
  if (tutarPerMt === null || tutarPerMt === undefined || isNaN(tutarPerMt)) return "-";
  return new Intl.NumberFormat("tr-TR", {
    minimumFractionDigits: 8,
    maximumFractionDigits: 8,
  }).format(tutarPerMt / 1000);
}

export function formatBirimFiyatKg(tutarPerMt: number | null | undefined): string {
  if (tutarPerMt === null || tutarPerMt === undefined || isNaN(tutarPerMt)) return "-";
  return new Intl.NumberFormat("tr-TR", {
    minimumFractionDigits: 3,
    maximumFractionDigits: 3,
  }).format(tutarPerMt / 1000);
}

/**
 * "Varis Limani" alani proforma-oku AI'i tarafindan "Liman, Ulke" biciminde
 * (orn. "Djibouti Port, Djibouti") tek bir serbest metin olarak dolduruluyor.
 * Ulke, muhasebenin kolayca gorebilmesi icin Fatura Talimatinda AYRI, etiketli
 * bir satir olarak da gosterilir - bu fonksiyon metni bozmadan sondaki virgul
 * sonrasini ulke olarak ayiklar. Virgul yoksa (ulke ayirt edilemiyorsa) null
 * doner - "liman adini ulke gibi tekrar gostermek" yanlis bilgi olur.
 */
export function ulkeAyikla(varisLimani: string | null | undefined): string | null {
  if (!varisLimani) return null;
  const parcalar = varisLimani.split(",");
  if (parcalar.length < 2) return null;
  const ulke = parcalar[parcalar.length - 1].trim();
  return ulke || null;
}

/**
 * "Varis Limani" alanindan ("Liman, Ulke" bicimi, orn. "Djibouti Port,
 * Djibouti") CFR incoterm'inde kullanilacak LIMAN adini ayiklar - ulkeyi
 * DEGIL, cunku CFR her zaman isimlendirilmis bir varis LIMANINA gore
 * tanimlanir (orn. "Berbera Port, Somalia" icin CFR BERBERA denir, CFR
 * SOMALIA degil). Sondaki " Port"/" PORT" ekini atar ve buyuk harfe
 * cevirir (talep: 28.09.2026, ECTN Commercial Invoice). Virgul yoksa
 * (liman ayirt edilemiyorsa) null doner.
 */
export function limanAdiAyikla(varisLimani: string | null | undefined): string | null {
  if (!varisLimani) return null;
  const parcalar = varisLimani.split(",");
  if (parcalar.length < 2) return null;
  const liman = parcalar[0].trim().replace(/\s+port$/i, "").trim();
  return liman ? liman.toUpperCase() : null;
}

/**
 * DIIB No ve DIIB Tarihini tek bir satirda birlestirir (muhasebenin istedigi
 * bicim: "DIIB NO: <no>   TARIH: <tarih>"). Ikisi de bos ise null doner
 * (satir hic gosterilmez); sadece biri doluysa yine de gosterilir.
 */
export function formatDiibBilgisi(diibNo: string | null | undefined, diibTarihi: string | null | undefined): string | null {
  const parcalar: string[] = [];
  if (diibNo) parcalar.push(`DİİB NO: ${diibNo}`);
  if (diibTarihi) parcalar.push(`TARİH: ${formatDateTR(diibTarihi)}`);
  return parcalar.length > 0 ? parcalar.join("   ") : null;
}

/**
 * "Detayli Ambalaj" metninde BIRDEN FAZLA ambalaj/urun segmenti olup olmadigini
 * tespit eder (orn. "2.000 PIECES 25 KG PP BAG, 1.000 PIECES OF 50 KG PP
 * BAGS" - iki AYRI kap sayisi). Konteynerler sekmesindeki toplam kap adedi
 * (tum konteynerlerin "pieces" toplami) TEK bir sayidir ve sistemde hangi
 * konteynerin hangi urun/ambalaj tipine ait oldugu bilgisi TUTULMADIGI icin,
 * coklu segmentli metinlerde bu toplami metnin basina yapistirmak metni
 * BOZAR ve YANLIS bilgi uretir (kok neden incelemesi: 28.09.2026, IHR-2026-0081
 * - "2.000"in yanlislikla 4 konteynerin toplami olan "3.000" ile
 * degistirilmesi). Commercial Invoice ve Packing List uretimi, coklu segment
 * tespit ederse OTOMATIK DUZELTMEYI ATLAMALI ve kullanicinin Dosya Detay'da
 * girdigi metni OLDUGU GIBI kullanmalidir - bkz. invoice-builder.ts
 * buildDetayliAmbalaj, packing-list-builder.ts buildPackingListHtml.
 */
export function detayliAmbalajCokluSegmentli(metin: string): boolean {
  const eslesmeler = metin.match(/\d[\d.,]*\s*(PIECES|PCS|BAGS?|ADET)/gi);
  return !!eslesmeler && eslesmeler.length > 1;
}

export function autoSuggestContainers(totalMiktar: number | null): number | null {
  if (!totalMiktar || totalMiktar <= 0) return null;
  return Math.ceil(totalMiktar / 25);
}

export type FobFreightCifToplamlari = {
  /** Kalem toplami. fiyatlarFob=true ise bu bir CIF degeri DEGILDIR (gosterme). */
  toplamCif: number;
  netNavlunToplam: number | null;
  toplamFob: number | null;
  /**
   * Teslim sekli FOB / FCA / FAS / EXW: proformadaki fiyatlar ZATEN FOB'dur
   * (navlunu alici oder). Bu durumda FOB = kalem toplami, navlun DUSULMEZ,
   * CIF sutunu bos ("-") gosterilir (05.10.2026, IHR-2026-0090).
   */
  fiyatlarFob: boolean;
};

/**
 * CIF toplami, Net Navlun (navlun - lokal masraf) ve bunlardan turetilen FOB
 * toplamini hesaplar. TEK DOGRU KAYNAK: hem Fatura Talimati
 * (fatura-talimati-pdf-builder.ts) hem Commercial Invoice'taki ECTN
 * satirlari (invoice-builder.ts -> hesaplaEctnOtomatikDegerler) bu
 * fonksiyonu kullanir.
 *
 * Kok neden incelemesi (29.09.2026, IHR-2026-0084): daha once invoice-builder.ts
 * kendi (yanlis) hesabini yapiyordu - TOTAL FOB alaninda CIF toplamini
 * (navlun dahil, $46.000), FREIGHT alaninda lokal masraf dusulmemis HAM
 * navlunu ($7.200) gosteriyordu. Dogrusu (Fatura Talimatinda zaten
 * dogrulanmis): FOB = CIF - Net Navlun ($40.500), FREIGHT = Net Navlun
 * ($5.500). Iki belge farkli formul kullandigi icin sessizce birbirinden
 * sapmisti - bu fonksiyon o sapmayi bir daha mumkun olmayacak sekilde
 * ortadan kaldirir.
 *
 * konteynerAdedi CAGIRAN TARAFTAN parametre olarak alinir - bu fonksiyon
 * hangi rezervasyon(lar)in konteyner adedinin sayilacagina KARISMAZ (Fatura
 * Talimati TUM rezervasyonlari toplar, Commercial Invoice'taki ECTN ise
 * sadece ilk rezervasyonu kullanir - bu, her rezervasyonun ayri bir evrak
 * seti anlamina geldigi ve mevcut ECTN davranisinin degistirilmesi
 * istenmedigi icin BILEREK boyle birakilmistir, talep: 29.09.2026).
 */
export function hesaplaFobFreightCifToplamlari(
  dosya: { urun_detaylari: unknown; navlun_tutari: number | null; lokal_masraf_tutari?: number | null; teslim_sekli?: string | null },
  konteynerAdedi: number
): FobFreightCifToplamlari {
  const urunler = (dosya.urun_detaylari as any[]) || [];
  const toplamCif = urunler.reduce((s, u) => s + parseFloat(String(u.toplam_tutar_usd || u.total_amount || 0)), 0);

  const navlunBirim = dosya.navlun_tutari;
  const lokalMasrafBirim = dosya.lokal_masraf_tutari as number | null;
  const navlunToplam = navlunBirim != null && konteynerAdedi > 0 ? navlunBirim * konteynerAdedi : null;
  const lokalMasrafToplam = lokalMasrafBirim != null && konteynerAdedi > 0 ? lokalMasrafBirim * konteynerAdedi : null;

  const netNavlunToplam = navlunToplam !== null ? navlunToplam - (lokalMasrafToplam ?? 0) : null;
  const toplamDusulecek =
    navlunToplam !== null && lokalMasrafToplam !== null ? navlunToplam - lokalMasrafToplam : navlunToplam !== null ? navlunToplam : 0;
  const dusulecekVarMi = navlunToplam !== null || lokalMasrafToplam !== null;
  const fiyatlarFob = navlunAliciyaAitMi(dosya.teslim_sekli);
  // FOB teslimde proforma fiyati FOB fiyatidir: navlun girilmis olsa bile
  // dusulmez (eskiden IHR-2026-0076'da 106.250 yerine 81.250 FOB cikiyordu).
  const toplamFob = fiyatlarFob ? toplamCif : dusulecekVarMi ? toplamCif - toplamDusulecek : null;

  return { toplamCif, netNavlunToplam, toplamFob, fiyatlarFob };
}

/**
 * Europe/Istanbul saat dilimine gore "bugun"un tarihini "YYYY-MM-DD" olarak
 * dondurur. Tarayicinin/isletim sisteminin kendi saat dilimine GUVENMEZ -
 * boylece "bugun" hesaplarken kullanicinin bilgisayar ayarlarina bagli
 * kaymalar yasanmaz (talep: 29.09.2026).
 */
export function bugunTarihIstanbul(): string {
  return new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Istanbul" });
}

// Tartim tarihi yardimcilari (tartimTarihiAyristir, efektifTartimBilgisi)
// 07.10.2026'dan beri TEK YERDE: supabase/functions/_shared/gunluk-rapor.ts.
// Dashboard "Bugun Yuklenen" sayaci, /rapor/gunluk sayfasi ve 08:00/17:00
// rapor maili (edge function) ayni gunu gostersin diye. Davranis aynidir.
export { tartimTarihiAyristir, efektifTartimBilgisi } from "@/supabase/functions/_shared/gunluk-rapor";
