"use client";

/**
 * IC PIYASA - SIPARIS FORMU YUKLE (08.12.2026). Ihracattaki "Proforma Yükle"nin karsiligi.
 * Kullanici: "Genel olarak ic piyasada 'siparis formu yukle' yani proforma yukle gibi bir alan olacak ... kullanici hemen
 * 1-2, en fazla 3 adimda buyuk sonuca ulasabilmeli."
 * 1) Formu birak (PDF) -> 2) okunan bilgileri kontrol et (musteri karti, urun, ton, fiyat, vade, gemiden satis) ->
 * 3) "İş Emrini Aç" -> siparis detay sayfasi (/ic-piyasa/siparis/<id>).
 * Okuma ve kayit Is Emirleri'ndeki "Sipariş formundan aç" ile AYNI pencere (components/ic-siparis-formu-penceresi.tsx);
 * okunamayan (taranmis) formda tam is emri formu acilir. Yeni sorgu yok: veri useIsEmirleri.
 */
import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronRight, FilePlus2, Upload } from "lucide-react";
import AppShell from "@/components/app-shell";
import { IcPiyasaSekmeler } from "@/components/ic-piyasa-sekmeler";
import { IcSiparisFormuPenceresi } from "@/components/ic-siparis-formu-penceresi";
import { EkranBasligi, IkincilDugme, Rozet } from "@/components/ua";
import { ACCENT, CARD_BG, CARD_BORDER, METIN, TEXT_MUTED, alfa } from "@/lib/theme";
import { kgYazi, tarihSaatYazi } from "@/lib/ic-piyasa/is-emri";
import { durumRozeti, emirHesabi, farkVar } from "@/lib/ic-piyasa/is-emri-gorunum";
import { useIsEmirleri } from "../is-emirleri/_bilesenler/use-is-emirleri";
import { IsEmriPencereleri, usePencereler } from "../is-emirleri/_bilesenler/is-emri-pencereleri";

const ADIMLAR = ["Sipariş formunu bırakın", "Okunan bilgileri kontrol edin", "Siparişi açın"];

export default function SiparisFormuYuklePage() {
  const d = useIsEmirleri();
  const p = usePencereler();
  const router = useRouter();
  const [pencere, setPencere] = useState(false);
  const [ilkDosya, setIlkDosya] = useState<File | null>(null);
  const [surukle, setSurukle] = useState(false);

  const ac = (f: File | null | undefined) => { setIlkDosya(f || null); setPencere(true); };
  const sonlar = useMemo(() => [...d.emirler].sort((a, b) => b.olusturma.localeCompare(a.olusturma)).slice(0, 6), [d.emirler]);

  if (!d.authLoading && !d.yetkili) {
    return <AppShell><p className="text-sm" style={{ color: TEXT_MUTED }}>Bu bölüm için İç Piyasa yetkisi gerekir.</p></AppShell>;
  }

  return (
    <AppShell>
      <EkranBasligi
        ust="İç Piyasa"
        baslik="Sipariş Formu Yükle"
        aciklama="Müşterinin sipariş formunu bırakın; bilgiler okunur, kontrol edip tek tıkla siparişi açarsınız. Sipariş sayfası kendiliğinden açılır."
        ekEylemler={<IkincilDugme onClick={p.yeniForm} title="Sipariş formu olmadan elle iş emri aç" testId="elle-is-emri"><FilePlus2 size={15} aria-hidden="true" /> Formsuz aç</IkincilDugme>}
      />
      <IcPiyasaSekmeler />

      <label
        onDragOver={(ev) => { ev.preventDefault(); setSurukle(true); }}
        onDragLeave={() => setSurukle(false)}
        onDrop={(ev) => { ev.preventDefault(); setSurukle(false); ac(ev.dataTransfer.files?.[0]); }}
        className="flex flex-col items-center justify-center gap-3 rounded-[16px] border-2 border-dashed px-6 py-12 text-center cursor-pointer transition-colors"
        style={{ borderColor: surukle ? ACCENT : CARD_BORDER, backgroundColor: surukle ? alfa(ACCENT, 0.06) : CARD_BG, color: METIN }}
        data-testid="siparis-yukle-alani">
        <span className="inline-flex h-14 w-14 items-center justify-center rounded-full" style={{ backgroundColor: alfa(ACCENT, 0.12), color: ACCENT }}><Upload size={26} aria-hidden="true" /></span>
        <span className="text-lg font-semibold">Sipariş formunu buraya bırakın ya da seçin</span>
        <span className="text-sm" style={{ color: TEXT_MUTED }}>PDF · en fazla 10 MB · gemiden satışta teslim yerindeki gemi kendiliğinden seçilir</span>
        <span className="mt-1 inline-flex items-center gap-1.5 h-10 px-4 rounded-[10px] text-sm font-semibold text-white" style={{ backgroundColor: ACCENT }}>Dosya seç</span>
        <input type="file" accept="application/pdf,.pdf" className="hidden" onChange={(ev) => { ac(ev.target.files?.[0]); ev.target.value = ""; }} />
      </label>

      <ol className="mt-4 grid gap-2 sm:grid-cols-3" aria-label="Adımlar">
        {ADIMLAR.map((a, i) => (
          <li key={a} className="flex items-center gap-2.5 rounded-[12px] border px-3 py-2.5 text-sm" style={{ borderColor: CARD_BORDER, backgroundColor: CARD_BG, color: METIN }}>
            <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white" style={{ backgroundColor: ACCENT }}>{i + 1}</span>{a}
          </li>
        ))}
      </ol>

      <section className="mt-6 rounded-[14px] border overflow-hidden" style={{ backgroundColor: CARD_BG, borderColor: CARD_BORDER, color: METIN }} aria-label="Son açılan siparişler">
        <h2 className="px-4 py-3 text-sm font-semibold border-b" style={{ borderColor: CARD_BORDER }}>Son açılan siparişler</h2>
        {sonlar.length === 0 ? (
          <p className="px-4 py-6 text-sm" style={{ color: TEXT_MUTED }}>{d.yukleniyor ? "Yükleniyor…" : "Henüz sipariş yok."}</p>
        ) : sonlar.map((e) => {
          const ss = d.sevkMap.get(e.id) || [];
          const h = emirHesabi(e, ss, d.kantarBekleyen?.get(e.id));
          const r = durumRozeti(e, h, farkVar(e, ss), ss);
          return (
            <Link key={e.id} href={`/ic-piyasa/siparis/${e.id}`} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 border-b last:border-b-0 text-sm hover:opacity-90" style={{ borderColor: CARD_BORDER }} data-testid="son-siparis">
              <span className="font-semibold tabular-nums w-28">{e.is_emri_no}</span>
              <span className="min-w-0 flex-1 truncate font-medium">{e.ic_musteriler?.unvan || "-"}</span>
              <span className="hidden sm:block" style={{ color: TEXT_MUTED }}>{e.urun}</span>
              <span className="tabular-nums">{e.hedef_tur === "kg" ? kgYazi(Number(e.hedef_kg)) : `${e.hedef_arac ?? "-"} araç`}</span>
              {e.gemi_id && <Rozet ton="bilgi">{d.gemiAdlari[e.gemi_id] || "Gemi"}</Rozet>}
              <Rozet ton={r.ton}>{r.etiket}</Rozet>
              <span className="hidden md:block text-xs tabular-nums" style={{ color: TEXT_MUTED }}>{tarihSaatYazi(e.olusturma)}</span>
              <ChevronRight size={16} aria-hidden="true" style={{ color: TEXT_MUTED }} />
            </Link>
          );
        })}
      </section>

      <IcSiparisFormuPenceresi
        acik={pencere}
        ilkDosya={ilkDosya}
        kapat={() => { setPencere(false); setIlkDosya(null); }}
        musteriler={d.musteriler}
        musterilerDegisti={d.getir}
        devam={(musteriId, ek) => { setPencere(false); setIlkDosya(null); p.setDuzenlenen(null); p.setOnDolum({ musteriId, ek }); p.setFormAcik(true); }}
        acildi={(_no, id) => {
          setPencere(false); setIlkDosya(null);
          if (id) router.push(`/ic-piyasa/siparis/${id}`); else d.getir();
        }}
      />
      <IsEmriPencereleri d={d} p={p} />
    </AppShell>
  );
}
