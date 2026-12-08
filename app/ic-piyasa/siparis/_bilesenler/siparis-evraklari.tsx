"use client";

/**
 * Ic Piyasa siparis detay sayfasi - Evraklar ve Gecmis sekmeleri (08.12.2026).
 * Kullanici: "Bizim ihracatta nasil konteyner, rezervasyon, sevkiyat evraklari ve proforma bilgileri varsa, bunda da
 * ayni sekilde..." Evraklar: siparis formu + aracin irsaliyeleri tek listede. Gecmis: siparisin olaylari zaman sirasiyla.
 * Yalniz mevcut veriden okunur; yeni hesap / sorgu yok.
 */
import React from "react";
import { FileText, Link2, Copy, Truck, ClipboardList, Bell, CheckCircle2, XCircle, ArrowRightLeft } from "lucide-react";
import { BASARI, CARD_BORDER, HATA, METIN, TEXT_MUTED, UYARI } from "@/lib/theme";
import { BosDurum } from "@/components/ua";
import { kgYazi, tarihSaatYazi, type IcDevir, type IcSevk } from "@/lib/ic-piyasa/is-emri";
import type { EmirSatiri } from "@/lib/ic-piyasa/is-emri-veri";

type BelgeAc = (yol: string, ad?: string) => void;
const satir = "flex flex-wrap items-center gap-x-3 gap-y-1 rounded-[10px] border px-3 py-2.5 text-[13px]";
const dugme = "inline-flex items-center gap-1.5 h-8 px-3 rounded-[8px] border text-xs";

export function evrakSayisi(e: EmirSatiri, ss: IcSevk[]): number {
  return (e.siparis_formu_yolu ? 1 : 0) + ss.filter((s) => !!s.irsaliye_dosya_yolu).length;
}

export function SiparisEvraklari({ e, ss, belgeAc }: { e: EmirSatiri; ss: IcSevk[]; belgeAc: BelgeAc }) {
  const irsaliyeli = [...ss].sort((a, b) => a.olusturma.localeCompare(b.olusturma));
  if (!e.siparis_formu_yolu && irsaliyeli.length === 0) {
    return <BosDurum ikon={<FileText size={28} />} baslik="Henüz evrak yok." aciklama="Sipariş formu ve araçların irsaliyeleri burada listelenir." />;
  }
  return (
    <div className="flex flex-col gap-2" data-testid="siparis-evraklari">
      <h3 className="text-[13px] font-semibold">Sipariş</h3>
      {e.siparis_formu_yolu ? (
        <div className={satir} style={{ borderColor: CARD_BORDER }}>
          <FileText size={15} style={{ color: BASARI }} aria-hidden="true" />
          <span className="font-medium">Sipariş formu</span>
          <span className="text-xs truncate" style={{ color: TEXT_MUTED }}>{e.siparis_formu_adi || "PDF"}</span>
          <button type="button" onClick={() => belgeAc(e.siparis_formu_yolu as string, "Sipariş formu")} className={`${dugme} ml-auto`} style={{ borderColor: CARD_BORDER, color: METIN }}>Aç</button>
        </div>
      ) : (
        <div className={satir} style={{ borderColor: CARD_BORDER, color: TEXT_MUTED }}>
          <FileText size={15} aria-hidden="true" /> Sipariş formu eklenmemiş (Düzenle’den eklenebilir).
        </div>
      )}

      <h3 className="text-[13px] font-semibold mt-3">İrsaliyeler · {irsaliyeli.length}</h3>
      {irsaliyeli.length === 0 && <p className="text-[13px]" style={{ color: TEXT_MUTED }}>Henüz araç yüklenmedi.</p>}
      {irsaliyeli.map((s) => (
        <div key={s.id} className={satir} style={{ borderColor: CARD_BORDER }}>
          <Truck size={15} style={{ color: s.irsaliye_dosya_yolu ? BASARI : UYARI }} aria-hidden="true" />
          <span className="font-semibold tabular-nums">{s.plaka}</span>
          <span className="tabular-nums">{kgYazi(Number(s.net_kg))}</span>
          <span className="text-xs tabular-nums" style={{ color: TEXT_MUTED }}>{s.irsaliye_no || "irsaliye no yok"} · {tarihSaatYazi(s.olusturma)}</span>
          {s.irsaliye_dosya_yolu ? (
            <button type="button" onClick={() => belgeAc(s.irsaliye_dosya_yolu as string, s.irsaliye_no || "İrsaliye")} className={`${dugme} ml-auto`} style={{ borderColor: CARD_BORDER, color: METIN }}>Aç</button>
          ) : (
            <span className="ml-auto text-xs" style={{ color: UYARI }}>PDF yok · elle giriş</span>
          )}
        </div>
      ))}
    </div>
  );
}

type Olay = { zaman: string; ikon: React.ReactNode; metin: string; ayrinti?: string };

/** Siparisin olaylari (yeniden eskiye): acilis, musteri mesaji, araclar, cikislar, devirler, kapanis. */
export function siparisOlaylari(e: EmirSatiri, ss: IcSevk[], devirler: IcDevir[], emirler: EmirSatiri[], bildirimAlindi: string | null | undefined): Olay[] {
  const o: Olay[] = [{ zaman: e.olusturma, ikon: <ClipboardList size={14} />, metin: `${e.is_emri_no} açıldı`, ayrinti: e.olusturan_email || undefined }];
  if (bildirimAlindi) o.push({ zaman: e.olusturma, ikon: <Bell size={14} />, metin: bildirimAlindi === "gonderildi" ? "“Siparişiniz alındı” mesajı gönderildi" : "“Siparişiniz alındı” mesajı gönderilmeyi bekliyor" });
  for (const s of ss) {
    o.push({ zaman: s.olusturma, ikon: <Truck size={14} />, metin: `${s.plaka} yüklendi · ${kgYazi(Number(s.net_kg))}`, ayrinti: s.irsaliye_no || undefined });
    if (s.cikis_zamani) o.push({ zaman: s.cikis_zamani, ikon: <CheckCircle2 size={14} />, metin: `${s.plaka} yola çıktı`, ayrinti: s.cikis_isleyen || undefined });
  }
  for (const d of devirler) {
    const giden = d.kaynak_id === e.id;
    const karsi = emirler.find((x) => x.id === (giden ? d.hedef_id : d.kaynak_id));
    o.push({ zaman: d.olusturma, ikon: <ArrowRightLeft size={14} />, metin: `${giden ? "Devredildi" : "Devir alındı"} ${kgYazi(Number(d.miktar_kg))} ${giden ? "→" : "←"} ${karsi?.is_emri_no || "başka sipariş"}`, ayrinti: d.aciklama || undefined });
  }
  if (e.kapanis_zamani && e.durum !== "acik") {
    o.push({ zaman: e.kapanis_zamani, ikon: e.durum === "iptal" ? <XCircle size={14} /> : <CheckCircle2 size={14} />, metin: e.durum === "iptal" ? "İptal edildi" : "Tamamlandı" });
  }
  return o.sort((a, b) => b.zaman.localeCompare(a.zaman));
}

export function SiparisGecmisi({ e, olaylar, takipKopyala }: { e: EmirSatiri; olaylar: Olay[]; takipKopyala: (token: string) => void }) {
  return (
    <div className="flex flex-col gap-4" data-testid="siparis-gecmisi">
      <ol className="flex flex-col">
        {olaylar.map((x, i) => (
          <li key={i} className="flex gap-3 py-2 border-b last:border-b-0 text-[13px]" style={{ borderColor: CARD_BORDER }}>
            <span className="mt-0.5 shrink-0" style={{ color: x.metin.startsWith("İptal") ? HATA : TEXT_MUTED }} aria-hidden="true">{x.ikon}</span>
            <span className="min-w-0 flex-1">
              <span className="font-medium">{x.metin}</span>
              {x.ayrinti && <span className="block text-xs" style={{ color: TEXT_MUTED }}>{x.ayrinti}</span>}
            </span>
            <span className="shrink-0 text-xs tabular-nums" style={{ color: TEXT_MUTED }}>{tarihSaatYazi(x.zaman)}</span>
          </li>
        ))}
      </ol>
      <div className="flex flex-wrap gap-2">
        <a href={`/takip/${e.takip_token}`} target="_blank" rel="noopener noreferrer" className={dugme} style={{ borderColor: CARD_BORDER, color: METIN }}>
          <Link2 size={13} aria-hidden="true" /> Müşteri takip sayfası
        </a>
        <button type="button" onClick={() => takipKopyala(e.takip_token)} className={dugme} style={{ borderColor: CARD_BORDER, color: METIN }}>
          <Copy size={13} aria-hidden="true" /> Bağlantıyı kopyala
        </button>
      </div>
    </div>
  );
}
