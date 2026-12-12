/**
 * Siparis Listesi + Yukleme Plani -> .xlsx (11.11.2026). Export ve operasyonun Excel'leriyle AYNI basliklar;
 * sona sistemden gelen sutunlar eklendi (Durum, On Odeme, Dosya, Booking, ETD). Yukleme plani operasyonun dosyasiyla
 * ayni duzende: "46.HAFTA (08 KASIM - 14 KASIM)".
 *
 * 02.12.2026 (kullanici: "kusursuz, hatasiz, nizami olmali; kaymalar olmamali; profesyonel renklendirme"):
 *  - Her satir SABIT yukseklikte (uzun urun / BL metni satiri buyutmuyordu degil, buyutuyordu); hucre metnindeki satir
 *    sonlari tek satira indirilir (" / ").
 *  - Lacivert baslik, acik mavi bolum bandi (adet / konteyner ile), satir tonu duruma gore: sevk edildi / BL eksik YESIL
 *    (C6EFCE; "Excel'den iceri aktar" yesili sevk edildi tanir), rezervasyonlu MAVI, on odeme alindi SARI, iptal GRI.
 *  - Yukleme planinda ETD'si gecen satir yesil, rezervasyon bekleyen satir sari; hafta ici ardiyesiz giris sirasi.
 */
import { XS, slPara, slStil, type SlTon, type XlsxHucre, type XlsxSayfa } from "./xlsx-yaz.ts";
import { BIRLESIK_ISARET, BOLUM_BASLIGI, BOLUNMUS_ISARET, FIYAT_KALEMI_ISARETI, fiyatKalemlerineBol, tamamlananSevkiyatlar, type FiyatKalemi, planTamamlandiMi, yuklemeDevamMi, DURUM_ADI, KISMI_ISARET, bolumTuru, haftaNo, planBloklari, planKalemleri, saat, siparisBolumleri, type PlanSatiri, type SiparisDurum, type SiparisSatiri } from "./siparis-liste.ts";
import { kalanOdemeleri, proformaGrubu, type BakiyeBilgisi, type KalanOdeme } from "./siparis-odeme.ts";

const tarih = (iso: string | null): Date | null => (iso ? new Date(`${iso.slice(0, 10)}T12:00:00`) : null);

/** Hucre metni tek satir: satir sonlari " / " (ayiricidan sonra gelirse yalniz bosluk), fazla bosluk tek */
export function tekSatir(v: string | null | undefined): string {
  if (!v) return "";
  return v.replace(/[ \t]*([&,/;+])?[ \t]*[\r\n]+\s*/g, (_m, ayr?: string) => (!ayr ? " / " : ayr === "," || ayr === ";" ? `${ayr} ` : ` ${ayr} `))
    .replace(/[ \t]{2,}/g, " ").trim();
}

/** Siparis satirinin tonu */
export function siparisTonu(d: SiparisDurum): SlTon {
  if (d === "sevk_edildi" || d === "bl_eksik") return "yesil";
  if (d === "rezervasyonlu") return "mavi";
  if (d === "on_odeme_alindi") return "sari";
  if (d === "iptal") return "gri";
  return "beyaz";
}

const SATIR = 18, BASLIK = 30, BANT = 22, ARA = 8;

/**
 * 08.12.2026 kullanici revizesi: Dosya No ve BL NO sutunlari kalkti (booking "Booking" sutununda; sevk edilmis eski satirda
 * BL); Fiyat / Tutar / On Odeme / Kalan PARA BIRIMIYLE ("#,##0.00 USD"); On Odeme TEK sutun (satira dusen tutar, sayi);
 * Tutar = Fiyat x Miktar ve Kalan Odeme = Tutar - On Odeme Excel FORMULU (Excel'de tutar duzeltilince kalan kendiliginden).
 * 08.12.2026 tahsilat defteri: tek sutun "Alınan Ödeme" = avans payi + sonradan gelen odemeler (kullanici: tek "Alinan" sutunu).
 */
export const SIPARIS_BASLIK = ["Proforma", "Firma Adı", "Ürün", "Fiyat", "Miktar", "Tutar", "Konteyner", "Liman", "Marka", "Paketleme",
  "Durum", "Alınan Ödeme", "Booking", "ETD"];
export const KALAN_BASLIK = "Kalan Ödeme";
const KALAN_GIRILMEMIS = "Ön ödeme tutarı girilmemiş";

/**
 * Siparis listesi sayfasi: export'un Excel'indeki gibi BOLUMLU (rezervasyonu alinan / sevk edilen ust bolum, sonra
 * "ON ODEMESI ALINMIS…" ve "ON ODEMESI VEYA ONAYI ALINMAMIS" basliklari; her bolumde en guncel en altta).
 * Bu dosya "Excel'den iceri aktar" ile geri okunabilir (bolum basliklari, yesil renk ve Durum isaretleri tasir).
 * 21.11.2026: kalanlar verilirse sona "Kalan Ödeme" sutunu (lib/siparis/odeme.ts; sayfayla ayni hesap). Verilmezse
 * (siparis-rapor maili) yok.
 */
/** 08.12.2026 Ana Panel'de yuklemesi suren (sari) sevkiyatin Durum hucresine eklenen isaret */
export const YUKLEME_DEVAM_ISARETI = "yükleme devam ediyor";
/** Rezervasyonlu satir, dosyasi Ana Panel'de "Yukleme basladi" ise sari (mavi bolumde); digerleri siparisTonu */
export function satirTonu(s: Pick<SiparisSatiri, "durum" | "dosya_no">, yuklemede?: ReadonlySet<string>): SlTon {
  if (yuklemeDevamMi(s, yuklemede)) return "sari";
  return siparisTonu(s.durum);
}

type ExcelSatiri = { s: SiparisSatiri; k: KalanOdeme | null; birlesik: number };
const yuvarla2 = (n: number) => Math.round(n * 100) / 100;
const birlesimAnahtari = (s: SiparisSatiri) => [proformaGrubu(s.proforma_no), (s.firma || "").trim().toUpperCase(), (s.urun || "").trim().toUpperCase(),
  s.birim_fiyat ?? "", (s.para_birimi || "USD").toUpperCase(), s.durum].join("|");

/**
 * 08.12.2026 (kullanici: "Birim fiyat, urun ve musteri ismi ayni ise tek satirda birlestirilmeli; 2 ayri proforma varsa
 * 2 ayri gozukmeli"): HENUZ REZERVASYONU ALINMAMIS bolumlerde (on odeme alindi / onay bekliyor) ayni proforma + musteri +
 * urun + birim fiyat + para + durum satirlari tek satir: miktar / tutar / konteyner / on odeme toplanir. Booking'li / sevk
 * edilmis satirlar her sevkiyat ayri kalir. Durum'da "birleşik" isareti (geri aktarimda adet yazilmaz; sistemde satirlar ayri).
 */
export function excelBirlestir(satirlar: SiparisSatiri[], kalanlar?: Map<string, KalanOdeme>): ExcelSatiri[] {
  const sonuc: ExcelSatiri[] = [];
  const grup = new Map<string, ExcelSatiri>();
  for (const s of satirlar) {
    const k = kalanlar?.get(s.anahtar) ?? null;
    const birlesebilir = (s.durum === "on_odeme_alindi" || s.durum === "onay_bekliyor") && !s.booking_no && !s.dosya_no && !!s.proforma_no;
    const a = birlesebilir ? birlesimAnahtari(s) : null;
    const var_ = a ? grup.get(a) : undefined;
    if (!var_) { const x = { s: { ...s }, k: k ? { ...k } : null, birlesik: 1 }; sonuc.push(x); if (a) grup.set(a, x); continue; }
    const t = var_.s;
    const top = (x: number | null, y: number | null) => (x === null && y === null ? null : yuvarla2((x || 0) + (y || 0)));
    t.miktar_mt = top(t.miktar_mt, s.miktar_mt);
    t.tutar = top(t.tutar, s.tutar);
    t.konteyner = t.konteyner === null && s.konteyner === null ? null : (t.konteyner || 0) + (s.konteyner || 0);
    t.bekleyen_konteyner = t.bekleyen_konteyner === null && s.bekleyen_konteyner === null ? null : (t.bekleyen_konteyner || 0) + (s.bekleyen_konteyner || 0);
    if (var_.k) {
      const top2 = (a: number | null | undefined, b: number | null | undefined) => (a !== null && a !== undefined && b !== null && b !== undefined ? yuvarla2(a + b) : null);
      const pay = top2(var_.k.onOdemePayi, k?.onOdemePayi);
      const alinan = top2(var_.k.alinan, k?.alinan);
      var_.k = { ...var_.k, onOdemePayi: pay, alinan, tahsilat: yuvarla2(var_.k.tahsilat + (k?.tahsilat || 0)),
        kalan: alinan !== null && t.tutar !== null ? yuvarla2(Math.max(0, t.tutar - alinan)) : null,
        durum: alinan === null ? "bilinmiyor" : var_.k.durum, not: alinan === null ? (var_.k.not || k?.not || KALAN_GIRILMEMIS) : var_.k.not };
    }
    var_.birlesik++;
  }
  return sonuc;
}

export function siparisSayfasi(liste: SiparisSatiri[], ad = "Sipariş Listesi", kalanlar?: Map<string, KalanOdeme>, yuklemede?: ReadonlySet<string>): XlsxSayfa {
  const baslik = kalanlar ? [...SIPARIS_BASLIK, KALAN_BASLIK] : SIPARIS_BASLIK;
  const son = kalanlar ? "O" : "N";
  const satirlar: (XlsxHucre | null)[][] = [baslik.map((b) => ({ v: b, s: XS.slBaslik }))];
  const yukseklik: Record<number, number> = { 0: BASLIK };
  const birlestir: string[] = [];
  // 23.11.2026 "ilk kaldigi yer": sevk edilmemis ilk siparis satiri (yoksa ilk ara bolum basligi) acilista gorunur
  let kaldigiYer = 0;
  // 08.12.2026 kismi rezervasyon iki satir: Durum sutununda isaret (geri aktarimda turetilmis satir atlanir, ana satirin adedi korunur)
  const anahtarlar = new Set(liste.map((x) => x.anahtar));
  for (const b of siparisBolumleri(liste)) {
    if (!b.adet) continue;
    if (satirlar.length > 1) { satirlar.push([]); yukseklik[satirlar.length - 1] = ARA; }
    satirlar.push([{ v: `${BOLUM_BASLIGI[b.bolum]}  ·  ${b.adet} SİPARİŞ · ${b.konteyner} KONTEYNER`, s: XS.slBolum },
      ...baslik.slice(1).map(() => ({ v: "", s: XS.slBolum }))]);
    yukseklik[satirlar.length - 1] = BANT;
    birlestir.push(`A${satirlar.length}:${son}${satirlar.length}`);
    if (!kaldigiYer && b.bolum !== "rezervasyon") kaldigiYer = satirlar.length;
    for (const { s, k, birlesik } of excelBirlestir(b.satirlar, kalanlar)) {
      const r = satirlar.length + 1;
      const ton = satirTonu(s, yuklemede);
      const yuklemeDevam = yuklemeDevamMi(s, yuklemede);
      if (!kaldigiYer && ton !== "yesil") kaldigiYer = r;
      const m = (v: string | null | undefined) => ({ v: tekSatir(v), s: slStil(ton, "metin") });
      const o = (v: string | null | undefined) => ({ v: tekSatir(v), s: slStil(ton, "orta") });
      const pb = s.para_birimi || "USD";
      const para = (v: number | null) => ({ v, s: slPara(ton, pb) });
      // Tutar = Fiyat x Miktar (sistemdeki tutar kurusuna kadar tutuyorsa formul; degilse sistemdeki tutar aynen, Excel degeri degistirmez)
      const formulTutar = s.birim_fiyat !== null && s.miktar_mt !== null && s.tutar !== null && Math.abs(s.birim_fiyat * s.miktar_mt - s.tutar) < 0.01;
      const tutarHucre: XlsxHucre = formulTutar ? { v: s.tutar, s: slPara(ton, pb), f: `D${r}*E${r}` } : para(s.tutar);
      // Alinan Odeme (avans payi + tahsilat defterinden gelen; sayi) + Kalan = Tutar - Alinan (formul); bakiye alindi -> "Alındı"
      const onOdeme: number | null = kalanlar
        ? (k?.durum === "tamami" && !k.tahsilat ? 0 : k?.alinan ?? null)
        : (s.on_odeme ? s.on_odeme_tutar : null);
      const kalanHucre: XlsxHucre[] = !kalanlar ? [] : !k ? [m("")] : k.durum === "odendi" ? [o("Alındı")] : [{
        v: onOdeme !== null && s.tutar !== null ? yuvarla2(s.tutar - onOdeme) : (k.not || KALAN_GIRILMEMIS),
        s: slPara(ton, pb),
        f: `IF(AND(ISNUMBER(F${r}),ISNUMBER(L${r})),F${r}-L${r},"${(k.not || KALAN_GIRILMEMIS).replace(/"/g, "'")}")`,
      }];
      const isaret = ((): string => { const t = bolumTuru(s.anahtar, anahtarlar); return t === "ana" ? ` · ${KISMI_ISARET}` : t ? ` · ${BOLUNMUS_ISARET}` : ""; })();
      satirlar.push([
        m(s.proforma_no), m(s.firma), m(s.urun),
        para(s.birim_fiyat), { v: s.miktar_mt, s: slStil(ton, "para") }, tutarHucre,
        { v: s.konteyner, s: slStil(ton, "tamSayi") },
        m(s.liman), m(s.marka), m(s.paketleme),
        m(((s.durum === "onay_bekliyor" ? "" : DURUM_ADI[s.durum]) + (s.benzer && s.kaynak === "sistem" ? ` (olası tekrar: ${s.benzer})` : "")
          + isaret + (birlesik > 1 ? ` · ${BIRLESIK_ISARET} (${birlesik} satır)` : "") + (s.fiyat_kalemi ? ` · ${FIYAT_KALEMI_ISARETI}` : "")
          + (yuklemeDevam ? ` · ${YUKLEME_DEVAM_ISARETI}` : "")).trim()),
        { v: onOdeme, s: slPara(ton, (!kalanlar && s.on_odeme_para) || pb) }, o(s.booking_no || s.bl_no),
        { v: tarih(s.etd), s: slStil(ton, "tarih") },
        ...kalanHucre,
      ]);
    }
  }
  const genislik = [20, 34, 36, 14, 10, 16, 10, 16, 18, 20, 32, 16, 20, 12];
  // 23.11.2026: baslik satiri sabit + filtre dugmeleri + basili her sayfada baslik; acilis kaldigi yerden
  return {
    ad, sutunGenislik: kalanlar ? [...genislik, 26] : genislik, satirlar, birlestir,
    dondur: "A2", filtre: `A1:${son}${Math.max(2, satirlar.length)}`, yazdirBaslik: "1:1",
    baslangic: kaldigiYer > 1 ? `A${kaldigiYer}` : undefined,
    varsayilanYukseklik: SATIR, satirYukseklik: yukseklik, genislikSigdir: true,
    // 08.12.2026 kullanici: siparis listesi %69 acilmali
    yakinlastirma: 69,
  };
}

/** Operasyonun yukleme plani Excel'iyle BIREBIR ayni 16 baslik ve alt baslik satiri */
export const PLAN_BASLIK = ["MÜŞTERİ", "CİNSİ", "KON.AD.", "VARIŞ LİMANI", "ÇUVAL\nMARKASI", "AMBALAJ", "ACENTE", "LİMAN", "EKİPMAN", "BOOKING NO",
  "BOŞ EKİPMAN\nALIM TARİHİ", "ARDİYESİZ GİRİŞ", "TALİMAT CUT OFF", "BEYAN CUT OFF", "ETD", "GEMİ ADI"];
const ALT_BASLIK: Record<number, string> = { 8: "BOŞ EKİPMAN", 14: "GEMİ KALKIŞ", 15: "SEFERİ" };

/**
 * Yukleme plani sayfasi: operasyonun dosyasindaki duzen - hafta basligi, 16 baslik, alt baslik (KON.AD. altinda haftanin
 * toplami), her booking IKI satir (2. satir: ikinci urun kalemi + cut-off saatleri + sefer). ETD'si gecen satir yesil,
 * rezervasyon bekleyen satir sari. Hafta ici sira: ardiyesiz giris (planSirala).
 */
/** 08.12.2026: tamamlanan (tamamlananSevkiyatlar) verilirse faturasi yuklenmis sevkiyat da yesil (ETD'si gelmemis olsa da). */
export function planSayfasi(liste: PlanSatiri[], ad = "Yükleme Planı", bugun?: string, tamamlanan?: ReadonlySet<string>): XlsxSayfa {
  const satirlar: (XlsxHucre | null)[][] = [];
  const yukseklik: Record<number, number> = {};
  const birlestir: string[] = [];
  // 23.11.2026 "ilk kaldigi yer": bu haftanin (yoksa sonraki ilk haftanin) blok basligi acilista ustte; blok basliklari gorunur
  const buHafta = bugun ? haftaNo(bugun) : null;
  const buKod = buHafta ? buHafta.yil * 100 + buHafta.hafta : null;
  let kaldigiYer = 0;
  for (const b of planBloklari(liste)) {
    if (satirlar.length) { satirlar.push([], []); yukseklik[satirlar.length - 2] = ARA; yukseklik[satirlar.length - 1] = ARA; }
    satirlar.push([{ v: `${b.etiket}  ·  ${b.satirlar.length} BOOKING · ${b.konteyner} KONTEYNER`, s: XS.slHafta }, ...PLAN_BASLIK.slice(1).map(() => ({ v: "", s: XS.slHafta }))]);
    yukseklik[satirlar.length - 1] = BANT;
    birlestir.push(`A${satirlar.length}:P${satirlar.length}`);
    if (!kaldigiYer && buKod !== null && b.anahtar !== "bekleyen" && b.yil && b.hafta && b.yil * 100 + b.hafta >= buKod) kaldigiYer = satirlar.length;
    satirlar.push(PLAN_BASLIK.map((x) => ({ v: x, s: XS.slBaslik })));
    yukseklik[satirlar.length - 1] = BASLIK;
    satirlar.push(PLAN_BASLIK.map((_, i) => (i === 2 ? { v: b.konteyner, s: XS.slToplam } : { v: ALT_BASLIK[i] ?? "", s: XS.slAltBaslik })));
    for (const p of b.satirlar) {
      const ton: SlTon = p.kaynak === "siparis" ? "sari" : planTamamlandiMi(p, tamamlanan, bugun) ? "yesil" : "beyaz";
      const m = (v: string | null | undefined) => ({ v: tekSatir(v), s: slStil(ton, "metin") });
      const o = (v: string | null | undefined) => ({ v: tekSatir(v), s: slStil(ton, "orta") });
      const n = (v: number | null | undefined) => ({ v: v ?? null, s: slStil(ton, "tamSayi") });
      const d = (v: string | null) => ({ v: tarih(v), s: slStil(ton, "tarih") });
      const k = planKalemleri(p);
      satirlar.push([
        m(p.musteri), m(k[0].cinsi), n(k[0].konteyner), m(p.varis_limani), m(k[0].cuval_markasi), m(k[0].ambalaj), m(p.acente), m(p.liman),
        m(p.ekipman ?? p.ekipman_alim_yeri), o(p.kaynak === "siparis" ? "REZERVASYON ALINMADI" : p.booking_no), d(p.bos_ekipman_tarihi), d(p.ardiyesiz_giris), d(p.talimat_cutoff), d(p.beyan_cutoff),
        d(p.etd), m(p.gemi),
      ]);
      const ek = Math.max(1, k.length - 1);
      for (let j = 0; j < ek; j++) {
        const kk = k[j + 1];
        satirlar.push([
          m(""), m(kk?.cinsi), kk ? n(kk.konteyner) : m(""), m(""), m(kk?.cuval_markasi), m(kk?.ambalaj), m(""), m(""), m(""), m(""), m(""), m(""),
          o(j === 0 ? saat(p.talimat_cutoff) : ""), o(j === 0 ? saat(p.beyan_cutoff) : ""), m(""), m(j === 0 ? p.sefer : ""),
        ]);
      }
    }
  }
  if (!satirlar.length) satirlar.push([{ v: "Planlı yükleme yok.", s: XS.not }]);
  return {
    ad, sutunGenislik: [32, 28, 9, 20, 18, 12, 20, 13, 18, 23, 13, 13, 13, 13, 12, 26], satirlar, birlestir,
    baslangic: kaldigiYer > 1 ? `A${kaldigiYer}` : undefined,
    varsayilanYukseklik: SATIR, satirYukseklik: yukseklik, genislikSigdir: true,
    // 08.12.2026 kullanici: yukleme plani sekmesi %74 acilmali
    yakinlastirma: 74,
  };
}

/**
 * 12.12.2026 (kullanici: "Siparis raporu mailinde Siparis listesindeki rapor gelmiyor"): Siparis Listesi "Excel indir" ve
 * siparis-rapor mailinin eki TEK hesaptan: fiyat kalemlerine bolme (yalniz Excel), Kalan Odeme sutunu, yuklemedeki
 * dosyalar (sari), tamamlanan sevkiyatlar. Ikisi de ayni sayfalari ve ayni dosya adini uretir.
 */
export type SiparisExcelEkleri = { fiyatKalemleri: FiyatKalemi[]; yuklemede: ReadonlySet<string>; bakiye: BakiyeBilgisi | undefined };
export function siparisExcelSayfalari(siparisler: SiparisSatiri[], plan: PlanSatiri[], bugun: string, ek: SiparisExcelEkleri): XlsxSayfa[] {
  const sx = fiyatKalemlerineBol(siparisler, ek.fiyatKalemleri);
  return [siparisSayfasi(sx, "Sipariş Listesi", kalanOdemeleri(sx, ek.bakiye), ek.yuklemede), planSayfasi(plan, "Yükleme Planı", bugun, tamamlananSevkiyatlar(siparisler))];
}
export const siparisExcelDosyaAdi = (bugun: string) => `Siparis_Listesi_ve_Yukleme_Plani_${bugun.split("-").reverse().join(".")}.xlsx`;
