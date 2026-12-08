"use client";

/**
 * Siparis formu detay cekmecesi icerigi (Faz 2 adim 2, 08.12.2026). Kural 2: satirda olmayan her sey burada
 * (salt okunur); kural 4: alt bantta sonraki adim dugmeleri (Gonderildi -> Onay geldi / Is emri ac -> Is emrine git).
 * Klasik gorunumdeki ust serit dugmelerinin tamami burada (eski-gorunum.tsx).
 */
import React from "react";
import Link from "next/link";
import { AlertTriangle, Ban, CheckCircle2, ClipboardCheck, Download, ExternalLink, Eye, FileText, Pencil, RotateCcw, Send, Share2, Trash2 } from "lucide-react";
import { ACCENT, BASARI, CARD_BG, CARD_BORDER, HATA, METIN, PAGE_BG, TEXT_MUTED, UYARI, alfa } from "@/lib/theme";
import { NAKLIYE_ETIKET } from "@/lib/ic-piyasa/siparis-formu";
import { fiyatMetni, tarihYazi, type SiparisFormuKaydi } from "@/lib/ic-piyasa/siparis-formu-olustur";
import { sonrakiAdim, tonYazi } from "@/lib/ic-piyasa/siparis-formu-gorunum";

function Kutu({ etiket, children }: { etiket: string; children: React.ReactNode }) {
  return (
    <div className="rounded-[10px] px-3 py-2.5 min-w-0" style={{ backgroundColor: PAGE_BG }}>
      <p className="text-xs" style={{ color: TEXT_MUTED }}>{etiket}</p>
      <div className="text-[15px] font-semibold tabular-nums mt-0.5 break-words">{children}</div>
    </div>
  );
}

function Bilgi({ etiket, deger, genis }: { etiket: string; deger: string | null | undefined; genis?: boolean }) {
  return (
    <div className={genis ? "col-span-2" : ""}>
      <dt className="text-xs" style={{ color: TEXT_MUTED }}>{etiket}</dt>
      <dd className="text-[13px] mt-0.5 break-words">{deger && deger.trim() ? deger : "—"}</dd>
    </div>
  );
}

function Baslik({ children }: { children: React.ReactNode }) {
  return <h3 className="text-sm font-semibold mb-2">{children}</h3>;
}

const zaman = (iso: string | null) => (iso ? new Date(iso).toLocaleString("tr-TR", { dateStyle: "short", timeStyle: "short" }) : null);

export function SiparisFormuDetayi({ f, ieNo }: { f: SiparisFormuKaydi; ieNo: string | null }) {
  const fiyat = f.birim_fiyat !== null && f.birim_fiyat !== "" ? `${fiyatMetni(f.birim_fiyat)} TL/kg ${f.kdv_dahil ? "KDV dahil" : "+ KDV"}` : "—";
  const odeme = f.odeme === "pesin" ? "Peşin" : f.odeme === "vadeli" ? `Vadeli ${f.vade_gun ?? "-"} gün` : "—";
  const ozellikler = (f.urun_ozellikleri || []).filter((o) => o.ad.trim() || o.deger.trim());
  const kosullar = (f.kosullar || []).filter((k) => k.trim());
  const durumMetni = f.durum === "onaylandi"
    ? `Onaylandı ${zaman(f.onay_zamani) || ""}${ieNo ? ` · ${ieNo}` : ""}. Değişiklikler iş emrinden yapılır.`
    : f.durum === "gonderildi" ? `Müşteriye gönderildi${f.gonderim_zamani ? ` (${zaman(f.gonderim_zamani)})` : ""}; onay bekleniyor.`
      : f.durum === "iptal" ? "İptal edildi. Yeniden açılırsa taslak olur." : "Taslak; PDF'i indirip müşteriye gönderin, sonra Gönderildi olarak işaretleyin.";

  return (
    <>
      <p className="text-[13px]" style={{ color: TEXT_MUTED }} data-testid="sf-durum-metni">{durumMetni}</p>
      {f.durum === "onaylandi" && !f.is_emri_id && (
        <div className="flex items-start gap-2 rounded-[10px] px-3 py-2.5 text-[13px]" style={{ backgroundColor: alfa(UYARI, 0.1), color: UYARI }} role="status">
          <AlertTriangle size={15} className="shrink-0 mt-0.5" aria-hidden="true" /> Bu formun iş emri silinmiş; alttan yeniden açılabilir.
        </div>
      )}
      {f.durum === "onaylandi" && f.is_emri_id && !f.imzali_form_yolu && (
        <div className="flex items-start gap-2 rounded-[10px] px-3 py-2.5 text-[13px]" style={{ backgroundColor: alfa(UYARI, 0.1), color: UYARI }} role="status" data-testid="sf-onayli-eksik">
          <AlertTriangle size={15} className="shrink-0 mt-0.5" aria-hidden="true" /> Müşterinin onaylı formu henüz eklenmedi.
        </div>
      )}

      <div className="grid grid-cols-3 gap-2">
        <Kutu etiket="Miktar">{tonYazi(f.miktar_kg)}</Kutu>
        <Kutu etiket="Fiyat">{fiyat}</Kutu>
        <Kutu etiket="Ödeme">{odeme}</Kutu>
      </div>

      <section>
        <Baslik>Alıcı</Baslik>
        <dl className="grid grid-cols-2 gap-x-4 gap-y-2.5">
          <Bilgi etiket="Firma" deger={f.alici_unvan} genis />
          <Bilgi etiket="Adres" deger={f.alici_adres} genis />
          <Bilgi etiket="Vergi dairesi" deger={f.alici_vergi_dairesi} />
          <Bilgi etiket="Vergi / T.C. no" deger={f.alici_vergi_no} />
          <Bilgi etiket="Yetkili" deger={f.alici_yetkili} />
          <Bilgi etiket="Telefon" deger={f.alici_telefon} />
          <Bilgi etiket="E-posta" deger={f.alici_eposta} genis />
        </dl>
      </section>

      <section>
        <Baslik>Ürün ve sevkiyat</Baslik>
        <dl className="grid grid-cols-2 gap-x-4 gap-y-2.5">
          <Bilgi etiket="Ürün" deger={f.urun} />
          <Bilgi etiket="Ambalaj" deger={f.ambalaj} />
          <Bilgi etiket="Nakliye" deger={f.nakliye ? NAKLIYE_ETIKET[f.nakliye] : null} />
          <Bilgi etiket="Teslim yeri" deger={f.teslim_yeri} />
          <Bilgi etiket="Teslim süresi" deger={f.teslim_suresi_gun !== null ? `${f.teslim_suresi_gun} gün` : null} />
          <Bilgi etiket="Form tarihi" deger={tarihYazi(f.form_tarihi)} />
          <Bilgi etiket="Sevk adresi" deger={f.sevk_adresi} genis />
        </dl>
        {ozellikler.length > 0 && (
          <div className="mt-3 overflow-hidden rounded-[10px] border" style={{ borderColor: CARD_BORDER }}>
            <table className="w-full text-[13px]">
              <tbody>
                {ozellikler.map((o, i) => (
                  <tr key={i} className={i ? "border-t" : ""} style={{ borderColor: CARD_BORDER }}>
                    <td className="px-3 py-1.5" style={{ color: TEXT_MUTED }}>{o.ad}</td>
                    <td className="px-3 py-1.5 font-medium">{o.deger}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {kosullar.length > 0 && (
        <details className="rounded-[10px] border px-3 py-2" style={{ borderColor: CARD_BORDER }}>
          <summary className="cursor-pointer text-sm font-semibold">Diğer koşullar ({kosullar.length} madde)</summary>
          <ol className="mt-2 list-decimal pl-5 space-y-1 text-[13px]">{kosullar.map((k, i) => <li key={i}>{k}</li>)}</ol>
        </details>
      )}
      {f.notlar && f.notlar.trim() && (
        <section>
          <Baslik>İç not</Baslik>
          <p className="text-[13px] whitespace-pre-wrap">{f.notlar}</p>
        </section>
      )}
      <p className="text-xs" style={{ color: TEXT_MUTED }}>
        Oluşturan {f.olusturan_email || "—"} · {zaman(f.olusturma)}{f.imzali_form_adi ? ` · Onaylı form: ${f.imzali_form_adi}` : ""}
      </p>
    </>
  );
}

export type FormEylemi = "duzenle" | "gonderildi" | "onay" | "onayli_ekle" | "iptal" | "yeniden_ac" | "sil" | "onizle" | "pdf" | "paylas";

/** Alt bant: birincil = sonraki adim (vurgulu), sonra diger islemler. Klasikteki ust serit dugmelerinin tamami. */
export function SiparisFormuEylemleri({ f, ieNo, paylasilabilir, eylem }: {
  f: SiparisFormuKaydi; ieNo: string | null; paylasilabilir: boolean; eylem: (t: FormEylemi) => void;
}) {
  const adim = sonrakiAdim(f);
  const birincil = "inline-flex items-center gap-1.5 h-10 px-4 rounded-[10px] text-sm font-semibold text-white hover:brightness-110";
  const ikincil = "inline-flex items-center gap-1.5 h-10 px-3.5 rounded-[10px] border text-sm hover:opacity-80";
  const ik = { borderColor: CARD_BORDER, color: METIN, backgroundColor: CARD_BG };
  const tehlike = { borderColor: alfa(HATA, 0.35), color: HATA, backgroundColor: CARD_BG };
  const acik = f.durum === "taslak" || f.durum === "gonderildi";
  const dugme = (t: FormEylemi, sinif: "b" | "i" | "t", ikon: React.ReactNode, metin: string, testId?: string) => (
    <button type="button" onClick={() => eylem(t)} className={sinif === "b" ? birincil : ikincil} data-testid={testId}
      style={sinif === "b" ? { backgroundColor: ACCENT } : sinif === "t" ? tehlike : ik}>{ikon} {metin}</button>
  );
  return (
    <>
      {f.durum === "taslak" && dugme("gonderildi", "b", <Send size={15} aria-hidden="true" />, "Gönderildi olarak işaretle", "sf-gonderildi")}
      {acik && dugme("onay", adim === "onay" ? "b" : "i", <ClipboardCheck size={15} aria-hidden="true" />, "Onay geldi · İş emri aç", "sf-onay-geldi")}
      {f.durum === "onaylandi" && f.is_emri_id && (
        <Link href={`/ic-piyasa/is-emirleri?is_emri=${encodeURIComponent(f.is_emri_id)}`} className={adim === "is_emri" ? birincil : ikincil}
          style={adim === "is_emri" ? { backgroundColor: ACCENT } : ik} data-testid="sf-is-emrine-git">
          <ExternalLink size={15} aria-hidden="true" /> {ieNo || "İş emri"}
        </Link>
      )}
      {adim === "onayli_ekle" && dugme("onayli_ekle", "b", <FileText size={15} aria-hidden="true" />, "Onaylı formu ekle", "sf-onayli-ekle-ac")}
      {adim === "is_emri_yeniden" && dugme("onay", "b", <ClipboardCheck size={15} aria-hidden="true" />, "İş emrini yeniden aç")}
      {f.durum === "onaylandi" && f.imzali_form_yolu && (
        <span className="inline-flex items-center gap-1.5 h-10 px-3 text-sm" style={{ color: BASARI }} title={f.imzali_form_adi || undefined}>
          <CheckCircle2 size={15} aria-hidden="true" /> Onaylı form eklendi
        </span>
      )}
      {f.durum === "iptal" && dugme("yeniden_ac", "b", <RotateCcw size={15} aria-hidden="true" />, "Yeniden aç")}
      {acik && dugme("duzenle", "i", <Pencil size={15} aria-hidden="true" />, "Düzenle", "sf-duzenle")}
      {dugme("onizle", "i", <Eye size={15} aria-hidden="true" />, "Önizle")}
      {dugme("pdf", "i", <Download size={15} aria-hidden="true" />, "PDF", "sf-pdf")}
      {paylasilabilir && dugme("paylas", "i", <Share2 size={15} aria-hidden="true" />, "Paylaş")}
      {acik && dugme("iptal", "t", <Ban size={15} aria-hidden="true" />, "İptal")}
      {(f.durum === "taslak" || f.durum === "iptal") && dugme("sil", "t", <Trash2 size={15} aria-hidden="true" />, "Sil", "sf-sil")}
    </>
  );
}
