/**
 * Arsiv betiklerinin sagligi (30.11.2026). Kullanici onayi (Asama 4): "Sessizce durmasin."
 * Arsiv Gmail'deki Apps Script betikleri (navlun / pazar / etiket) her calismada edge arsiv-betik'e nabiz yazar
 * (betik_nabizlari). Bu modul o kayittan durum cikarir; hem sayfa / Ana Panel hem 30 dakikalik uyari maili kullanir.
 * Kurallar:
 *  - kritik : 2 saattir hic calisma yok, ya da 2 saattir basarili calisma yok (hata / kota), ya da kota doldu.
 *  - uyari  : son calisma hatali (2 saatten kisa), ya da beklenen araligin iki katindan uzun sessizlik.
 *  - iyi    : beklenen aralikta basarili calisiyor.
 *  - Mail   : 3 saat sessizlik ya da 3 saat basarisizlik; ayni olay icin bir kez (duzelip tekrar bozulursa yeniden),
 *             en fazla 24 saatte bir hatirlatma; yalniz TR 07:00-21:00.
 * Betikler 7/24 tetiklenir (Google zaman tetikleyicisi); gece sessizligi de gercek sorundur.
 * SAF: Deno ve Node testinde calisir (tests/betik-nabiz.test.ts).
 */
export type BetikAdi = "navlun" | "pazar" | "etiket";

export const BETIKLER: Record<BetikAdi, { ad: string; aralikDk: number; etki: string }> = {
  navlun: { ad: "Navlun okuma", aralikDk: 15, etki: "Navlun teklifleri Navlun Bildirimi sayfasına girmiyor." },
  pazar: { ad: "Pazar cevapları", aralikDk: 10, etki: "Müşteri cevapları Pazar sürecine işlenmiyor." },
  etiket: { ad: "Mail etiketleme", aralikDk: 30, etki: "Arşivdeki yeni mailler gruplanmıyor." },
};
export const BETIK_SIRASI: BetikAdi[] = ["navlun", "pazar", "etiket"];

export type Nabiz = {
  betik: string;
  son_calisma: string;
  son_basari: string | null;
  son_durum: "tamam" | "hata" | "kota" | string;
  son_hata: string | null;
  ardisik_hata?: number | null;
  uyari_zamani?: string | null;
};

export type NabizDurumu = {
  seviye: "iyi" | "uyari" | "kritik";
  /** Kisa durum: "12 dk önce çalıştı", "3 sa 10 dk sessiz", "Gmail kotası doldu" */
  baslik: string;
  sessizDk: number;
  basarisizDk: number;
};

const dk = (a: number, b: number) => Math.max(0, Math.floor((a - b) / 60000));

export function sureYaz(d: number): string {
  if (d < 60) return `${d} dk`;
  const sa = Math.floor(d / 60);
  if (sa < 48) return d % 60 ? `${sa} sa ${d % 60} dk` : `${sa} sa`;
  return `${Math.floor(sa / 24)} gün`;
}

export function nabizDurumu(n: Nabiz, simdi: number): NabizDurumu {
  const tanim = BETIKLER[n.betik as BetikAdi];
  const aralik = tanim ? tanim.aralikDk : 15;
  const sessizDk = dk(simdi, Date.parse(n.son_calisma));
  const basarisizDk = n.son_durum === "tamam" ? 0 : n.son_basari ? dk(simdi, Date.parse(n.son_basari)) : sessizDk + 9999;
  if (n.son_durum === "kota") return { seviye: "kritik", baslik: "Gmail günlük kotası doldu", sessizDk, basarisizDk };
  if (sessizDk >= 120) return { seviye: "kritik", baslik: `${sureYaz(sessizDk)} sessiz`, sessizDk, basarisizDk };
  if (n.son_durum !== "tamam" && basarisizDk >= 120) return { seviye: "kritik", baslik: `${sureYaz(Math.min(basarisizDk, 99999))} başarısız`, sessizDk, basarisizDk };
  if (n.son_durum !== "tamam") return { seviye: "uyari", baslik: "Son çalışma hatalı", sessizDk, basarisizDk };
  if (sessizDk > aralik * 2 + 5) return { seviye: "uyari", baslik: `${sureYaz(sessizDk)} sessiz`, sessizDk, basarisizDk };
  return { seviye: "iyi", baslik: sessizDk < 1 ? "az önce çalıştı" : `${sureYaz(sessizDk)} önce çalıştı`, sessizDk, basarisizDk };
}

/** TR saatiyle 07:00-21:00 arasi mi (uyari maili gece gonderilmez). */
export function mesaiIcinde(simdi: number): boolean {
  const saat = Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Istanbul", hour: "2-digit", hour12: false }).format(new Date(simdi)));
  return saat >= 7 && saat < 21;
}

/** Bu kayit icin uyari maili gerekiyor mu (3 saat kurali + olay basina bir kez + 24 saatte bir hatirlatma). */
export function uyariGerekli(n: Nabiz, simdi: number): boolean {
  const d = nabizDurumu(n, simdi);
  const sorunDk = Math.max(d.sessizDk, n.son_durum === "tamam" ? 0 : Math.min(d.basarisizDk, 1e7));
  if (sorunDk < 180) return false;
  if (!n.uyari_zamani) return true;
  const uyari = Date.parse(n.uyari_zamani);
  if (n.son_basari && Date.parse(n.son_basari) > uyari) return true; // duzelip yeniden bozuldu
  return simdi - uyari >= 24 * 3600 * 1000;
}
