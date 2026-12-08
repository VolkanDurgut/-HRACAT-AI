"use client";

/**
 * Siparis formu olusturma / duzenleme (Faz 2 adim 2, 08.12.2026). Kural 1: form ana ekranda degil, genis form
 * cekmecesinde. Alanlar, kurallar ve sira klasik gorunumle (eski-gorunum.tsx) AYNI; renkler yalniz jetonlardan
 * (acik ve koyu temada okunur).
 */
import React, { useState } from "react";
import { AlertCircle, ArrowDown, ArrowUp, ChevronDown, ChevronUp, Eye, ListPlus, RotateCcw, ScanText, Trash2 } from "lucide-react";
import { FormCekmecesi } from "@/components/ua";
import { MetinListesiEditor } from "@/components/metin-listesi-editor";
import { IcGelenFormPaneli } from "@/components/ic-gelen-form-paneli";
import { ACCENT, CARD_BG, CARD_BORDER, HATA, METIN, ROW_HEADER_BG, TEXT_MUTED, VURGU_ACIK, alfa } from "@/lib/theme";
import {
  AMBALAJ_ONERILERI, OZELLIK_EN_COK, TESLIM_YERI_ONERILERI, URUN_SECENEKLERI, VADE_ONERILERI, VARSAYILAN_KOSULLAR, ozellikKaynakYazisi,
} from "@/lib/ic-piyasa/siparis-formu-olustur";
import type { SiparisFormlari } from "./use-siparis-formlari";

const inp = "w-full h-10 px-3 rounded-[9px] border text-sm focus:outline-none focus-visible:ring-2 disabled:opacity-60";
const URUNLER = [...URUN_SECENEKLERI.map((u) => u.urun), "Kavuz"];

function Bolum({ no, baslik, sag, children }: { no: number; baslik: string; sag?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="rounded-[12px] border" style={{ borderColor: CARD_BORDER }}>
      <div className="flex flex-wrap items-center gap-2.5 border-b px-4 py-2.5" style={{ borderColor: CARD_BORDER }}>
        <span className="inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold text-white" style={{ backgroundColor: ACCENT }}>{no}</span>
        <h3 className="text-sm font-semibold">{baslik}</h3>
        {sag && <span className="ml-auto text-xs" style={{ color: TEXT_MUTED }}>{sag}</span>}
      </div>
      <div className="p-4">{children}</div>
    </section>
  );
}

function Alan({ etiket, not, tam, children }: { etiket: string; not?: string; tam?: boolean; children: React.ReactNode }) {
  return (
    <label className={`block ${tam ? "sm:col-span-2" : ""}`}>
      <span className="mb-1 block text-xs" style={{ color: TEXT_MUTED }}>{etiket}</span>
      {children}
      {not && <span className="mt-1 block text-[11px]" style={{ color: TEXT_MUTED }}>{not}</span>}
    </label>
  );
}

function Secim<T extends string>({ deger, secenekler, degis, ad }: { deger: T | null; secenekler: { k: T; e: string }[]; degis: (k: T) => void; ad: string }) {
  return (
    <div className="inline-flex shrink-0 rounded-[9px] border p-0.5" style={{ borderColor: CARD_BORDER, backgroundColor: ROW_HEADER_BG }} role="radiogroup" aria-label={ad}>
      {secenekler.map((s) => (
        <button key={s.k} type="button" role="radio" aria-checked={deger === s.k} onClick={() => degis(s.k)}
          className="rounded-[7px] px-3 py-1.5 text-sm font-medium whitespace-nowrap transition-colors"
          style={deger === s.k ? { backgroundColor: ACCENT, color: "#fff" } : { color: METIN }}>{s.e}</button>
      ))}
    </div>
  );
}

export function SiparisFormuFormu({ d }: { d: SiparisFormlari }) {
  const [gelenAcik, setGelenAcik] = useState(false);
  const { taslak, t, doldurulan } = d;
  const stil = (ad?: string): React.CSSProperties => {
    const yesil = !!ad && doldurulan.includes(ad);
    return { backgroundColor: CARD_BG, borderColor: yesil ? VURGU_ACIK : CARD_BORDER, color: METIN, boxShadow: yesil ? `0 0 0 1px ${alfa(VURGU_ACIK, 0.45)}` : undefined };
  };
  const ozellikDegis = (i: number, alan: "ad" | "deger", v: string) => t("ozellikler", taslak.ozellikler.map((x, j) => (j === i ? { ...x, [alan]: v } : x)));
  const tasi = (i: number, yon: -1 | 1) => { const l = [...taslak.ozellikler]; [l[i + yon], l[i]] = [l[i], l[i + yon]]; t("ozellikler", l); };

  return (
    <FormCekmecesi
      acik={d.formAcik}
      kapat={d.formuKapat}
      genis
      testId="sf-form"
      baslik={d.duzenlenen ? `${d.duzenlenen.form_no} düzenle` : "Yeni sipariş formu"}
      altBaslik={d.duzenlenen ? "Değişiklikleri kaydedince formun detayı açılır." : "Bilgileri doldurun ya da gelen formu okutun; kaydedince SF numarası verilir."}
      kaydet={() => { void d.kaydet(); }}
      kaydediliyor={d.kaydediyor}
      kirli={d.kirli}
    >
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => setGelenAcik((a) => !a)} aria-expanded={gelenAcik} data-testid="sf-gelen-ac"
          className="inline-flex items-center gap-1.5 h-9 px-3 rounded-[9px] border text-sm" style={{ borderColor: CARD_BORDER, color: METIN }}>
          <ScanText size={15} style={{ color: ACCENT }} aria-hidden="true" /> Gelen formdan doldur {gelenAcik ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
        </button>
        <button type="button" onClick={() => { void d.pdfOnizle(); }} className="inline-flex items-center gap-1.5 h-9 px-3 rounded-[9px] border text-sm" style={{ borderColor: CARD_BORDER, color: METIN }} title="Kaydetmeden PDF önizle">
          <Eye size={15} aria-hidden="true" /> PDF önizle
        </button>
      </div>
      {gelenAcik && (
        <div className="rounded-[12px] border px-4 py-3" style={{ borderColor: CARD_BORDER }}>
          <IcGelenFormPaneli okundu={(s) => { d.gelenOkundu(s); setGelenAcik(false); }}
            aciklama="Müşterinin gönderdiği (ya da Excel'de hazırlanmış) formu okutun; bilgiler aşağıdaki alanlara yazılır. Belgede ya da dosya adında sistem form numarası (SF-…) varsa o form açılır." />
        </div>
      )}

      {d.hatalar.length > 0 && (
        <div className="flex items-start gap-2 rounded-[10px] px-3 py-2.5 text-sm" style={{ backgroundColor: alfa(HATA, 0.08), color: HATA }} role="alert">
          <AlertCircle size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
          <ul className="list-disc pl-4">{d.hatalar.map((h) => <li key={h}>{h}</li>)}</ul>
        </div>
      )}

      <Bolum no={1} baslik="Alıcı">
        <div className="grid gap-3 sm:grid-cols-2">
          <Alan etiket="Müşteri kartı" not="Seçince kart bilgileri forma yazılır; yeni müşteri için boş bırakın (onayda kart oluşturulur).">
            <select className={inp} style={stil()} value={taslak.musteri_id || ""} onChange={(e) => d.musteriSec(e.target.value)} data-testid="sf-musteri">
              <option value="">Yeni müşteri / kart seçilmedi</option>
              {d.musteriler.filter((m) => m.aktif || m.id === taslak.musteri_id).map((m) => <option key={m.id} value={m.id}>{m.unvan}</option>)}
            </select>
          </Alan>
          <Alan etiket="Form tarihi">
            <input type="date" className={inp} style={stil("Tarih")} value={taslak.form_tarihi} onChange={(e) => t("form_tarihi", e.target.value)} data-testid="sf-tarih" />
          </Alan>
          <Alan etiket="Alıcı firma adı *" tam>
            <input className={inp} style={stil("Alıcı")} value={taslak.alici_unvan} onChange={(e) => t("alici_unvan", e.target.value)} placeholder="Ünvan" data-testid="sf-unvan" />
          </Alan>
          <Alan etiket="Adres" tam>
            <input className={inp} style={stil("Adres")} value={taslak.alici_adres} onChange={(e) => t("alici_adres", e.target.value)} />
          </Alan>
          <Alan etiket="Vergi dairesi"><input className={inp} style={stil("Vergi dairesi")} value={taslak.alici_vergi_dairesi} onChange={(e) => t("alici_vergi_dairesi", e.target.value)} /></Alan>
          <Alan etiket="Vergi / T.C. no"><input className={inp} style={stil("Vergi no")} inputMode="numeric" value={taslak.alici_vergi_no} onChange={(e) => t("alici_vergi_no", e.target.value)} /></Alan>
          <Alan etiket="Yetkili kişi"><input className={inp} style={stil("Yetkili")} value={taslak.alici_yetkili} onChange={(e) => t("alici_yetkili", e.target.value)} /></Alan>
          <Alan etiket="Telefon"><input className={inp} style={stil("Telefon")} value={taslak.alici_telefon} onChange={(e) => t("alici_telefon", e.target.value)} /></Alan>
          <Alan etiket="E-posta" tam><input className={inp} style={stil("E-posta")} type="email" value={taslak.alici_eposta} onChange={(e) => t("alici_eposta", e.target.value)} /></Alan>
        </div>
      </Bolum>

      <Bolum no={2} baslik="Ürün cinsi ve özellikleri" sag={`${taslak.ozellikler.length} / ${OZELLIK_EN_COK} özellik`}>
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2" role="radiogroup" aria-label="Ürün cinsi">
            {URUNLER.map((u) => (
              <button key={u} type="button" role="radio" aria-checked={taslak.urun === u} onClick={() => d.urunSec(u)} data-testid={`sf-urun-${u}`}
                className="rounded-[9px] border px-3 py-1.5 text-sm font-medium"
                style={taslak.urun === u ? { backgroundColor: ACCENT, borderColor: ACCENT, color: "#fff" } : { borderColor: doldurulan.includes("Ürün") ? VURGU_ACIK : CARD_BORDER, color: METIN }}>{u}</button>
            ))}
            <input className={`${inp} w-40`} style={stil()} placeholder="Diğer ürün" aria-label="Diğer ürün"
              value={URUNLER.includes(taslak.urun) ? "" : taslak.urun} onChange={(e) => t("urun", e.target.value)} />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Alan etiket="Ambalaj" not="Sistemde ve iş emrinde tutulur; şablonda alanı olmadığı için PDF'e yazılmaz.">
              <input className={inp} style={stil()} list="sf-ambalaj" value={taslak.ambalaj} onChange={(e) => t("ambalaj", e.target.value)} />
              <datalist id="sf-ambalaj">{AMBALAJ_ONERILERI.map((a) => <option key={a} value={a} />)}</datalist>
            </Alan>
          </div>
          <div>
            <div className="mb-2 flex flex-wrap items-center gap-2">
              <span className="text-xs" style={{ color: TEXT_MUTED }}>Ürün özellikleri (formdaki tablo)</span>
              <button type="button" onClick={() => t("ozellikler", [...taslak.ozellikler, { ad: "", deger: "" }])} disabled={taslak.ozellikler.length >= OZELLIK_EN_COK}
                className="ml-auto inline-flex items-center gap-1 rounded-[8px] border px-2 py-1 text-xs disabled:opacity-40" style={{ borderColor: CARD_BORDER, color: METIN }}><ListPlus size={12} aria-hidden="true" /> Satır ekle</button>
              {d.urunKaynagi?.kaynak && (
                <button type="button" onClick={() => t("ozellikler", d.urunKaynagi!.ozellikler.map((o) => ({ ...o })))} title={`Özellikleri ${ozellikKaynakYazisi(d.urunKaynagi)} getirir`}
                  className="inline-flex items-center gap-1 rounded-[8px] border px-2 py-1 text-xs" style={{ borderColor: CARD_BORDER, color: METIN }}><RotateCcw size={12} aria-hidden="true" /> Son değerleri getir</button>
              )}
            </div>
            {taslak.ozellikler.length === 0 ? (
              <p className="rounded-[9px] border border-dashed px-3 py-3 text-xs" style={{ borderColor: CARD_BORDER, color: TEXT_MUTED }}>
                {taslak.urun && !d.urunKaynagi?.kaynak ? `${taslak.urun} için önceki form ya da iş emri yok; özellikleri satır ekleyerek girin.` : "Özellik yok. Formda tablo boş görünür."}
              </p>
            ) : (
              <div className="overflow-hidden rounded-[9px] border" style={{ borderColor: doldurulan.includes("Ürün özellikleri") ? VURGU_ACIK : CARD_BORDER }}>
                <table className="w-full text-sm">
                  <thead><tr style={{ backgroundColor: ROW_HEADER_BG, color: TEXT_MUTED }}><th className="px-2 py-1.5 text-left text-xs font-medium">Özellik</th><th className="px-2 py-1.5 text-left text-xs font-medium">Değer</th><th className="w-24" /></tr></thead>
                  <tbody>
                    {taslak.ozellikler.map((o, i) => (
                      <tr key={i} className="border-t" style={{ borderColor: CARD_BORDER }}>
                        <td className="px-2 py-1"><input className={inp} style={stil()} value={o.ad} maxLength={40} aria-label={`Özellik ${i + 1} adı`} onChange={(e) => ozellikDegis(i, "ad", e.target.value)} /></td>
                        <td className="px-2 py-1"><input className={inp} style={stil()} value={o.deger} maxLength={60} aria-label={`Özellik ${i + 1} değeri`} onChange={(e) => ozellikDegis(i, "deger", e.target.value)} /></td>
                        <td className="px-1 py-1 text-right whitespace-nowrap">
                          <button type="button" aria-label="Yukarı" disabled={i === 0} onClick={() => tasi(i, -1)} className="rounded p-1 disabled:opacity-30" style={{ color: METIN }}><ArrowUp size={13} /></button>
                          <button type="button" aria-label="Aşağı" disabled={i === taslak.ozellikler.length - 1} onClick={() => tasi(i, 1)} className="rounded p-1 disabled:opacity-30" style={{ color: METIN }}><ArrowDown size={13} /></button>
                          <button type="button" aria-label="Sil" onClick={() => t("ozellikler", taslak.ozellikler.filter((_, j) => j !== i))} className="rounded p-1" style={{ color: HATA }}><Trash2 size={13} /></button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </Bolum>

      <Bolum no={3} baslik="Sevkiyat ve ödeme">
        <div className="grid gap-3 sm:grid-cols-2">
          <Alan etiket="Ürün miktarı (ton) *">
            <input className={inp} style={stil("Miktar")} inputMode="decimal" value={taslak.miktar_ton} onChange={(e) => t("miktar_ton", e.target.value)} placeholder="25" data-testid="sf-ton" />
          </Alan>
          <Alan etiket="Ürün fiyatı (TL/kg)" not="Boş bırakılabilir; iş emrinde fiyat sonradan girilir.">
            <div className="flex gap-2">
              <input className={inp} style={stil("Fiyat")} inputMode="decimal" value={taslak.fiyat} onChange={(e) => t("fiyat", e.target.value)} placeholder="13,50" data-testid="sf-fiyat" />
              <Secim ad="KDV" deger={taslak.kdv_dahil ? "dahil" : "haric"} secenekler={[{ k: "haric", e: "+ KDV" }, { k: "dahil", e: "KDV dahil" }]} degis={(k) => t("kdv_dahil", k === "dahil")} />
            </div>
          </Alan>
          <Alan etiket="Ürün nakliyesi *">
            <Secim ad="Ürün nakliyesi" deger={taslak.nakliye} secenekler={[{ k: "alici", e: "Alıcıya" }, { k: "satici", e: "Satıcıya" }]} degis={(k) => t("nakliye", k)} />
          </Alan>
          <Alan etiket="Teslim yeri">
            <input className={inp} style={stil("Teslim yeri")} list="sf-teslim" value={taslak.teslim_yeri} onChange={(e) => t("teslim_yeri", e.target.value)} />
            <datalist id="sf-teslim">{TESLIM_YERI_ONERILERI.map((a) => <option key={a} value={a} />)}</datalist>
          </Alan>
          <Alan etiket="Sevk adresi" tam not="Formda en çok 3 satır görünür.">
            <input className={inp} style={stil("Sevk adresi")} value={taslak.sevk_adresi} onChange={(e) => t("sevk_adresi", e.target.value)} />
          </Alan>
          <Alan etiket="Teslim süresi (gün)">
            <input className={inp} style={stil("Teslim süresi")} inputMode="numeric" value={taslak.teslim_suresi_gun} onChange={(e) => t("teslim_suresi_gun", e.target.value)} placeholder="7" />
          </Alan>
          <Alan etiket="Ödeme *">
            <div className="flex flex-wrap items-center gap-2">
              <Secim ad="Ödeme" deger={taslak.odeme} secenekler={[{ k: "pesin", e: "Peşin" }, { k: "vadeli", e: "Vadeli" }]} degis={(k) => t("odeme", k)} />
              {taslak.odeme === "vadeli" && (
                <>
                  <input className={`${inp} w-20`} style={stil("Vade")} inputMode="numeric" value={taslak.vade_gun} onChange={(e) => t("vade_gun", e.target.value)} aria-label="Vade (gün)" data-testid="sf-vade" />
                  <span className="text-xs" style={{ color: TEXT_MUTED }}>gün</span>
                  {VADE_ONERILERI.map((g) => (
                    <button key={g} type="button" onClick={() => t("vade_gun", String(g))} className="rounded-[7px] border px-1.5 py-0.5 text-xs" style={{ borderColor: CARD_BORDER, color: METIN }}>{g}</button>
                  ))}
                </>
              )}
            </div>
          </Alan>
        </div>
      </Bolum>

      <Bolum no={4} baslik="Sipariş formu diğer koşullar" sag={
        <button type="button" onClick={() => t("kosullar", [...VARSAYILAN_KOSULLAR])} className="inline-flex items-center gap-1 underline"><RotateCcw size={12} aria-hidden="true" /> Standart maddeler</button>
      }>
        <MetinListesiEditor deger={taslak.kosullar} degis={(l) => t("kosullar", l)} encok={20} satirYuksekligi={2} ekleEtiketi="Madde ekle" />
      </Bolum>

      <Bolum no={5} baslik="İç not" sag="Formda görünmez">
        <textarea className={`${inp} h-auto py-2`} style={stil()} rows={2} maxLength={500} value={taslak.notlar} onChange={(e) => t("notlar", e.target.value)} placeholder="Ekip için not (isteğe bağlı)" />
      </Bolum>
    </FormCekmecesi>
  );
}
