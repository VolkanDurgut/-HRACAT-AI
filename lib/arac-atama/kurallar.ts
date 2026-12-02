/**
 * ARAC ATAMA - saf kurallar (02.12.2026). Test: tests/arac-atama.test.ts. Veri / ag yok.
 *
 * Kullanici: "Suleyman Bey atama yapip 'tamamla' dediginde soforler icin linkler olusacak. WhatsApp'ta gruba giden metin
 * araclarin yonlendirmelerini net ifade edecek ama grupta link gitmeyecek (yaslilar var). Linkleri soforlere tek tek
 * WhatsApp'tan iletecegiz." Tek dorseye iki ekipman = "2x".
 *
 * v2 (02.12.2026): "Arac 1 gibi gozukmesin; bizim kayitli plakalar gozuksun." Atama filodaki araca (plaka) yapilir;
 * ihracat (booking) disinda ic piyasa alis / satis is emri ve aktif gemi sevkiyati da hedef olabilir. Ic piyasada sofor
 * linki yoktur (dogrulama kantar tartimindan).
 */
import { plakaBicimle } from "@/lib/ic-piyasa/irsaliye-oku";

export type IsEmri = {
  anahtar: string; booking_no: string; musteri: string | null; varis: string | null; adet: number;
  urun: string | null; urun_kaynak: "proforma" | "dosya" | "plan"; plan_cinsi: string | null; proforma_no: string | null;
  depo_plan: string | null; depo_elle: string | null; bos_ekipman: string | null; ardiyesiz: string | null; etd: string | null;
  gemi: string | null; acente: string | null; liman: string | null; mevcut: number; kalan: number;
};

export type IcKaynak = "alis" | "satis" | "gemi";

export type Atama = {
  id: string; tur: "ihracat" | "ic_piyasa"; tarih: string; anahtar: string; booking_no: string; arac_no: number; kapasite: 1 | 2;
  filo_id: string | null; plaka: string | null; ic_kaynak: IcKaynak | null; ic_kaynak_id: string | null;
  depo: string | null; durum: "taslak" | "gonderildi"; token: string | null; token_son: string | null; bildirim: number; tamam: number;
};

/** Sirketin kendi araci (arac_filosu). Sofor adi yoksa atanamaz (once kayit tamamlanir). */
export type FiloAraci = {
  id: string; plaka: string; dorse_plaka: string | null; iki_ekipman: boolean; sofor_ad: string | null; sofor_tel: string | null;
  aktif: boolean; kantar_adet: number; kantar_kg: number;
};

/** Ic piyasa / gemi isi (atama hedefi). bizim_arac=false: nakliye alicida (bilgi olarak gosterilir, atama yine yapilabilir). */
export type IcIs = {
  kaynak: IcKaynak; id: string; no: string; karsi: string | null; urun: string | null; yer: string | null;
  hedef_kg: number | null; gerceklesen_kg: number; adet: number; termin: string | null; bizim_arac: boolean;
};

export const IC_KAYNAK_ADI: Record<IcKaynak, string> = { alis: "Alış", satis: "Satış", gemi: "Gemi sevkiyatı" };

/** Ekranda ve mesajlarda arac adi: plaka ("34 ABC 123"); eski (plakasiz) kayitta "Arac N". */
export const aracEtiketi = (a: { plaka?: string | null; arac_no?: number | null }) =>
  a.plaka ? plakaBicimle(a.plaka) : `Araç ${a.arac_no ?? "?"}`;

/** Atanabilir mi: aktif ve sofor ad soyadi girilmis. Degilse neden. */
export function aracDurumu(f: Pick<FiloAraci, "aktif" | "sofor_ad">): { atanabilir: boolean; neden: string | null } {
  if (!f.aktif) return { atanabilir: false, neden: "Pasif" };
  if (!f.sofor_ad || !f.sofor_ad.trim()) return { atanabilir: false, neden: "Şoför adı soyadı eksik" };
  return { atanabilir: true, neden: null };
}

/** Ic isin ilerlemesi (0-100); hedef yoksa null. */
export function ilerleme(i: Pick<IcIs, "hedef_kg" | "gerceklesen_kg">): number | null {
  if (!i.hedef_kg || i.hedef_kg <= 0) return null;
  return Math.max(0, Math.min(100, Math.round((i.gerceklesen_kg / i.hedef_kg) * 100)));
}

/** 162220 -> "162,2 t" ; 950 -> "950 kg" */
export function tonMetni(kg: number | null | undefined): string {
  if (kg === null || kg === undefined || !Number.isFinite(kg)) return "—";
  if (Math.abs(kg) < 1000) return `${Math.round(kg).toLocaleString("tr-TR")} kg`;
  return `${(kg / 1000).toLocaleString("tr-TR", { maximumFractionDigits: 1 })} t`;
}

export const trTarih = (iso: string | null | undefined) => (iso ? `${iso.slice(8, 10)}.${iso.slice(5, 7)}.${iso.slice(0, 4)}` : "—");

export const depoAdi = (e: Pick<IsEmri, "depo_elle" | "depo_plan">) => e.depo_elle || e.depo_plan || "Depo belirtilmemiş";

/** "1 × 20'" / "2 × 20'" */
export const ekipmanMetni = (kapasite: number) => `${kapasite} × 20'`;

/** Bir is emrine bu gun icin daha kac ekipmanlik arac atanabilir (atanmis acik kapasite dusulur). */
export function atanabilir(e: Pick<IsEmri, "anahtar" | "kalan">, atamalar: Pick<Atama, "anahtar" | "kapasite" | "bildirim">[]): number {
  const acik = atamalar.filter((a) => a.anahtar === e.anahtar).reduce((t, a) => t + Math.max(a.kapasite - a.bildirim, 0), 0);
  return Math.max(e.kalan - acik, 0);
}

/** Plan urunu ile proforma urunu farkli mi (buyuk / kucuk harf ve bosluk yok sayilir)? */
export function urunFarkli(e: Pick<IsEmri, "urun" | "urun_kaynak" | "plan_cinsi">): boolean {
  if (e.urun_kaynak === "plan" || !e.urun || !e.plan_cinsi) return false;
  const s = (v: string) => v.toLocaleUpperCase("tr-TR").replace(/\s+/g, " ").trim();
  return s(e.urun) !== s(e.plan_cinsi);
}

/**
 * Gruba giden metin. LINK YOK, ihracat musterisi YOK. Ihracat: depo depo, booking ve plakalar. Ic piyasa: is no, urun,
 * yer ve plakalar (alis / gemi icin yukleme yeri gerekir; satis is emrinde musteri adi yazilmaz).
 */
export function grupMesaji(
  tarih: string,
  atamalar: Pick<Atama, "anahtar" | "booking_no" | "arac_no" | "kapasite" | "depo" | "plaka" | "tur" | "ic_kaynak" | "ic_kaynak_id">[],
  isEmirleri: Pick<IsEmri, "anahtar" | "depo_elle" | "depo_plan">[],
  icIsler: Pick<IcIs, "kaynak" | "id" | "no" | "urun" | "yer" | "karsi">[] = [],
): string {
  if (!atamalar.length) return "";
  const sirali = [...atamalar].sort((x, y) => x.arac_no - y.arac_no);
  const ihr = sirali.filter((a) => (a.tur ?? "ihracat") === "ihracat");
  const ic = sirali.filter((a) => a.tur === "ic_piyasa");
  const satirlar = [`*${trTarih(tarih)} ARAÇ PLANI*`, `${atamalar.length} atama`];
  if (ihr.length) {
    const depoBul = (a: Pick<Atama, "anahtar" | "depo">) => a.depo || depoAdi(isEmirleri.find((e) => e.anahtar === a.anahtar) ?? { depo_elle: null, depo_plan: null });
    const depolar = new Map<string, Map<string, typeof ihr>>();
    for (const a of ihr) {
      const d = depoBul(a);
      if (!depolar.has(d)) depolar.set(d, new Map());
      const bk = depolar.get(d)!;
      if (!bk.has(a.booking_no)) bk.set(a.booking_no, []);
      bk.get(a.booking_no)!.push(a);
    }
    const toplam = ihr.reduce((t, a) => t + a.kapasite, 0);
    satirlar.push("", `*EKİPMAN ALIMI* · ${toplam} konteyner (20')`);
    for (const [depo, bookingler] of Array.from(depolar)) {
      satirlar.push(`_${depo}_`);
      for (const [booking, araclar] of Array.from(bookingler)) {
        const adet = araclar.reduce((t, a) => t + a.kapasite, 0);
        const liste = araclar.map((a) => `${aracEtiketi(a)}${a.kapasite === 2 ? " (2x)" : ""}`).join(", ");
        satirlar.push(`• Booking ${booking}: ${adet} × 20' → ${liste}`);
      }
    }
  }
  if (ic.length) {
    const gruplar = new Map<string, typeof ic>();
    for (const a of ic) {
      const k = `${a.ic_kaynak}:${a.ic_kaynak_id}`;
      if (!gruplar.has(k)) gruplar.set(k, []);
      gruplar.get(k)!.push(a);
    }
    satirlar.push("", "*İÇ PİYASA*");
    for (const araclar of Array.from(gruplar.values())) {
      const a0 = araclar[0];
      const is = icIsler.find((x) => x.id === a0.ic_kaynak_id && x.kaynak === a0.ic_kaynak);
      const tur = a0.ic_kaynak ? IC_KAYNAK_ADI[a0.ic_kaynak] : "İç piyasa";
      const yer = a0.ic_kaynak === "satis" ? is?.yer : [is?.karsi, is?.yer].filter(Boolean).join(" · ");
      const bas = [`${tur} ${a0.booking_no}`, is?.urun, yer].filter(Boolean).join(" · ");
      satirlar.push(`• ${bas} → ${araclar.map((a) => aracEtiketi(a)).join(", ")}`);
    }
  }
  if (ihr.length) satirlar.push("", "Fotoğraf bağlantıları konteyner alacak araçlara ayrıca gönderilecek.");
  return satirlar.join("\n");
}

/** Sofore ozel mesaj (link burada). */
export function soforMesaji(a: Pick<Atama, "tarih" | "booking_no" | "arac_no" | "kapasite" | "depo" | "plaka">, link: string): string {
  return [
    `${aracEtiketi(a)} · ${trTarih(a.tarih)}`,
    `Booking: ${a.booking_no}`,
    `Depo: ${a.depo || "—"}`,
    `Ekipman: ${ekipmanMetni(a.kapasite)}${a.kapasite === 2 ? " (İKİ KONTEYNER)" : ""}`,
    "",
    "Konteyneri aldığınızda konteyner numarası ve mühür fotoğraflarını bu bağlantıdan yükleyin:",
    link,
  ].join("\n");
}

/** Ic piyasa / gemi isi icin sofore kisa bilgi (link yok). */
export function icSoforMesaji(a: Pick<Atama, "tarih" | "booking_no" | "arac_no" | "plaka" | "ic_kaynak">, is?: Pick<IcIs, "urun" | "yer" | "karsi"> | null): string {
  const tur = a.ic_kaynak ? IC_KAYNAK_ADI[a.ic_kaynak] : "İç piyasa";
  return [
    `${aracEtiketi(a)} · ${trTarih(a.tarih)}`,
    `${tur}: ${a.booking_no}`,
    is?.urun ? `Ürün: ${is.urun}` : null,
    a.ic_kaynak !== "satis" && is?.karsi ? `Yükleme: ${is.karsi}` : null,
    is?.yer ? `Yer: ${is.yer}` : null,
    "",
    "İrsaliyeyi ve kantar fişini eksiksiz teslim edin.",
  ].filter((x) => x !== null).join("\n");
}

/** WhatsApp: numara verilmezse kisi secme ekrani acilir (numara saklanmaz). */
export function whatsappAdresi(metin: string, numara?: string | null): string {
  const n = (numara || "").replace(/\D/g, "");
  return n.length >= 10 ? `https://wa.me/${n}?text=${encodeURIComponent(metin)}` : `https://wa.me/?text=${encodeURIComponent(metin)}`;
}

export const ekipmanLinki = (koken: string, token: string) => `${koken.replace(/\/+$/, "")}/ekipman/${token}`;

/**
 * Sofor ekranindaki fotograf adimlari (02.12.2026, kullanici: "3 gorsele gerek yok. Sadece konteyner ve muhur").
 * Sayi edge'deki EKIPMAN_FOTO_SAYISI ile ayni olmali (test denetler). Okuma siradan bagimsizdir; adimlar yalniz yol gosterir.
 */
export const FOTO_ADIMLARI = [
  { baslik: "Konteyner numarası", ipucu: "Kapı tarafı; numara ve kutudaki son rakam net görünsün." },
  { baslik: "Mühür", ipucu: "Mühürün numaralı yüzü yakından, net." },
] as const;

/** Sofor ekranindaki gida uygunlugu hatirlatmasi (kisa). */
export const GIDA_HATIRLATMA = [
  "İçi temiz, kuru ve kokusuz olmalı.",
  "Delik, pas, kırık taban ya da su izi olmamalı.",
  "Önceki yükten kalıntı (toz, yağ, kimyasal) olmamalı.",
  "Uygun değilse konteyneri ALMAYIN, ofisi arayın.",
];
