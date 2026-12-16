/**
 * KONSIMENTO TALIMATI MAIL EKI (16.12.2026)
 * Kullanici: "Fatura talimatinda yaptigimiz gibi Konsimento talimati maillerinde de konsimento talimati ekli olarak
 * mailde gonderilmeli." Hatirlatma maili edge fonksiyonda (konsimento-hatirlatma) gider; talimat /belge/konsimento
 * sayfasiyla AYNI model + ureticiyle sunucuda uretilsin diye bu modul SAF tutulur (Supabase / tarayici YOK).
 * Edge paketi: scripts/fatura-talimati-paketi.mjs -> supabase/functions/_shared/konsimento-talimati-pdf.paket.js
 */
import { talimatModeli, type TalimatGirdisi } from "@/lib/konsimento/talimat";
import { talimatPdfBelgesi } from "@/lib/konsimento/talimat-pdf";

/** MSC (web sitesinden talimat) icin ek YOK -> null. Eksikler: sayfadaki "eksik bilgi" listesi (mailde uyari). */
export function konsimentoTalimatiEki(g: TalimatGirdisi): { ad: string; base64: string; eksikler: string[] } | null {
  const m = talimatModeli(g);
  const doc = talimatPdfBelgesi(m);
  if (!doc) return null;
  const uri = doc.output("datauristring");
  const i = uri.indexOf("base64,");
  if (i < 0) throw new Error("PDF base64 olarak alınamadı.");
  return { ad: m.dosyaAdi, base64: uri.slice(i + 7), eksikler: m.eksikler };
}
