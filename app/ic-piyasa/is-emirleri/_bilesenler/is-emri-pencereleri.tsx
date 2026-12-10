"use client";

/**
 * Is Emirleri yeni gorunum - pencereler (Faz 2, 05.12.2026).
 * Onay pencereleri + bugunku formlar (Is Emri formu, Siparis Formundan Ac, Sistem oncesi arac, Devir). Bunlar acik tema
 * alaninin DISINDA cizilir: henuz donusmedikleri icin bugunku koyu halleriyle acilir (karar 3). z-50 ile detay
 * cekmecesinin (z-40) ustunde kalirlar. Metinler klasik gorunumle ayni.
 */
import React, { useState } from "react";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { IcIsEmriForm } from "@/components/ic-is-emri-form";
import { IcSiparisFormuPenceresi } from "@/components/ic-siparis-formu-penceresi";
import { IcGecmisSevkPenceresi, type GecmisSevkEmri } from "@/components/ic-gecmis-sevk-penceresi";
import { IcDevirPenceresi } from "@/components/ic-devir-penceresi";
import { IcSevkPdfEklePenceresi } from "@/components/ic-sevk-pdf-ekle";
import { kgYazi, yuklenenKg, type IcDevir, type IcIsEmri, type IcSevk } from "@/lib/ic-piyasa/is-emri";
import type { SiparisEki } from "@/lib/ic-piyasa/siparis-formu";
import type { DurumHedefi, EmirSatiri } from "@/lib/ic-piyasa/is-emri-veri";
import type { IsEmirleriDurumu } from "./use-is-emirleri";

export function usePencereler() {
  const [formAcik, setFormAcik] = useState(false);
  const [duzenlenen, setDuzenlenen] = useState<IcIsEmri | null>(null);
  const [onDolum, setOnDolum] = useState<{ musteriId: string; ek: SiparisEki } | null>(null);
  const [siparisPencere, setSiparisPencere] = useState(false);
  const [durumIslem, setDurumIslem] = useState<{ emir: EmirSatiri; hedef: DurumHedefi } | null>(null);
  const [silinecekSevk, setSilinecekSevk] = useState<IcSevk | null>(null);
  const [gecmisEmir, setGecmisEmir] = useState<GecmisSevkEmri | null>(null);
  const [devirKaynak, setDevirKaynak] = useState<EmirSatiri | null>(null);
  const [geriAlinacak, setGeriAlinacak] = useState<IcDevir | null>(null);
  const [pdfEmir, setPdfEmir] = useState<{ id: string; is_emri_no: string } | null>(null);
  return {
    formAcik, duzenlenen, onDolum, siparisPencere, durumIslem, silinecekSevk, gecmisEmir, devirKaynak, geriAlinacak, pdfEmir,
    setFormAcik, setDuzenlenen, setOnDolum, setSiparisPencere, setDurumIslem, setSilinecekSevk, setGecmisEmir, setDevirKaynak, setGeriAlinacak, setPdfEmir,
    yeniForm: () => { setDuzenlenen(null); setOnDolum(null); setFormAcik(true); },
    duzenle: (e: IcIsEmri) => { setOnDolum(null); setDuzenlenen(e); setFormAcik(true); },
  };
}
export type Pencereler = ReturnType<typeof usePencereler>;

/** Kapatma onayi metni: yuklenen / hedef + musteri mesaji bilgisi (klasikle ayni). */
function kapatmaAciklamasi(e: EmirSatiri, ss: IcSevk[]): string {
  const kg = yuklenenKg(e, ss);
  const hedef = e.hedef_tur === "kg" ? (e.hedef_kg !== null ? kgYazi(Number(e.hedef_kg)) : "-") : `${e.hedef_arac ?? "-"} araç`;
  const durum = e.hedef_tur === "kg" ? `Yüklenen ${kgYazi(kg)} / hedef ${hedef}.` : `Yüklenen ${ss.length} araç / hedef ${hedef}.`;
  const mesaj = ss.length ? " Müşteriye “Siparişiniz tamamlandı” mesajı Bildirimler'e hazırlanır." : " Araç yüklenmediği için müşteriye mesaj hazırlanmaz.";
  return `${durum}${mesaj} İş emri Kantar Panelinden kalkar; gerekirse yeniden açabilirsiniz.`;
}

export function IsEmriPencereleri({ d, p }: { d: IsEmirleriDurumu; p: Pencereler }) {
  const di = p.durumIslem;
  const ssDi = di ? d.sevkMap.get(di.emir.id) || [] : [];
  return (
    <>
      <IcIsEmriForm
        acik={p.formAcik}
        kapat={() => { p.setFormAcik(false); p.setOnDolum(null); d.setVarsayilanGemi(null); }}
        kaydedildi={() => { p.setFormAcik(false); p.setOnDolum(null); d.setVarsayilanGemi(null); d.getir(); }}
        musteriler={d.musteriler}
        duzenlenen={p.duzenlenen}
        sevkVar={!!p.duzenlenen && (d.sevkMap.get(p.duzenlenen.id)?.length ?? 0) > 0}
        onDolum={p.duzenlenen ? null : p.onDolum}
        varsayilanGemiId={p.duzenlenen ? null : d.varsayilanGemi}
      />

      <IcSiparisFormuPenceresi
        acik={p.siparisPencere}
        kapat={() => p.setSiparisPencere(false)}
        musteriler={d.musteriler}
        musterilerDegisti={d.getir}
        devam={(musteriId, ek) => { p.setSiparisPencere(false); p.setDuzenlenen(null); p.setOnDolum({ musteriId, ek }); p.setFormAcik(true); }}
        acildi={() => { p.setSiparisPencere(false); d.getir(); }}
      />

      {p.gecmisEmir && d.companyId && (
        <IcGecmisSevkPenceresi emir={p.gecmisEmir} companyId={d.companyId}
          onKapat={() => p.setGecmisEmir(null)}
          onKaydedildi={() => { p.setGecmisEmir(null); d.getir(); }} />
      )}

      {p.pdfEmir && (
        <IcSevkPdfEklePenceresi emir={p.pdfEmir} sevkler={d.sevkMap.get(p.pdfEmir.id) || []}
          kapat={() => p.setPdfEmir(null)} eklendi={d.getir} />
      )}

      <ConfirmDialog
        open={!!di}
        onOpenChange={(o) => !o && p.setDurumIslem(null)}
        title={
          di?.hedef === "tamamen_sil" ? `${di.emir.is_emri_no} tamamen silinsin mi?`
          : di?.hedef === "sil" ? `${di.emir.is_emri_no} silinsin mi?`
          : di?.hedef === "tamamlandi" ? `${di.emir.is_emri_no} kapatılsın mı?`
          : di?.hedef === "iptal" ? `${di.emir.is_emri_no} iptal edilsin mi?`
          : `${di?.emir.is_emri_no || ""} yeniden açılsın mı?`
        }
        description={
          di?.hedef === "tamamen_sil" ? `İptal edilmiş iş emri, ${ssDi.length} araç kaydı, irsaliye PDF'leri ve bildirimleriyle kalıcı olarak silinir. Geri alınamaz.`
          : di?.hedef === "sil" ? "Sevk girilmemiş iş emri kalıcı olarak silinir."
          : di?.hedef === "tamamlandi" ? kapatmaAciklamasi(di.emir, ssDi)
          : di?.hedef === "iptal" ? "İş emri iptal edilir ve Kantar Panelinden kalkar. Girilmiş sevkler kayıtlı kalır."
          : "İş emri tekrar açık olur ve Kantar Panelinde görünür."
        }
        confirmLabel={di?.hedef === "sil" || di?.hedef === "tamamen_sil" ? "Sil" : "Onayla"}
        cancelLabel="Vazgeç"
        destructive={di?.hedef === "sil" || di?.hedef === "tamamen_sil" || di?.hedef === "iptal"}
        loading={d.isleniyor}
        onConfirm={async () => { if (di && await d.durumUygula(di.emir, di.hedef)) p.setDurumIslem(null); }}
      />

      {p.devirKaynak && (() => {
        const k = p.devirKaynak;
        const ss = d.sevkMap.get(k.id) || [];
        const fazla = Math.round((yuklenenKg(k, ss) - Number(k.hedef_kg || 0)) * 100) / 100;
        const urun = k.urun.trim().toLocaleLowerCase("tr");
        const adaylar = d.emirler
          .filter((x) => x.id !== k.id && x.durum === "acik" && x.hedef_tur === "kg" && x.musteri_id === k.musteri_id && x.urun.trim().toLocaleLowerCase("tr") === urun)
          .map((x) => ({ id: x.id, is_emri_no: x.is_emri_no, hedefKg: Number(x.hedef_kg || 0), yuklenenKg: yuklenenKg(x, d.sevkMap.get(x.id) || []) }));
        return (
          <IcDevirPenceresi
            kaynak={{ id: k.id, is_emri_no: k.is_emri_no, musteri: k.ic_musteriler?.kisa_ad || k.ic_musteriler?.unvan || "-", urun: k.urun, fazlaKg: fazla }}
            adaylar={adaylar}
            onKapat={() => p.setDevirKaynak(null)}
            onKaydedildi={() => { p.setDevirKaynak(null); d.getir(); }} />
        );
      })()}

      <ConfirmDialog
        open={!!p.geriAlinacak}
        onOpenChange={(o) => !o && p.setGeriAlinacak(null)}
        title="Devir geri alınsın mı?"
        description={p.geriAlinacak ? `${kgYazi(Number(p.geriAlinacak.miktar_kg))} ${d.emirler.find((x) => x.id === p.geriAlinacak!.kaynak_id)?.is_emri_no || ""} → ${d.emirler.find((x) => x.id === p.geriAlinacak!.hedef_id)?.is_emri_no || ""} devri geri alınır; miktar kaynak siparişe döner.` : ""}
        confirmLabel="Geri al"
        cancelLabel="Vazgeç"
        destructive
        loading={d.isleniyor}
        onConfirm={async () => { if (p.geriAlinacak && await d.devirGeriAl(p.geriAlinacak)) p.setGeriAlinacak(null); }}
      />

      <ConfirmDialog
        open={!!p.silinecekSevk}
        onOpenChange={(o) => !o && p.setSilinecekSevk(null)}
        title="Sevk silinsin mi?"
        description={`${p.silinecekSevk?.plaka || ""} · ${kgYazi(p.silinecekSevk ? Number(p.silinecekSevk.net_kg) : null)} · ${p.silinecekSevk?.irsaliye_no || ""} kaydı ve irsaliye PDF'i silinir. Sadece hatalı girişleri silin.`}
        confirmLabel="Sil"
        cancelLabel="Vazgeç"
        destructive
        loading={d.isleniyor}
        onConfirm={async () => { if (p.silinecekSevk && await d.sevkSil(p.silinecekSevk)) p.setSilinecekSevk(null); }}
      />
    </>
  );
}
