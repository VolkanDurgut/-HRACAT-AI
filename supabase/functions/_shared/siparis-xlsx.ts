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
import { XS, slStil, type SlTon, type XlsxHucre, type XlsxSayfa } from "./xlsx-yaz.ts";
import { BOLUM_BASLIGI, BOLUNMUS_ISARET, blNoGosterimi, yuklemeDevamMi, DURUM_ADI, KISMI_ISARET, bolumTuru, haftaNo, planBloklari, planKalemleri, saat, siparisBolumleri, type PlanSatiri, type SiparisDurum, type SiparisSatiri } from "./siparis-liste.ts";
import type { KalanOdeme } from "./siparis-odeme.ts";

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

const SIPARIS_BASLIK = ["Proforma", "Firma Adı", "Ürün", "Fiyat", "Miktar", "Tutar", "Konteyner", "Liman", "BL NO", "Marka", "Paketleme",
  "Durum", "Ön Ödeme", "Dosya No", "Booking", "ETD"];

/**
 * Siparis listesi sayfasi: export'un Excel'indeki gibi BOLUMLU (rezervasyonu alinan / sevk edilen ust bolum, sonra
 * "ON ODEMESI ALINMIS…" ve "ON ODEMESI VEYA ONAYI ALINMAMIS" basliklari; her bolumde en guncel en altta).
 * Bu dosya "Excel'den iceri aktar" ile geri okunabilir (bolum basliklari ve yesil renk durumu tasir).
 * 21.11.2026: kalanlar verilirse sona "Ön Ödeme Payı" ve "Kalan Ödeme" sutunlari eklenir (lib/siparis/odeme.ts;
 * sayfayla ayni hesap). Verilmezse (siparis-rapor maili) bu iki sutun yok.
 */
/** 08.12.2026 Ana Panel'de yuklemesi suren (sari) sevkiyatin Durum hucresine eklenen isaret */
export const YUKLEME_DEVAM_ISARETI = "yükleme devam ediyor";
/** Rezervasyonlu satir, dosyasi Ana Panel'de "Yukleme basladi" ise sari (mavi bolumde); digerleri siparisTonu */
export function satirTonu(s: Pick<SiparisSatiri, "durum" | "dosya_no">, yuklemede?: ReadonlySet<string>): SlTon {
  if (yuklemeDevamMi(s, yuklemede)) return "sari";
  return siparisTonu(s.durum);
}

export function siparisSayfasi(liste: SiparisSatiri[], ad = "Sipariş Listesi", kalanlar?: Map<string, KalanOdeme>, yuklemede?: ReadonlySet<string>): XlsxSayfa {
  const baslik = kalanlar ? [...SIPARIS_BASLIK, "Ön Ödeme Payı", "Kalan Ödeme"] : SIPARIS_BASLIK;
  const son = kalanlar ? "R" : "P";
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
    for (const s of b.satirlar) {
      const ton = satirTonu(s, yuklemede);
      const yuklemeDevam = yuklemeDevamMi(s, yuklemede);
      if (!kaldigiYer && ton !== "yesil") kaldigiYer = satirlar.length + 1;
      const m = (v: string | null | undefined) => ({ v: tekSatir(v), s: slStil(ton, "metin") });
      const o = (v: string | null | undefined) => ({ v: tekSatir(v), s: slStil(ton, "orta") });
      const para = (v: number | null) => ({ v, s: slStil(ton, "para") });
      const k = kalanlar?.get(s.anahtar);
      const kalanHucreleri: (XlsxHucre | null)[] = !kalanlar ? [] : !k ? [m(""), m("")] : [
        k.onOdemePayi !== null ? para(k.onOdemePayi) : m(""),
        k.durum === "odendi" ? o("Alındı") : k.kalan !== null ? para(k.kalan) : o(k.not || "?"),
      ];
      satirlar.push([
        m(s.proforma_no), m(s.firma), m(s.urun),
        para(s.birim_fiyat), para(s.miktar_mt), para(s.tutar),
        { v: s.konteyner, s: slStil(ton, "tamSayi") },
        m(s.liman), o(blNoGosterimi(s)), m(s.marka), m(s.paketleme),
        m(((s.durum === "onay_bekliyor" ? "" : DURUM_ADI[s.durum]) + (s.benzer && s.kaynak === "sistem" ? ` (olası tekrar: ${s.benzer})` : "")
          + ((): string => { const t = bolumTuru(s.anahtar, anahtarlar); return t === "ana" ? ` · ${KISMI_ISARET}` : t ? ` · ${BOLUNMUS_ISARET}` : ""; })()
          + (yuklemeDevam ? ` · ${YUKLEME_DEVAM_ISARETI}` : "")).trim()),
        m(s.on_odeme ? (s.on_odeme_tutar !== null ? `${s.on_odeme_tutar.toLocaleString("tr-TR", { maximumFractionDigits: 2 })} ${s.on_odeme_para || "USD"}` : "Alındı")
          + (s.on_odeme_tarihi ? ` ${s.on_odeme_tarihi.slice(8, 10)}.${s.on_odeme_tarihi.slice(5, 7)}` : "") : ""),
        o(s.dosya_no || (s.durum === "on_odeme_alindi" ? "Rezervasyon alınmadı" : "")), o(s.booking_no),
        { v: tarih(s.etd), s: slStil(ton, "tarih") },
        ...kalanHucreleri,
      ]);
    }
  }
  const genislik = [20, 34, 36, 10, 10, 13, 10, 16, 20, 18, 20, 22, 22, 21, 20, 12];
  // 23.11.2026: baslik satiri sabit + filtre dugmeleri + basili her sayfada baslik; acilis kaldigi yerden
  return {
    ad, sutunGenislik: kalanlar ? [...genislik, 15, 16] : genislik, satirlar, birlestir,
    dondur: "A2", filtre: `A1:${son}${Math.max(2, satirlar.length)}`, yazdirBaslik: "1:1",
    baslangic: kaldigiYer > 1 ? `A${kaldigiYer}` : undefined,
    varsayilanYukseklik: SATIR, satirYukseklik: yukseklik, genislikSigdir: true,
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
export function planSayfasi(liste: PlanSatiri[], ad = "Yükleme Planı", bugun?: string): XlsxSayfa {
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
      const ton: SlTon = p.kaynak === "siparis" ? "sari" : bugun && p.etd && p.etd.slice(0, 10) < bugun ? "yesil" : "beyaz";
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
  };
}
