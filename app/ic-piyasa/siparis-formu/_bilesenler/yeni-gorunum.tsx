"use client";

/**
 * Ic Piyasa - Siparis Formu YENI GORUNUM (Faz 2 adim 2, 08.12.2026). Acik tema + Master-Detail, 5 kural:
 *  1) form ana ekranda yok: "+ Yeni Sipariş Formu" / "Düzenle" genis form cekmecesinde
 *  2) satirda 5 bilgi; ayrinti sagdan acilan detay cekmecesinde (telefonda tam sayfa)
 *  3) canli sayili durum sekmeleri (Açık · Onay bekliyor · Onaylandı · Onaylı form eksik · İptal · Tümü)
 *  4) cekmecenin alt bandinda sonraki adim (Gönderildi -> Onay geldi · İş emri aç -> İş emrine git)
 *  5) her dosya 600 satirin altinda (_bilesenler/)
 * Klasik gorunumdeki her islev korunur (kontrol listesi: docs/claude/ic-piyasa.md "Sipariş Formu yeni görünüm").
 */
import React from "react";
import { useRouter } from "next/navigation";
import { FileSignature, RefreshCw, Rows3 } from "lucide-react";
import AppShell from "@/components/app-shell";
import { IcPiyasaSekmeler } from "@/components/ic-piyasa-sekmeler";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { IcOnayliFormEklePenceresi, IcSiparisFormuOnayPenceresi } from "@/components/ic-siparis-formu-onay";
import { BosDurum, DetayCekmecesi, DurumSekmeleri, EkranBasligi, FiltreBari, IkincilDugme, Iskelet, Rozet, TemaKapsami, type DurumSekmesi } from "@/components/ua";
import { CARD_BG, CARD_BORDER } from "@/lib/theme";
import { useToast } from "@/lib/toast-context";
import { durumRozeti, type SiparisFormuSekmesi } from "@/lib/ic-piyasa/siparis-formu-gorunum";
import { tarihYazi } from "@/lib/ic-piyasa/siparis-formu-olustur";
import { useSiparisFormlari } from "./use-siparis-formlari";
import { SiparisFormuListesi } from "./siparis-formu-listesi";
import { SiparisFormuDetayi, SiparisFormuEylemleri, type FormEylemi } from "./siparis-formu-detayi";
import { SiparisFormuFormu } from "./siparis-formu-formu";

export function SiparisFormuYeniGorunum({ klasigeGec }: { klasigeGec: () => void }) {
  const d = useSiparisFormlari();
  const router = useRouter();
  const { showToast } = useToast();

  if (!d.authLoading && !d.yetkili) {
    return (
      <AppShell>
        <TemaKapsami acik>
          <EkranBasligi ust="İç Piyasa" baslik="Sipariş Formu" aciklama="Bu bölüm için İç Piyasa yetkisi gerekir." />
          <IcPiyasaSekmeler />
        </TemaKapsami>
      </AppShell>
    );
  }

  const sekmeler: DurumSekmesi<SiparisFormuSekmesi>[] = [
    { anahtar: "acik", etiket: "Açık", sayi: d.sayilar.acik, title: "Taslak ve onay bekleyen formlar" },
    { anahtar: "gonderildi", etiket: "Onay bekliyor", sayi: d.sayilar.gonderildi, title: "Müşteriye gönderildi, onay bekleniyor" },
    { anahtar: "onaylandi", etiket: "Onaylandı", sayi: d.sayilar.onaylandi, title: "Onay geldi, iş emri açıldı" },
    { anahtar: "onayli_eksik", etiket: "Onaylı form eksik", sayi: d.sayilar.onayli_eksik, dikkat: true, title: "İş emri açılmış ama müşterinin onaylı formu eklenmemiş" },
    { anahtar: "iptal", etiket: "İptal", sayi: d.sayilar.iptal },
    { anahtar: "tumu", etiket: "Tümü", sayi: d.sayilar.tumu },
  ];

  const f = d.secili;
  const ieNo = f?.is_emri_id ? d.isEmirNo[f.is_emri_id] || null : null;
  const rozet = f ? durumRozeti(f) : null;
  const ozet = `${d.liste.length} form · ${d.sayilar.gonderildi} onay bekliyor`;

  const eylem = (t: FormEylemi) => {
    if (!f) return;
    if (t === "duzenle") d.duzenle(f);
    else if (t === "gonderildi") void d.durumYaz(f, "gonderildi", `${f.form_no} gönderildi olarak işaretlendi.`);
    else if (t === "onay") d.setOnayFormu(f);
    else if (t === "onayli_ekle") d.setOnayliEkleFormu(f);
    else if (t === "iptal") d.setOnaylanacak({ tur: "iptal", form: f });
    else if (t === "sil") d.setOnaylanacak({ tur: "sil", form: f });
    else if (t === "yeniden_ac") void d.durumYaz(f, "taslak", `${f.form_no} yeniden açıldı (taslak).`);
    else if (t === "onizle") void d.pdfOnizle(f);
    else if (t === "pdf") void d.pdfIndir(f);
    else if (t === "paylas") void d.paylas(f);
  };

  const o = d.onaylanacak;
  return (
    <AppShell>
      <TemaKapsami acik>
        <EkranBasligi
          ust="İç Piyasa"
          baslik="Sipariş Formu"
          aciklama="Sipariş formunu hazırlayın, PDF'ini müşteriye gönderin; onay gelince iş emri tek adımda açılır. Ayrıntı için satıra tıklayın."
          yeni={{ etiket: "Yeni Sipariş Formu", onClick: d.yeniForm, testId: "sf-yeni" }}
          ekEylemler={<>
            <IkincilDugme onClick={klasigeGec} title="Bugünkü (klasik) görünüme dön" testId="klasik-gorunum"><Rows3 size={15} aria-hidden="true" /> Klasik görünüm</IkincilDugme>
            <IkincilDugme onClick={() => { void d.yukle(); }} title="Yenile" etiket="Yenile"><RefreshCw size={15} aria-hidden="true" /></IkincilDugme>
          </>}
        />
        <IcPiyasaSekmeler />

        <section aria-label="Sipariş formları" className="rounded-[14px] border overflow-hidden" style={{ backgroundColor: CARD_BG, borderColor: CARD_BORDER }} data-testid="sf-liste">
          <DurumSekmeleri etiket="Duruma göre" sekmeler={sekmeler} secili={d.sekme} sec={d.setSekme} />
          <FiltreBari arama={d.arama} setArama={d.setArama} yerTutucu="Form no, müşteri, ürün ya da iş emri no" ozet={ozet} />
          {d.yukleniyor ? <Iskelet /> : d.liste.length === 0 ? (
            <BosDurum ikon={<FileSignature size={30} />} baslik={d.formlar.length === 0 ? "Henüz sipariş formu yok." : "Bu durumda form yok."}
              aciklama={d.arama ? "Aramayı temizleyip tekrar deneyin." : d.formlar.length === 0 ? "Sağ üstten ilk formu hazırlayın." : undefined} />
          ) : (
            <SiparisFormuListesi liste={d.liste} isEmirNo={d.isEmirNo} seciliId={d.seciliId} sec={d.setSeciliId} />
          )}
        </section>

        <DetayCekmecesi
          acik={!!f && !d.formAcik}
          kapat={() => d.setSeciliId(null)}
          testId="sf-detay"
          ust={f && rozet ? <>
            <span className="tabular-nums">{f.form_no}</span>
            <Rozet ton={rozet.ton}>{rozet.etiket}</Rozet>
            {ieNo && <Rozet ton="bilgi">{ieNo}</Rozet>}
          </> : undefined}
          baslik={f?.alici_unvan || "-"}
          altBaslik={f ? [f.urun, tarihYazi(f.form_tarihi)].filter(Boolean).join(" · ") : undefined}
          alt={f ? <SiparisFormuEylemleri f={f} ieNo={ieNo} paylasilabilir={d.paylasilabilir} eylem={eylem} /> : undefined}
        >
          {f && <SiparisFormuDetayi f={f} ieNo={ieNo} />}
        </DetayCekmecesi>

        <SiparisFormuFormu d={d} />
      </TemaKapsami>

      <ConfirmDialog
        open={o !== null}
        onOpenChange={(a) => { if (!a) d.setOnaylanacak(null); }}
        title={o?.tur === "sil" ? "Form silinsin mi?" : "Form iptal edilsin mi?"}
        description={o ? (o.tur === "sil" ? `${o.form.form_no} kalıcı olarak silinecek.` : `${o.form.form_no} iptal edilecek; iş emri açılamaz. Sonradan "Yeniden aç" ile geri alınabilir.`) : ""}
        confirmLabel={o?.tur === "sil" ? "Evet, Sil" : "Evet, İptal Et"}
        cancelLabel="Vazgeç"
        destructive
        onConfirm={() => {
          if (!o) return;
          d.setOnaylanacak(null);
          if (o.tur === "sil") void d.sil(o.form);
          else void d.durumYaz(o.form, "iptal", `${o.form.form_no} iptal edildi.`);
        }}
      />

      <IcOnayliFormEklePenceresi
        acik={!!d.onayliEkleFormu}
        kapat={() => d.setOnayliEkleFormu(null)}
        form={d.onayliEkleFormu}
        eklendi={async () => { d.setOnayliEkleFormu(null); await d.yukle(); }}
      />

      <IcSiparisFormuOnayPenceresi
        acik={!!d.onayFormu}
        kapat={() => d.setOnayFormu(null)}
        form={d.onayFormu}
        musteriler={d.musteriler}
        musterilerDegisti={d.musterileriYenile}
        gelenUygula={(ok) => { const hedef = d.onayFormu; d.setOnayFormu(null); if (hedef) d.onayDegerleriniUygula(hedef, ok); }}
        acildi={async (no, id) => {
          d.setOnayFormu(null);
          showToast(`${no} iş emri açıldı. İş Emirleri'ne yönlendiriliyorsunuz.`, "success");
          await d.yukle();
          router.push(`/ic-piyasa/is-emirleri?is_emri=${encodeURIComponent(id)}`);
        }}
      />
    </AppShell>
  );
}
