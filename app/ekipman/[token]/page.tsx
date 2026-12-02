"use client";

/**
 * SOFOR EKIPMAN EKRANI (02.12.2026) - girissiz, araca ozel baglanti (Arac Atama Paneli > Tamamla).
 * Kullanici: "Sofor linke tikladiginda tek ekrana sigacak, ugrastirmayacak sade bir yapi gorecek: booking numarasi ve
 * ekipmanin kaclik oldugu, gida uygunlugu hatirlatmasi ve gorsel yukleme alani. Fotografini cekecek; sirasi fark etmeksizin
 * on ve arka (+ muhur) gorsellerini yukleyecek, 'siradaki' diyecek ve 'Isleminiz tamamlandi' mesaji alacak. O gun ayni
 * link uzerinden islem yapacak. 2x aracta iki konteyner."
 * Sofor numara YAZMAZ: okuma ve dogrulama sistemde + ofis onayinda (ekipman_bildirim_onayla).
 */
import React, { useCallback, useEffect, useRef, useState } from "react";
import { useParams } from "next/navigation";
import { AlertTriangle, Camera, CheckCircle2, Loader2, ShieldCheck } from "lucide-react";
import { GENEL, GenelKart, GenelSayfaCerceve } from "@/components/genel-sayfa-cerceve";
import { ekipmanCagir, fotografiKucult, fotografYukle, tokenGecerli } from "@/lib/arac-atama/genel-api";
import { GIDA_HATIRLATMA, aracEtiketi, ekipmanMetni, trTarih } from "@/lib/arac-atama/kurallar";

type Bildirim = { id: string; sefer: number; sira: number; durum: string; foto: number };
type Bilgi = { booking_no: string; tarih: string; kapasite: 1 | 2; depo: string | null; arac_no: number; plaka?: string | null; gecerli: boolean; kalan: number; bildirimler: Bildirim[] };

const FOTO_SAYISI = 3;

export default function EkipmanSayfasi() {
  const params = useParams<{ token: string }>();
  const token = params?.token;
  const [bilgi, setBilgi] = useState<Bilgi | null>(null);
  const [hata, setHata] = useState<string | null>(null);
  const [mesgul, setMesgul] = useState(false);
  const [sonFoto, setSonFoto] = useState<string | null>(null);
  const girdi = useRef<HTMLInputElement>(null);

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
      setSonFoto(URL.createObjectURL(veri));
      if (kayit.veri.foto >= FOTO_SAYISI) {
        const bitti = await ekipmanCagir({ islem: "bitir", token, bildirim: aktif.id });
        if (!bitti.ok) throw new Error(bitti.hata);
        setSonFoto(null);
      }
      await yukle();
    } catch (err) {
      setHata(err instanceof Error ? err.message : "Fotoğraf yüklenemedi.");
    } finally {
      setMesgul(false);
    }
  };

  const kameraAc = () => girdi.current?.click();

  if (!bilgi && !hata) {
    return <GenelSayfaCerceve ust="Ekipman Fotoğrafı" satisSatiri={false}><div className="flex justify-center py-16"><Loader2 className="animate-spin" /></div></GenelSayfaCerceve>;
  }
  if (!bilgi) {
    return (
      <GenelSayfaCerceve ust="Ekipman Fotoğrafı" satisSatiri={false}>
        <GenelKart><p className="flex items-start gap-2 text-base"><AlertTriangle className="shrink-0 mt-0.5" style={{ color: GENEL.turuncu }} />{hata}</p></GenelKart>
      </GenelSayfaCerceve>
    );
  }

  const ikili = bilgi.kapasite === 2;
  const fotoNo = (aktif?.foto ?? 0) + 1;
  const tamamlandi = !aktif && biten > 0;

  return (
    <GenelSayfaCerceve ust={`${aracEtiketi(bilgi)} · ${trTarih(bilgi.tarih)}`} satisSatiri={false}>
      <input ref={girdi} type="file" accept="image/*" capture="environment" className="hidden" onChange={fotoSecildi} />
      <div className="space-y-4">
        <GenelKart>
          <div className="grid grid-cols-2 gap-3 text-sm">
            <div><p style={{ color: GENEL.soluk }}>Booking</p><p className="text-xl font-bold tracking-wide">{bilgi.booking_no}</p></div>
            <div><p style={{ color: GENEL.soluk }}>Ekipman</p><p className="text-xl font-bold">{ekipmanMetni(bilgi.kapasite)}</p></div>
            <div className="col-span-2"><p style={{ color: GENEL.soluk }}>Depo</p><p className="text-lg font-semibold">{bilgi.depo || "—"}</p></div>
          </div>
          {ikili && (
            <p className="mt-3 rounded-lg px-3 py-2 text-base font-bold text-center" style={{ backgroundColor: "#FDE8DE", color: GENEL.turuncu }}>
              İKİ KONTEYNER ALINACAK
            </p>
          )}
        </GenelKart>

        <GenelKart>
          <p className="flex items-center gap-2 font-semibold mb-2"><ShieldCheck size={18} style={{ color: GENEL.yesil }} /> Gıdaya uygunluk</p>
          <ul className="text-sm space-y-1 list-disc pl-5" style={{ color: GENEL.metin }}>
            {GIDA_HATIRLATMA.map((m) => <li key={m}>{m}</li>)}
          </ul>
        </GenelKart>

        <GenelKart>
          {tamamlandi ? (
            <div className="text-center py-4">
              <CheckCircle2 size={56} className="mx-auto" style={{ color: GENEL.yesil }} />
              <p className="mt-3 text-2xl font-bold">İşleminiz tamamlandı</p>
              <p className="mt-1 text-sm" style={{ color: GENEL.soluk }}>Bugün bu bağlantıyla {biten} konteyner gönderildi. Teşekkürler.</p>
              {bilgi.gecerli && bilgi.kalan > 0 && (
                <button type="button" onClick={baslat} disabled={mesgul}
                  className="mt-5 w-full rounded-xl py-4 text-lg font-semibold border-2" style={{ borderColor: GENEL.lacivert, color: GENEL.lacivert }}>
                  {mesgul ? "Bekleyin…" : "Yeni konteyner aldım"}
                </button>
              )}
            </div>
          ) : !aktif ? (
            <div className="text-center py-2">
              <p className="text-base mb-4">Konteyneri aldığınızda fotoğraf çekmeye başlayın.</p>
              <button type="button" onClick={baslat} disabled={mesgul || !bilgi.gecerli}
                className="w-full rounded-xl py-5 text-xl font-bold text-white flex items-center justify-center gap-2" style={{ backgroundColor: GENEL.lacivert }}>
                {mesgul ? <Loader2 className="animate-spin" /> : <Camera />} Başla
              </button>
              {!bilgi.gecerli && <p className="mt-3 text-sm" style={{ color: GENEL.turuncu }}>Bu bağlantının süresi doldu. Ofisi arayın.</p>}
            </div>
          ) : (
            <div className="text-center">
              {seferdeki.length > 1 && <p className="text-sm font-semibold mb-1" style={{ color: GENEL.turuncu }}>Konteyner {aktif.sira} / {seferdeki.length}</p>}
              <p className="text-lg font-bold">Fotoğraf {Math.min(fotoNo, FOTO_SAYISI)} / {FOTO_SAYISI}</p>
              <p className="text-sm mt-1 mb-4" style={{ color: GENEL.soluk }}>Ön, arka ve mühür. Sıra önemli değil; numaralar okunur olsun.</p>
              <div className="flex justify-center gap-2 mb-4">
                {Array.from({ length: FOTO_SAYISI }, (_, i) => (
                  <span key={i} className="w-4 h-4 rounded-full" style={{ backgroundColor: i < aktif.foto ? GENEL.yesil : GENEL.cizgi }} />
                ))}
              </div>
              {sonFoto && aktif.foto > 0 && (
                <p className="flex items-center justify-center gap-2 mb-3 font-semibold" style={{ color: GENEL.yesil }}>
                  <CheckCircle2 size={20} /> Yüklendi
                </p>
              )}
              <button type="button" onClick={kameraAc} disabled={mesgul}
                className="w-full rounded-xl py-5 text-xl font-bold text-white flex items-center justify-center gap-2" style={{ backgroundColor: GENEL.lacivert }}>
                {mesgul ? <><Loader2 className="animate-spin" /> Yükleniyor…</> : <><Camera /> {aktif.foto === 0 ? "Fotoğraf çek" : "Sıradaki fotoğraf"}</>}
              </button>
            </div>
          )}
          {hata && <p className="mt-4 flex items-start gap-2 text-sm" style={{ color: GENEL.turuncu }}><AlertTriangle size={18} className="shrink-0" />{hata}</p>}
        </GenelKart>
      </div>
    </GenelSayfaCerceve>
  );
}
