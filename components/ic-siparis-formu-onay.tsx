"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useAuth } from "@/lib/auth-context";
import { useToast } from "@/lib/toast-context";
import { AlertTriangle, CheckCircle2, ClipboardCheck, Loader2, UserPlus, Users, X, FileText } from "lucide-react";
import { CARD_BG, CARD_BORDER, TEXT_MUTED, ACCENT } from "@/lib/theme";
import { telefonNormallestir, type IcMusteri } from "@/lib/ic-piyasa/is-emri";
import { icMusteriKartiOlustur, saticiKaseOku, siparisFormuIsEmriAc, siparisFormuOnayliEkle } from "@/lib/ic-piyasa/siparis-formu-veri";
import { musteriEsle, musteriMukerrer } from "@/lib/ic-piyasa/siparis-formu";
import { formDosyaAdi, formFarklari, formOzeti, type KayitVerisi, type SiparisFormuKaydi } from "@/lib/ic-piyasa/siparis-formu-olustur";
import { pdfeCevir, type GelenOkuma } from "@/lib/ic-piyasa/siparis-formu-gelen";
import type { SiparisFormuOkuma } from "@/lib/ic-piyasa/siparis-formu-oku";
import { IcGelenFormPaneli } from "@/components/ic-gelen-form-paneli";

async function saticiKaseZorunlu(companyId: string) {
  const k = await saticiKaseOku(companyId);
  if (!k) throw new Error("Satıcı kaşe-imzası tanımlı değil; form imzasız eklenemez.");
  return k;
}

/**
 * "Onay geldi" (02.12.2026): siparis formundan TEK SEFERLIK is emri. Proformada "Onay geldi -> dosya" ile ayni fikir.
 * Sira: musteri karti (yoksa olusturulur; ayni unvan / telefon varsa ikinci kart ACILMAZ) -> PDF depoya (imzali kopya
 * varsa o, gorselse PDF'e cevrilir; yoksa sistemin formu) -> `ic_siparis_formu_is_emri_ac` (tek islemde is emri + form
 * onayi; ikinci kez acilamaz). RPC hata verirse yuklenen PDF geri silinir.
 */
type YeniKart = { unvan: string; vergi_dairesi: string; vergi_no: string; adres: string; yetkili_ad: string; telefon: string; eposta: string; whatsapp_izin: boolean };

const inp = "w-full px-3 py-2 rounded-lg border text-sm text-white placeholder:text-slate-600 focus:outline-none focus:ring-2 focus:ring-emerald-500/40";
const inpStil = { backgroundColor: "#0F131A", borderColor: CARD_BORDER } as const;

export function IcSiparisFormuOnayPenceresi({ acik, kapat, form, musteriler, musterilerDegisti, acildi, gelenUygula }: {
  acik: boolean;
  kapat: () => void;
  form: SiparisFormuKaydi | null;
  musteriler: IcMusteri[];
  musterilerDegisti: () => Promise<void> | void;
  acildi: (isEmriNo: string, isEmriId: string) => void;
  /** Imzali kopyadaki farkli degerleri forma uygula (pencere kapanir, kullanici formu kaydeder) */
  gelenUygula: (o: SiparisFormuOkuma) => void;
}) {
  const { companyId } = useAuth();
  const { showToast } = useToast();
  const [secili, setSecili] = useState("");
  const [yeni, setYeni] = useState<YeniKart | null>(null);
  const [imzali, setImzali] = useState<{ dosya: File; okuma: GelenOkuma } | null>(null);
  const [farkOnay, setFarkOnay] = useState(false);
  const [isleniyor, setIsleniyor] = useState(false);

  const aktif = useMemo(() => musteriler.filter((m) => m.aktif), [musteriler]);

  useEffect(() => {
    if (!acik || !form) return;
    setImzali(null); setFarkOnay(false); setIsleniyor(false);
    const kart = form.musteri_id ? musteriler.find((m) => m.id === form.musteri_id) : null;
    const es = kart || musteriEsle(musteriler, { unvan: form.alici_unvan, adres: form.alici_adres, vergiDairesi: form.alici_vergi_dairesi, vergiNo: form.alici_vergi_no, yetkili: form.alici_yetkili, eposta: form.alici_eposta, telefon: form.alici_telefon });
    if (es && es.aktif) { setSecili(es.id); setYeni(null); }
    else {
      setSecili("");
      setYeni({
        unvan: form.alici_unvan, vergi_dairesi: form.alici_vergi_dairesi || "", vergi_no: form.alici_vergi_no || "", adres: form.alici_adres || "",
        yetkili_ad: form.alici_yetkili || "", telefon: form.alici_telefon || "", eposta: form.alici_eposta || "", whatsapp_izin: false,
      });
    }
    // Musteri listesi degistiginde secim sifirlanmasin (kart olusunca secili kalir)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [acik, form?.id]);

  const farklar = useMemo(() => (form && imzali ? formFarklari(form as unknown as KayitVerisi, imzali.okuma.okuma) : []), [form, imzali]);
  const formNoUyusmuyor = !!(form && imzali?.okuma.formNo && imzali.okuma.formNo !== form.form_no);

  if (!acik || !form) return null;

  const musteriHazirla = async (): Promise<string | null> => {
    if (!companyId) return null;
    if (!yeni) {
      if (!secili) { showToast("Müşteri kartı seçin ya da yeni kart oluşturun.", "error"); return null; }
      return secili;
    }
    const unvan = yeni.unvan.trim().replace(/\s+/g, " ");
    if (unvan.length < 2) { showToast("Müşteri ünvanı boş olamaz.", "error"); return null; }
    const vergiNo = yeni.vergi_no.replace(/\D/g, "");
    if (vergiNo && !/^\d{10,11}$/.test(vergiNo)) { showToast("Vergi no 10 (VKN) veya 11 (TCKN) haneli olmalı.", "error"); return null; }
    const tel = telefonNormallestir(yeni.telefon);
    if (tel === undefined) { showToast("Telefon numarası geçersiz. Örnek: 0532 111 22 33", "error"); return null; }
    const eposta = yeni.eposta.trim();
    if (eposta && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(eposta)) { showToast("E-posta adresi geçersiz.", "error"); return null; }
    if (yeni.whatsapp_izin && !tel) { showToast("WhatsApp izni için telefon numarası gerekli.", "error"); return null; }
    const ayni = musteriMukerrer(musteriler, { unvan, telefon: tel || null });
    if (ayni) {
      const neden = ayni.neden === "unvan" ? "ünvanla" : "telefonla";
      if (!ayni.musteri.aktif) {
        showToast(`Bu ${neden} kayıtlı pasif bir müşteri var: "${ayni.musteri.unvan}". Müşteriler sekmesinden kartı aktifleştirip tekrar deneyin.`, "error");
        return null;
      }
      setSecili(ayni.musteri.id); setYeni(null);
      showToast(`Bu ${neden} kayıtlı müşteri bulundu: "${ayni.musteri.unvan}". Yeni kart açılmadı, mevcut kart seçildi; kontrol edip tekrar onaylayın.`, "error");
      return null;
    }
    const r = await icMusteriKartiOlustur(companyId, {
      unvan, vergi_dairesi: yeni.vergi_dairesi.trim() || null, vergi_no: vergiNo || null, adres: yeni.adres.trim() || null,
      yetkili_ad: yeni.yetkili_ad.trim() || null, telefon: tel, eposta: eposta || null, whatsapp_izin: yeni.whatsapp_izin,
    });
    if (!r.tamam) { showToast(`Müşteri kartı oluşturulamadı: ${r.hata}`, "error"); return null; }
    const id = r.veri;
    setSecili(id); setYeni(null); // tekrar denemede ikinci kart acilmasin
    await musterilerDegisti();
    return id;
  };

  const ac = async () => {
    if (!companyId) return;
    if (farklar.length && !farkOnay) { showToast("Onaylı formda farklı değerler var; farkları onaylayın ya da forma uygulayın.", "error"); return; }
    setIsleniyor(true);
    try {
      const musteriId = await musteriHazirla();
      if (!musteriId) return;
      const ad = formDosyaAdi(form.form_no, form.alici_unvan, form.urun, form.form_tarihi);
      // Imzali kopya yoksa sistemin formu iş emrine KAYIT olarak eklenir: satici kase-imzasi olmadan eklenmez
      // (kase okunamazsa hata verir; imzasiz belge sessizce kayda gecmez).
      const dosya = imzali
        ? await pdfeCevir(imzali.dosya)
        : new File([(await import("@/lib/ic-piyasa/siparis-formu-pdf")).siparisFormuPdfBlob(
          { ...(form as unknown as KayitVerisi), form_no: form.form_no },
          { kase: await saticiKaseZorunlu(companyId) },
        )], ad, { type: "application/pdf" });
      const r = await siparisFormuIsEmriAc({
        companyId, formId: form.id, musteriId, dosya, imzali: !!imzali,
        ad: imzali ? imzali.dosya.name.replace(/\.[^.]+$/, ".pdf") : ad,
      });
      if (!r.tamam) { showToast(`İş emri açılamadı: ${r.hata}`, "error"); return; }
      acildi(r.veri.isEmriNo, r.veri.isEmriId);
    } catch (e) {
      showToast(`İş emri açılamadı: ${e instanceof Error ? e.message : String(e)}`, "error");
    } finally {
      setIsleniyor(false);
    }
  };

  const yeniAlan = (k: keyof YeniKart, etiket: string, tam = false) => (
    <label className={tam ? "sm:col-span-2" : ""}>
      <span className="mb-1 block text-xs" style={{ color: TEXT_MUTED }}>{etiket}</span>
      <input className={inp} style={inpStil} value={String(yeni?.[k] ?? "")} onChange={(e) => setYeni((y) => (y ? { ...y, [k]: e.target.value } : y))} />
    </label>
  );

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/60 p-4 sm:p-8" role="dialog" aria-modal="true" aria-label="Onay geldi, iş emri aç"
      onKeyDown={(e) => { if (e.key === "Escape" && !isleniyor) kapat(); }}>
      <div className="w-full max-w-3xl rounded-2xl border shadow-2xl" style={{ backgroundColor: CARD_BG, borderColor: CARD_BORDER }} data-testid="sf-onay-penceresi">
        <div className="flex items-start gap-3 border-b px-5 py-4" style={{ borderColor: CARD_BORDER }}>
          <ClipboardCheck size={20} style={{ color: ACCENT }} />
          <div className="min-w-0 flex-1">
            <h2 className="text-base font-semibold text-white">Onay geldi · {form.form_no}</h2>
            <p className="text-xs" style={{ color: TEXT_MUTED }}>{form.alici_unvan} · {formOzeti(form as unknown as KayitVerisi)}</p>
          </div>
          <button onClick={kapat} disabled={isleniyor} aria-label="Kapat" className="rounded-lg p-1.5 hover:bg-white/10"><X size={16} /></button>
        </div>

        <div className="space-y-5 px-5 py-4">
          {/* 1) Musteriden gelen onayli form (03.12.2026: en uste alindi; "musteriden gelen onayli formu ekleyebilmeliyiz") */}
          <section>
            <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold text-white"><FileText size={15} /> Müşteriden gelen onaylı form</h3>
            {imzali ? (
              <div className="space-y-2 rounded-lg border px-3 py-2.5" style={{ borderColor: CARD_BORDER }}>
                <div className="flex items-center gap-2 text-sm text-white">
                  <CheckCircle2 size={15} style={{ color: ACCENT }} />
                  <span className="truncate">{imzali.dosya.name}</span>
                  <span className="text-[11px]" style={{ color: TEXT_MUTED }}>{imzali.okuma.kaynak === "metin" ? "metinden okundu" : "yapay zekâ ile okundu"}{imzali.okuma.imzali === false ? " · imza / kaşe görünmüyor" : ""}</span>
                  <button onClick={() => { setImzali(null); setFarkOnay(false); }} className="ml-auto rounded p-1 hover:bg-white/10" aria-label="Onaylı formu kaldır"><X size={14} /></button>
                </div>
                {formNoUyusmuyor && <p className="text-xs text-amber-400">Belgedeki form numarası {imzali.okuma.formNo}; bu form {form.form_no}. Doğru belgeyi eklediğinizden emin olun.</p>}
                {farklar.length ? (
                  <div className="space-y-2">
                    <p className="flex items-center gap-1.5 text-xs text-amber-400"><AlertTriangle size={13} /> Onaylı formda farklı değerler var:</p>
                    <table className="w-full text-xs">
                      <thead><tr style={{ color: TEXT_MUTED }}><th className="py-1 text-left font-medium">Alan</th><th className="py-1 text-left font-medium">Formda</th><th className="py-1 text-left font-medium">Onaylı formda</th></tr></thead>
                      <tbody>{farklar.map((f) => <tr key={f.alan} className="border-t" style={{ borderColor: CARD_BORDER }}><td className="py-1 text-white">{f.alan}</td><td className="py-1" style={{ color: TEXT_MUTED }}>{f.formda}</td><td className="py-1 font-semibold text-amber-300">{f.gelende}</td></tr>)}</tbody>
                    </table>
                    <div className="flex flex-wrap items-center gap-3">
                      {form.durum !== "onaylandi" && (
                        <button type="button" onClick={() => gelenUygula(imzali.okuma.okuma)} className="rounded-lg border px-3 py-1.5 text-xs text-white hover:bg-white/5" style={{ borderColor: CARD_BORDER }}>Gelen değerleri forma uygula</button>
                      )}
                      <label className="flex items-center gap-2 text-xs text-white"><input type="checkbox" checked={farkOnay} onChange={(e) => setFarkOnay(e.target.checked)} /> Farkları gördüm; iş emri formdaki değerlerle açılsın</label>
                    </div>
                  </div>
                ) : (
                  <p className="text-xs" style={{ color: TEXT_MUTED }}>Okunan alanlar formla aynı.</p>
                )}
              </div>
            ) : (
              <IcGelenFormPaneli dugme="Onaylı formu oku ve ekle"
                aciklama="PDF ya da fotoğraf. Formla karşılaştırılır ve iş emrine bu belge eklenir; eklenmezse sistemin kaşe-imzalı formu eklenir."
                okundu={(s, d) => { if (!d) { showToast("Onaylı form için dosya ekleyin (yalnız metin eklenemez).", "error"); return; } setImzali({ dosya: d, okuma: s }); setFarkOnay(false); }} />
            )}
          </section>
          {/* 2) Musteri karti */}
          <section>
            <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold text-white"><Users size={15} /> Müşteri kartı</h3>
            <div className="mb-3 flex flex-wrap gap-2">
              <button type="button" onClick={() => setYeni(null)} className="rounded-lg border px-3 py-1.5 text-xs" style={!yeni ? { backgroundColor: ACCENT, borderColor: ACCENT, color: "#fff" } : { borderColor: CARD_BORDER, color: TEXT_MUTED }}>Mevcut kart</button>
              <button type="button" onClick={() => setYeni({ unvan: form.alici_unvan, vergi_dairesi: form.alici_vergi_dairesi || "", vergi_no: form.alici_vergi_no || "", adres: form.alici_adres || "", yetkili_ad: form.alici_yetkili || "", telefon: form.alici_telefon || "", eposta: form.alici_eposta || "", whatsapp_izin: false })}
                className="inline-flex items-center gap-1 rounded-lg border px-3 py-1.5 text-xs" style={yeni ? { backgroundColor: ACCENT, borderColor: ACCENT, color: "#fff" } : { borderColor: CARD_BORDER, color: TEXT_MUTED }}><UserPlus size={12} /> Yeni kart (formdaki bilgilerle)</button>
            </div>
            {!yeni ? (
              <select className={inp} style={inpStil} value={secili} onChange={(e) => setSecili(e.target.value)} aria-label="Müşteri kartı" data-testid="sf-onay-musteri">
                <option value="">Müşteri seçin…</option>
                {aktif.map((m) => <option key={m.id} value={m.id}>{m.unvan}{m.vergi_no ? ` · ${m.vergi_no}` : ""}</option>)}
              </select>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                {yeniAlan("unvan", "Ünvan", true)}
                {yeniAlan("vergi_dairesi", "Vergi dairesi")}
                {yeniAlan("vergi_no", "Vergi / T.C. no")}
                {yeniAlan("adres", "Adres", true)}
                {yeniAlan("yetkili_ad", "Yetkili")}
                {yeniAlan("telefon", "Telefon")}
                {yeniAlan("eposta", "E-posta")}
                <label className="flex items-center gap-2 self-end pb-2 text-xs text-white">
                  <input type="checkbox" checked={!!yeni.whatsapp_izin} onChange={(e) => setYeni((y) => (y ? { ...y, whatsapp_izin: e.target.checked } : y))} />
                  Müşteri WhatsApp bildirimi almayı kabul etti
                </label>
              </div>
            )}
          </section>

        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 border-t px-5 py-3" style={{ borderColor: CARD_BORDER }}>
          <span className="mr-auto text-[11px]" style={{ color: TEXT_MUTED }}>İş emri bir kez açılır; tonaj, fiyat ve vade formdan gelir. Sonraki değişiklikler iş emrinden yapılır.</span>
          <button onClick={kapat} disabled={isleniyor} className="rounded-lg border px-3 py-2 text-sm" style={{ borderColor: CARD_BORDER, color: TEXT_MUTED }}>Vazgeç</button>
          <button onClick={ac} disabled={isleniyor || (!yeni && !secili)} data-testid="sf-onay-ac"
            className="inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-sm font-semibold text-white disabled:opacity-40" style={{ backgroundColor: ACCENT }}>
            {isleniyor ? <Loader2 size={14} className="animate-spin" /> : <ClipboardCheck size={14} />} {yeni ? "Kartı oluştur ve iş emrini aç" : "İş emrini aç"}
          </button>
        </div>
      </div>
    </div>
  );
}

/**
 * Onayli formu SONRADAN ekle (03.12.2026): is emri onayli form olmadan acildiysa musterinin onayli / imzali kopyasi bir kez
 * eklenir; form ve is emri ayni belgeye baglanir (ic_siparis_formu_onayli_ekle). Form kilitli oldugundan farklar yalniz
 * uyari olarak gosterilir; is emri degerleri degismez (gerekirse is emrinden duzeltilir).
 */
export function IcOnayliFormEklePenceresi({ acik, kapat, form, eklendi }: {
  acik: boolean;
  kapat: () => void;
  form: SiparisFormuKaydi | null;
  eklendi: () => void;
}) {
  const { companyId } = useAuth();
  const { showToast } = useToast();
  const [belge, setBelge] = useState<{ dosya: File; okuma: GelenOkuma } | null>(null);
  const [isleniyor, setIsleniyor] = useState(false);
  useEffect(() => { if (acik) { setBelge(null); setIsleniyor(false); } }, [acik, form?.id]);
  const farklar = useMemo(() => (form && belge ? formFarklari(form as unknown as KayitVerisi, belge.okuma.okuma) : []), [form, belge]);
  if (!acik || !form) return null;
  const formNoUyusmuyor = !!(belge?.okuma.formNo && belge.okuma.formNo !== form.form_no);

  const ekle = async () => {
    if (!companyId || !belge) return;
    setIsleniyor(true);
    try {
      const dosya = await pdfeCevir(belge.dosya);
      const hata = await siparisFormuOnayliEkle({ companyId, formId: form.id, dosya, ad: belge.dosya.name.replace(/\.[^.]+$/, ".pdf").slice(0, 255) });
      if (hata) { showToast(`Eklenemedi: ${hata}`, "error"); return; }
      showToast(`${form.form_no} onaylı formu eklendi; iş emrindeki sipariş formu bu belge oldu.`, "success");
      eklendi();
    } catch (e) {
      showToast(`Eklenemedi: ${e instanceof Error ? e.message : String(e)}`, "error");
    } finally {
      setIsleniyor(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/60 p-4" role="dialog" aria-modal="true"
      onKeyDown={(e) => { if (e.key === "Escape" && !isleniyor) kapat(); }}>
      <div className="w-full max-w-2xl rounded-2xl border shadow-2xl" style={{ backgroundColor: CARD_BG, borderColor: CARD_BORDER }} data-testid="sf-onayli-ekle">
        <div className="flex items-start gap-3 border-b px-5 py-4" style={{ borderColor: CARD_BORDER }}>
          <FileText size={20} style={{ color: ACCENT }} />
          <div className="min-w-0 flex-1">
            <h2 className="text-base font-semibold text-white">Onaylı formu ekle · {form.form_no}</h2>
            <p className="text-xs" style={{ color: TEXT_MUTED }}>{form.alici_unvan} · {formOzeti(form as unknown as KayitVerisi)}</p>
          </div>
          <button onClick={kapat} disabled={isleniyor} aria-label="Kapat" className="rounded-lg p-1.5 hover:bg-white/10"><X size={16} /></button>
        </div>
        <div className="space-y-3 px-5 py-4">
          {belge ? (
            <div className="space-y-2 rounded-lg border px-3 py-2.5" style={{ borderColor: CARD_BORDER }}>
              <div className="flex items-center gap-2 text-sm text-white">
                <CheckCircle2 size={15} style={{ color: ACCENT }} />
                <span className="truncate">{belge.dosya.name}</span>
                <span className="text-[11px]" style={{ color: TEXT_MUTED }}>{belge.okuma.imzali === false ? "imza / kaşe görünmüyor" : ""}</span>
                <button onClick={() => setBelge(null)} className="ml-auto rounded p-1 hover:bg-white/10" aria-label="Belgeyi kaldır"><X size={14} /></button>
              </div>
              {formNoUyusmuyor && <p className="text-xs text-amber-400">Belgedeki form numarası {belge.okuma.formNo}; bu form {form.form_no}.</p>}
              {farklar.length ? (
                <div className="space-y-1">
                  <p className="flex items-center gap-1.5 text-xs text-amber-400"><AlertTriangle size={13} /> Onaylı formda farklı değerler var (iş emri değişmez; gerekirse iş emrinden düzeltin):</p>
                  <table className="w-full text-xs">
                    <thead><tr style={{ color: TEXT_MUTED }}><th className="py-1 text-left font-medium">Alan</th><th className="py-1 text-left font-medium">Formda</th><th className="py-1 text-left font-medium">Onaylı formda</th></tr></thead>
                    <tbody>{farklar.map((f) => <tr key={f.alan} className="border-t" style={{ borderColor: CARD_BORDER }}><td className="py-1 text-white">{f.alan}</td><td className="py-1" style={{ color: TEXT_MUTED }}>{f.formda}</td><td className="py-1 font-semibold text-amber-300">{f.gelende}</td></tr>)}</tbody>
                  </table>
                </div>
              ) : (
                <p className="text-xs" style={{ color: TEXT_MUTED }}>Okunan alanlar formla aynı.</p>
              )}
            </div>
          ) : (
            <IcGelenFormPaneli dugme="Onaylı formu oku" aciklama="PDF ya da fotoğraf."
              okundu={(s, d) => { if (!d) { showToast("Onaylı form için dosya ekleyin (yalnız metin eklenemez).", "error"); return; } setBelge({ dosya: d, okuma: s }); }} />
          )}
        </div>
        <div className="flex items-center justify-end gap-2 border-t px-5 py-3" style={{ borderColor: CARD_BORDER }}>
          <button onClick={kapat} disabled={isleniyor} className="rounded-lg border px-3 py-2 text-sm" style={{ borderColor: CARD_BORDER, color: TEXT_MUTED }}>Vazgeç</button>
          <button onClick={ekle} disabled={isleniyor || !belge} data-testid="sf-onayli-ekle-kaydet"
            className="inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-sm font-semibold text-white disabled:opacity-40" style={{ backgroundColor: ACCENT }}>
            {isleniyor ? <Loader2 size={14} className="animate-spin" /> : <CheckCircle2 size={14} />} Onaylı formu ekle
          </button>
        </div>
      </div>
    </div>
  );
}
