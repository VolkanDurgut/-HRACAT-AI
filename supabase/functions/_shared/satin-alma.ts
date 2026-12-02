// ============================================================================
// SATIN ALMA - ortak sabitler + mail sablonlari (26.10.2026)
// ============================================================================
// SAF TypeScript (Deno/Next bagimliligi yok): hem edge function "satin-alma"
// hem uygulama (app/satin-alma, app/talep/[token]) ayni etiketleri kullanir.
// Veritabanindaki CHECK listeleriyle (migration 20261026100000) BIREBIR ayni.
// ============================================================================

export const SA_SITE = "https://ihracatasistanim.com";
export const talepAdresi = (token: string) => `${SA_SITE}/talep/${token}`;
export const yonetimAdresi = (listeId: string) => `${SA_SITE}/satin-alma?liste=${listeId}`;
/** 21.11.2026: haftalik toplu liste (Burak Bey'in karar ekrani) */
export const topluAdresi = (topluId: string) => `${SA_SITE}/satin-alma?toplu=${topluId}`;
/** Onaylanan kalemlerin girissiz "Unex cek listesi" sayfasi (execution@ isaretler). */
export const cekAdresi = (token: string) => `${SA_SITE}/cek/${token}`;

export const KATEGORILER = {
  kirtasiye: "Kırtasiye",
  temizlik: "Temizlik",
  mutfak: "Mutfak",
  elektronik: "Bilgisayar / Elektronik",
  is_guvenligi: "İş Güvenliği",
  diger: "Diğer",
} as const;
export type Kategori = keyof typeof KATEGORILER;

export const BIRIMLER = {
  adet: "Adet",
  paket: "Paket",
  koli: "Koli",
  kutu: "Kutu",
  top: "Top",
  kg: "Kg",
  gr: "Gr",
  litre: "Litre",
  metre: "Metre",
  takim: "Takım",
  kova: "Kova",
  bidon: "Bidon",
  // 21.11.2026: Excel listesinde "Limon suyu 2 şişe", "Acı biber turşusu 2 kavanoz"
  sise: "Şişe",
  kavanoz: "Kavanoz",
  diger: "Diğer",
} as const;
export type Birim = keyof typeof BIRIMLER;

export type SaKalem = {
  id: string;
  kategori: Kategori;
  urun: string;
  miktar: number | string;
  birim: Birim;
  aciliyet: "normal" | "acil";
  aciklama: string | null;
  talep_eden: string;
  karar: "bekliyor" | "onaylandi" | "reddedildi";
  red_nedeni: string | null;
  olusturma: string;
  /** Cek listesi: onaylanan kalem alindi mi */
  alindi?: boolean;
  alinma_zamani?: string | null;
  alan_ad?: string | null;
  /** 31.10.2026: nereden alinacak (ops.); onayli fiste gruplama */
  tedarikci?: string | null;
  /** 14.11.2026 "Degistirerek onayla": onaylanan miktar (null = talep edilen miktar) + onay notu */
  onay_miktar?: number | string | null;
  onay_notu?: string | null;
};

export type SaListe = {
  id: string;
  liste_no: string | null;
  /** 21.11.2026: taslak -> on_onay (Volkan Bey) -> bekliyor (Burak Bey) -> sonuclandi */
  durum: "taslak" | "on_onay" | "bekliyor" | "sonuclandi";
  departman: string;
  departman_id?: string;
  sirket: string | null;
  /** Test departmani: mailler SADECE test adresine gider, konu "[TEST] " ile baslar. */
  test?: boolean;
  /** 31.10.2026: departmanin haftalik liste gunu var (konu "Haftalık satın alma listesi"). */
  haftalik?: boolean;
  gonderen_ad: string | null;
  gonderim_zamani: string | null;
  karar_veren_email: string | null;
  karar_zamani: string | null;
  karar_notu: string | null;
  gonderim_maili: "gonderildi" | "hata" | null;
  sonuc_maili: "gonderildi" | "hata" | null;
  /** Onaylanan kalem varsa karar aninda 'aktif'; hepsi alininca 'tamamlandi'. */
  cek_durumu?: "aktif" | "tamamlandi" | null;
  cek_tamamlanma?: string | null;
  /** SADECE karar / mail verisinde gelir (departman sayfasina ASLA). */
  cek_token?: string | null;
  /** 21.11.2026: haftalik toplu listeyle onaya sunulduysa toplu liste; acil sunulduysa null */
  toplu_id?: string | null;
  onaya_sunma_zamani?: string | null;
  kalemler: SaKalem[];
};

/** 21.11.2026 haftalik toplu satin alma listesi (TSA-YYYY-NNNN): ayni anda Burak Bey'e sunulan formlar. */
export type SaToplu = {
  id: string;
  toplu_no: string;
  test?: boolean;
  olusturma: string;
  olusturan_email: string | null;
  onay_maili?: "gonderildi" | "hata" | null;
  /** 01.12.2026: tedarikci indirimi {"AVANSAS": 500} (bos = indirim yok) */
  indirimler?: Indirimler | null;
  /** 01.12.2026: sirketin tedarikci kodlu urunleri (onay mailinde tahmini tutar icin; sa_toplu_json) */
  fiyatlar?: TedarikciUrunu[] | null;
  /** 01.12.2026 sepet mutabakati: onceden onayli sepet kalemleri + tedarikci teklifi (tedarikci bazinda) */
  sepet?: Sepet | null;
  /** 01.12.2026: Burak Bey'e not (mailde ve ekranda) */
  sunum_notu?: string | null;
  listeler: SaListe[];
};

/** Toplu listenin ozeti: departman / form / kalem / acil sayilari */
export function topluOzeti(t: Pick<SaToplu, "listeler">) {
  const kalemler = t.listeler.flatMap((l) => l.kalemler || []);
  return {
    form: t.listeler.length,
    departman: new Set(t.listeler.map((l) => l.departman)).size,
    kalem: kalemler.length,
    acil: kalemler.filter((k) => k.aciliyet === "acil").length,
    tedarikci: tedarikciGruplari(kalemler).length,
  };
}

/** Ad soyad (27.10.2026): bosluklar teke iner. Veritabanindaki sa_ad_soyad_duzelt ile AYNI. */
export const adSoyadDuzelt = (s: string | null | undefined) => (s || "").replace(/\s+/g, " ").trim().slice(0, 80);
/** En az iki kelime, her biri en az 2 karakter, rakam / @ yok (sa_ad_soyad_gecerli ile AYNI). */
export const adSoyadGecerli = (s: string | null | undefined) => {
  const t = adSoyadDuzelt(s);
  return /^[^ ]{2,}( [^ ]{2,})+$/.test(t) && !/[0-9@]/.test(t);
};

// ---------------------------------------------------------------------------
// Urun eslestirme (28.10.2026): mukerrer / diger departman / son 30 gun uyarilari
// ---------------------------------------------------------------------------
const TR_KATLA: Record<string, string> = {
  Ç: "c", Ğ: "g", İ: "i", I: "i", Ö: "o", Ş: "s", Ü: "u", Â: "a", Î: "i", Û: "u",
  ç: "c", ğ: "g", ı: "i", ö: "o", ş: "s", ü: "u", â: "a", î: "i", û: "u",
};
/** Karsilastirma anahtari: Turkce harfler katlanir, kucuk harf, harf/rakam disi bosluk.
 * "ZIMBA TELİ" = "zımba teli" = "zimba teli". Veritabanindaki sa_urun_norm ile AYNI. */
export function urunNorm(s: string | null | undefined): string {
  return (s || "").replace(/[ÇĞİIÖŞÜÂÎÛçğıöşüâîû]/g, (c) => TR_KATLA[c]).toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}
/** "ayni": anahtar birebir ayni (sunucu ayni formda ikinci satiri reddeder).
 * "benzer": kisa adin tum kelimeleri uzun adda var ("Klasör" ~ "Geniş mavi klasör");
 * tek kelimelik kisa adlarda en az 4 harf (yanlis esleme olmasin: "A4", "çay" gibi). */
export function urunEslesme(a: string | null | undefined, b: string | null | undefined): "ayni" | "benzer" | null {
  const x = urunNorm(a), y = urunNorm(b);
  if (!x || !y) return null;
  if (x === y) return "ayni";
  const [kisa, uzun] = x.length <= y.length ? [x, y] : [y, x];
  const kelimeler = kisa.split(" ");
  if (kelimeler.length === 1 && kelimeler[0].length < 4) return null;
  const uzunKelimeler = new Set(uzun.split(" "));
  return kelimeler.every((w) => uzunKelimeler.has(w)) ? "benzer" : null;
}
/** Daha once siparis verilen urun (gonderilen formlardan otomatik; sa_token_urunler).
 * 31.10.2026: katalog alanlari (tedarikci, son miktar) + departmana ozel ozet (dep_*). */
export type SaUrun = {
  ad: string; kategori: Kategori; birim: Birim; kullanim: number;
  tedarikci?: string | null; son_miktar?: number | string | null;
  dep_kullanim?: number; dep_son_miktar?: number | string | null; dep_son_birim?: Birim | null; dep_son?: string | null;
};

/** Haftalik liste gunleri (ISO: 1=Pazartesi). Veritabanindaki haftalik_gun ile ayni. */
export const HAFTA_GUNLERI: Record<number, string> = { 1: "Pazartesi", 2: "Salı", 3: "Çarşamba", 4: "Perşembe", 5: "Cuma", 6: "Cumartesi", 7: "Pazar" };

/** Tedarikci adi karsilastirma / gosterim: bosluklar teke, buyuk harf (TR). Bos -> null. */
export function tedarikciDuzelt(s: string | null | undefined): string | null {
  const t = (s || "").replace(/\s+/g, " ").trim().slice(0, 80);
  return t ? t.toLocaleUpperCase("tr-TR") : null;
}

/** 14.11.2026: Ayni formda TEKRAR kurali URUN + TEDARIKCI. "Patates" hem TAKOZLAR'dan hem CEM MARKET'ten
 * alinabilir; ayni urun ayni tedarikciden (ya da ikisi de tedarikcisiz) ikinci satir olamaz.
 * Veritabanindaki sa_token_kalem_ekle kontrolu ile AYNI. */
export function kalemAnahtari(urun: string | null | undefined, tedarikci: string | null | undefined): string {
  return `${urunNorm(urun)}|${urunNorm(tedarikci)}`;
}

/** Kalemleri tedarikciye gore gruplar (girdi sirasi korunur; tedarikcisizler EN SONDA "Belirtilmemiş"). */
export function tedarikciGruplari<T extends { tedarikci?: string | null }>(kalemler: T[]): { tedarikci: string | null; kalemler: T[] }[] {
  const gruplar = new Map<string, { tedarikci: string | null; kalemler: T[] }>();
  for (const k of kalemler) {
    const t = tedarikciDuzelt(k.tedarikci);
    const anahtar = t ?? "\u0000";
    if (!gruplar.has(anahtar)) gruplar.set(anahtar, { tedarikci: t, kalemler: [] });
    gruplar.get(anahtar)!.kalemler.push(k);
  }
  const liste = Array.from(gruplar.values());
  return [...liste.filter((g) => g.tedarikci), ...liste.filter((g) => !g.tedarikci)];
}

/** 5 -> "5", 2.5 -> "2,5" */
export function miktarYaz(m: number | string): string {
  const n = Number(m);
  if (!Number.isFinite(n)) return String(m);
  return n.toLocaleString("tr-TR", { maximumFractionDigits: 2 });
}

export const miktarBirim = (k: Pick<SaKalem, "miktar" | "birim">) => `${miktarYaz(k.miktar)} ${BIRIMLER[k.birim] ?? k.birim}`;

/** 14.11.2026: onaylanan kalemde gecerli miktar (degistirerek onaylandiysa onay_miktar). */
export const onayliMiktar = (k: Pick<SaKalem, "miktar" | "onay_miktar">): number | string =>
  k.onay_miktar != null && k.onay_miktar !== "" ? k.onay_miktar : k.miktar;
/** Onaylanan miktar talep edilenden farkli mi */
export const miktarDegisti = (k: Pick<SaKalem, "miktar" | "onay_miktar">) =>
  k.onay_miktar != null && k.onay_miktar !== "" && Number(k.onay_miktar) !== Number(k.miktar);
export const onayliMiktarBirim = (k: Pick<SaKalem, "miktar" | "birim" | "onay_miktar">) => miktarBirim({ miktar: onayliMiktar(k), birim: k.birim });

/** "26.10.2026 14:05" (Turkiye saati) */
export function saTarih(iso: string | null | undefined): string {
  if (!iso) return "-";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "-";
  return d.toLocaleString("tr-TR", { timeZone: "Europe/Istanbul", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

export function listeOzeti(l: Pick<SaListe, "kalemler">) {
  const k = l.kalemler || [];
  return {
    toplam: k.length,
    acil: k.filter((x) => x.aciliyet === "acil").length,
    onay: k.filter((x) => x.karar === "onaylandi").length,
    red: k.filter((x) => x.karar === "reddedildi").length,
    alinan: k.filter((x) => x.karar === "onaylandi" && x.alindi).length,
  };
}

// ---------------------------------------------------------------------------
// 28.11.2026 BIRLESIK TOPLU LISTE. Kullanici: "Ayni siparisler birlestirilmeli ve yaninda da
// hangi departmanlarin ne kadar dahil oldugu da belirtilmeli." Yalniz GORUNUM: veritabaninda
// kalemler departman (form) bazinda ayri kalir; karar yine kalem bazinda kaydedilir.
// ---------------------------------------------------------------------------

const trBasHarf = (w: string) => w.charAt(0).toLocaleUpperCase("tr-TR") + w.slice(1).toLocaleLowerCase("tr-TR");

/** Departman kisa adi: "UNEX GIDA- LOJİSTİK" -> "Lojistik", "UNEXLİDAS- İDARİ BİNA" -> "Unex Lidaş"
 * (kullanici 28.11.2026: Idari Bina = Unex Lidas). Diger Lidas departmanlari "Unex Lidaş · <ad>". */
export function departmanKisaAd(ad: string | null | undefined): string {
  const t = (ad || "").replace(/\s+/g, " ").trim();
  if (!t) return "-";
  const m = t.match(/^UNEX\s*(GIDA|L[İI]DA[SŞ])\s*-\s*(.+)$/i);
  if (!m) return t.split(" ").map(trBasHarf).join(" ");
  const ad2 = m[2].split(" ").map(trBasHarf).join(" ");
  if (/GIDA/i.test(m[1])) return ad2;
  return ad2 === "İdari Bina" ? "Unex Lidaş" : `Unex Lidaş · ${ad2}`;
}

/** Birlesik satir: ayni tedarikci + ayni urun (urunNorm) + ayni birim. Birimi farkli olan ayri satir. */
export type BirlesikSatir<T extends { k: SaKalem; departman: string }> = {
  anahtar: string;
  /** Ilk kalem (urun adi, kategori, tedarikci, birim bundan) */
  k: SaKalem;
  toplam: number;
  acil: boolean;
  paylar: T[];
};

export function birlesikSatirlar<T extends { k: SaKalem; departman: string }>(satirlar: T[]): BirlesikSatir<T>[] {
  const m = new Map<string, BirlesikSatir<T>>();
  for (const s of satirlar) {
    const anahtar = `${kalemAnahtari(s.k.urun, s.k.tedarikci)}|${s.k.birim}`;
    let b = m.get(anahtar);
    if (!b) { b = { anahtar, k: s.k, toplam: 0, acil: false, paylar: [] }; m.set(anahtar, b); }
    b.paylar.push(s);
    b.toplam = Math.round((b.toplam + Number(s.k.miktar)) * 100) / 100;
    if (s.k.aciliyet === "acil") b.acil = true;
  }
  return Array.from(m.values());
}

const yuvarla2 = (n: number) => Math.round(n * 100) / 100;

/**
 * "Degistirerek onayla" birlesik satirda yeni toplami departmanlara dagitir (kullanici 28.11.2026,
 * "departman sayisina bolunsun"):
 *  1. Toplam departmanlara ESIT bolunur.
 *  2. Azaltmada hicbir departman istediginden FAZLA almaz; artan pay digerlerine gecer.
 *  3. Talepler tam sayiysa sonuc tam sayi; kalan birim EN COK isteyene (esitse ilk forma) verilir.
 * Artirmada fark esit eklenir (kalan birim yine en cok isteyene). 0 pay = o departmana verilmez.
 */
export function esitDagit(toplam: number, talepler: number[]): number[] {
  const n = talepler.length;
  if (!n || !Number.isFinite(toplam) || toplam < 0) return talepler.map(() => 0);
  const toplamTalep = talepler.reduce((a, b) => a + b, 0);
  const tamSayi = Number.isInteger(toplam) && talepler.every(Number.isInteger);
  if (yuvarla2(toplam) === yuvarla2(toplamTalep)) return [...talepler];
  const sira = talepler.map((t, i) => ({ t, i })).sort((a, b) => b.t - a.t || a.i - b.i).map((x) => x.i);
  let pay: number[];
  if (toplam < toplamTalep) {
    pay = talepler.map(() => 0);
    let acik = talepler.map((_, i) => i);
    let kalan = toplam;
    while (acik.length) {
      const esit = kalan / acik.length;
      const dolan = acik.filter((i) => talepler[i] <= esit);
      if (!dolan.length) { for (const i of acik) pay[i] = esit; break; }
      for (const i of dolan) { pay[i] = talepler[i]; kalan -= talepler[i]; }
      acik = acik.filter((i) => !dolan.includes(i));
    }
  } else {
    const ek = (toplam - toplamTalep) / n;
    pay = talepler.map((t) => t + ek);
  }
  if (tamSayi) {
    const taban = pay.map((p) => Math.floor(p + 1e-9));
    let kalanBirim = toplam - taban.reduce((a, b) => a + b, 0);
    const azaltma = toplam < toplamTalep;
    for (let tur = 0; kalanBirim > 0 && tur < n * 2; tur++) {
      for (const i of sira) {
        if (kalanBirim <= 0) break;
        if (azaltma && taban[i] + 1 > talepler[i]) continue;
        taban[i] += 1; kalanBirim -= 1;
      }
    }
    return taban;
  }
  const yuv = pay.map(yuvarla2);
  const fark = yuvarla2(toplam - yuv.reduce((a, b) => a + b, 0));
  if (fark) yuv[sira[0]] = yuvarla2(yuv[sira[0]] + fark);
  return yuv;
}

/** Son siparis (28.11.2026): urun en son ne zaman, ne kadar, hangi departmana onaylandi. */
export type SonSiparis = { tarih: string; miktar: number | string; birim: Birim; departman: string; liste_no: string | null };
export const sonSiparisAnahtari = (urun: string | null | undefined, test?: boolean) => `${test ? 1 : 0}|${urunNorm(urun)}`;

/** Sonuclanan listelerden (tum departmanlar) urun -> son onaylanan siparis. Test ve gercek ayri tutulur. */
export function sonSiparisHaritasi(listeler: Pick<SaListe, "test" | "karar_zamani" | "departman" | "liste_no" | "kalemler" | "durum">[]): Map<string, SonSiparis> {
  const m = new Map<string, SonSiparis>();
  for (const l of listeler) {
    if (l.durum !== "sonuclandi" || !l.karar_zamani) continue;
    for (const k of l.kalemler || []) {
      if (k.karar !== "onaylandi" || !urunNorm(k.urun)) continue;
      const a = sonSiparisAnahtari(k.urun, l.test);
      const once = m.get(a);
      if (!once || once.tarih < l.karar_zamani) {
        m.set(a, { tarih: l.karar_zamani, miktar: onayliMiktar(k), birim: k.birim, departman: l.departman, liste_no: l.liste_no });
      }
    }
  }
  return m;
}

/** "14.11.2026 · 2 koli · Muhasebe" */
export function sonSiparisYazi(s: SonSiparis): string {
  const gun = saTarih(s.tarih).split(" ")[0];
  return `${gun} · ${miktarBirim({ miktar: s.miktar, birim: s.birim })} · ${departmanKisaAd(s.departman)}`;
}

// ---------------------------------------------------------------------------
// Tedarikci urun kodu ve tahmini tutar (29.11.2026; 01.12.2026'da lib/satin-alma/tedarikci-kod.ts'ten
// buraya tasindi: uygulama ekrani VE Burak Bey'e giden onay maili AYNI hesabi kullanir).
// satin_alma_urunleri (ad_norm) -> tedarikcinin urunu (kod, ad, baglanti, satis birimi, paket ici,
// site fiyati KDV DAHIL). Siparis hesabi: birimler ayniysa miktar aynen; bizim birim "adet" ve
// tedarikci paketi "N'li" ise yukari yuvarlanmis paket sayisi; aksi halde tutar YOK + uyari.
// Fiyat sitedeki liste fiyatidir, TEKLIF DEGILDIR (ekranda ve mailde boyle yazilir).
// ---------------------------------------------------------------------------
export type TedarikciUrunu = {
  ad_norm: string;
  tedarikci: string | null;
  tedarikci_kodu: string;
  tedarikci_urun_adi: string | null;
  tedarikci_url: string | null;
  tedarikci_birim: string | null;
  tedarikci_paket_ici: number | string | null;
  tedarikci_fiyat: number | string | null;
  tedarikci_fiyat_tarihi: string | null;
};

export type SiparisHesabi = {
  miktar: number;
  birim: Birim | string;
  /** KDV dahil tahmini tutar (site fiyati); hesaplanamazsa null */
  tutar: number | null;
  /** "50 adet = 1 paket (50'li)" gibi donusum notu */
  donusum: string | null;
  uyari: string | null;
};

const sayiOku = (x: number | string | null | undefined): number | null => {
  if (x === null || x === undefined || x === "") return null;
  const n = Number(x);
  return Number.isFinite(n) ? n : null;
};
const birimAdi = (b: string) => (BIRIMLER as Record<string, string>)[b] ?? b;

export function tedarikciUrunHaritasi(satirlar: TedarikciUrunu[]): Map<string, TedarikciUrunu> {
  return new Map(satirlar.filter((s) => s.ad_norm && s.tedarikci_kodu).map((s) => [s.ad_norm, s]));
}

/** Kalemin tedarikci urunu: ad eslesmeli ve (kalemde tedarikci yazmissa) ayni tedarikci olmali. */
export function tedarikciUrunuBul(harita: Map<string, TedarikciUrunu>, urun: string, tedarikci?: string | null): TedarikciUrunu | null {
  const u = harita.get(urunNorm(urun));
  if (!u) return null;
  const k = urunNorm(tedarikciDuzelt(tedarikci ?? null));
  if (k && u.tedarikci && urunNorm(u.tedarikci) !== k) return null;
  return u;
}

export function tedarikciSiparisHesabi(miktar: number, birim: string, u: TedarikciUrunu): SiparisHesabi {
  const fiyat = sayiOku(u.tedarikci_fiyat);
  const tb = u.tedarikci_birim || birim;
  const ici = sayiOku(u.tedarikci_paket_ici);
  if (tb === birim) {
    return { miktar, birim, tutar: fiyat === null ? null : yuvarla2(miktar * fiyat), donusum: null, uyari: null };
  }
  if (birim === "adet" && ici && ici > 1) {
    const paket = Math.ceil(miktar / ici - 1e-9);
    return {
      miktar: paket, birim: tb, tutar: fiyat === null ? null : yuvarla2(paket * fiyat),
      donusum: `${miktarYaz(miktar)} adet → ${paket} ${birimAdi(tb).toLocaleLowerCase("tr-TR")} (${miktarYaz(ici)}'li)`, uyari: null,
    };
  }
  return {
    miktar, birim, tutar: null, donusum: null,
    uyari: `Birim farklı: talep ${birimAdi(birim).toLocaleLowerCase("tr-TR")}, ${u.tedarikci ?? "tedarikçi"} ${birimAdi(tb).toLocaleLowerCase("tr-TR")} satıyor`,
  };
}

/** Bir tedarikci grubunun tahmini toplami (hesaplanamayan satir sayisiyla). */
export function tahminiToplam(satirlar: { urun: string; miktar: number; birim: string; tedarikci?: string | null }[], harita: Map<string, TedarikciUrunu>): { toplam: number; hesaplanan: number; eksik: number } {
  let toplam = 0, hesaplanan = 0, eksik = 0;
  for (const s of satirlar) {
    const u = tedarikciUrunuBul(harita, s.urun, s.tedarikci);
    const h = u ? tedarikciSiparisHesabi(s.miktar, s.birim, u) : null;
    if (h && h.tutar !== null) { toplam += h.tutar; hesaplanan += 1; } else eksik += 1;
  }
  return { toplam: yuvarla2(toplam), hesaplanan, eksik };
}

export const tlYaz = (n: number) => `${n.toLocaleString("tr-TR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} TL`;

/** 01.12.2026 (kullanici: "birim fiyatlar da belirtilmeli"): "539,90 TL / koli" (tedarikcinin satis birimi). Fiyat yoksa null. */
export function birimFiyatYazi(u: TedarikciUrunu): string | null {
  const f = sayiOku(u.tedarikci_fiyat);
  if (f === null) return null;
  return `${tlYaz(f)} / ${birimAdi(u.tedarikci_birim || "adet").toLocaleLowerCase("tr-TR")}`;
}

// ---------------------------------------------------------------------------
// Toplu listede TEDARIKCI INDIRIMI (01.12.2026). Kullanici: "500 TL indirim aldigimizi da belirtmeliyiz.
// Indirim girilecek alani her seferinde indirim olacaksa girebilmeliyiz ve genel toplam ve genel
// toplamdan dusulmus hali belirtilmeli." Veritabani: satin_alma_toplu.indirimler {"AVANSAS": 500}
// (sa_indirim_duzelt ile AYNI kurallar: 0 - 1.000.000 TL, 2 basamak, 0 = yok).
// ---------------------------------------------------------------------------
export type Indirimler = Record<string, number>;
export const INDIRIM_UST_SINIR = 1_000_000;

/** Tedarikcinin indirimi (ad buyuk/kucuk harf, Turkce harf ve bosluk farki onemsiz). Yoksa 0. */
export function indirimBul(indirimler: Indirimler | null | undefined, tedarikci: string | null | undefined): number {
  const a = urunNorm(tedarikci);
  if (!indirimler || !a) return 0;
  for (const [k, v] of Object.entries(indirimler)) {
    if (urunNorm(k) !== a) continue;
    const n = Number(v);
    return Number.isFinite(n) && n > 0 ? yuvarla2(n) : 0;
  }
  return 0;
}

/** Kullanicinin yazdigi tutar: "500", "500,50", "1.250", "1.250,75", "1250.5". Bos = 0; gecersiz = null. */
export function indirimMetniOku(metin: string | null | undefined): number | null {
  const s = (metin ?? "").replace(/\s|TL|₺/gi, "");
  if (!s) return 0;
  let duz: string;
  if (/^\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(s)) duz = s.replace(/\./g, "").replace(",", ".");
  else if (/^\d+(,\d{1,2})?$/.test(s)) duz = s.replace(",", ".");
  else if (/^\d+(\.\d{1,2})?$/.test(s)) duz = s;
  else return null;
  const n = yuvarla2(Number(duz));
  return Number.isFinite(n) && n >= 0 && n <= INDIRIM_UST_SINIR ? n : null;
}

/** Istemcideki metin kutularindan (tedarikci -> metin) gecerli indirim nesnesi; gecersiz varsa hatali adlar. */
export function indirimleriTopla(metinler: Record<string, string>): { indirimler: Indirimler; hatali: string[] } {
  const indirimler: Indirimler = {};
  const hatali: string[] = [];
  for (const [ad, m] of Object.entries(metinler)) {
    const n = indirimMetniOku(m);
    if (n === null) hatali.push(ad);
    else if (n > 0) indirimler[ad] = n;
  }
  return { indirimler, hatali };
}

/** brut = liste kalemleri + (varsa) sepetteki onceden onayli kalemler (ek); net = brut - indirim. */
export type TutarOzeti = { brut: number; hesaplanan: number; eksik: number; indirim: number; net: number; ek: number };
type HamToplam = { toplam: number; hesaplanan: number; eksik: number };

/** Genel toplam (site fiyati, KDV dahil) - indirim = net. Indirim genel toplami asarsa net 0.
 * 01.12.2026: ek = sepette olan, onceden onaylanmis kalemlerin toplami (genel toplama dahil). */
export function tutarOzeti(t: HamToplam, indirim: number, ek?: HamToplam | null): TutarOzeti {
  const e = ek || { toplam: 0, hesaplanan: 0, eksik: 0 };
  const brut = yuvarla2(t.toplam + e.toplam);
  const i = yuvarla2(Math.max(0, indirim || 0));
  return { brut, hesaplanan: t.hesaplanan + e.hesaplanan, eksik: t.eksik + e.eksik, indirim: i, net: yuvarla2(Math.max(0, brut - i)), ek: yuvarla2(e.toplam) };
}

/** Birden cok tedarikci grubunun toplami (tum liste). */
export function tutarlariTopla(ozetler: TutarOzeti[]): TutarOzeti {
  return ozetler.reduce((a, o) => ({
    brut: yuvarla2(a.brut + o.brut), hesaplanan: a.hesaplanan + o.hesaplanan, eksik: a.eksik + o.eksik,
    indirim: yuvarla2(a.indirim + o.indirim), net: yuvarla2(a.net + o.net), ek: yuvarla2(a.ek + o.ek),
  }), { brut: 0, hesaplanan: 0, eksik: 0, indirim: 0, net: 0, ek: 0 });
}

// ---------------------------------------------------------------------------
// SEPET MUTABAKATI (01.12.2026). Kullanici: "Biz bunun onayini onceden zaten almistik. Burak Bey onay
// ekraninda onlarin zaten onceden onaylandigini gorebilmeli." Tedarikci sepeti toplu listede olmayan,
// DAHA ONCE onaylanmis ve henuz alinmamis kalemleri de icerebilir (Kantar SA-2026-0007 "A5 KANTAR
// ETIKETI" = Avansas 63020). Bunlar BILGI satiridir (Burak Bey karar vermez) ve sepet toplamina girer;
// tedarikcinin teklif tutari girilirse indirimli toplamla karsilastirilir.
// Veritabani: satin_alma_toplu.sepet (sa_sepet_duzelt dogrular ve urun / fis bilgisinin kopyasini yazar).
// ---------------------------------------------------------------------------
export type SepetEki = {
  kalem_id: string;
  tedarikci_kodu: string;
  /** Tedarikcinin satis biriminde miktar (ornek 1 paket) */
  miktar: number | string;
  /** Sunulma anindaki kopya: onaylanan kalem */
  urun?: string | null;
  kalem_miktar?: number | string | null;
  kalem_birim?: string | null;
  liste_no?: string | null;
  departman?: string | null;
};
export type SepetTedarikci = { teklif?: number | string | null; ekler?: SepetEki[] | null };
export type Sepet = Record<string, SepetTedarikci>;

/** Tedarikcinin sepet bilgisi (ad buyuk/kucuk harf, Turkce harf farki onemsiz). Yoksa null. */
export function sepetBul(sepet: Sepet | null | undefined, tedarikci: string | null | undefined): SepetTedarikci | null {
  const a = urunNorm(tedarikci);
  if (!sepet || !a) return null;
  for (const [k, v] of Object.entries(sepet)) if (urunNorm(k) === a && v && typeof v === "object") return v;
  return null;
}

/** Tedarikcinin katalogunda koda gore urun (ayni kod birden cok ad_norm'da olabilir; ilki yeter). */
export function koddanUrun(urunler: Iterable<TedarikciUrunu>, tedarikci: string | null | undefined, kod: string | null | undefined): TedarikciUrunu | null {
  const k = (kod || "").trim();
  if (!k) return null;
  const t = urunNorm(tedarikci);
  for (const u of Array.from(urunler)) if (u.tedarikci_kodu === k && (!t || !u.tedarikci || urunNorm(u.tedarikci) === t)) return u;
  return null;
}

/** Tedarikcinin katalogu (kod tekil, ada gore sirali): ekranda "sepetteki urun" secimi icin. */
export function tedarikciKatalogu(urunler: Iterable<TedarikciUrunu>, tedarikci: string | null | undefined): TedarikciUrunu[] {
  const t = urunNorm(tedarikci);
  const m = new Map<string, TedarikciUrunu>();
  for (const u of Array.from(urunler)) if (u.tedarikci_kodu && urunNorm(u.tedarikci) === t && !m.has(u.tedarikci_kodu)) m.set(u.tedarikci_kodu, u);
  return Array.from(m.values()).sort((a, b) => (a.tedarikci_urun_adi || a.ad_norm).localeCompare(b.tedarikci_urun_adi || b.ad_norm, "tr"));
}

export type SepetEkSatiri = { ek: SepetEki; u: TedarikciUrunu | null; miktar: number; birim: string; birimFiyat: number | null; tutar: number | null };

/** Sepet eklerinin tutari: miktar (tedarikci biriminde) x site fiyati. Urun / fiyat yoksa tutar null. */
export function sepetEkSatirlari(ekler: SepetEki[] | null | undefined, urunler: Iterable<TedarikciUrunu>, tedarikci: string | null | undefined): SepetEkSatiri[] {
  const liste = Array.from(urunler);
  return (ekler || []).map((ek) => {
    const u = koddanUrun(liste, tedarikci, ek.tedarikci_kodu);
    const miktar = sayiOku(ek.miktar) ?? 0;
    const fiyat = u ? sayiOku(u.tedarikci_fiyat) : null;
    return { ek, u, miktar, birim: u?.tedarikci_birim || "adet", birimFiyat: fiyat, tutar: fiyat === null ? null : yuvarla2(miktar * fiyat) };
  });
}

export function sepetEkToplami(satirlar: SepetEkSatiri[]): HamToplam {
  let toplam = 0, hesaplanan = 0, eksik = 0;
  for (const s of satirlar) { if (s.tutar !== null) { toplam += s.tutar; hesaplanan += 1; } else eksik += 1; }
  return { toplam: yuvarla2(toplam), hesaplanan, eksik };
}

/** "SA-2026-0007 · Kantar · onaylanan: 2 top" */
export function sepetEkKaynagi(ek: SepetEki): string {
  const parcalar = [ek.liste_no || "Önceki fiş", ek.departman ? departmanKisaAd(ek.departman) : null];
  if (ek.kalem_miktar !== null && ek.kalem_miktar !== undefined && ek.kalem_birim) parcalar.push(`onaylanan: ${miktarYaz(ek.kalem_miktar)} ${birimAdi(ek.kalem_birim).toLocaleLowerCase("tr-TR")}`);
  return parcalar.filter(Boolean).join(" · ");
}

export type TeklifKarsilastirma = { teklif: number; fark: number; tutuyor: boolean };

/** Tedarikcinin teklifi (indirimli sepet tutari) ile hesaplanan indirimli toplam. fark = hesap - teklif. */
export function teklifKarsilastir(net: number, teklif: number | string | null | undefined): TeklifKarsilastirma | null {
  const t = sayiOku(teklif ?? null);
  if (t === null || t <= 0) return null;
  const fark = yuvarla2(net - t);
  return { teklif: yuvarla2(t), fark, tutuyor: Math.abs(fark) < 0.005 };
}

/** "Teklifle tutuyor" / "Teklif 4.133,70 TL · fark +12,00 TL (hesap fazla)" */
export function teklifYazi(k: TeklifKarsilastirma): string {
  if (k.tutuyor) return `Teklifle tutuyor (${tlYaz(k.teklif)})`;
  return `Teklif ${tlYaz(k.teklif)} · fark ${k.fark > 0 ? "+" : "−"}${tlYaz(Math.abs(k.fark))} (${k.fark > 0 ? "hesap teklifin üstünde" : "hesap teklifin altında"})`;
}

// ---------------------------------------------------------------------------
// Mail (27.10.2026 kurumsal belge tasarimi)
// ---------------------------------------------------------------------------
// Kullanici: "bu tasarimi begenmedim; liste buyuk olursa her turlu sigiyor degil mi?"
// - Belge dili: /cek A4 fisi ile ayni (ince cizgili bilgi tablosu, duz kalem tablosu,
//   hap / renkli rozet yok, 4px koseli dugme).
// - BOYUT: Gmail 102 KB'i gecen maili kirpar ("[Mesaj kirpildi]"). Eski sablonda 100
//   kalemlik sonuc maili 102,3 KB idi. Hucre bicimleri <style> siniflarinda (her hucrede
//   tekrar etmez) + tablo nitelikleri (cellpadding/border) yedek; 100 kalem ~27 KB.
//   Uzun urun adlari kirilarak sarar (tablo 680 px'i asmaz).
const kacis = (s: unknown) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const LACIVERT = "#1B2352";
const SEFTALI = "#F4A07C";

const STIL = `body{margin:0;background:#EEF0F3;font-family:Arial,Helvetica,sans-serif;color:#161B2E}
table{border-collapse:collapse}
.k{background:#fff;border:1px solid #D5D9E0;border-radius:4px}
.b td{padding:7px 10px;border:1px solid #D5D9E0;font-size:13px;vertical-align:top}
.b td.e{background:#F5F6F8;color:#5B6275;font-size:11px;font-weight:bold;text-transform:uppercase;letter-spacing:.4px;width:22%}
.t th{background:#F5F6F8;color:#1B2352;font-size:10px;font-weight:bold;text-transform:uppercase;letter-spacing:.5px;text-align:left;padding:7px 8px;border-bottom:1px solid #D5D9E0;white-space:nowrap}
.t td{padding:7px 8px;border-bottom:1px solid #E6E8EC;font-size:12px;vertical-align:top;word-break:break-word}
.t .r{text-align:right;white-space:nowrap}
.t .s{color:#5B6275}
.t .n{white-space:nowrap;word-break:normal}
.a{display:block;color:#5B6275;font-size:11px;margin-top:2px}
.acil{color:#B42318;font-weight:bold;font-size:10px;letter-spacing:.4px}
.red{color:#B42318}
.h{margin:22px 0 8px;font-size:11px;font-weight:bold;letter-spacing:1px;text-transform:uppercase;color:#1B2352}
@media (max-width:600px){.g{padding:16px 12px 20px!important}.t th,.t td{padding:6px 4px!important}.t th{white-space:normal!important;letter-spacing:0!important}.b td{padding:6px!important}.b td.e{width:auto!important}.d{padding:8px 0!important}.ust{padding:12px!important}}`;

function cerceve(belge: string, no: string, govde: string, test = false): string {
  const testSeridi = test
    ? `<tr><td style="background:#FFF8E6;color:#7A5200;font-size:12px;font-weight:bold;padding:9px 24px;border-bottom:1px solid #EBCB80;">TEST · Bu e-posta test departmanından gönderildi. Gerçek alıcılara (execution@ / bbt@) gönderilmedi.</td></tr>`
    : "";
  return `<!doctype html><html lang="tr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><style>${STIL}</style></head>
<body style="margin:0;background:#EEF0F3;font-family:Arial,Helvetica,sans-serif;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#EEF0F3;"><tr><td class="d" align="center" style="padding:24px 8px;">
<table role="presentation" class="k" width="720" cellpadding="0" cellspacing="0" style="max-width:720px;width:100%;background:#ffffff;border:1px solid #D5D9E0;">
<tr><td class="ust" style="background:${LACIVERT};padding:14px 24px;border-bottom:3px solid ${SEFTALI};">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
<td style="vertical-align:middle;width:56px;"><img src="${SA_SITE}/images/logo.png" width="52" height="52" alt="Unex Gıda" style="display:block;border:0;"></td>
<td style="vertical-align:middle;padding-left:12px;color:#ffffff;font-size:13px;font-weight:bold;letter-spacing:1px;">UNEX GIDA<br><span style="color:#AEB4CC;font-size:11px;font-weight:normal;letter-spacing:.5px;">Satın Alma</span></td>
<td align="right" style="vertical-align:middle;color:#ffffff;"><span style="font-size:15px;font-weight:bold;letter-spacing:1.5px;">${kacis(belge)}</span><br><span style="color:${SEFTALI};font-size:12px;font-family:Consolas,Menlo,monospace;font-weight:bold;">${kacis(no)}</span></td>
</tr></table></td></tr>
${testSeridi}
<tr><td class="g" style="padding:22px 24px 26px;">${govde}</td></tr>
</table>
<p style="margin:12px 0 0;color:#8B91A8;font-size:11px;">Unex Gıda San. ve Tic. Ltd. Şti. · Süleymanpaşa / Tekirdağ · Bu e-posta UNEX-AI › Satın Alma tarafından otomatik gönderildi.</p>
</td></tr></table></body></html>`;
}

/** Iki sutunlu ince cizgili bilgi tablosu: [etiket, deger] ciftleri, satir basina 2 cift. */
function bilgiTablosu(alanlar: [string, string][]): string {
  const satirlar: string[] = [];
  for (let i = 0; i < alanlar.length; i += 2) {
    const [a, b] = [alanlar[i], alanlar[i + 1]];
    satirlar.push(`<tr><td class="e">${kacis(a[0])}</td><td>${kacis(a[1])}</td>${b ? `<td class="e">${kacis(b[0])}</td><td>${kacis(b[1])}</td>` : `<td class="e"></td><td></td>`}</tr>`);
  }
  return `<table role="presentation" class="b" width="100%" cellpadding="7" border="1" style="border-collapse:collapse;border-color:#D5D9E0;">${satirlar.join("")}</table>`;
}

const urunHucresi = (k: SaKalem, tedarikciGoster = true, onayNotu = false) => `<td>${kacis(k.urun)}${k.aciklama ? `<span class="a">${kacis(k.aciklama)}</span>` : ""}${tedarikciGoster && k.tedarikci ? `<span class="a">Tedarikçi: ${kacis(k.tedarikci)}</span>` : ""}${onayNotu && k.onay_notu ? `<span class="a" style="color:#17704A;font-weight:bold;">Onay notu: ${kacis(k.onay_notu)}</span>` : ""}</td>`;
/** Onaylanan miktar; degistirerek onaylandiysa altinda talep edilen miktar */
const onayMiktarHucresi = (k: SaKalem) => `<td class="r"><b>${kacis(onayliMiktarBirim(k))}</b>${miktarDegisti(k) ? `<span class="a" style="color:#B54708;">Talep: ${kacis(miktarBirim(k))}</span>` : ""}</td>`;
const oncelik = (k: SaKalem) => (k.aciliyet === "acil" ? `<span class="acil">ACİL</span>` : `<span class="s">Normal</span>`);

/** Kalem tablosu. tur: talep (karar oncesi) | onay (onaylananlar) | red (reddedilenler). */
function kalemTablosu(kalemler: SaKalem[], tur: "talep" | "onay" | "red", tedarikciGoster = true): string {
  const bas = tur === "red"
    ? `<th>#</th><th>Ürün / hizmet</th><th class="r">Miktar</th><th>Talep eden</th><th>Red nedeni</th>`
    : `<th>#</th><th>Ürün / hizmet</th><th>Kategori</th><th class="r">Miktar</th><th>Öncelik</th><th>Talep eden</th>`;
  const satirlar = kalemler.map((k, i) => tur === "red"
    ? `<tr><td class="s n">${i + 1}</td>${urunHucresi(k, tedarikciGoster)}<td class="r">${kacis(miktarBirim(k))}</td><td>${kacis(k.talep_eden)}</td><td class="red">${kacis(k.red_nedeni || "Belirtilmedi")}</td></tr>`
    : `<tr><td class="s n">${i + 1}</td>${urunHucresi(k, tedarikciGoster, tur === "onay")}<td class="s">${kacis(KATEGORILER[k.kategori] ?? k.kategori)}</td>${tur === "onay" ? onayMiktarHucresi(k) : `<td class="r"><b>${kacis(miktarBirim(k))}</b></td>`}<td class="n">${oncelik(k)}</td><td>${kacis(k.talep_eden)}</td></tr>`).join("\n");
  return `<table role="presentation" class="t" width="100%" cellpadding="7" style="border-collapse:collapse;border:1px solid #D5D9E0;table-layout:auto;"><tr>${bas}</tr>\n${satirlar}</table>`;
}

const dugme = (metin: string, adres: string) => `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:22px 0 6px;"><tr><td style="background:#283474;border-radius:4px;"><a href="${kacis(adres)}" style="display:inline-block;padding:11px 22px;color:#ffffff;text-decoration:none;font-weight:bold;font-size:14px;">${kacis(metin)}</a></td></tr></table>
<p style="margin:0;color:#8B91A8;font-size:11px;word-break:break-all;">Düğme çalışmazsa: ${kacis(adres)}</p>`;

const giris = (metin: string) => `<p style="margin:0 0 16px;font-size:14px;line-height:1.55;color:#161B2E;">${metin}</p>`;
const baslik = (metin: string, renk = LACIVERT) => `<p class="h" style="margin:22px 0 8px;font-size:11px;font-weight:bold;letter-spacing:1px;text-transform:uppercase;color:${renk};">${kacis(metin)}</p>`;

const testKonu = (l: SaListe, konu: string) => (l.test ? `[TEST] ${konu}` : konu);

/** Onaylanan kalemler: tedarikci girilmisse tedarikci bazinda (alisveris sirasi), yoksa tek tablo. */
function onayliBolum(onaylar: SaKalem[]): string {
  if (!onaylar.some((k) => tedarikciDuzelt(k.tedarikci))) return `${baslik(`Onaylanan kalemler (${onaylar.length})`, "#17704A")}${kalemTablosu(onaylar, "onay")}`;
  return `${baslik(`Onaylanan kalemler (${onaylar.length}) · tedarikçiye göre`, "#17704A")}` + tedarikciGruplari(onaylar)
    .map((g) => `<p style="margin:14px 0 6px;font-size:12px;font-weight:bold;color:#161B2E;">${kacis(g.tedarikci ?? "Tedarikçi belirtilmemiş")} <span style="color:#5B6275;font-weight:normal;">· ${g.kalemler.length} kalem</span></p>${kalemTablosu(g.kalemler, "onay", false)}`)
    .join("\n");
}

/**
 * Talep formu maili. 21.11.2026 asama:
 *  - "on_onay": departman gonderdi -> YALNIZ execution@ (Volkan Bey'in on onayi; cumartesi toplu listeye girer)
 *  - "acil"   : Volkan Bey formu acil olarak Burak Bey'e sundu -> bbt@
 *  - "onay"   : eski akis (21.11.2026 oncesi gonderilen ve "Maili tekrar gonder" ile yeniden giden form)
 */
export function gonderimMaili(l: SaListe, asama: "on_onay" | "acil" | "onay" = "onay"): { konu: string; html: string } {
  const o = listeOzeti(l);
  const ozet = `${l.departman} · ${l.liste_no} (${o.toplam} kalem${o.acil ? `, ${o.acil} acil` : ""})`;
  const konu = asama === "on_onay"
    ? `Ön onay: ${ozet}`
    : asama === "acil"
      ? `Acil satın alma talebi onayınızda: ${ozet}`
      : `${l.haftalik ? "Haftalık satın alma listesi" : "Satın alma talebi"}: ${ozet}`;
  const metin = asama === "on_onay"
    ? `<b>${kacis(l.departman)}</b> departmanı satın alma talep formunu gönderdi. Form <b>ön onayınızda</b>: cumartesi oluşturacağınız toplu alışveriş listesine eklenir. Acilse uygulamadan hemen Burak Bey'in onayına sunabilirsiniz.`
    : asama === "acil"
      ? `<b>${kacis(l.departman)}</b> departmanının talep formu haftalık toplu listeyi beklemeden <b>acil</b> olarak onayınıza sunuldu. Kalemleri tek tek onaylayabilir ya da reddedebilirsiniz.`
      : `<b>${kacis(l.departman)}</b> departmanı satın alma talep formunu gönderdi. Kalemleri tek tek onaylayabilir ya da reddedebilirsiniz.`;
  const govde = `${giris(metin)}
${bilgiTablosu([["Departman", l.departman], ["Talep no", l.liste_no || "-"], ["Gönderen", l.gonderen_ad || "-"], ["Gönderim", saTarih(l.gonderim_zamani)], ["Kalem", String(o.toplam)], ["Acil kalem", o.acil ? String(o.acil) : "Yok"]])}
${baslik(`Talep kalemleri (${o.toplam})`)}${kalemTablosu(l.kalemler, "talep")}
${dugme(asama === "on_onay" ? "Ön onay ekranını aç" : "Talebi incele ve karar ver", yonetimAdresi(l.id))}`;
  return { konu: testKonu(l, konu), html: cerceve(asama === "on_onay" ? "TALEP FORMU · ÖN ONAY" : "SATIN ALMA TALEP FORMU", l.liste_no || "", govde, l.test) };
}

/** Toplu liste kalem tablosu (28.11.2026 birlesik): ayni urun TEK satir, toplam miktar +
 * departman paylari ("Muhasebe: 3 koli · Nuray Helvacı"). Aciklamalar departmanin payinda. */
function topluKalemTablosu(satirlar: { k: SaKalem; departman: string }[], harita?: Map<string, TedarikciUrunu>): string {
  const fiyatli = !!harita && harita.size > 0;
  const govde = birlesikSatirlar(satirlar).map((b, i) => {
    const tek = b.paylar.length === 1;
    const paylar = b.paylar.map(({ k, departman }) =>
      `<span style="display:block;white-space:nowrap;"><b>${kacis(departmanKisaAd(departman))}</b>${tek ? "" : `: ${kacis(miktarBirim(k))}`}<span style="color:#5B6275;"> · ${kacis(k.talep_eden)}</span></span>${!tek && k.aciklama ? `<span class="a">${kacis(k.aciklama)}</span>` : ""}`).join("");
    // 01.12.2026: tedarikci kodu + tahmini tutar (site fiyati, KDV dahil)
    const u = fiyatli ? tedarikciUrunuBul(harita!, b.k.urun, b.k.tedarikci) : null;
    const h = u ? tedarikciSiparisHesabi(b.toplam, b.k.birim, u) : null;
    const kod = u ? `<span class="a">${kacis(u.tedarikci ? `${u.tedarikci} ` : "")}${kacis(u.tedarikci_kodu)}${h?.donusum ? ` · ${kacis(h.donusum)}` : ""}</span>` : "";
    const urun = `<td>${kacis(b.k.urun)}${tek && b.k.aciklama ? `<span class="a">${kacis(b.k.aciklama)}</span>` : ""}${tek ? "" : `<span class="a">${b.paylar.length} departman birleşik</span>`}${kod}</td>`;
    const bf = u ? birimFiyatYazi(u) : null;
    const birimFiyat = !fiyatli ? "" : `<td class="r n${bf ? "" : " s"}">${bf ? kacis(bf) : "—"}</td>`;
    const tutar = !fiyatli ? "" : h && h.tutar !== null
      ? `<td class="r n"><b>${kacis(tlYaz(h.tutar))}</b></td>`
      : `<td class="r s">—${h?.uyari ? `<span class="a" style="color:#B54708;">${kacis(h.uyari)}</span>` : ""}</td>`;
    return `<tr><td class="s n">${i + 1}</td>${urun}<td class="r"><b>${kacis(miktarBirim({ miktar: b.toplam, birim: b.k.birim }))}</b></td>${birimFiyat}${tutar}<td class="s">${paylar}</td><td class="n">${b.acil ? `<span class="acil">ACİL</span>` : `<span class="s">Normal</span>`}</td></tr>`;
  }).join("\n");
  return `<table role="presentation" class="t" width="100%" cellpadding="7" style="border-collapse:collapse;border:1px solid #D5D9E0;table-layout:auto;"><tr><th>#</th><th>Ürün / hizmet</th><th class="r">Toplam</th>${fiyatli ? `<th class="r">Birim fiyat</th><th class="r">Tutar</th>` : ""}<th>Departman payı</th><th>Öncelik</th></tr>\n${govde}</table>`;
}

/** Tedarikci grubunun tutar ozeti (genel toplam / indirim / net). Fiyatli satir yoksa bos.
 * 01.12.2026: onceden onayli sepet kalemi varsa "Bu liste + Onceden onayli = Sepet toplami";
 * tedarikci teklifi girildiyse indirimli toplamla karsilastirma satiri. */
function tutarOzetiTablosu(o: TutarOzeti, etiket: string, teklif?: TeklifKarsilastirma | null): string {
  if (!o.hesaplanan) return "";
  const satir = (ad: string, deger: string, stil = "") => `<tr><td style="padding:4px 10px;color:#5B6275;${stil}">${ad}</td><td style="padding:4px 10px;text-align:right;white-space:nowrap;${stil}">${deger}</td></tr>`;
  const ekli = o.ek > 0;
  return `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:6px 0 0 auto;border-collapse:collapse;border:1px solid #D5D9E0;font-size:12px;min-width:300px;">
${ekli ? satir("Bu liste (karar bekleyen)", kacis(tlYaz(yuvarla2(o.brut - o.ek)))) : ""}
${ekli ? satir("Önceden onaylı (sepette)", kacis(`+ ${tlYaz(o.ek)}`)) : ""}
${satir(`${ekli ? "Sepet toplamı" : "Genel toplam"}${etiket}`, `<b>${kacis(tlYaz(o.brut))}</b>`, ekli ? "border-top:1px solid #D5D9E0;" : "")}
${o.indirim > 0 ? satir("İndirim", `<b style="color:#17704A;">− ${kacis(tlYaz(o.indirim))}</b>`) : ""}
${o.indirim > 0 ? satir("<b style=\"color:#161B2E;\">İndirimli toplam</b>", `<b style="font-size:13px;color:#161B2E;">${kacis(tlYaz(o.net))}</b>`, "border-top:1px solid #D5D9E0;background:#F5F6F8;") : ""}
${teklif ? satir("Tedarikçi teklifi", `<b style="color:${teklif.tutuyor ? "#17704A" : "#B42318"};">${kacis(tlYaz(teklif.teklif))} ${teklif.tutuyor ? "✓ tutuyor" : `· fark ${teklif.fark > 0 ? "+" : "−"}${kacis(tlYaz(Math.abs(teklif.fark)))}`}</b>`, "border-top:1px solid #D5D9E0;") : ""}
</table>${o.eksik ? `<p style="margin:3px 0 0;text-align:right;color:#8B91A8;font-size:11px;">${o.eksik} satırın fiyatı yok; toplama dahil değil.</p>` : ""}`;
}

/** 01.12.2026: sepette olan, ONCEDEN ONAYLANMIS kalemler (bilgi; karar gerekmez). */
function sepetEkTablosu(satirlar: SepetEkSatiri[]): string {
  if (!satirlar.length) return "";
  const govde = satirlar.map((s, i) => {
    const u = s.u;
    const urun = `<td>${kacis(s.ek.urun || u?.tedarikci_urun_adi || s.ek.tedarikci_kodu)}<span class="a">${kacis(u?.tedarikci ? `${u.tedarikci} ` : "")}${kacis(s.ek.tedarikci_kodu)}${u?.tedarikci_urun_adi ? ` · ${kacis(u.tedarikci_urun_adi)}` : ""}</span></td>`;
    const bf = u ? birimFiyatYazi(u) : null;
    return `<tr><td class="s n">${i + 1}</td>${urun}<td class="r"><b>${kacis(miktarBirim({ miktar: s.miktar, birim: s.birim as Birim }))}</b></td><td class="r n${bf ? "" : " s"}">${bf ? kacis(bf) : "—"}</td><td class="r n">${s.tutar !== null ? `<b>${kacis(tlYaz(s.tutar))}</b>` : "—"}</td><td class="s"><span style="color:#17704A;font-weight:bold;">Onaylı</span> · ${kacis(sepetEkKaynagi(s.ek))}</td></tr>`;
  }).join("\n");
  return `<p style="margin:12px 0 6px;font-size:12px;font-weight:bold;color:#17704A;">Sepette · önceden onaylı (${satirlar.length}) <span style="color:#5B6275;font-weight:normal;">· karar gerekmez, sipariş tutarına dahil</span></p>
<table role="presentation" class="t" width="100%" cellpadding="7" style="border-collapse:collapse;border:1px solid #D5D9E0;table-layout:auto;background:#F6FBF8;"><tr><th>#</th><th>Ürün</th><th class="r">Sepette</th><th class="r">Birim fiyat</th><th class="r">Tutar</th><th>Onay</th></tr>\n${govde}</table>`;
}

/** 21.11.2026: Volkan Bey haftalik toplu listeyi olusturdu -> bbt@ (TEK mail, tum departmanlar). */
export function topluOnayMaili(t: SaToplu): { konu: string; html: string } {
  const o = topluOzeti(t);
  const konu = `Haftalık toplu satın alma listesi onayınızda: ${t.toplu_no} (${o.departman} departman, ${o.kalem} kalem${o.acil ? `, ${o.acil} acil` : ""})`;
  const satirlar = t.listeler.flatMap((l) => (l.kalemler || []).map((k) => ({ k, departman: l.departman, tedarikci: k.tedarikci })));
  const gruplar = tedarikciGruplari(satirlar);
  // 01.12.2026: tahmini tutar + tedarikci indirimi (genel toplam / indirim / net)
  // + sepet mutabakati (sepetteki onceden onayli kalemler, tedarikci teklifi)
  const fiyatlar = t.fiyatlar || [];
  const harita = tedarikciUrunHaritasi(fiyatlar);
  const grupBilgi = gruplar.map((g) => {
    const sepet = g.tedarikci ? sepetBul(t.sepet, g.tedarikci) : null;
    const ekler = sepetEkSatirlari(sepet?.ekler, fiyatlar, g.tedarikci);
    const ozet = tutarOzeti(
      tahminiToplam(birlesikSatirlar(g.kalemler).map((b) => ({ urun: b.k.urun, miktar: b.toplam, birim: b.k.birim, tedarikci: b.k.tedarikci })), harita),
      indirimBul(t.indirimler, g.tedarikci), sepetEkToplami(ekler));
    return { ekler, ozet, teklif: teklifKarsilastir(ozet.net, sepet?.teklif) };
  });
  const genel = tutarlariTopla(grupBilgi.map((x) => x.ozet));
  const tumTeklifler = grupBilgi.map((x) => x.teklif).filter((x): x is TeklifKarsilastirma => !!x);
  const tutarAlani: [string, string][] = genel.hesaplanan
    ? [["Tahmini tutar", `${tlYaz(genel.brut)}${genel.indirim ? ` − ${tlYaz(genel.indirim)} indirim = ${tlYaz(genel.net)}` : ""}`],
       ["Fiyat", tumTeklifler.length ? (tumTeklifler.every((x) => x.tutuyor) ? "Tedarikçi teklifiyle tutuyor (KDV dahil)" : "Tedarikçi teklifiyle FARK var, aşağıya bakın") : "Site liste fiyatı, KDV dahil (teklif değildir)"]]
    : [];
  const ekSayisi = grupBilgi.reduce((a, x) => a + x.ekler.length, 0);
  const formlar = `<table role="presentation" class="t" width="100%" cellpadding="7" style="border-collapse:collapse;border:1px solid #D5D9E0;"><tr><th>Departman</th><th>Talep no</th><th>Gönderen</th><th>Gönderim</th><th class="r">Kalem</th></tr>
${t.listeler.map((l) => { const lo = listeOzeti(l); return `<tr><td>${kacis(departmanKisaAd(l.departman))}</td><td class="n">${kacis(l.liste_no || "-")}</td><td>${kacis(l.gonderen_ad || "-")}</td><td class="n s">${kacis(saTarih(l.gonderim_zamani))}</td><td class="r">${lo.toplam}${lo.acil ? ` <span class="acil">· ${lo.acil} ACİL</span>` : ""}</td></tr>`; }).join("\n")}</table>`;
  const not = (t.sunum_notu || "").trim();
  const govde = `${giris(`Bu haftanın satın alma talepleri <b>tek listede</b> onayınıza sunuldu. Aynı ürünler tek satırda birleştirildi; yanında hangi departmanın ne kadar istediği yazıyor. Kalemleri tek ekranda onaylayabilir, miktarını değiştirebilir ya da reddedebilirsiniz; birleşik satırda miktarı değiştirirseniz yeni toplam departmanlara eşit dağıtılır (hiçbir departman istediğinden fazla almaz).${ekSayisi ? ` Tedarikçi sepetinde ayrıca <b>önceden onayladığınız ${ekSayisi} kalem</b> var; bunlar için yeniden karar gerekmez, yalnız sipariş tutarına dahildir.` : ""}`)}
${not ? `<p style="margin:0 0 14px;padding:9px 12px;border-left:3px solid ${SEFTALI};background:#F5F6F8;font-size:13px;line-height:1.5;white-space:pre-line;"><b style="color:#5B6275;">Not:</b> ${kacis(not)}</p>` : ""}
${bilgiTablosu([["Toplu liste no", t.toplu_no], ["Sunulma", saTarih(t.olusturma)], ["Departman", String(o.departman)], ["Talep formu", String(o.form)], ["Kalem", String(o.kalem)], ["Acil kalem", o.acil ? String(o.acil) : "Yok"], ...tutarAlani])}
${baslik(`Talep formları (${o.form})`)}${formlar}
${baslik(`Kalemler (${o.kalem} kalem · ${birlesikSatirlar(satirlar).length} satır) · tedarikçiye göre`)}${gruplar.map((g, gi) => { const sat = birlesikSatirlar(g.kalemler).length; const b = grupBilgi[gi]; return `<p style="margin:14px 0 6px;font-size:12px;font-weight:bold;color:#161B2E;">${kacis(g.tedarikci ?? "Tedarikçi belirtilmemiş")} <span style="color:#5B6275;font-weight:normal;">· ${g.kalemler.length} kalem${sat < g.kalemler.length ? ` · ${sat} satır (aynı ürünler birleştirildi)` : ""}</span></p>${topluKalemTablosu(g.kalemler, harita)}${sepetEkTablosu(b.ekler)}${tutarOzetiTablosu(b.ozet, " (KDV dahil)", b.teklif)}`; }).join("\n")}
${gruplar.length > 1 && genel.hesaplanan ? tutarOzetiTablosu(genel, " · tüm liste (KDV dahil)") : ""}
${dugme("Toplu listeyi incele ve karar ver", topluAdresi(t.id))}`;
  return { konu: t.test ? `[TEST] ${konu}` : konu, html: cerceve("TOPLU SATIN ALMA LİSTESİ", t.toplu_no, govde, t.test === true) };
}

/** Burak Bey karar verdi -> execution@: departman etiketli ONAYLI SATIN ALMA FISI
 * (veritabaninda "cek listesi"). execution@ fis baglantisini ilgili departmana iletir. */
export function sonucMaili(l: SaListe): { konu: string; html: string } {
  const o = listeOzeti(l);
  const onaylar = l.kalemler.filter((k) => k.karar === "onaylandi");
  const redler = l.kalemler.filter((k) => k.karar === "reddedildi");
  const konu = o.onay
    ? `[${l.departman}] Onaylı satın alma fişi · ${l.liste_no} (${o.onay} kalem${o.red ? `, ${o.red} reddedildi` : ""})`
    : `[${l.departman}] Satın alma talebi reddedildi · ${l.liste_no}`;
  const degisen = onaylar.filter((k) => miktarDegisti(k)).length;
  const alanlar: [string, string][] = [["Departman", l.departman], ["Fiş / talep no", l.liste_no || "-"], ["Gönderen", l.gonderen_ad || "-"], ["Onaylayan", l.karar_veren_email || "-"], ["Onay tarihi", saTarih(l.karar_zamani)], ["Kalem durumu", `${o.onay} onaylı${degisen ? ` (${degisen} miktarı değiştirilerek)` : ""}${o.red ? ` · ${o.red} reddedildi` : ""}`]];
  const govde = `${giris(o.onay
    ? `<b>${kacis(l.departman)}</b> departmanının talebinde <b>${o.onay} kalem onaylandı</b>. Onaylı satın alma fişini bağlantıyla ya da yazdırarak ilgili departmana iletebilirsiniz.`
    : `<b>${kacis(l.departman)}</b> departmanının talebindeki kalemlerin hiçbiri onaylanmadı.`)}
${bilgiTablosu(alanlar)}
${l.karar_notu ? `<p style="margin:12px 0 0;padding:8px 12px;border-left:3px solid ${SEFTALI};background:#F5F6F8;font-size:13px;"><b style="color:#5B6275;">Onay notu:</b> ${kacis(l.karar_notu)}</p>` : ""}
${onaylar.length ? onayliBolum(onaylar) : ""}
${redler.length ? `${baslik(`Reddedilen kalemler (${redler.length}) · satın alınmayacak`, "#B42318")}${kalemTablosu(redler, "red")}` : ""}
${o.onay && l.cek_token ? dugme("Satın alma fişini aç", cekAdresi(l.cek_token)) : dugme("Talebi uygulamada aç", yonetimAdresi(l.id))}
<p style="margin:10px 0 0;color:#8B91A8;font-size:11px;line-height:1.5;">Departman sonucu kendi talep bağlantısında da görür.</p>`;
  return { konu: testKonu(l, konu), html: cerceve(o.onay ? "ONAYLI SATIN ALMA FİŞİ" : "SATIN ALMA TALEBİ · RED", l.liste_no || "", govde, l.test) };
}

/** Haftalik liste hatirlatmasi (31.10.2026): departmanin liste gunu geldi, bu hafta liste gonderilmedi. */
export type HaftalikHatirlatma = {
  departman: string; token: string; test?: boolean; sirket?: string | null; taslak_kalem: number;
  son_liste: { liste_no: string; gonderim_zamani: string; kalem: number } | null;
};
export function haftalikHatirlatmaMaili(h: HaftalikHatirlatma): { konu: string; html: string } {
  const konu = `Hatırlatma: haftalık satın alma listesi · ${h.departman}`;
  const alanlar: [string, string][] = [
    ["Departman", h.departman], ["Bugün", saTarih(new Date().toISOString()).slice(0, 10)],
    ["Hazırlanan form", h.taslak_kalem ? `${h.taslak_kalem} kalem, gönderilmedi` : "Boş"],
    ["Son gönderilen", h.son_liste ? `${h.son_liste.liste_no} · ${saTarih(h.son_liste.gonderim_zamani).slice(0, 10)} · ${h.son_liste.kalem} kalem` : "-"],
  ];
  const govde = `${giris(`Bugün <b>${kacis(h.departman)}</b> departmanının haftalık satın alma listesi günü. Bu hafta henüz liste gönderilmedi.${h.taslak_kalem ? " Formda hazırlanmış kalemler var; kontrol edip onaya gönderebilirsiniz." : " Formda <b>Geçen listeyi kopyala</b> ya da <b>Excel'den yükle</b> ile hızlıca hazırlayabilirsiniz."}`)}
${bilgiTablosu(alanlar)}
${dugme("Satın alma formunu aç", talepAdresi(h.token))}`;
  return { konu: h.test ? `[TEST] ${konu}` : konu, html: cerceve("HAFTALIK LİSTE HATIRLATMASI", h.departman, govde, h.test === true) };
}
