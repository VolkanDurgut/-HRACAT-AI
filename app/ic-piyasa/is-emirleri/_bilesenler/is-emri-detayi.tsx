"use client";

/**
 * Is emri detay cekmecesi icerigi (Faz 2, 05.12.2026). Kural 2: satirda olmayan her sey burada; kural 4: alt bantta
 * sonraki adim dugmeleri. Ust bolumde dikkat isteyenler (kapanmis is emrinde cikis bekleyen arac, irsaliye uyarisi,
 * gonderilmeyi bekleyen mesaj, kantarda irsaliye bekleyen arac).
 */
import React from "react";
import Link from "next/link";
import { AlertTriangle, ArrowRightLeft, Bell, CheckCircle2, Copy, ExternalLink, FileText, FileUp, History, Link2, Pencil, RotateCcw, Trash2, XCircle } from "lucide-react";
import { ACCENT, BASARI, CARD_BG, CARD_BORDER, HATA, METIN, PAGE_BG, TEXT_MUTED, UYARI, alfa } from "@/lib/theme";
import { KalanRozet } from "@/components/ic-kalan-rozet";
import { KantarBekleyenSatiri, KantarliCubuk } from "@/components/kantar-canli-seridi";
import { hedefYazi, ilerlemeYazi, kgYazi, tarihSaatYazi, tlYazi, type IcDevir, type IcSevk } from "@/lib/ic-piyasa/is-emri";
import { fiyatYazi, kdvYazi, vadeYazi } from "@/lib/ic-piyasa/fiyat-formu";
import { NAKLIYE_ETIKET, gunAyYil, ozellikleriOku } from "@/lib/ic-piyasa/siparis-formu";
import { durumAdimlari, kapanisCikisUyarisi, type EmirHesabi } from "@/lib/ic-piyasa/is-emri-gorunum";
import type { CikisIslemi, EmirSatiri } from "@/lib/ic-piyasa/is-emri-veri";
import { SevkListesi } from "./sevk-listesi";

export type DetayEylemi = "kapat" | "iptal" | "yeniden_ac" | "sil" | "tamamen_sil" | "duzenle" | "gecmis_arac" | "devir" | "pdf_ekle";

function Kutu({ etiket, children }: { etiket: string; children: React.ReactNode }) {
  return (
    <div className="rounded-[10px] px-3 py-2.5 min-w-0" style={{ backgroundColor: PAGE_BG }}>
      <p className="text-xs" style={{ color: TEXT_MUTED }}>{etiket}</p>
      <div className="text-[15px] font-semibold tabular-nums mt-0.5">{children}</div>
    </div>
  );
}

function Uyari({ ikon, children, testId }: { ikon: React.ReactNode; children: React.ReactNode; testId?: string }) {
  return (
    <div className="flex items-start gap-2 rounded-[10px] px-3 py-2.5 text-[13px]" style={{ backgroundColor: alfa(UYARI, 0.1), color: UYARI }} role="status" data-testid={testId}>
      <span className="shrink-0 mt-0.5" aria-hidden="true">{ikon}</span><div>{children}</div>
    </div>
  );
}

function Bilgi({ etiket, deger, genis }: { etiket: string; deger: string; genis?: boolean }) {
  return (
    <div className={genis ? "col-span-2" : ""}>
      <dt className="text-xs" style={{ color: TEXT_MUTED }}>{etiket}</dt>
      <dd className="text-[13px] mt-0.5 break-words">{deger}</dd>
    </div>
  );
}

type BelgeAc = (yol: string, ad?: string) => void;

/** Dikkat isteyenler: kapanmis is emrinde cikis bekleyen arac, irsaliye uyarisi, bekleyen mesaj, kantarda bekleyen arac */
export function IsEmriUyarilari({ e, ss, h, bildirim, kantarPlakalar }: {
  e: EmirSatiri; ss: IcSevk[]; h: EmirHesabi; bildirim: { alindi: string | null; bekleyen: number } | undefined; kantarPlakalar: string[];
}) {
  const kapanisUyari = kapanisCikisUyarisi(e, ss);
  if (!(kapanisUyari || h.irsaliyeUyarisi || !!bildirim?.bekleyen || h.kd.kantarKg > 0)) return null;
  return (
      <div className="flex flex-col gap-2">
        {kapanisUyari && <Uyari ikon={<AlertTriangle size={15} />} testId="kapanis-cikis-uyarisi">{kapanisUyari.metin}</Uyari>}
        {h.irsaliyeUyarisi && <Uyari ikon={<AlertTriangle size={15} />}>Bir ya da daha fazla irsaliyede kontrol uyarısı var; araç kartlarına bakın.</Uyari>}
        {!!bildirim?.bekleyen && (
          <Uyari ikon={<Bell size={15} />}>
            {bildirim.bekleyen} müşteri mesajı gönderilmeyi bekliyor. <Link href="/ic-piyasa/bildirimler" className="underline font-semibold">Bildirimler</Link>
          </Uyari>
        )}
        {h.kd.kantarKg > 0 && <KantarBekleyenSatiri kg={h.kd.kantarKg} arac={h.kd.kantarArac} plakalar={kantarPlakalar} />}
      </div>
  );
}

/** Hedef / yuklenen / tutar kutulari, ilerleme cubugu ve durum adimlari */
export function IsEmriOzeti({ e, ss, h, bildirim }: { e: EmirSatiri; ss: IcSevk[]; h: EmirHesabi; bildirim: { alindi: string | null; bekleyen: number } | undefined }) {
  const adimlar = durumAdimlari(e, h, ss.length, bildirim?.alindi);
  return (
    <>
      <div className="grid grid-cols-3 gap-2">
        <Kutu etiket="Hedef">{hedefYazi(e)}</Kutu>
        <Kutu etiket="Yüklenen">{ilerlemeYazi(e, h.kd.kg, h.kd.arac)}</Kutu>
        <Kutu etiket="Tutar">{h.tutar !== null && ss.length ? tlYazi(h.tutar) : "—"}</Kutu>
      </div>
      <div className="-mt-2">
        <KantarliCubuk oranIrsaliye={h.oranIrs} oranToplam={h.oran} renk={h.tamam ? "#10B981" : "#38BDF8"} yukseklik="h-2" />
        <KalanRozet emir={e} kg={h.kd.kg} arac={h.kd.arac} />
        {h.devirKg !== 0 && (
          <p className="mt-1 text-xs" style={{ color: TEXT_MUTED }}>
            <ArrowRightLeft size={11} className="inline -mt-0.5" aria-hidden="true" /> Devir {h.devirKg > 0 ? "+" : "−"}{kgYazi(Math.abs(h.devirKg))} · araçlar {kgYazi(Math.round((h.kg - h.devirKg) * 100) / 100)}
          </p>
        )}
      </div>

      <ol className="flex flex-wrap gap-1.5" aria-label="Durum adımları">
        {adimlar.map((a) => {
          const renk = a.tamam ? BASARI : a.uyari ? UYARI : TEXT_MUTED;
          return (
            <li key={a.etiket} className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium" style={{ backgroundColor: alfa(renk, a.tamam || a.uyari ? 0.1 : 0.12), color: a.tamam || a.uyari ? renk : METIN }}>
              <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: renk }} aria-hidden="true" />
              {a.etiket}{a.tamam && <span className="sr-only"> (tamam)</span>}
            </li>
          );
        })}
      </ol>

    </>
  );
}

export function IsEmriAraclari({ e, ss, h, isleniyor, belgeAc, cikisIsle, sevkSilIste }: {
  e: EmirSatiri; ss: IcSevk[]; h: EmirHesabi; isleniyor: boolean; belgeAc: BelgeAc;
  cikisIsle: (s: IcSevk, islem: CikisIslemi, saat?: string) => Promise<boolean>;
  sevkSilIste: (s: IcSevk) => void;
}) {
  return (
    <section aria-label="Araçlar" className="flex flex-col gap-2">
      <h3 className="text-[13px] font-semibold">Araçlar · {ss.length}{h.bekleyenCikis > 0 && <span className="font-normal" style={{ color: TEXT_MUTED }}> · {h.bekleyenCikis} çıkış bekliyor</span>}</h3>
      <SevkListesi sevkler={ss} birimFiyat={e.birim_fiyat === null ? null : Number(e.birim_fiyat)} cikisAcik={e.durum !== "iptal"} isleniyor={isleniyor}
        belgeAc={(y) => belgeAc(y)} cikisIsle={cikisIsle} silIste={sevkSilIste} />
    </section>

  );
}

export function IsEmriDevirleri({ e, devirler, emirler, devirGeriAlIste }: { e: EmirSatiri; devirler: IcDevir[]; emirler: EmirSatiri[]; devirGeriAlIste: (d: IcDevir) => void }) {
  if (devirler.length === 0) return null;
  return (
      <section aria-label="Tonaj devri" className="flex flex-col gap-1.5" data-testid="devir-listesi">
        <h3 className="text-[13px] font-semibold flex items-center gap-1.5"><ArrowRightLeft size={13} aria-hidden="true" /> Tonaj devri</h3>
        {devirler.map((d) => {
          const giden = d.kaynak_id === e.id;
          const karsi = emirler.find((x) => x.id === (giden ? d.hedef_id : d.kaynak_id));
          return (
            <div key={d.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] rounded-[10px] border px-3 py-2" style={{ borderColor: CARD_BORDER }}>
              <span className="font-semibold tabular-nums" style={{ color: giden ? UYARI : BASARI }}>{giden ? "−" : "+"}{kgYazi(Number(d.miktar_kg))}</span>
              <span>{giden ? "→" : "←"} {karsi?.is_emri_no || "başka sipariş"}</span>
              <span className="text-xs" style={{ color: TEXT_MUTED }}>{tarihSaatYazi(d.olusturma)}{d.aciklama ? ` · ${d.aciklama}` : ""}</span>
              <button type="button" onClick={() => devirGeriAlIste(d)} className="ml-auto text-xs font-semibold" style={{ color: HATA }}>Geri al</button>
            </div>
          );
        })}
      </section>
  );
}

/** Siparis bilgileri ve baglantilar. katlanir=false: detay sayfasinda acik bolum (cekmecede katlanir). */
export function IsEmriSiparisBilgileri({ e, belgeAc, takipKopyala, katlanir = true }: { e: EmirSatiri; belgeAc: BelgeAc; takipKopyala: (token: string) => void; katlanir?: boolean }) {
  const ozellikler = ozellikleriOku(e.urun_ozellikleri);
  const govde = (
    <>
        <dl className="grid grid-cols-2 gap-3 mt-3">
          <Bilgi etiket="Müşteri" deger={e.ic_musteriler?.unvan || "-"} genis />
          <Bilgi etiket="Fiyat" deger={e.birim_fiyat !== null ? `${fiyatYazi(Number(e.birim_fiyat))} TL/kg · ${kdvYazi(e.kdv_dahil)}` : "Fiyat yok"} />
          <Bilgi etiket="Fiyat formu" deger={e.fiyat_formu_no || "Elle girildi"} />
          <Bilgi etiket="Vade / Ödeme" deger={`${e.vade_gun !== null ? vadeYazi(e.vade_gun) : "-"} · ${e.odeme || "-"}`} />
          <Bilgi etiket="Talimat" deger={e.talimat_veren || "-"} />
          <Bilgi etiket="Müşteri sipariş no" deger={e.musteri_siparis_no || "-"} />
          <Bilgi etiket="Sipariş tarihi" deger={e.siparis_tarihi ? gunAyYil(e.siparis_tarihi) : "-"} />
          <Bilgi etiket="Nakliye / Teslim süresi" deger={`${e.nakliye ? NAKLIYE_ETIKET[e.nakliye] : "-"} · ${e.teslim_suresi_gun !== null ? `${e.teslim_suresi_gun} gün` : "-"}`} />
          <Bilgi etiket="Ambalaj / Teslim" deger={[e.ambalaj, e.teslim].filter(Boolean).join(" · ") || "-"} />
          {ozellikler.length > 0 && <Bilgi etiket="Ürün özellikleri" deger={ozellikler.map((x) => `${x.ad}: ${x.deger}`).join(" · ")} genis />}
          {e.teslim_adresi && <Bilgi etiket="Teslim adresi" deger={e.teslim_adresi} genis />}
          {e.notlar && <Bilgi etiket="Not" deger={e.notlar} genis />}
          <Bilgi etiket="Açılış" deger={`${tarihSaatYazi(e.olusturma)}${e.olusturan_email ? ` · ${e.olusturan_email}` : ""}`} genis />
        </dl>
        <div className="flex flex-wrap gap-2 mt-3">
          {e.siparis_formu_yolu && (
            <button type="button" onClick={() => belgeAc(e.siparis_formu_yolu as string, "Sipariş formu")} className="inline-flex items-center gap-1.5 h-8 px-3 rounded-[8px] border text-xs" style={{ borderColor: CARD_BORDER, color: METIN }} title={e.siparis_formu_adi || "Sipariş formu"}>
              <FileText size={13} aria-hidden="true" /> Sipariş formu PDF
            </button>
          )}
          <a href={`/takip/${e.takip_token}`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 h-8 px-3 rounded-[8px] border text-xs" style={{ borderColor: CARD_BORDER, color: METIN }}>
            <Link2 size={13} aria-hidden="true" /> Müşteri takip sayfası
          </a>
          <button type="button" onClick={() => takipKopyala(e.takip_token)} className="inline-flex items-center gap-1.5 h-8 px-3 rounded-[8px] border text-xs" style={{ borderColor: CARD_BORDER, color: METIN }}>
            <Copy size={13} aria-hidden="true" /> Bağlantıyı kopyala
          </button>
        </div>
    </>
  );
  if (!katlanir) return <section aria-label="Sipariş bilgileri" className="rounded-[10px] border px-4 py-3" style={{ borderColor: CARD_BORDER }}>{govde}</section>;
  return (
      <details className="rounded-[10px] border px-3 py-2.5" style={{ borderColor: CARD_BORDER }}>
        <summary className="text-[13px] font-semibold cursor-pointer select-none">Sipariş bilgileri ve bağlantılar</summary>
        {govde}
      </details>
  );
}

export function IsEmriDetayi({ e, ss, h, bildirim, devirler, emirler, kantarPlakalar, isleniyor, belgeAc, cikisIsle, sevkSilIste, takipKopyala, devirGeriAlIste }: {
  e: EmirSatiri; ss: IcSevk[]; h: EmirHesabi;
  bildirim: { alindi: string | null; bekleyen: number } | undefined;
  devirler: IcDevir[]; emirler: EmirSatiri[]; kantarPlakalar: string[]; isleniyor: boolean;
  belgeAc: BelgeAc;
  cikisIsle: (s: IcSevk, islem: CikisIslemi, saat?: string) => Promise<boolean>;
  sevkSilIste: (s: IcSevk) => void;
  takipKopyala: (token: string) => void;
  devirGeriAlIste: (d: IcDevir) => void;
}) {
  return (
    <>
      <IsEmriUyarilari e={e} ss={ss} h={h} bildirim={bildirim} kantarPlakalar={kantarPlakalar} />
      <IsEmriOzeti e={e} ss={ss} h={h} bildirim={bildirim} />
      <IsEmriAraclari e={e} ss={ss} h={h} isleniyor={isleniyor} belgeAc={belgeAc} cikisIsle={cikisIsle} sevkSilIste={sevkSilIste} />
      <IsEmriDevirleri e={e} devirler={devirler} emirler={emirler} devirGeriAlIste={devirGeriAlIste} />
      <IsEmriSiparisBilgileri e={e} belgeAc={belgeAc} takipKopyala={takipKopyala} />
    </>
  );
}

/** Alt bant: sonraki adim + diger islemler (klasikteki "Eylem" dugmelerinin tamami). */
export function IsEmriEylemleri({ e, ss, h, eylem, sayfaLinki }: { e: EmirSatiri; ss: IcSevk[]; h: EmirHesabi; eylem: (t: DetayEylemi) => void; sayfaLinki?: boolean }) {
  const birincil = "inline-flex items-center gap-1.5 h-10 px-4 rounded-[10px] text-sm font-semibold text-white hover:brightness-110";
  const ikincil = "inline-flex items-center gap-1.5 h-10 px-3.5 rounded-[10px] border text-sm hover:opacity-80";
  const ik = { borderColor: CARD_BORDER, color: METIN, backgroundColor: CARD_BG };
  const tehlike = { borderColor: alfa(HATA, 0.35), color: HATA, backgroundColor: CARD_BG };
  return (
    <>
      {e.durum === "acik" && (
        <button type="button" onClick={() => eylem("kapat")} className={h.tamamIrs ? birincil : ikincil} style={h.tamamIrs ? { backgroundColor: ACCENT } : ik} data-testid="detay-kapat">
          <CheckCircle2 size={15} aria-hidden="true" /> Tamamlandı olarak kapat
        </button>
      )}
      {e.durum !== "acik" && (
        <button type="button" onClick={() => eylem("yeniden_ac")} className={ikincil} style={ik}><RotateCcw size={15} aria-hidden="true" /> Yeniden aç</button>
      )}
      {sayfaLinki && (
        <Link href={`/ic-piyasa/siparis/${e.id}`} className={ikincil} style={ik} data-testid="detay-siparis-sayfasi">
          <ExternalLink size={15} aria-hidden="true" /> Sipariş sayfası
        </Link>
      )}
      {e.siparis_formu_id && (
        <Link href={`/ic-piyasa/siparis-formu?form=${encodeURIComponent(e.siparis_formu_id)}`} className={ikincil} style={ik} data-testid="detay-siparis-formu">
          <FileText size={15} aria-hidden="true" /> Sipariş formu
        </Link>
      )}
      {e.durum !== "iptal" && ss.some((s) => !s.irsaliye_dosya_yolu) && (
        <button type="button" onClick={() => eylem("pdf_ekle")} className={ikincil} style={ik} data-testid="detay-pdf-ekle">
          <FileUp size={15} aria-hidden="true" /> İrsaliye PDF&apos;lerini ekle ({ss.filter((s) => !s.irsaliye_dosya_yolu).length} eksik)
        </button>
      )}
      {h.fazlaKg > 0.005 && e.durum !== "iptal" && (
        <button type="button" onClick={() => eylem("devir")} className={ikincil} style={ik}><ArrowRightLeft size={15} aria-hidden="true" /> Fazlayı aktar ({kgYazi(h.fazlaKg)})</button>
      )}
      {e.durum === "acik" && (
        <>
          <button type="button" onClick={() => eylem("duzenle")} className={ikincil} style={ik}><Pencil size={15} aria-hidden="true" /> Düzenle</button>
          <button type="button" onClick={() => eylem("gecmis_arac")} className={ikincil} style={ik}><History size={15} aria-hidden="true" /> Sistem öncesi araç ekle</button>
          <button type="button" onClick={() => eylem("iptal")} className={ikincil} style={tehlike}><XCircle size={15} aria-hidden="true" /> İptal et</button>
        </>
      )}
      {ss.length === 0 && <button type="button" onClick={() => eylem("sil")} className={ikincil} style={tehlike}><Trash2 size={15} aria-hidden="true" /> Sil</button>}
      {ss.length > 0 && e.durum === "iptal" && <button type="button" onClick={() => eylem("tamamen_sil")} className={ikincil} style={tehlike}><Trash2 size={15} aria-hidden="true" /> Araç kayıtlarıyla tamamen sil</button>}
    </>
  );
}
