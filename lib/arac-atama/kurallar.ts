/**
 * ARAC ATAMA - saf kurallar (02.12.2026). Test: tests/arac-atama.test.ts. Veri / ag yok.
 *
 * Kullanici: "Suleyman Bey atama yapip 'tamamla' dediginde soforler icin linkler olusacak. WhatsApp'ta gruba giden metin
 * araclarin yonlendirmelerini net ifade edecek ama grupta link gitmeyecek (yaslilar var). Linkleri soforlere tek tek
 * WhatsApp'tan iletecegiz." Tek dorseye iki ekipman = "2x".
 */

export type IsEmri = {
  anahtar: string; booking_no: string; musteri: string | null; varis: string | null; adet: number;
  urun: string | null; urun_kaynak: "proforma" | "dosya" | "plan"; plan_cinsi: string | null; proforma_no: string | null;
  depo_plan: string | null; depo_elle: string | null; bos_ekipman: string | null; ardiyesiz: string | null; etd: string | null;
  gemi: string | null; acente: string | null; liman: string | null; mevcut: number; kalan: number;
};

export type Atama = {
  id: string; tarih: string; anahtar: string; booking_no: string; arac_no: number; kapasite: 1 | 2;
  depo: string | null; durum: "taslak" | "gonderildi"; token: string | null; token_son: string | null; bildirim: number; tamam: number;
};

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

/** Gruba giden metin: depo depo, booking ve araclar. LINK YOK, musteri adi YOK. */
export function grupMesaji(tarih: string, atamalar: Pick<Atama, "anahtar" | "booking_no" | "arac_no" | "kapasite" | "depo">[], isEmirleri: Pick<IsEmri, "anahtar" | "depo_elle" | "depo_plan">[]): string {
  if (!atamalar.length) return "";
  const depoBul = (a: Pick<Atama, "anahtar" | "depo">) => a.depo || depoAdi(isEmirleri.find((e) => e.anahtar === a.anahtar) ?? { depo_elle: null, depo_plan: null });
  const depolar = new Map<string, Map<string, Pick<Atama, "booking_no" | "arac_no" | "kapasite">[]>>();
  for (const a of [...atamalar].sort((x, y) => x.arac_no - y.arac_no)) {
    const d = depoBul(a);
    if (!depolar.has(d)) depolar.set(d, new Map());
    const bk = depolar.get(d)!;
    if (!bk.has(a.booking_no)) bk.set(a.booking_no, []);
    bk.get(a.booking_no)!.push(a);
  }
  const toplam = atamalar.reduce((t, a) => t + a.kapasite, 0);
  const satirlar = [`*${trTarih(tarih)} EKİPMAN ALIMI*`, `${atamalar.length} araç · ${toplam} konteyner (20')`];
  for (const [depo, bookingler] of Array.from(depolar)) {
    satirlar.push("", `*${depo}*`);
    for (const [booking, araclar] of Array.from(bookingler)) {
      const adet = araclar.reduce((t, a) => t + a.kapasite, 0);
      const liste = araclar.map((a) => `Araç ${a.arac_no}${a.kapasite === 2 ? " (2x)" : ""}`).join(", ");
      satirlar.push(`• Booking ${booking}: ${adet} × 20' → ${liste}`);
    }
  }
  satirlar.push("", "Fotoğraf bağlantıları her araca ayrıca gönderilecek.");
  return satirlar.join("\n");
}

/** Sofore ozel mesaj (link burada). */
export function soforMesaji(a: Pick<Atama, "tarih" | "booking_no" | "arac_no" | "kapasite" | "depo">, link: string): string {
  return [
    `Araç ${a.arac_no} · ${trTarih(a.tarih)}`,
    `Booking: ${a.booking_no}`,
    `Depo: ${a.depo || "—"}`,
    `Ekipman: ${ekipmanMetni(a.kapasite)}${a.kapasite === 2 ? " (İKİ KONTEYNER)" : ""}`,
    "",
    "Konteyneri aldığınızda ön, arka ve mühür fotoğraflarını bu bağlantıdan yükleyin:",
    link,
  ].join("\n");
}

/** WhatsApp: numara verilmezse kisi secme ekrani acilir (numara saklanmaz). */
export function whatsappAdresi(metin: string, numara?: string | null): string {
  const n = (numara || "").replace(/\D/g, "");
  return n.length >= 10 ? `https://wa.me/${n}?text=${encodeURIComponent(metin)}` : `https://wa.me/?text=${encodeURIComponent(metin)}`;
}

export const ekipmanLinki = (koken: string, token: string) => `${koken.replace(/\/+$/, "")}/ekipman/${token}`;

/** Sofor ekranindaki gida uygunlugu hatirlatmasi (kisa). */
export const GIDA_HATIRLATMA = [
  "İçi temiz, kuru ve kokusuz olmalı.",
  "Delik, pas, kırık taban ya da su izi olmamalı.",
  "Önceki yükten kalıntı (toz, yağ, kimyasal) olmamalı.",
  "Uygun değilse konteyneri ALMAYIN, ofisi arayın.",
];
