"use client";

/**
 * SOFOR EKIPMAN EKRANI (02.12.2026) - girissiz, araca ozel baglanti (Arac Atama Paneli > Tamamla).
 * Kullanici: "Sofor linke tikladiginda tek ekrana sigacak, ugrastirmayacak sade bir yapi gorecek: booking numarasi ve
 * ekipmanin kaclik oldugu, gida uygunlugu hatirlatmasi ve gorsel yukleme alani. 'Siradaki' diyecek ve 'Isleminiz
 * tamamlandi' mesaji alacak. O gun ayni link uzerinden islem yapacak. 2x aracta iki konteyner."
 * 02.12.2026 (2): "3 gorsele gerek yok. Sadece konteyner ve muhur gorselleri eklenmeli." + "tek ekrana sigdirabilmeliyiz"
 *  -> iki adim (FOTO_ADIMLARI), sikistirilmis duzen (telefonda kaydirmadan).
 * Dayaniklilik: fotograflar yuklendi ama "bitir" yarida kaldiysa (ag koptu / sayfa kapandi) sayfa acilinca kendisi bitirir.
 * Sofor numara YAZMAZ: okuma ve dogrulama sistemde + ofis onayinda (ekipman_bildirim_onayla).
 */
import React, { useCallback, useEffect, useRef, useState } from "react";
import { useParams } from "next/navigation";
import { AlertTriangle, Camera, Check, CheckCircle2, Loader2, ShieldCheck } from "lucide-react";
import { GENEL, GenelSayfaCerceve } from "@/components/genel-sayfa-cerceve";
import { ekipmanCagir, fotografiKucult, fotografYukle, tokenGecerli } from "@/lib/arac-atama/genel-api";
import { FOTO_ADIMLARI, GIDA_HATIRLATMA, aracEtiketi, ekipmanMetni, trTarih } from "@/lib/arac-atama/kurallar";

type Bildirim = { id: string; sefer: number; sira: number; durum: string; foto: number };
type Bilgi = { booking_no: string; tarih: string; kapasite: 1 | 2; depo: string | null; arac_no: number; plaka?: string | null; gecerli: boolean; kalan: number; bildirimler: Bildirim[] };

const FOTO_SAYISI = FOTO_ADIMLARI.length;

function Kart({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <section className={`rounded-2xl border p-4 ${className}`} style={{ backgroundColor: GENEL.kart, borderColor: GENEL.cizgi }}>{children}</section>;
}

export default function EkipmanSayfasi() {
  const params = useParams<{ token: string }>();
  const token = params?.token;
  const [bilgi, setBilgi] = useState<Bilgi | null>(null);
  const [hata, setHata] = useState<string | null>(null);
  const [mesgul, setMesgul] = useState(false);
  const girdi = useRef<HTMLInputElement>(null);
  const bitiriliyor = useRef<string | null>(null);
  const otomatikDenendi = useRef<Set<string>>(new Set());

  const yukle = useCallback(async () => {
    if (!tokenGecerli(token)) { setHata("Bağlantı geçersiz. Lütfen ofisten yeni bağlantı isteyin."); return; }
    const c = await ekipmanCagir<Bilgi>({ islem: "bilgi", token });
    if (c.ok) { setBilgi(c.veri); setHata(null); } else setHata(c.hata);
  }, [token]);
  useEffect(() => { yukle(); }, [yukle]);

  const acik = bilgi?.bildirimler.filter((b) => b.durum === "yukleniyor") ?? [];
  const aktif = acik[0] ?? null;
  const biten = bilgi?.bildirimler.filter((b) => b.durum !== "yukleniyor").length ?? 0;
  const seferdeki = aktif ? bilgi!.bildirimler.filter((b) => b.sefer === aktif.sefer) : [];

  const bitir = useCallback(async (id: string) => {
    if (bitiriliyor.current === id) return;
    bitiriliyor.current = id;
    const c = await ekipmanCagir({ islem: "bitir", token, bildirim: id });
    bitiriliyor.current = null;
    if (!c.ok) throw new Error(c.hata);
  }, [token]);

  const gonder = useCallback(async (id: string) => {
    setMesgul(true); setHata(null);
    try { await bitir(id); await yukle(); } catch (e) { setHata(e instanceof Error ? e.message : "Gönderilemedi."); } finally { setMesgul(false); }
  }, [bitir, yukle]);

  // Yarim kalmis gonderim: fotograflar tamam ama "bitir" ulasmamis -> sayfa acilinca BIR KEZ kendisi dener
  // (kalici hatada dongu yok; sofor "Gonder"e basar).
  useEffect(() => {
    if (!aktif || mesgul || aktif.foto < FOTO_SAYISI || otomatikDenendi.current.has(aktif.id)) return;
    otomatikDenendi.current.add(aktif.id);
    gonder(aktif.id);
  }, [aktif, mesgul, gonder]);

  const baslat = async () => {
    setMesgul(true); setHata(null);
    const c = await ekipmanCagir<{ ids: string[] }>({ islem: "baslat", token });
    if (!c.ok) setHata(c.hata);
    await yukle();
    setMesgul(false);
  };

  const fotoSecildi = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const dosya = e.target.files?.[0];
    e.target.value = "";
    if (!dosya || !aktif) return;
    setMesgul(true); setHata(null);
    try {
      const veri = await fotografiKucult(dosya);
      const izin = await ekipmanCagir<{ yol: string; imza: string }>({ islem: "yukle_url", token, bildirim: aktif.id });
      if (!izin.ok) throw new Error(izin.hata);
      await fotografYukle(izin.veri.yol, izin.veri.imza, veri);
      const kayit = await ekipmanCagir<{ foto: number }>({ islem: "foto", token, bildirim: aktif.id, yol: izin.veri.yol });
      if (!kayit.ok) throw new Error(kayit.hata);
      if (kayit.veri.foto >= FOTO_SAYISI) await bitir(aktif.id);
      await yukle();
    } catch (err) {
      setHata(err instanceof Error ? err.message : "Fotoğraf yüklenemedi.");
    } finally {
      setMesgul(false);
    }
  };

  if (!bilgi && !hata) {
    return <GenelSayfaCerceve ust="Ekipman Fotoğrafı" satisSatiri={false}><div className="flex justify-center py-16"><Loader2 className="animate-spin" /></div></GenelSayfaCerceve>;
  }
  if (!bilgi) {
    return (
      <GenelSayfaCerceve ust="Ekipman Fotoğrafı" satisSatiri={false}>
        <Kart><p className="flex items-start gap-2 text-base"><AlertTriangle className="shrink-0 mt-0.5" style={{ color: GENEL.turuncu }} />{hata}</p></Kart>
      </GenelSayfaCerceve>
    );
  }

  const ikili = bilgi.kapasite === 2;
  const adim = Math.min(aktif?.foto ?? 0, FOTO_SAYISI - 1);
  const tamamlandi = !aktif && biten > 0;

  return (
    <GenelSayfaCerceve ust={`${aracEtiketi(bilgi)} · ${trTarih(bilgi.tarih)}`} satisSatiri={false}>
      <input ref={girdi} type="file" accept="image/*" capture="environment" className="hidden" onChange={fotoSecildi} />
      <div className="space-y-3 -mt-2 sm:mt-0">
        <Kart>
          <div className="grid grid-cols-[1fr_auto] gap-x-3 gap-y-2">
            <div className="min-w-0"><p className="text-[11px]" style={{ color: GENEL.soluk }}>Booking</p><p className="text-xl font-bold tracking-wide truncate">{bilgi.booking_no}</p></div>
            <div className="text-right"><p className="text-[11px]" style={{ color: GENEL.soluk }}>Ekipman</p><p className="text-xl font-bold">{ekipmanMetni(bilgi.kapasite)}</p></div>
            <div className="col-span-2 min-w-0"><p className="text-[11px]" style={{ color: GENEL.soluk }}>Depo</p><p className="text-base font-semibold truncate">{bilgi.depo || "—"}</p></div>
          </div>
          {ikili && (
            <p className="mt-2 rounded-lg px-3 py-1.5 text-sm font-bold text-center" style={{ backgroundColor: "#FDE8DE", color: GENEL.turuncu }}>İKİ KONTEYNER ALINACAK</p>
          )}
        </Kart>

        <Kart className="!py-3">
          <p className="flex items-center gap-1.5 text-sm font-semibold mb-1"><ShieldCheck size={16} style={{ color: GENEL.yesil }} /> Gıdaya uygunluk</p>
          <ul className="text-[12.5px] leading-snug space-y-0.5 list-disc pl-5" style={{ color: GENEL.metin }}>
            {GIDA_HATIRLATMA.map((m) => <li key={m}>{m}</li>)}
          </ul>
        </Kart>

        <Kart>
          {tamamlandi ? (
            <div className="text-center py-2">
              <CheckCircle2 size={48} className="mx-auto" style={{ color: GENEL.yesil }} />
              <p className="mt-2 text-2xl font-bold">İşleminiz tamamlandı</p>
              <p className="mt-1 text-sm" style={{ color: GENEL.soluk }}>Bugün bu bağlantıyla {biten} konteyner gönderildi. Teşekkürler.</p>
              {bilgi.gecerli && bilgi.kalan > 0 && (
                <button type="button" onClick={baslat} disabled={mesgul}
                  className="mt-4 w-full rounded-xl py-3.5 text-lg font-semibold border-2" style={{ borderColor: GENEL.lacivert, color: GENEL.lacivert }}>
                  {mesgul ? "Bekleyin…" : "Yeni konteyner aldım"}
                </button>
              )}
            </div>
          ) : !aktif ? (
            <div className="text-center">
              <p className="text-base mb-3">Konteyneri aldığınızda fotoğraf çekmeye başlayın.</p>
              <button type="button" onClick={baslat} disabled={mesgul || !bilgi.gecerli}
                className="w-full rounded-xl py-4 text-xl font-bold text-white flex items-center justify-center gap-2 disabled:opacity-60" style={{ backgroundColor: GENEL.lacivert }}>
                {mesgul ? <Loader2 className="animate-spin" /> : <Camera />} Başla
              </button>
              {!bilgi.gecerli && <p className="mt-2 text-sm" style={{ color: GENEL.turuncu }}>Bu bağlantının süresi doldu. Ofisi arayın.</p>}
            </div>
          ) : (
            <div>
              {seferdeki.length > 1 && <p className="text-sm font-semibold text-center mb-2" style={{ color: GENEL.turuncu }}>Konteyner {aktif.sira} / {seferdeki.length}</p>}
              <ol className="grid grid-cols-2 gap-2 mb-3" aria-label="Fotoğraf adımları">
                {FOTO_ADIMLARI.map((a, i) => {
                  const bitti = i < aktif.foto;
                  const simdi = i === adim && !bitti;
                  return (
                    <li key={a.baslik} className="rounded-xl border-2 px-3 py-2 flex items-center gap-2"
                      style={{ borderColor: bitti ? GENEL.yesil : simdi ? GENEL.lacivert : GENEL.cizgi, backgroundColor: bitti ? "#E8F4EE" : "transparent" }}>
                      <span className="w-6 h-6 shrink-0 rounded-full flex items-center justify-center text-xs font-bold text-white" style={{ backgroundColor: bitti ? GENEL.yesil : simdi ? GENEL.lacivert : "#B8B5AC" }}>
                        {bitti ? <Check size={14} /> : i + 1}
                      </span>
                      <span className="text-sm font-semibold leading-tight">{a.baslik}</span>
                    </li>
                  );
                })}
              </ol>
              {aktif.foto >= FOTO_SAYISI ? (
                <button type="button" onClick={() => gonder(aktif.id)} disabled={mesgul}
                  className="w-full rounded-xl py-4 text-lg font-bold text-white flex items-center justify-center gap-2 disabled:opacity-60" style={{ backgroundColor: GENEL.yesil }}>
                  {mesgul ? <><Loader2 className="animate-spin" /> Gönderiliyor…</> : <><CheckCircle2 /> Gönder</>}
                </button>
              ) : (<>
              <p className="text-sm text-center mb-3" style={{ color: GENEL.soluk }}>{FOTO_ADIMLARI[adim].ipucu}</p>
              <button type="button" onClick={() => girdi.current?.click()} disabled={mesgul}
                className="w-full rounded-xl py-4 text-lg font-bold text-white flex items-center justify-center gap-2 disabled:opacity-60" style={{ backgroundColor: GENEL.lacivert }}>
                {mesgul ? <><Loader2 className="animate-spin" /> Yükleniyor…</> : <><Camera /> {FOTO_ADIMLARI[adim].baslik} fotoğrafı çek</>}
              </button>
              </>)}
            </div>
          )}
          {hata && <p className="mt-3 flex items-start gap-2 text-sm" style={{ color: GENEL.turuncu }}><AlertTriangle size={18} className="shrink-0" />{hata}</p>}
        </Kart>
      </div>
    </GenelSayfaCerceve>
  );
}
