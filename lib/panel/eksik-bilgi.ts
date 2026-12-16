/**
 * ANA PANEL - EKSIK BILGI (16.12.2026, Ana Panel denetimi). Saf hesap (veri / ag yok); test: tests/panel-eksik-bilgi.test.ts.
 *
 * Denetimde 0155'in booking no'su ve gemi adi "1", 0150'nin cut-off tarihleri bos cikti: bos cut-off'lu is hicbir
 * cut-off uyarisina girmez, gecersiz booking ile hat takibi / mail eslestirmesi yapilamaz. Kural YALNIZ uyari verir,
 * kayda dokunmaz; duzeltme her zamanki gibi dosyanin Rezervasyon sekmesinden.
 *
 * Kurallar (rezervasyonu girilmis, is listesinde gorunen acik dosyalar):
 *  - booking no bos ya da 6'dan az harf / rakam   -> "Booking no girilmedi" / "Booking no geçersiz (\"1\")"
 *  - gemi adi bos ya da 3'ten az harf / rakam     -> "Gemi adı girilmedi" / "Gemi adı geçersiz (\"1\")"
 *  - talimat / beyanname cut-off'u bos (adimi tamamlanmadiysa) -> "Cut-off tarihleri girilmedi" (ikisi) ya da tekil
 *  - gemi kalkis tarihi (ETD) bos                   -> "ETD girilmedi"
 * Rezervasyonu hic olmayan dosya burada yok: listede zaten "Henüz rezervasyon alınmadı · Rezervasyon ekle" satiridir.
 */
import { talimatCutoffTamamMi, beyannameCutoffTamamMi } from "@/lib/cutoff-utils";

export type EksikBilgiDosyasi = {
  id: string; dosya_no: string | null; alici_firma: string | null;
  konsimento_dosya_url?: string | null; draft_bl_dosya_url?: string | null; beyanname_dosya_url?: string | null; konsimento_harici_tarihi?: string | null;
  rezervasyonlar: { booking_no?: string | null; gemi_adi?: string | null; talimat_cutoff: string | null; beyanname_cutoff: string | null; gemi_kalkis_tarihi?: string | null }[];
};

export type EksikBilgi = { dosyaId: string; dosyaNo: string; musteri: string | null; sorunlar: string[] };

const BOOKING_EN_AZ = 6;
const GEMI_EN_AZ = 3;

const harfRakam = (v: string) => v.normalize("NFKD").replace(/[^A-Za-z0-9]/g, "").length;
const bosMu = (v: string | null | undefined) => !v || !v.trim();
/** Ekranda gosterilecek kisa alinti (uzun / bozuk deger satiri tasirmasin). */
const alinti = (v: string) => `"${v.trim().length > 16 ? `${v.trim().slice(0, 16)}…` : v.trim()}"`;

function alanSorunu(deger: string | null | undefined, ad: string, enAz: number): string | null {
  if (bosMu(deger)) return `${ad} girilmedi`;
  return harfRakam(deger as string) < enAz ? `${ad} geçersiz (${alinti(deger as string)})` : null;
}

export function eksikBilgiler(dosyalar: EksikBilgiDosyasi[]): EksikBilgi[] {
  const sonuc: EksikBilgi[] = [];
  for (const d of dosyalar) {
    if (d.rezervasyonlar.length === 0) continue;
    const talimatTamam = talimatCutoffTamamMi(d);
    const beyanTamam = beyannameCutoffTamamMi(d);
    const sorunlar: string[] = [];
    const ekle = (s: string | null) => { if (s && !sorunlar.includes(s)) sorunlar.push(s); };
    for (const r of d.rezervasyonlar) {
      ekle(alanSorunu(r.booking_no, "Booking no", BOOKING_EN_AZ));
      ekle(alanSorunu(r.gemi_adi, "Gemi adı", GEMI_EN_AZ));
      const talimatYok = !talimatTamam && bosMu(r.talimat_cutoff);
      const beyanYok = !beyanTamam && bosMu(r.beyanname_cutoff);
      ekle(talimatYok && beyanYok ? "Cut-off tarihleri girilmedi" : talimatYok ? "Talimat cut-off'u girilmedi" : beyanYok ? "Beyanname cut-off'u girilmedi" : null);
      if (bosMu(r.gemi_kalkis_tarihi)) ekle("ETD girilmedi");
    }
    if (sorunlar.length > 0) sonuc.push({ dosyaId: d.id, dosyaNo: d.dosya_no || "—", musteri: d.alici_firma, sorunlar });
  }
  return sonuc.sort((a, b) => a.dosyaNo.localeCompare(b.dosyaNo, "tr"));
}
