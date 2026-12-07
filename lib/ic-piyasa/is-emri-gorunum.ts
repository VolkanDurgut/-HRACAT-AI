/**
 * Ic Piyasa - Is Emirleri yeni gorunum hesaplari (Faz 2, 05.12.2026). Saf; DB yok.
 * Kurallar klasik gorunumle (eski-gorunum.tsx) AYNI: ilerleme kantar tartimini da sayar, kapatma onerisi yalniz
 * irsaliyeyle (%98), kapanis farki teslimFarki (+-%1) - e-posta ve Kantar Paneli ile ayni tek kaynak.
 * Testler: tests/is-emri-gorunum.test.ts
 */
import { hedefTamam, ilerlemeOrani, tutarHesapla, yuklenenKg, type IcIsEmri, type IcSevk } from "@/lib/ic-piyasa/is-emri";
import { teslimFarki } from "@/lib/ic-piyasa/mesaj-sablonlari";
import { kantarDahil, type KantarBekleyenIs } from "@/lib/kantar-canli";

export type IsEmriSekmesi = "acik" | "hazir" | "fark" | "tamamlandi" | "iptal" | "tumu";

type Emir = Pick<IcIsEmri, "id" | "durum" | "hedef_tur" | "hedef_kg" | "hedef_arac" | "devir_kg" | "birim_fiyat">;
type Sevk = Pick<IcSevk, "net_kg" | "cikis_durumu" | "uyarilar">;

export type EmirHesabi = {
  /** Irsaliyeli araclar + devir */
  kg: number;
  devirKg: number;
  /** Kantarda tartilip irsaliyesi bekleyen dahil (yalniz acik is emrinde) */
  kd: { kg: number; arac: number; kantarKg: number; kantarArac: number };
  oranIrs: number;
  oran: number;
  /** Hedefe ulasti (kantar dahil) */
  tamam: boolean;
  /** Hedefe ulasti (yalniz irsaliyeli) -> "Kapatmaya hazir" */
  tamamIrs: boolean;
  fazlaKg: number;
  tutar: number | null;
  irsaliyeUyarisi: boolean;
  cikan: number;
  bekleyenCikis: number;
};

export function emirHesabi(e: Emir, ss: Sevk[], kantar?: KantarBekleyenIs | null): EmirHesabi {
  const kg = yuklenenKg(e, ss);
  const kd = kantarDahil(kg, ss.length, e.durum === "acik" ? kantar : null);
  const cikan = ss.filter((s) => s.cikis_durumu === "cikti").length;
  return {
    kg,
    devirKg: Number(e.devir_kg || 0),
    kd,
    oranIrs: ilerlemeOrani(e, kg, ss.length),
    oran: ilerlemeOrani(e, kd.kg, kd.arac),
    tamam: hedefTamam(e, kd.kg, kd.arac),
    tamamIrs: hedefTamam(e, kg, ss.length),
    fazlaKg: e.hedef_tur === "kg" && e.hedef_kg !== null ? Math.round((kg - Number(e.hedef_kg)) * 100) / 100 : 0,
    tutar: tutarHesapla(kg, e.birim_fiyat === null ? null : Number(e.birim_fiyat)),
    irsaliyeUyarisi: ss.some((s) => !!s.uyarilar?.length),
    cikan,
    bekleyenCikis: ss.length - cikan,
  };
}

/** Tamamlanmis ama hedeften +-%1 disinda kapanmis (klasik "Eksik / Fazla Kapanan"). */
export function farkVar(e: Emir, ss: Sevk[]): boolean {
  if (e.durum !== "tamamlandi") return false;
  return teslimFarki(e.hedef_tur, e.hedef_tur === "kg" ? e.hedef_kg : e.hedef_arac, yuklenenKg(e, ss), ss.length).sonuc !== "tam";
}

export function sekmeyeUyar(sekme: IsEmriSekmesi, e: Emir, ss: Sevk[]): boolean {
  if (sekme === "tumu") return true;
  if (sekme === "fark") return farkVar(e, ss);
  if (sekme === "hazir") return e.durum === "acik" && hedefTamam(e, yuklenenKg(e, ss), ss.length);
  return e.durum === sekme;
}

export function sekmeSayilari(emirler: Emir[], sevkMap: Map<string, Sevk[]>): Record<IsEmriSekmesi, number> {
  const say = (s: IsEmriSekmesi) => emirler.filter((e) => sekmeyeUyar(s, e, sevkMap.get(e.id) || [])).length;
  return { acik: say("acik"), hazir: say("hazir"), fark: say("fark"), tamamlandi: say("tamamlandi"), iptal: say("iptal"), tumu: emirler.length };
}

/** Turkce kucuk harf; "ı" ile "i" ayni sayilir ("IE-0029" -> "ie-0029", "ie" yazan bulur). */
const katla = (v: string) => v.toLocaleLowerCase("tr").replace(/ı/g, "i");

/** Arama: is emri no, urun, musteri, plaka, irsaliye no (klasikle ayni alanlar). */
export function aramayaUyar(
  e: { is_emri_no: string; urun: string; ic_musteriler: { unvan: string; kisa_ad: string | null } | null },
  ss: { plaka: string; irsaliye_no: string | null }[],
  arama: string,
): boolean {
  const q = katla(arama.trim());
  if (!q) return true;
  return [e.is_emri_no, e.urun, e.ic_musteriler?.unvan, e.ic_musteriler?.kisa_ad, ...ss.flatMap((s) => [s.plaka, s.irsaliye_no])]
    .some((v) => katla(v || "").includes(q));
}

export type DurumRozeti = { etiket: string; ton: "basari" | "uyari" | "bilgi" | "notr" };

export function durumRozeti(e: Emir, h: EmirHesabi, fark: boolean, ss: Sevk[]): DurumRozeti {
  if (e.durum === "iptal") return { etiket: "İptal", ton: "notr" };
  if (e.durum === "acik") return h.tamamIrs ? { etiket: "Kapatmaya hazır", ton: "basari" } : { etiket: "Açık", ton: "bilgi" };
  if (fark) {
    const f = teslimFarki(e.hedef_tur, e.hedef_tur === "kg" ? e.hedef_kg : e.hedef_arac, h.kg, ss.length);
    return { etiket: f.sonuc === "eksik" ? "Eksik kapandı" : "Fazla kapandı", ton: "uyari" };
  }
  return { etiket: "Tamamlandı", ton: "notr" };
}

/**
 * 05.12.2026 (kullanici onayi): kapanmis (tamamlandi / iptal) is emrinde hala "cikis bekleniyor" gorunen araclar.
 * Kantarda cikislari islenmedigi icin musteri takip sayfasi ve raporlar eksik kalir.
 */
export function kapanisCikisUyarisi(e: Pick<IcIsEmri, "durum">, ss: Sevk[]): { sayi: number; metin: string } | null {
  if (e.durum === "acik") return null;
  const sayi = ss.filter((s) => s.cikis_durumu !== "cikti").length;
  if (!sayi) return null;
  return {
    sayi,
    metin: `İş emri ${e.durum === "iptal" ? "iptal edildi" : "kapandı"} ama ${sayi} araç hâlâ "çıkış bekleniyor" görünüyor. Çıkışları aşağıdan ya da Kantar Panelinden işleyin.`,
  };
}

export type Adim = { etiket: string; tamam: boolean; uyari?: boolean };

/** Durum adimlari (klasikteki satir altindaki seritle ayni). */
export function durumAdimlari(
  e: Pick<IcIsEmri, "durum" | "hedef_tur" | "hedef_arac" | "siparis_formu_yolu">,
  h: EmirHesabi, sevkSayisi: number, bildirimAlindi: string | null | undefined,
): Adim[] {
  return [
    { etiket: "Sipariş formu", tamam: !!e.siparis_formu_yolu },
    { etiket: bildirimAlindi === "gonderildi" ? "Müşteriye bildirildi" : bildirimAlindi === "bekliyor" ? "Bildirim bekliyor" : "Müşteriye bildirim", tamam: bildirimAlindi === "gonderildi", uyari: bildirimAlindi === "bekliyor" },
    { etiket: sevkSayisi ? `Yükleme ${e.hedef_tur === "kg" ? `%${Math.min(100, Math.round(h.oran * 100))}` : `${sevkSayisi}/${e.hedef_arac ?? "-"}`}` : "Yükleme", tamam: h.tamam },
    { etiket: sevkSayisi ? `Yola çıktı ${h.cikan}/${sevkSayisi}` : "Yola çıktı", tamam: sevkSayisi > 0 && h.cikan === sevkSayisi },
    { etiket: "Tamamlandı", tamam: e.durum === "tamamlandi" },
  ];
}
