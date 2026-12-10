"use client";

/**
 * Ic Piyasa - Is Emirleri YENI GORUNUM (Faz 2 pilotu, 05.12.2026). Acik tema + Master-Detail, 5 kural:
 *  1) form ana ekranda yok: "+ Yeni İş Emri" / "Sipariş formundan aç" pencerede
 *  2) satirda 5 bilgi; ayrinti sagdan acilan detay cekmecesinde (telefonda tam sayfa)
 *  3) canli sayili durum sekmeleri (Açık · Kapatmaya hazır · Eksik/Fazla · Tamamlandı · İptal · Tümü)
 *  4) cekmecenin alt bandinda sonraki adim dugmeleri (kapat, siparis formu, devir...)
 *  5) her dosya 600 satirin altinda (_bilesenler/)
 * Klasik gorunumdeki her islev korunur (kontrol listesi: docs/claude/ic-piyasa.md "İş Emirleri yeni görünüm").
 */
import React, { useEffect } from "react";
import { AlertCircle, ClipboardList, FileInput, RefreshCw, Rows3 } from "lucide-react";
import AppShell from "@/components/app-shell";
import { IcPiyasaSekmeler } from "@/components/ic-piyasa-sekmeler";
import { BosDurum, DetayCekmecesi, DurumSekmeleri, EkranBasligi, FiltreBari, IkincilDugme, Iskelet, Rozet, TemaKapsami, type DurumSekmesi } from "@/components/ua";
import { CARD_BG, CARD_BORDER, HATA, alfa } from "@/lib/theme";
import { kgYazi, yuklenenKg } from "@/lib/ic-piyasa/is-emri";
import { gunAyYil } from "@/lib/ic-piyasa/siparis-formu";
import { durumRozeti, emirHesabi, farkVar, type IsEmriSekmesi } from "@/lib/ic-piyasa/is-emri-gorunum";
import { useIsEmirleri } from "./use-is-emirleri";
import { IsEmriListesi } from "./is-emri-listesi";
import { IsEmriDetayi, IsEmriEylemleri, type DetayEylemi } from "./is-emri-detayi";
import { IsEmriPencereleri, usePencereler } from "./is-emri-pencereleri";

export function IsEmirleriYeniGorunum({ klasigeGec }: { klasigeGec: () => void }) {
  const d = useIsEmirleri();
  const p = usePencereler();

  // ?gemi=<id> (Gemi sayfasindan): yeni is emri formu gemi secili acilir
  const { varsayilanGemi } = d;
  const { setOnDolum, setDuzenlenen, setFormAcik } = p;
  useEffect(() => {
    if (!varsayilanGemi) return;
    setDuzenlenen(null); setOnDolum(null); setFormAcik(true);
  }, [varsayilanGemi, setDuzenlenen, setOnDolum, setFormAcik]);

  const sekmeler: DurumSekmesi<IsEmriSekmesi>[] = [
    { anahtar: "acik", etiket: "Açık", sayi: d.sayilar.acik },
    { anahtar: "hazir", etiket: "Kapatmaya hazır", sayi: d.sayilar.hazir, title: "Hedefe ulaşmış (irsaliyeli ≥ %98) ama hâlâ açık" },
    { anahtar: "fark", etiket: "Eksik / Fazla", sayi: d.sayilar.fark, dikkat: true, title: "Tamamlanan ama hedeften ±%1 dışında kapanan" },
    { anahtar: "tamamlandi", etiket: "Tamamlandı", sayi: d.sayilar.tamamlandi },
    { anahtar: "iptal", etiket: "İptal", sayi: d.sayilar.iptal },
    { anahtar: "tumu", etiket: "Tümü", sayi: d.sayilar.tumu },
  ];

  const bugun = new Date().toLocaleDateString("en-CA", { timeZone: "Europe/Istanbul" });
  const bugunSevk = d.sevkler.filter((s) => new Date(s.olusturma).toLocaleDateString("en-CA", { timeZone: "Europe/Istanbul" }) === bugun);
  const acikYuklenen = d.emirler.filter((e) => e.durum === "acik").reduce((t, e) => t + yuklenenKg(e, d.sevkMap.get(e.id) || []), 0);
  const ozet = `${d.liste.length} iş emri · bugün ${bugunSevk.length} araç (${kgYazi(bugunSevk.reduce((t, s) => t + Number(s.net_kg), 0))}) · açıklarda ${kgYazi(acikYuklenen)}`;

  const e = d.secili;
  const ss = e ? d.sevkMap.get(e.id) || [] : [];
  const h = e ? emirHesabi(e, ss, d.kantarBekleyen?.get(e.id)) : null;
  const rozet = e && h ? durumRozeti(e, h, farkVar(e, ss), ss) : null;

  const eylem = (t: DetayEylemi) => {
    if (!e) return;
    if (t === "kapat") p.setDurumIslem({ emir: e, hedef: "tamamlandi" });
    else if (t === "iptal") p.setDurumIslem({ emir: e, hedef: "iptal" });
    else if (t === "yeniden_ac") p.setDurumIslem({ emir: e, hedef: "acik" });
    else if (t === "sil") p.setDurumIslem({ emir: e, hedef: "sil" });
    else if (t === "tamamen_sil") p.setDurumIslem({ emir: e, hedef: "tamamen_sil" });
    else if (t === "duzenle") p.duzenle(e);
    else if (t === "gecmis_arac") p.setGecmisEmir({ id: e.id, is_emri_no: e.is_emri_no, urun: e.urun, musteri: e.ic_musteriler?.unvan || "-" });
    else if (t === "devir") p.setDevirKaynak(e);
    else if (t === "pdf_ekle") p.setPdfEmir({ id: e.id, is_emri_no: e.is_emri_no });
  };

  return (
    <AppShell>
      <TemaKapsami acik>
        <EkranBasligi
          ust="İç Piyasa"
          baslik="İş Emirleri"
          aciklama="Sipariş formundan iş emri açın; kantarcı her aracın irsaliyesini Kantar Panelinden yükler. Ayrıntı için satıra tıklayın."
          yeni={{ etiket: "Yeni İş Emri", onClick: p.yeniForm, testId: "yeni-is-emri" }}
          ekEylemler={<>
            <IkincilDugme onClick={klasigeGec} title="Bugünkü (klasik) görünüme dön" testId="klasik-gorunum"><Rows3 size={15} aria-hidden="true" /> Klasik görünüm</IkincilDugme>
            <IkincilDugme onClick={d.getir} title="Yenile" etiket="Yenile"><RefreshCw size={15} aria-hidden="true" /></IkincilDugme>
            <IkincilDugme onClick={() => p.setSiparisPencere(true)} testId="siparis-formundan-ac"><FileInput size={15} aria-hidden="true" /> Sipariş formundan aç</IkincilDugme>
          </>}
        />
        <IcPiyasaSekmeler />

        {d.okumaHatasi && (
          <div className="mb-4 flex items-center justify-between gap-3 rounded-[12px] border px-4 py-3 text-sm" style={{ borderColor: alfa(HATA, 0.35), backgroundColor: alfa(HATA, 0.08), color: HATA }} role="alert">
            <span className="flex items-center gap-2"><AlertCircle size={16} aria-hidden="true" /> Veriler okunamadı: {d.okumaHatasi}</span>
            <button type="button" onClick={d.getir} className="underline font-semibold">Yeniden dene</button>
          </div>
        )}

        <section aria-label="İş emirleri" className="rounded-[14px] border overflow-hidden" style={{ backgroundColor: CARD_BG, borderColor: CARD_BORDER }}>
          <DurumSekmeleri etiket="Duruma göre" sekmeler={sekmeler} secili={d.sekme} sec={d.setSekme} />
          <FiltreBari arama={d.arama} setArama={d.setArama} yerTutucu="İş emri no, müşteri, ürün, plaka ya da irsaliye no" ozet={ozet} />
          {d.yukleniyor ? <Iskelet /> : d.liste.length === 0 ? (
            <BosDurum ikon={<ClipboardList size={30} />} baslik={d.emirler.length === 0 ? "Henüz iş emri yok." : "Bu durumda iş emri yok."}
              aciklama={d.arama ? "Aramayı temizleyip tekrar deneyin." : undefined} />
          ) : (
            <IsEmriListesi liste={d.liste} sevkMap={d.sevkMap} kantarBekleyen={d.kantarBekleyen} gemiAdlari={d.gemiAdlari} seciliId={d.seciliId} sec={d.setSeciliId} />
          )}
        </section>

        <DetayCekmecesi
          acik={!!e && !!h}
          kapat={() => d.setSeciliId(null)}
          testId="is-emri-detay"
          ust={e && rozet ? <>
            <span className="tabular-nums">{e.is_emri_no}</span>
            <Rozet ton={rozet.ton}>{rozet.etiket}</Rozet>
            {e.gemi_id && <Rozet ton="bilgi">{d.gemiAdlari[e.gemi_id] || "Gemi"}</Rozet>}
          </> : undefined}
          baslik={e?.ic_musteriler?.unvan || "-"}
          altBaslik={e ? [e.urun, e.teslim, e.siparis_tarihi ? `Sipariş ${gunAyYil(e.siparis_tarihi)}` : null].filter(Boolean).join(" · ") : undefined}
          alt={e && h ? <IsEmriEylemleri e={e} ss={ss} h={h} eylem={eylem} sayfaLinki /> : undefined}
        >
          {e && h && (
            <IsEmriDetayi e={e} ss={ss} h={h} bildirim={d.bildirimMap.get(e.id)}
              devirler={d.devirler.filter((x) => x.kaynak_id === e.id || x.hedef_id === e.id)} emirler={d.emirler}
              kantarPlakalar={d.kantarBekleyen?.get(e.id)?.plakalar ?? []} isleniyor={d.isleniyor}
              belgeAc={d.belgeAc} cikisIsle={d.cikisIsle} sevkSilIste={p.setSilinecekSevk} takipKopyala={d.takipKopyala} devirGeriAlIste={p.setGeriAlinacak} />
          )}
        </DetayCekmecesi>
      </TemaKapsami>

      <IsEmriPencereleri d={d} p={p} />
    </AppShell>
  );
}
