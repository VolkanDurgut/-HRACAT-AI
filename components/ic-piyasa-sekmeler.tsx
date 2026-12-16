"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { FileText, Users, ClipboardList, Bell, PackageOpen, Sheet, Ship, FileSignature, Upload, ChevronDown, MoreHorizontal } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/lib/auth-context";
import { CARD_BG, CARD_BORDER, TEXT_MUTED, ACCENT } from "@/lib/theme";

/**
 * Ic Piyasa alt menusu (12.10.2026): Fiyat Formu / Is Emirleri / Bildirimler /
 * Musteriler. Hepsi ayni "ic_piyasa" sayfa yetkisiyle acilir (AppShell
 * /ic-piyasa onekini yetkiye esler). Bildirimler'de gonderilmeyi bekleyen
 * musteri mesaji sayisi rozet olarak gorunur.
 */
// 22.10.2026: Is Emirleri ilk sekme ve menunun acilis sayfasi; Fiyat Formu sona alindi
// (adresi /ic-piyasa olarak kaldi - yer imleri bozulmasin).
// 30.10.2026: "Alış" (ayri "ic_alis" yetkisi) ve "Sipariş Raporu" (lojistigin satis + alis
// Excel'i) eklendi. Sekme SADECE yetkisi olana gorunur.
// 02.12.2026: "Sipariş Formu Oluştur" ilk sekme (ihracattaki Proforma Oluştur karsiligi; onayla is emri acilir). Menude
// artik tek "İç Piyasa" ogesi var; Alis da bu sekmelerden acilir.
// 08.12.2026: "Sipariş Formu Yükle" ilk sekme (ihracattaki Proforma Yükle karsiligi; formu birak -> kontrol -> siparisi ac).
// Siparis detay sayfasi (/ic-piyasa/siparis/<id>) Is Emirleri sekmesinin altinda sayilir.
// 16.12.2026 (kullanici: "Ic piyasa sayfasi cok karisik ... daha yonetilebilir"): OZET -> DETAY duzeni. Sayfa, adres, yetki DEGISMEDI.
// 16.12.2026 ikinci tur (kullanici): "Ozet yazan kismin yanindaki is emirleri ve alis yazisi kalkmali ... Detaylara gidebiliyor" ve
//   "Ozet kisminda zaten siparis formu olustur var. Diger kismindaki siparis formu olustur / yukle kalkmali".
//   -> Cubukta yalniz OZET + DIGER (Gemi Tahliye / Bildirimler / Musteriler / Fiyat Formu). Is Emirleri, Alis ve siparis formu
//   sayfalari Ozet'teki dugme / "Detay" baglantilariyla acilir; o sayfadayken cubukta "konum" olarak gorunur (nerede oldugu belli olsun).
//   Yalniz Alis yetkisi olan kullanicida (Ozet'i goremez) Alis sekmesi her zaman gorunur.
type Sekme = { href: string; etiket: string; ikon: typeof FileText; yetki: "ic_piyasa" | "ic_alis" };
const OZET: Sekme = { href: "/ic-piyasa/rapor", etiket: "Özet", ikon: Sheet, yetki: "ic_piyasa" };
/** Cubukta sabit durmayan, Ozet'ten acilan sayfalar: yalniz o sayfadayken "konum" olarak gorunur. */
const KONUM_SEKMELERI: Sekme[] = [
  { href: "/ic-piyasa/is-emirleri", etiket: "İş Emirleri", ikon: ClipboardList, yetki: "ic_piyasa" },
  { href: "/ic-piyasa/alis", etiket: "Alış", ikon: PackageOpen, yetki: "ic_alis" },
  { href: "/ic-piyasa/siparis-formu", etiket: "Sipariş Formu Oluştur", ikon: FileSignature, yetki: "ic_piyasa" },
  { href: "/ic-piyasa/siparis-yukle", etiket: "Sipariş Formu Yükle", ikon: Upload, yetki: "ic_piyasa" },
];
const DIGER_SEKMELER: Sekme[] = [
  // 25.11.2026: gemi tahliye (liman / teslim kg, gemiden satis) - ic_piyasa yetkisiyle
  { href: "/ic-piyasa/gemi", etiket: "Gemi Tahliye", ikon: Ship, yetki: "ic_piyasa" },
  { href: "/ic-piyasa/bildirimler", etiket: "Bildirimler", ikon: Bell, yetki: "ic_piyasa" },
  { href: "/ic-piyasa/musteriler", etiket: "Müşteriler (Satış)", ikon: Users, yetki: "ic_piyasa" },
  { href: "/ic-piyasa", etiket: "Fiyat Formu", ikon: FileText, yetki: "ic_piyasa" },
];

/** Sekme bu adreste mi (Fiyat Formu yalniz tam /ic-piyasa; siparis detayi Is Emirleri sayilir). */
export function icSekmeAktifMi(href: string, pathname: string): boolean {
  if (href === "/ic-piyasa") return pathname === "/ic-piyasa";
  if (href === "/ic-piyasa/is-emirleri") return pathname.startsWith(href) || pathname.startsWith("/ic-piyasa/siparis/");
  return pathname === href || pathname.startsWith(href + "/");
}

/** Sayfa verisi degisince (is emri acildi, mesaj isaretlendi) rozet hemen tazelensin. */
export function bildirimSayaciniYenile() {
  if (typeof window !== "undefined") window.dispatchEvent(new Event("ic-bildirim-yenile"));
}

export function IcPiyasaSekmeler() {
  const pathname = usePathname() || "";
  const { companyId, yetkiler } = useAuth();
  const satisYetkisi = !!yetkiler.sayfa_yetkileri.ic_piyasa;
  const [bekleyen, setBekleyen] = useState(0);

  useEffect(() => {
    if (!companyId || !satisYetkisi) return;
    let iptal = false;
    const say = async () => {
      const { count } = await supabase.from("ic_bildirimler").select("id", { count: "exact", head: true })
        // Elle gonderilecek musteri mesajlari: WhatsApp + musteri e-postasi (23.10.2026)
        .eq("company_id", companyId).eq("durum", "bekliyor").or("kanal.eq.whatsapp,alici.eq.musteri");
      if (!iptal) setBekleyen(count || 0);
    };
    say();
    const z = window.setInterval(() => { if (document.visibilityState === "visible") say(); }, 60_000);
    window.addEventListener("ic-bildirim-yenile", say);
    return () => { iptal = true; window.clearInterval(z); window.removeEventListener("ic-bildirim-yenile", say); };
  }, [companyId, pathname, satisYetkisi]);

  const gorunur = (x: Sekme) => !!yetkiler.sayfa_yetkileri[x.yetki];
  // Ozet + bulunulan sayfa (Ozet'i goremeyen yalniz-Alis kullanicisinda Alis her zaman)
  const ana = [OZET, ...KONUM_SEKMELERI.filter((x) => icSekmeAktifMi(x.href, pathname) || (x.href === "/ic-piyasa/alis" && !satisYetkisi))].filter(gorunur);
  const diger = DIGER_SEKMELER.filter(gorunur);
  const digerAktif = diger.find((x) => icSekmeAktifMi(x.href, pathname)) || null;

  // "Diger" menusu: disari tiklayinca / Escape / sayfa degisince kapanir
  const [acik, setAcik] = useState(false);
  const kutu = useRef<HTMLDivElement>(null);
  const dugme = useRef<HTMLButtonElement>(null);
  useEffect(() => { setAcik(false); }, [pathname]);
  useEffect(() => {
    if (!acik) return;
    const disari = (e: MouseEvent) => { if (kutu.current && !kutu.current.contains(e.target as Node)) setAcik(false); };
    const tus = (e: KeyboardEvent) => { if (e.key === "Escape") { setAcik(false); dugme.current?.focus(); } };
    document.addEventListener("mousedown", disari);
    document.addEventListener("keydown", tus);
    return () => { document.removeEventListener("mousedown", disari); document.removeEventListener("keydown", tus); };
  }, [acik]);

  const rozet = (sayi: number) => (
    <span className="ml-0.5 min-w-[18px] h-[18px] px-1 rounded-full text-[11px] font-bold leading-[18px] text-center bg-amber-500 text-black" aria-label={`${sayi} mesaj bekliyor`}>{sayi}</span>
  );

  return (
    <nav className="mb-5 flex flex-wrap items-center gap-1 rounded-xl border p-1 w-fit max-w-full" style={{ backgroundColor: CARD_BG, borderColor: CARD_BORDER }} aria-label="İç Piyasa bölümleri" data-testid="ic-sekmeler">
      {ana.map(({ href, etiket, ikon: Ikon }) => {
        const aktif = icSekmeAktifMi(href, pathname);
        return (
          <Link key={href} href={href} aria-current={aktif ? "page" : undefined}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${aktif ? "text-white" : "hover:bg-white/5"}`}
            style={aktif ? { backgroundColor: ACCENT } : { color: TEXT_MUTED }}>
            <Ikon size={14} /> {etiket}
          </Link>
        );
      })}
      {diger.length > 0 && (
        <div ref={kutu} className="relative">
          <button ref={dugme} type="button" onClick={() => setAcik((a) => !a)} aria-haspopup="menu" aria-expanded={acik} data-testid="ic-sekme-diger"
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${digerAktif ? "text-white" : "hover:bg-white/5"}`}
            style={digerAktif ? { backgroundColor: ACCENT } : { color: TEXT_MUTED }}>
            {digerAktif ? <digerAktif.ikon size={14} /> : <MoreHorizontal size={14} />}
            {digerAktif ? digerAktif.etiket : "Diğer"}
            {bekleyen > 0 && !acik && rozet(bekleyen)}
            <ChevronDown size={14} className={`transition-transform ${acik ? "rotate-180" : ""}`} />
          </button>
          {acik && (
            <div role="menu" aria-label="Diğer İç Piyasa sayfaları" className="absolute left-0 top-full mt-1 z-40 min-w-[230px] rounded-xl border p-1 shadow-2xl"
              style={{ backgroundColor: CARD_BG, borderColor: CARD_BORDER }}>
              {diger.map(({ href, etiket, ikon: Ikon }) => {
                const aktif = icSekmeAktifMi(href, pathname);
                return (
                  <Link key={href} href={href} role="menuitem" aria-current={aktif ? "page" : undefined} onClick={() => setAcik(false)}
                    className={`flex items-center gap-2 px-3 py-2.5 rounded-lg text-sm transition-colors ${aktif ? "text-white" : "hover:bg-white/5"}`}
                    style={aktif ? { backgroundColor: "rgba(16,185,129,0.16)" } : { color: "#C9D1DC" }}>
                    <Ikon size={14} style={{ color: aktif ? ACCENT : TEXT_MUTED }} /> <span className="flex-1">{etiket}</span>
                    {href === "/ic-piyasa/bildirimler" && bekleyen > 0 && rozet(bekleyen)}
                  </Link>
                );
              })}
            </div>
          )}
        </div>
      )}
    </nav>
  );
}
