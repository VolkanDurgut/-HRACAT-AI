"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { FileText, Users, ClipboardList, Bell, PackageOpen, Sheet, Ship, FileSignature, Upload } from "lucide-react";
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
const SEKMELER: { href: string; etiket: string; ikon: typeof FileText; yetki: "ic_piyasa" | "ic_alis" }[] = [
  { href: "/ic-piyasa/siparis-yukle", etiket: "Sipariş Formu Yükle", ikon: Upload, yetki: "ic_piyasa" },
  { href: "/ic-piyasa/siparis-formu", etiket: "Sipariş Formu Oluştur", ikon: FileSignature, yetki: "ic_piyasa" },
  { href: "/ic-piyasa/is-emirleri", etiket: "İş Emirleri", ikon: ClipboardList, yetki: "ic_piyasa" },
  { href: "/ic-piyasa/alis", etiket: "Alış", ikon: PackageOpen, yetki: "ic_alis" },
  // 25.11.2026: gemi tahliye (liman / teslim kg, gemiden satis) - ic_piyasa yetkisiyle
  { href: "/ic-piyasa/gemi", etiket: "Gemi Tahliye", ikon: Ship, yetki: "ic_piyasa" },
  { href: "/ic-piyasa/rapor", etiket: "Sipariş Raporu", ikon: Sheet, yetki: "ic_piyasa" },
  { href: "/ic-piyasa/bildirimler", etiket: "Bildirimler", ikon: Bell, yetki: "ic_piyasa" },
  { href: "/ic-piyasa/musteriler", etiket: "Müşteriler", ikon: Users, yetki: "ic_piyasa" },
  { href: "/ic-piyasa", etiket: "Fiyat Formu", ikon: FileText, yetki: "ic_piyasa" },
];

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

  return (
    <nav className="mb-5 flex flex-wrap gap-1 rounded-xl border p-1 w-fit max-w-full" style={{ backgroundColor: CARD_BG, borderColor: CARD_BORDER }} aria-label="İç Piyasa bölümleri">
      {SEKMELER.filter((x) => !!yetkiler.sayfa_yetkileri[x.yetki]).map(({ href, etiket, ikon: Ikon }) => {
        const aktif = href === "/ic-piyasa" ? pathname === "/ic-piyasa"
          : href === "/ic-piyasa/is-emirleri" ? pathname.startsWith(href) || pathname.startsWith("/ic-piyasa/siparis/") : pathname.startsWith(href);
        const rozet = href === "/ic-piyasa/bildirimler" && bekleyen > 0;
        return (
          <Link
            key={href}
            href={href}
            aria-current={aktif ? "page" : undefined}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${aktif ? "text-white" : "hover:bg-white/5"}`}
            style={aktif ? { backgroundColor: ACCENT } : { color: TEXT_MUTED }}
          >
            <Ikon size={14} /> {etiket}
            {rozet && <span className="ml-0.5 min-w-[18px] h-[18px] px-1 rounded-full text-[11px] font-bold leading-[18px] text-center bg-amber-500 text-black" aria-label={`${bekleyen} mesaj bekliyor`}>{bekleyen}</span>}
          </Link>
        );
      })}
    </nav>
  );
}
