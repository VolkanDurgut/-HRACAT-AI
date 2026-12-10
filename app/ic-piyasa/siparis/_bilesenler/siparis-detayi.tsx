"use client";

/**
 * IC PIYASA SIPARIS DETAY SAYFASI (08.12.2026). Kullanici: "Yine ihracattaki gibi bir detay bolumu yer alacak ...
 * kullanici hemen 1-2, en fazla 3 adimda buyuk sonuca ulasabilmeli."
 * Ihracat dosyasinin (/dosya/[id]) karsiligi; kayit = is emri. Ust: musteri, asama adimlari ve "sonraki adim"
 * dugmeleri (Is Emirleri cekmecesiyle AYNI bilesenler ve eylemler). Sekmeler: Araclar ve yukleme · Siparis bilgileri ·
 * Evraklar · Gecmis. Veri ve islemler useIsEmirleri / usePencereler (Is Emirleri ile ortak; yeni sorgu yok).
 */
import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertCircle, ArrowLeft, ClipboardList, RefreshCw } from "lucide-react";
import { IcPiyasaSekmeler } from "@/components/ic-piyasa-sekmeler";
import { BosDurum, DurumSekmeleri, IkincilDugme, Iskelet, Rozet, type DurumSekmesi } from "@/components/ua";
import { CARD_BG, CARD_BORDER, HATA, METIN, TEXT_MUTED, alfa } from "@/lib/theme";
import { adresParametresi, adresiGuncelle } from "@/lib/url-durumu";
import { gunAyYil } from "@/lib/ic-piyasa/siparis-formu";
import { durumRozeti, emirHesabi, farkVar } from "@/lib/ic-piyasa/is-emri-gorunum";
import { useIsEmirleri } from "../../is-emirleri/_bilesenler/use-is-emirleri";
import { IsEmriPencereleri, usePencereler } from "../../is-emirleri/_bilesenler/is-emri-pencereleri";
import { IsEmriAraclari, IsEmriDevirleri, IsEmriEylemleri, IsEmriOzeti, IsEmriSiparisBilgileri, IsEmriUyarilari, type DetayEylemi } from "../../is-emirleri/_bilesenler/is-emri-detayi";
import { SiparisEvraklari, SiparisGecmisi, evrakSayisi, siparisOlaylari } from "./siparis-evraklari";

type Sekme = "araclar" | "bilgiler" | "evraklar" | "gecmis";
const SEKMELER: Sekme[] = ["araclar", "bilgiler", "evraklar", "gecmis"];

export function SiparisDetayi({ id }: { id: string }) {
  const d = useIsEmirleri();
  const p = usePencereler();
  const router = useRouter();
  const [sekme, setSekmeDurumu] = useState<Sekme>(() => {
    const s = adresParametresi("sekme") as Sekme | null;
    return s && SEKMELER.includes(s) ? s : "araclar";
  });
  const setSekme = (s: Sekme) => { setSekmeDurumu(s); adresiGuncelle({ sekme: s === "araclar" ? null : s }); };

  const e = d.emirler.find((x) => x.id === id) || null;
  // Silinen siparis: listeye don (Sil / Tamamen sil sonrasi)
  const gorulmus = useRef(false);
  useEffect(() => {
    if (e) gorulmus.current = true;
    else if (gorulmus.current && !d.yukleniyor) router.push("/ic-piyasa/is-emirleri");
  }, [e, d.yukleniyor, router]);

  if (!d.authLoading && !d.yetkili) {
    return <p className="text-sm" style={{ color: TEXT_MUTED }}>Bu bölüm için İç Piyasa yetkisi gerekir.</p>;
  }

  const ss = e ? d.sevkMap.get(e.id) || [] : [];
  const h = e ? emirHesabi(e, ss, d.kantarBekleyen?.get(e.id)) : null;
  const rozet = e && h ? durumRozeti(e, h, farkVar(e, ss), ss) : null;
  const bildirim = e ? d.bildirimMap.get(e.id) : undefined;
  const devirler = e ? d.devirler.filter((x) => x.kaynak_id === e.id || x.hedef_id === e.id) : [];

  const eylem = (t: DetayEylemi) => {
    if (!e) return;
    if (t === "kapat") p.setDurumIslem({ emir: e, hedef: "tamamlandi" });
    else if (t === "iptal") p.setDurumIslem({ emir: e, hedef: "iptal" });
    else if (t === "yeniden_ac") p.setDurumIslem({ emir: e, hedef: "acik" });
    else if (t === "sil") p.setDurumIslem({ emir: e, hedef: "sil" });
    else if (t === "tamamen_sil") p.setDurumIslem({ emir: e, hedef: "tamamen_sil" });
    else if (t === "duzenle") p.duzenle(e);
    else if (t === "gecmis_arac") p.setGecmisEmir({ id: e.id, is_emri_no: e.is_emri_no, urun: e.urun, musteri: e.ic_musteriler?.unvan || "-" });
    else if (t === "pdf_ekle") p.setPdfEmir({ id: e.id, is_emri_no: e.is_emri_no });
    else if (t === "devir") p.setDevirKaynak(e);
  };

  const sekmeler: DurumSekmesi<Sekme>[] = [
    { anahtar: "araclar", etiket: "Araçlar ve yükleme", sayi: ss.length },
    { anahtar: "bilgiler", etiket: "Sipariş bilgileri" },
    { anahtar: "evraklar", etiket: "Evraklar", sayi: e ? evrakSayisi(e, ss) : undefined },
    { anahtar: "gecmis", etiket: "Geçmiş" },
  ];

  // Kabuk (AppShell) sayfada: app/ic-piyasa/siparis/[id]/page.tsx (kalici kabuk listesi dosyadan dogrulanir)
  return (
    <>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <Link href="/ic-piyasa/is-emirleri" className="inline-flex items-center gap-1.5 text-sm hover:underline" style={{ color: TEXT_MUTED }}>
          <ArrowLeft size={15} aria-hidden="true" /> İş Emirleri
        </Link>
        <span className="ml-auto" />
        <IkincilDugme onClick={d.getir} title="Yenile" etiket="Yenile"><RefreshCw size={15} aria-hidden="true" /></IkincilDugme>
      </div>
      <IcPiyasaSekmeler />

      {d.okumaHatasi && (
        <div className="mb-4 flex items-center justify-between gap-3 rounded-[12px] border px-4 py-3 text-sm" style={{ borderColor: alfa(HATA, 0.35), backgroundColor: alfa(HATA, 0.08), color: HATA }} role="alert">
          <span className="flex items-center gap-2"><AlertCircle size={16} aria-hidden="true" /> Veriler okunamadı: {d.okumaHatasi}</span>
          <button type="button" onClick={d.getir} className="underline font-semibold">Yeniden dene</button>
        </div>
      )}

      {!e ? (
        <section className="rounded-[14px] border overflow-hidden" style={{ backgroundColor: CARD_BG, borderColor: CARD_BORDER }}>
          {d.yukleniyor ? <Iskelet satir={4} /> : (
            <BosDurum ikon={<ClipboardList size={30} />} baslik="Sipariş bulunamadı." aciklama="Silinmiş ya da bu şirkete ait olmayan bir kayıt olabilir."
              eylem={<Link href="/ic-piyasa/is-emirleri" className="underline text-sm" style={{ color: METIN }}>İş Emirleri’ne dön</Link>} />
          )}
        </section>
      ) : h && rozet && (
        <div className="flex flex-col gap-5" data-testid="siparis-detay">
          <header className="rounded-[14px] border px-5 py-4 flex flex-col gap-4" style={{ backgroundColor: CARD_BG, borderColor: CARD_BORDER, color: METIN }}>
            <div className="flex flex-wrap items-start gap-3">
              <div className="min-w-0 flex-1 flex flex-col gap-1">
                <div className="flex flex-wrap items-center gap-2 text-[13px]" style={{ color: TEXT_MUTED }}>
                  <span className="tabular-nums">{e.is_emri_no}</span>
                  <Rozet ton={rozet.ton}>{rozet.etiket}</Rozet>
                  {e.gemi_id && <Rozet ton="bilgi">{d.gemiAdlari[e.gemi_id] || "Gemi"}</Rozet>}
                </div>
                <h1 className="text-[24px] leading-tight font-bold break-words">{e.ic_musteriler?.unvan || "-"}</h1>
                <p className="text-sm" style={{ color: TEXT_MUTED }}>{[e.urun, e.teslim, e.siparis_tarihi ? `Sipariş ${gunAyYil(e.siparis_tarihi)}` : null].filter(Boolean).join(" · ")}</p>
              </div>
            </div>
            <IsEmriUyarilari e={e} ss={ss} h={h} bildirim={bildirim} kantarPlakalar={d.kantarBekleyen?.get(e.id)?.plakalar ?? []} />
            <IsEmriOzeti e={e} ss={ss} h={h} bildirim={bildirim} />
            <div className="flex flex-wrap items-center gap-2 border-t pt-4" style={{ borderColor: CARD_BORDER }} data-testid="siparis-eylemleri">
              <IsEmriEylemleri e={e} ss={ss} h={h} eylem={eylem} />
            </div>
          </header>

          <section className="rounded-[14px] border overflow-hidden" style={{ backgroundColor: CARD_BG, borderColor: CARD_BORDER, color: METIN }}>
            <DurumSekmeleri etiket="Sipariş bölümleri" sekmeler={sekmeler} secili={sekme} sec={setSekme} />
            <div className="px-5 py-5 flex flex-col gap-5">
              {sekme === "araclar" && (
                <>
                  <IsEmriAraclari e={e} ss={ss} h={h} isleniyor={d.isleniyor} belgeAc={d.belgeAc} cikisIsle={d.cikisIsle} sevkSilIste={p.setSilinecekSevk} />
                  <IsEmriDevirleri e={e} devirler={devirler} emirler={d.emirler} devirGeriAlIste={p.setGeriAlinacak} />
                </>
              )}
              {sekme === "bilgiler" && <IsEmriSiparisBilgileri e={e} belgeAc={d.belgeAc} takipKopyala={d.takipKopyala} katlanir={false} />}
              {sekme === "evraklar" && <SiparisEvraklari e={e} ss={ss} belgeAc={d.belgeAc} />}
              {sekme === "gecmis" && <SiparisGecmisi e={e} olaylar={siparisOlaylari(e, ss, devirler, d.emirler, bildirim?.alindi)} takipKopyala={d.takipKopyala} />}
            </div>
          </section>
        </div>
      )}

      <IsEmriPencereleri d={d} p={p} />
    </>
  );
}
