"use client";

/**
 * Is emri detay cekmecesi - sevk (arac) listesi (Faz 2, 05.12.2026).
 * Klasikteki 9 sutunlu tablo yerine arac basina bir kart: plaka, net, irsaliye, cikis durumu + cikis isleme, sil.
 */
import React, { useState } from "react";
import { AlertTriangle, Clock, FileText, History, Trash2, Truck } from "lucide-react";
import { Rozet, type RozetTonu } from "@/components/ua";
import { ACCENT, CARD_BORDER, HATA, METIN, PAGE_BG, TEXT_MUTED, UYARI, alfa } from "@/lib/theme";
import { cikisEtiketi, kgYazi, tarihSaatYazi, tlYazi, tutarHesapla, type IcSevk } from "@/lib/ic-piyasa/is-emri";
import type { CikisIslemi } from "@/lib/ic-piyasa/is-emri-veri";

const CIKIS_TONU: Record<IcSevk["cikis_durumu"], RozetTonu> = { cikti: "basari", planlandi: "bilgi", bugun_degil: "notr", bekliyor: "uyari" };

const tarih = (iso: string, gecmis?: boolean) => (gecmis ? new Date(iso).toLocaleDateString("tr-TR", { timeZone: "Europe/Istanbul" }) : tarihSaatYazi(iso));

export function SevkListesi({ sevkler, birimFiyat, cikisAcik, isleniyor, belgeAc, cikisIsle, silIste }: {
  sevkler: IcSevk[];
  birimFiyat: number | null;
  /** Is emri iptal degilse cikis islenebilir */
  cikisAcik: boolean;
  isleniyor: boolean;
  belgeAc: (yol: string) => void;
  cikisIsle: (s: IcSevk, islem: CikisIslemi, saat?: string) => Promise<boolean>;
  silIste: (s: IcSevk) => void;
}) {
  const [duzen, setDuzen] = useState<{ id: string; mod: "secim" | "saat" } | null>(null);
  const [saat, setSaat] = useState("");

  if (!sevkler.length) {
    return (
      <p className="text-sm flex items-start gap-2 rounded-[10px] border border-dashed px-3 py-3" style={{ borderColor: CARD_BORDER, color: TEXT_MUTED }}>
        <Truck size={16} className="shrink-0 mt-0.5" aria-hidden="true" />
        Henüz araç yüklenmedi. Kantarcı irsaliyeyi yükleyince burada görünür. Sistem öncesi yüklenen araçları alttaki işlemlerden ekleyin.
      </p>
    );
  }

  const isle = async (s: IcSevk, islem: CikisIslemi) => { if (await cikisIsle(s, islem, saat)) setDuzen(null); };

  return (
    <ul className="flex flex-col gap-2" aria-label="Araçlar">
      {sevkler.map((s, i) => {
        const etiket = cikisEtiketi(s);
        const tutar = tutarHesapla(Number(s.net_kg), birimFiyat);
        return (
          <li key={s.id} className="rounded-[12px] border px-3.5 py-3 flex flex-col gap-2" style={{ borderColor: CARD_BORDER }} data-testid="sevk-karti">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[15px] font-semibold flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="text-xs font-normal tabular-nums" style={{ color: TEXT_MUTED }}>{i + 1}.</span>
                  {s.plaka}
                  {s.gecmis && <Rozet ton="bilgi" ikon={<History size={11} aria-hidden="true" />} title="Sistem kurulmadan önce yüklendi; bildirim gönderilmedi">Sistem öncesi</Rozet>}
                </p>
                <p className="text-xs mt-0.5" style={{ color: TEXT_MUTED }}>
                  {[s.dorse_plaka && `Dorse ${s.dorse_plaka}`, s.sofor_ad, tarih(s.olusturma, s.gecmis)].filter(Boolean).join(" · ")}
                </p>
              </div>
              <div className="text-right shrink-0">
                <p className="text-[15px] font-semibold tabular-nums">{kgYazi(Number(s.net_kg))}</p>
                {tutar !== null && <p className="text-xs tabular-nums" style={{ color: TEXT_MUTED }}>{tlYazi(tutar)}</p>}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {s.irsaliye_dosya_yolu ? (
                <button type="button" onClick={() => belgeAc(s.irsaliye_dosya_yolu!)} className="inline-flex items-center gap-1 h-8 px-2.5 rounded-[8px] text-xs font-semibold hover:opacity-80"
                  style={{ backgroundColor: alfa(ACCENT, 0.08), color: ACCENT }} title={s.irsaliye_tarihi ? `İrsaliye tarihi ${tarih(s.irsaliye_tarihi, s.gecmis)}` : undefined}>
                  <FileText size={13} aria-hidden="true" /> {s.irsaliye_no || "İrsaliye"}
                </button>
              ) : <Rozet ton="uyari" title="İrsaliye dosyası yok; plaka ve tonaj elle girildi">Elle giriş{s.irsaliye_no ? ` · ${s.irsaliye_no}` : ""}</Rozet>}
              <Rozet ton={CIKIS_TONU[s.cikis_durumu]}>{etiket.metin}</Rozet>
              {s.cikis_isleyen && <span className="text-xs" style={{ color: TEXT_MUTED }}>{s.cikis_isleyen}</span>}
              <button type="button" onClick={() => silIste(s)} aria-label={`${s.plaka} sevkini sil`} title="Sevki sil (hatalı giriş)"
                className="ml-auto w-8 h-8 inline-flex items-center justify-center rounded-[8px] hover:opacity-80" style={{ color: HATA, backgroundColor: alfa(HATA, 0.08) }}>
                <Trash2 size={14} aria-hidden="true" />
              </button>
            </div>

            {s.cikis_durumu !== "cikti" && cikisAcik && (
              duzen?.id !== s.id ? (
                <button type="button" onClick={() => setDuzen({ id: s.id, mod: "secim" })} className="self-start text-xs font-semibold underline underline-offset-2" style={{ color: ACCENT }} data-testid="cikis-isle">
                  Çıkışı işle
                </button>
              ) : duzen.mod === "saat" ? (
                <div className="flex flex-wrap items-center gap-2">
                  <label className="text-xs" style={{ color: TEXT_MUTED }}>Çıkış saati
                    <input type="time" value={saat} onChange={(ev) => setSaat(ev.target.value)} className="ml-2 h-8 px-2 rounded-[8px] border text-sm" style={{ borderColor: CARD_BORDER, backgroundColor: PAGE_BG, color: METIN }} />
                  </label>
                  <button type="button" disabled={isleniyor} onClick={() => isle(s, "planla")} className="h-8 px-3 rounded-[8px] text-xs font-semibold text-white disabled:opacity-60" style={{ backgroundColor: ACCENT }}>Kaydet</button>
                  <button type="button" onClick={() => setDuzen(null)} className="h-8 px-2 text-xs" style={{ color: TEXT_MUTED }}>Vazgeç</button>
                </div>
              ) : (
                <div className="flex flex-wrap items-center gap-2">
                  <button type="button" disabled={isleniyor} onClick={() => isle(s, "cikti")} className="h-8 px-3 rounded-[8px] text-xs font-semibold text-white disabled:opacity-60" style={{ backgroundColor: ACCENT }}>Çıktı</button>
                  <button type="button" onClick={() => { setSaat(new Date(Date.now() + 3600e3).toLocaleTimeString("tr-TR", { timeZone: "Europe/Istanbul", hour: "2-digit", minute: "2-digit" })); setDuzen({ id: s.id, mod: "saat" }); }}
                    className="h-8 px-3 rounded-[8px] border text-xs inline-flex items-center gap-1" style={{ borderColor: CARD_BORDER, color: METIN }}><Clock size={12} aria-hidden="true" /> Saat ver</button>
                  <button type="button" disabled={isleniyor} onClick={() => isle(s, "bugun_degil")} className="h-8 px-3 rounded-[8px] border text-xs disabled:opacity-60" style={{ borderColor: CARD_BORDER, color: METIN }}>Bugün değil</button>
                  <button type="button" onClick={() => setDuzen(null)} className="h-8 px-2 text-xs" style={{ color: TEXT_MUTED }}>Vazgeç</button>
                </div>
              )
            )}

            {s.uyarilar?.length > 0 && (
              <ul className="flex flex-col gap-1">
                {s.uyarilar.map((u) => (
                  <li key={u} className="flex items-start gap-1.5 text-xs" style={{ color: UYARI }}><AlertTriangle size={12} className="shrink-0 mt-0.5" aria-hidden="true" /> {u}</li>
                ))}
              </ul>
            )}
          </li>
        );
      })}
    </ul>
  );
}
