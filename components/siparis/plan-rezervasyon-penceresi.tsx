"use client";
/**
 * YUKLEME PLANI - REZERVASYON GIR / DUZENLE penceresi (02.12.2026). Rezervasyon kartiyla ayni alanlar + navlun para
 * birimi, free time, transit. Nereye yazilacagi satirdan (lib/siparis/plan-rezervasyon.ts rezervasyonHedefi):
 *   - dosyasiz siparis / plan satiri -> plan_rezervasyon_kaydet (plan tablosu; zorunlu: booking, adet, acente, ardiyesiz ya da ETD)
 *   - dosyasi olan siparis / dosya rezervasyonu -> rezervasyon karti kodu (lib/rezervasyon/kayit.ts; kartin zorunlu alanlari)
 *     ardindan plan satiri (free time / transit / ETD aynasi)
 * Liman teklifleri pencerede listelenir; "Kullan" acente / navlun / free time / transit alanlarini doldurur.
 * 02.12.2026 hizli doldurma: booking onayinin mail metni yapistirilir ve / veya ekran goruntusu (Ctrl+V) / PDF eklenir;
 * okunan alanlar (edge rezervasyon-oku) forma yazilir ve isaretlenir. Kayit kullanicinin "Kaydet"iyle; okuma yalniz oneri.
 */
import React, { useEffect, useMemo, useState } from "react";
import { CalendarDays, Paperclip, ScanText, Trash2, X } from "lucide-react";
import type { Dosya } from "@/lib/supabase";
import { useAuth } from "@/lib/auth-context";
import { CARD_BG, CARD_BORDER, TEXT_MUTED, ACCENT } from "@/lib/theme";
import { navlunAliciyaAitMi } from "@/lib/teslim-sekli";
import { buildFormFromRez, formatSaatInput, rezervasyonDosyayaKaydet, rezervasyonVeDosyaOku, validateForm, type RezDosyaOzeti } from "@/lib/rezervasyon/kayit";
import type { PlanSatiri } from "@/lib/siparis/liste";
import type { BekleyenDurum, LimanNavlunu } from "@/lib/siparis/plan-bekleyen";
import {
  dosyaYolu, kartFormu, okumayiFormaUygula, ortakHatalar, planFormHatalari, plandanForm, planVerisi, rezervasyonHedefi, teklifiUygula, type PlanRezForm,
} from "@/lib/siparis/plan-rezervasyon";
import { OKUMA_DOSYA_TURLERI, rezervasyonOku } from "@/lib/siparis/rezervasyon-oku";
import { planRezervasyonKaydet } from "@/lib/siparis/veri";

type DosyaOzeti = RezDosyaOzeti;

const girdi = "w-full px-3 py-2 border rounded-lg text-sm text-white";
const girdiStil = { borderColor: CARD_BORDER, backgroundColor: CARD_BG } as const;
const para = (n: number, p: string) => `${n.toLocaleString("tr-TR", { maximumFractionDigits: 2 })} ${p === "USD" ? "$" : p === "EUR" ? "€" : p}`;

export function PlanRezervasyonPenceresi({ satir, durum, navlunlar, teklifHatasi, onKapat, onKaydedildi }: {
  satir: PlanSatiri;
  durum?: BekleyenDurum | null;
  /** Varis limaninin son teklifleri (ucuzdan) */
  navlunlar: LimanNavlunu[] | null;
  teklifHatasi: boolean;
  onKapat: () => void;
  /** sonraki: dosyasi acilmamis siparise booking girildi -> sayfa dosyayi bu booking ile acar (08.12.2026) */
  onKaydedildi: (mesaj: string, tur: "success" | "error", sonraki?: { booking: string; konteyner: number | null }) => void;
}) {
  const { companyId } = useAuth();
  const hedef = useMemo(() => rezervasyonHedefi(satir, durum), [satir, durum]);
  const kartYolu = dosyaYolu(hedef);
  const yeni = hedef.tur === "plan_yeni" || hedef.tur === "dosya_yeni";
  const [form, setForm] = useState<PlanRezForm>(() => plandanForm(satir));
  const [hatalar, setHatalar] = useState<Record<string, string>>({});
  const [dosya, setDosya] = useState<DosyaOzeti | null>(null);
  const [rezDosyaId, setRezDosyaId] = useState<string | null>(hedef.tur === "dosya_yeni" ? hedef.dosyaId : null);
  const [yukleniyor, setYukleniyor] = useState(kartYolu);
  const [kaydediliyor, setKaydediliyor] = useState(false);
  const [silOnay, setSilOnay] = useState(false);
  const [genelHata, setGenelHata] = useState<string | null>(null);
  // Hizli doldurma (booking onayi metni / ekran goruntusu / PDF)
  const [okumaAcik, setOkumaAcik] = useState(yeni);
  const [okumaMetni, setOkumaMetni] = useState("");
  const [okumaDosyasi, setOkumaDosyasi] = useState<File | null>(null);
  const [okunuyor, setOkunuyor] = useState(false);
  const [okumaSonucu, setOkumaSonucu] = useState<{ tur: "ok" | "hata"; metin: string } | null>(null);
  const [dolan, setDolan] = useState<Set<string>>(new Set());

  // Kart yolunda gercek kayitlar okunur (teslim sekli: FOB'da navlun opsiyonel; duzenlemede rezervasyonun kendi alanlari)
  useEffect(() => {
    if (!kartYolu || !companyId) return;
    let iptal = false;
    (async () => {
      try {
        const { rez, dosya: ds } = await rezervasyonVeDosyaOku(companyId,
          hedef.tur === "rez_duzenle" ? hedef.rezervasyonId : null, hedef.tur === "dosya_yeni" ? hedef.dosyaId : null);
        if (iptal) return;
        setDosya(ds); setRezDosyaId(ds.id);
        setForm((f) => {
          const ek = { navlun_para: ds.para_birimi === "EUR" ? "EUR" : "USD", free_time_gun: f.free_time_gun, transit_gun: f.transit_gun };
          if (rez) return { ...f, ...buildFormFromRez(rez, ds as Dosya), ...ek };
          // yeni rezervasyon: siparisin adedi / limani planda; dosyanin varis limani / navlunu varsa o
          return { ...f, ...ek, varis_limani: ds.varis_limani || f.varis_limani,
            navlun_tutari: ds.navlun_tutari?.toString() || f.navlun_tutari, lokal_masraf_tutari: ds.lokal_masraf_tutari?.toString() || f.lokal_masraf_tutari };
        });
      } catch (e) { if (!iptal) setGenelHata(e instanceof Error ? e.message : "Kayıt okunamadı."); }
      finally { if (!iptal) setYukleniyor(false); }
    })();
    return () => { iptal = true; };
  }, [kartYolu, companyId, hedef]);

  const guncelle = (alan: keyof PlanRezForm, deger: string | number) => {
    setForm((f) => ({ ...f, [alan]: deger }));
    setDolan((d) => { if (!d.has(alan)) return d; const y = new Set(d); y.delete(alan); return y; });
  };
  const dosyaSec = (f: File | null | undefined) => {
    if (!f) return;
    if (!OKUMA_DOSYA_TURLERI.includes(f.type)) { setOkumaSonucu({ tur: "hata", metin: "Dosya PNG, JPG, WEBP ya da PDF olmalı." }); return; }
    setOkumaDosyasi(f); setOkumaSonucu(null);
  };
  // Ctrl+V ile ekran goruntusu (metin yapistirma oldugu gibi kalir)
  const yapistir = (e: React.ClipboardEvent) => {
    const resim = Array.from(e.clipboardData?.items || []).find((x) => x.kind === "file" && x.type.startsWith("image/"));
    const f = resim?.getAsFile();
    if (f) { e.preventDefault(); dosyaSec(new File([f], "ekran-goruntusu.png", { type: f.type || "image/png" })); }
  };
  const okuVeDoldur = async () => {
    setOkunuyor(true); setOkumaSonucu(null);
    try {
      const { alanlar, okunan } = await rezervasyonOku({ metin: okumaMetni, dosya: okumaDosyasi });
      if (!okunan) { setOkumaSonucu({ tur: "hata", metin: "Belgede booking bilgisi bulunamadı; bilgileri elle girin." }); return; }
      const r = okumayiFormaUygula(form, alanlar);
      setForm(r.form); setDolan(new Set(r.dolan)); setHatalar({});
      setOkumaSonucu({ tur: "ok", metin: `${r.dolan.length} alan dolduruldu (yeşil çerçeveli). Kaydetmeden önce kontrol edin.` });
    } catch (err) {
      setOkumaSonucu({ tur: "hata", metin: err instanceof Error ? err.message : "Okunamadı." });
    } finally { setOkunuyor(false); }
  };
  const navlunOpsiyonel = kartYolu && dosya ? navlunAliciyaAitMi(dosya.teslim_sekli) : true;
  // Yildiz: kart yolunda rezervasyon kartinin zorunlu alanlari (FOB'da navlun / lokal haric), plan yolunda booking / adet / acente
  const zorunlu = (alan: string) => {
    if (!kartYolu) return ["booking_no", "konteyner_adedi", "acente_ismi", "ardiyesiz_giris", "gemi_kalkis_tarihi"].includes(alan);
    if (alan === "free_time_gun" || alan === "transit_gun") return false;
    if (alan === "navlun_tutari" || alan === "lokal_masraf_tutari") return !navlunOpsiyonel;
    return true;
  };

  const kaydet = async () => {
    setGenelHata(null);
    if (hedef.tur === "yok") { setGenelHata(hedef.neden); return; }
    const e = kartYolu ? { ...validateForm(kartFormu(form), navlunOpsiyonel), ...ortakHatalar(form) }
      : planFormHatalari(form, hedef.tur === "plan_yeni" ? satir.konteyner : null);
    setHatalar(e);
    if (Object.keys(e).length) return;
    setKaydediliyor(true);
    try {
      if (hedef.tur === "plan_yeni" || hedef.tur === "plan_duzenle") {
        await planRezervasyonKaydet(hedef.hedef, planVerisi(form));
        if (hedef.tur === "plan_yeni") {
          const adet = Number(form.konteyner_adedi) || satir.konteyner || null;
          onKaydedildi(`${form.booking_no.trim()} kaydedildi.`, "success", { booking: form.booking_no.trim(), konteyner: adet });
        } else onKaydedildi(`${form.booking_no.trim()} güncellendi.`, "success");
        return;
      }
      if (!companyId || !rezDosyaId) throw new Error("Dosya bilgisi okunamadı; pencereyi kapatıp yeniden açın.");
      const sonuc = await rezervasyonDosyayaKaydet({
        companyId, dosyaId: rezDosyaId, rezervasyonId: hedef.tur === "rez_duzenle" ? hedef.rezervasyonId : null, form: kartFormu(form),
      });
      if (sonuc.anaHata || !sonuc.rezId) { setGenelHata(sonuc.mesaj); return; }
      // Plan satiri (free time / transit / ETD / varis): rezervasyonun plan satiri yoksa acilir, varsa guncellenir
      const planHedef = hedef.tur === "rez_duzenle" ? hedef.planHedef : `rez:${sonuc.rezId}`;
      try { await planRezervasyonKaydet(planHedef, planVerisi(form)); }
      catch (pe) {
        onKaydedildi(`Rezervasyon dosyaya kaydedildi ancak yükleme planı satırı güncellenemedi: ${pe instanceof Error ? pe.message : "bilinmeyen hata"}`, "error");
        return;
      }
      onKaydedildi(sonuc.mesaj, sonuc.tur);
    } catch (err) {
      setGenelHata(err instanceof Error ? err.message : "Kaydedilemedi.");
    } finally { setKaydediliyor(false); }
  };

  const sil = async () => {
    if (hedef.tur !== "plan_duzenle") return;
    setKaydediliyor(true); setGenelHata(null);
    try { await planRezervasyonKaydet(hedef.hedef, {}, "sil"); onKaydedildi(`${satir.booking_no || "Booking"} plandan kaldırıldı; sipariş yeniden rezervasyon bekliyor.`, "success"); }
    catch (err) { setGenelHata(err instanceof Error ? err.message : "Kaldırılamadı."); setSilOnay(false); }
    finally { setKaydediliyor(false); }
  };

  const hata = (alan: string) => (hatalar[alan] ? <p className="text-xs text-red-400 mt-0.5">{hatalar[alan]}</p> : null);
  // Plan yolunda ardiyesiz giris / ETD'den BIRI zorunlu: "**"
  const yildiz = (alan: string) => (!zorunlu(alan) ? "" : !kartYolu && (alan === "ardiyesiz_giris" || alan === "gemi_kalkis_tarihi") ? " **" : " *");
  const etiket = (metin: string, alan: string) => (
    <label className="block text-xs font-medium mb-1" style={{ color: dolan.has(alan) ? "#6EE7B7" : TEXT_MUTED }}>{metin}{yildiz(alan)}</label>
  );
  const stil = (alan: string) => (dolan.has(alan) ? { ...girdiStil, borderColor: "#10B981", boxShadow: "0 0 0 1px #10B981" } : girdiStil);
  const metin = (alan: keyof PlanRezForm, baslik: string, ek: { buyuk?: boolean; yer?: string; en?: number } = {}) => (
    <div>
      {etiket(baslik, alan)}
      <input value={String(form[alan] ?? "")} maxLength={ek.en} placeholder={ek.yer} data-alan={alan}
        onChange={(e) => guncelle(alan, ek.buyuk ? e.target.value.toUpperCase() : e.target.value)} className={girdi} style={stil(alan)} />
      {hata(alan)}
    </div>
  );
  const tarih = (alan: keyof PlanRezForm, baslik: string, saatAlani?: "talimat_cutoff_saat" | "beyanname_cutoff_saat") => (
    <div>
      {etiket(baslik, alan)}
      <div className="flex gap-1.5">
        <input type="date" value={String(form[alan] ?? "")} data-alan={alan} onChange={(e) => guncelle(alan, e.target.value)}
          className={girdi} style={{ ...stil(alan), colorScheme: "dark" }} />
        {saatAlani ? (
          <input value={form[saatAlani]} placeholder="SS:DD" maxLength={5} data-alan={saatAlani} onChange={(e) => guncelle(saatAlani, formatSaatInput(e.target.value))}
            className="w-20 shrink-0 px-2 py-2 border rounded-lg text-sm text-white tabular-nums" style={stil(saatAlani)} />
        ) : null}
      </div>
      {hata(alan)}{saatAlani ? hata(saatAlani) : null}
    </div>
  );

  const baslik = yeni ? "Rezervasyon gir" : "Rezervasyonu düzenle";
  const paraEtiketi = kartYolu ? (dosya?.para_birimi || "USD") : form.navlun_para;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50" onClick={kaydediliyor ? undefined : onKapat} data-testid="plan-rezervasyon-penceresi">
      <div className="rounded-2xl shadow-2xl w-full max-w-4xl mx-4 max-h-[90vh] overflow-y-auto p-5 animate-fade-up" style={{ backgroundColor: CARD_BG, border: `1px solid ${CARD_BORDER}` }}
        onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-3 mb-3">
          <div className="min-w-0">
            <h4 className="font-semibold text-sm text-white flex items-center gap-2"><CalendarDays size={15} style={{ color: ACCENT }} />{baslik}</h4>
            <p className="text-xs mt-0.5" style={{ color: TEXT_MUTED }}>
              {[satir.musteri, satir.proforma_no, satir.cinsi, satir.varis_limani].filter(Boolean).join(" · ")}
              {hedef.tur === "plan_yeni" && satir.konteyner ? ` · bekleyen ${satir.konteyner} konteyner` : ""}
            </p>
            <p className="text-[11px] mt-1" style={{ color: TEXT_MUTED }}>
              {kartYolu
                ? <>Kayıt <span className="text-white">{dosya?.dosya_no || "ihracat dosyası"}</span> dosyasının Rezervasyon kartına yazılır (kartla aynı zorunlu alanlar) ve yükleme planında görünür.</>
                : <>Kayıt yükleme planına yazılır; eksik bilgiler sonradan Düzenle ile tamamlanabilir. Dosya açılıp aynı booking girildiğinde satır dosyaya bağlanır.</>}
            </p>
          </div>
          <button onClick={onKapat} disabled={kaydediliyor} className="hover:text-white shrink-0" style={{ color: TEXT_MUTED }} title="Kapat"><X size={18} /></button>
        </div>

        <div className="mb-3 rounded-lg border" style={{ borderColor: CARD_BORDER }} data-testid="pencere-okuma">
          <button type="button" onClick={() => setOkumaAcik((x) => !x)} className="w-full flex items-center justify-between px-3 py-2 text-left">
            <span className="inline-flex items-center gap-2 text-xs font-semibold text-white"><ScanText size={14} style={{ color: ACCENT }} />Booking onayından doldur</span>
            <span className="text-[11px]" style={{ color: TEXT_MUTED }}>mail metni yapıştırın · ekran görüntüsü (Ctrl+V) ya da PDF ekleyin {okumaAcik ? "▴" : "▾"}</span>
          </button>
          {okumaAcik ? (
            <div className="px-3 pb-3 space-y-2" onPaste={yapistir}
              onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); dosyaSec(e.dataTransfer.files?.[0]); }}>
              <textarea value={okumaMetni} onChange={(e) => setOkumaMetni(e.target.value)} rows={3} data-testid="okuma-metni"
                placeholder="Acentenin booking onayı mailini buraya yapıştırın. Ekran görüntüsünü de bu alana Ctrl+V ile ekleyebilir ya da dosyayı sürükleyebilirsiniz."
                className="w-full px-3 py-2 border rounded-lg text-xs text-white resize-y" style={girdiStil} />
              <div className="flex flex-wrap items-center gap-2">
                <label className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border text-xs text-white cursor-pointer hover:bg-white/[0.04]" style={{ borderColor: CARD_BORDER }}>
                  <Paperclip size={13} /> Görsel / PDF seç
                  <input type="file" accept={OKUMA_DOSYA_TURLERI.join(",")} className="hidden" onChange={(e) => { dosyaSec(e.target.files?.[0]); e.target.value = ""; }} />
                </label>
                {okumaDosyasi ? (
                  <span className="inline-flex items-center gap-1 text-[11px] text-white" data-testid="okuma-dosyasi">
                    {okumaDosyasi.name} · {Math.round(okumaDosyasi.size / 1024)} KB
                    <button type="button" onClick={() => setOkumaDosyasi(null)} title="Kaldır" style={{ color: TEXT_MUTED }}><X size={12} /></button>
                  </span>
                ) : null}
                <button type="button" onClick={okuVeDoldur} disabled={okunuyor || (!okumaMetni.trim() && !okumaDosyasi)} data-testid="okuma-oku"
                  className="ml-auto inline-flex items-center gap-1.5 h-8 px-3 rounded-lg text-xs font-semibold text-white disabled:opacity-50" style={{ backgroundColor: ACCENT }}>
                  <ScanText size={13} /> {okunuyor ? "Okunuyor…" : "Oku ve doldur"}
                </button>
              </div>
              {okumaSonucu ? (
                <p className={`text-[11px] ${okumaSonucu.tur === "ok" ? "text-emerald-300" : "text-red-400"}`} data-testid="okuma-sonucu">{okumaSonucu.metin}</p>
              ) : null}
            </div>
          ) : null}
        </div>

        {navlunlar === null ? (
          <p role="status" className="mb-3 text-xs" style={{ color: TEXT_MUTED }}>
            {teklifHatasi ? "Navlun teklifleri okunamadı." : "Navlun teklifleri yükleniyor…"}
          </p>
        ) : navlunlar.length ? (
          <div className="mb-3 rounded-lg border px-3 py-2" style={{ borderColor: CARD_BORDER }} data-testid="pencere-teklifler">
            <span className="text-[10px] uppercase tracking-wide font-semibold" style={{ color: TEXT_MUTED }}>Son navlun teklifleri (ucuzdan)</span>
            <div className="mt-1 flex flex-wrap gap-1.5">
              {navlunlar.map((n) => (
                <button key={n.id || n.acente} type="button" onClick={() => setForm((f) => teklifiUygula(f, n))} disabled={kartYolu && n.para !== paraEtiketi}
                  title={kartYolu && n.para !== paraEtiketi ? `Dosyanın para birimi ${paraEtiketi}` : "Acente, navlun, free time ve transit alanlarını doldurur"}
                  className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md border text-xs hover:bg-white/[0.04] disabled:opacity-40" style={{ borderColor: CARD_BORDER }}>
                  <span className="text-emerald-300 font-semibold tabular-nums">{para(n.tutar, n.para)}</span>
                  <span className="text-white">{n.acente}</span>
                  <span style={{ color: TEXT_MUTED }}>{[n.ekipman, n.freeTime !== null ? `FT ${n.freeTime}` : null, n.transit ? `${n.transit} gün` : null].filter(Boolean).join(" · ")}</span>
                  <span className="font-semibold" style={{ color: ACCENT }}>Kullan</span>
                </button>
              ))}
            </div>
          </div>
        ) : null}

        {yukleniyor ? <p className="py-8 text-center text-sm" style={{ color: TEXT_MUTED }}>Kayıt okunuyor…</p> : (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
            {metin("booking_no", "Booking No", { buyuk: true, en: 50 })}
            <div>
              {etiket("Konteyner Adedi", "konteyner_adedi")}
              <input type="number" min={1} value={form.konteyner_adedi || ""} data-alan="konteyner_adedi"
                onChange={(e) => guncelle("konteyner_adedi", parseInt(e.target.value) || 0)} className={girdi} style={stil("konteyner_adedi")} />
              {hata("konteyner_adedi")}
            </div>
            {metin("acente_ismi", "Acente", { buyuk: true, yer: "örn: CMA CGM" })}
            {metin("yuklenme_limani", "Yükleme Limanı", { buyuk: true })}
            {metin("gemi_adi", "Gemi Adı", { buyuk: true })}
            {metin("sefer_no", "Sefer No", { buyuk: true })}
            {metin("varis_limani", "Varış Limanı")}
            {metin("ekipman_alim_yeri", "Ekipman Alım Yeri", { buyuk: true })}
            {tarih("ekipman_alim_tarihi", "Boş Ekipman Alım")}
            {tarih("ardiyesiz_giris", "Ardiyesiz Giriş")}
            {tarih("talimat_cutoff", "Talimat Cut-Off", "talimat_cutoff_saat")}
            {tarih("beyanname_cutoff", "Beyan Cut-Off", "beyanname_cutoff_saat")}
            {tarih("gemi_kalkis_tarihi", "ETD (Gemi Kalkış)")}
            <div>
              {etiket(`Navlun (kont. başı, ${paraEtiketi})`, "navlun_tutari")}
              <div className="flex gap-1.5">
                <input value={form.navlun_tutari} placeholder="örn: 1.780" inputMode="decimal" data-alan="navlun_tutari"
                  onChange={(e) => guncelle("navlun_tutari", e.target.value)} className={girdi} style={girdiStil} />
                {!kartYolu ? (
                  <select value={form.navlun_para} onChange={(e) => guncelle("navlun_para", e.target.value)} data-alan="navlun_para"
                    className="w-20 shrink-0 px-2 py-2 border rounded-lg text-sm text-white" style={girdiStil}>
                    <option value="USD">USD</option><option value="EUR">EUR</option>
                  </select>
                ) : null}
              </div>
              {hata("navlun_tutari")}
            </div>
            {metin("lokal_masraf_tutari", `Lokal (kont. başı, ${paraEtiketi})`, { yer: "örn: 150" })}
            <div className="grid grid-cols-2 gap-1.5">
              <div>
                {etiket("Free time (gün)", "free_time_gun")}
                <input value={form.free_time_gun} inputMode="numeric" maxLength={2} data-alan="free_time_gun"
                  onChange={(e) => guncelle("free_time_gun", e.target.value.replace(/\D/g, ""))} className={girdi} style={stil("free_time_gun")} />
                {hata("free_time_gun")}
              </div>
              <div>
                {etiket("Transit (gün)", "transit_gun")}
                <input value={form.transit_gun} inputMode="numeric" maxLength={3} data-alan="transit_gun"
                  onChange={(e) => guncelle("transit_gun", e.target.value.replace(/\D/g, ""))} className={girdi} style={stil("transit_gun")} />
                {hata("transit_gun")}
              </div>
            </div>
            {!kartYolu ? (
              <p className="sm:col-span-2 md:col-span-4 text-[11px]" style={{ color: TEXT_MUTED }}>
                * zorunlu · ** ardiyesiz giriş ya da ETD&apos;den biri zorunlu. Diğer bilgiler sonradan Düzenle ile tamamlanabilir.
              </p>
            ) : null}
            {kartYolu && navlunOpsiyonel ? (
              <p className="sm:col-span-2 md:col-span-4 text-xs" style={{ color: TEXT_MUTED }}>
                Teslim şekli {(dosya?.teslim_sekli || "").trim().toUpperCase()}: navlunu alıcı öder, navlun ve lokal masraf boş bırakılabilir.
              </p>
            ) : null}
          </div>
        )}

        {genelHata ? <p className="mt-3 text-sm text-red-400" data-testid="pencere-hata">{genelHata}</p> : null}

        <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            {hedef.tur === "plan_duzenle" && satir.plan_kaynak === "elle" ? (
              silOnay ? (
                <span className="inline-flex items-center gap-2 text-xs">
                  <span className="text-amber-300">Booking plandan kaldırılsın; sipariş yeniden rezervasyon beklesin mi?</span>
                  <button onClick={sil} disabled={kaydediliyor} className="px-2.5 py-1.5 rounded-lg bg-red-500/80 text-white font-semibold disabled:opacity-50">Evet, kaldır</button>
                  <button onClick={() => setSilOnay(false)} disabled={kaydediliyor} className="px-2.5 py-1.5 rounded-lg border text-white" style={{ borderColor: CARD_BORDER }}>Vazgeç</button>
                </span>
              ) : (
                <button onClick={() => setSilOnay(true)} disabled={kaydediliyor} className="inline-flex items-center gap-1.5 text-xs text-red-300 hover:text-red-200" data-testid="pencere-kaldir">
                  <Trash2 size={13} /> Booking&apos;i kaldır (iptal)
                </button>
              )
            ) : null}
          </div>
          <div className="flex gap-2">
            <button onClick={onKapat} disabled={kaydediliyor} className="px-4 py-2 rounded-lg text-xs font-semibold border text-white" style={{ borderColor: CARD_BORDER }}>İptal</button>
            <button onClick={kaydet} disabled={kaydediliyor || yukleniyor || hedef.tur === "yok"} data-testid="pencere-kaydet"
              className="px-4 py-2 rounded-lg text-xs font-semibold text-white disabled:opacity-50" style={{ backgroundColor: ACCENT }}>
              {kaydediliyor ? "Kaydediliyor…" : hedef.tur === "plan_yeni" ? "Kaydet ve dosyayı aç" : yeni ? "Kaydet ve plana ekle" : "Kaydet"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
