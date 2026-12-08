/**
 * Ic Piyasa - Siparis Formu yeni gorunum hesaplari (Faz 2 adim 2, 08.12.2026). Saf; DB yok.
 * Durumlar klasik gorunumle (eski-gorunum.tsx) AYNI: taslak -> gonderildi -> onaylandi (is emri) | iptal.
 * Testler: tests/siparis-formu-gorunum.test.ts
 */
import type { SiparisFormuKaydi } from "./siparis-formu-olustur";

export type SiparisFormuSekmesi = "acik" | "gonderildi" | "onaylandi" | "onayli_eksik" | "iptal" | "tumu";

type Form = Pick<SiparisFormuKaydi, "durum" | "is_emri_id" | "imzali_form_yolu">;

/** Onaylanip is emri acilmis ama musterinin onayli (imzali) formu henuz eklenmemis */
export const onayliFormEksik = (f: Form): boolean => f.durum === "onaylandi" && !!f.is_emri_id && !f.imzali_form_yolu;

export function sekmeyeUyar(sekme: SiparisFormuSekmesi, f: Form): boolean {
  if (sekme === "tumu") return true;
  if (sekme === "acik") return f.durum === "taslak" || f.durum === "gonderildi";
  if (sekme === "onayli_eksik") return onayliFormEksik(f);
  return f.durum === sekme;
}

export function sekmeSayilari(formlar: Form[]): Record<SiparisFormuSekmesi, number> {
  const say = (s: SiparisFormuSekmesi) => formlar.filter((f) => sekmeyeUyar(s, f)).length;
  return { acik: say("acik"), gonderildi: say("gonderildi"), onaylandi: say("onaylandi"), onayli_eksik: say("onayli_eksik"), iptal: say("iptal"), tumu: formlar.length };
}

/** Turkce kucuk harf; "ı" ile "i" ayni sayilir (Is Emirleri aramasiyla ayni). */
const katla = (v: string) => v.toLocaleLowerCase("tr").replace(/ı/g, "i");

/** Arama: form no, alici, urun (klasikle ayni alanlar) + bagli is emri no. */
export function aramayaUyar(f: Pick<SiparisFormuKaydi, "form_no" | "alici_unvan" | "urun">, isEmriNo: string | null | undefined, arama: string): boolean {
  const q = katla(arama.trim());
  if (!q) return true;
  return [f.form_no, f.alici_unvan, f.urun, isEmriNo].some((v) => katla(v || "").includes(q));
}

export type FormRozeti = { etiket: string; ton: "basari" | "uyari" | "bilgi" | "notr" };

export function durumRozeti(f: Form): FormRozeti {
  if (f.durum === "taslak") return { etiket: "Taslak", ton: "notr" };
  if (f.durum === "gonderildi") return { etiket: "Onay bekliyor", ton: "uyari" };
  if (f.durum === "iptal") return { etiket: "İptal", ton: "notr" };
  if (!f.is_emri_id) return { etiket: "Onaylandı · iş emri yok", ton: "uyari" };
  return { etiket: "Onaylandı", ton: "basari" };
}

/** Ton (kg -> "25 ton" / "25,5 ton") */
export function tonYazi(kg: number | string | null | undefined): string {
  const n = Number(kg);
  if (!Number.isFinite(n) || n <= 0) return "—";
  return `${(n / 1000).toLocaleString("tr-TR", { maximumFractionDigits: 3 })} ton`;
}

/** Sonraki adim: cekmecenin birincil dugmesi hangisi */
export type FormAdimi = "gonderildi" | "onay" | "is_emri" | "onayli_ekle" | "is_emri_yeniden" | "yeniden_ac" | null;
export function sonrakiAdim(f: Form): FormAdimi {
  if (f.durum === "taslak") return "gonderildi";
  if (f.durum === "gonderildi") return "onay";
  if (f.durum === "iptal") return "yeniden_ac";
  if (!f.is_emri_id) return "is_emri_yeniden";
  if (!f.imzali_form_yolu) return "onayli_ekle";
  return "is_emri";
}
