"use client";

import React, { useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import Link from "next/link";
import { useAuth } from "@/lib/auth-context";
import { ilkErisilebilirSayfa } from "@/lib/yetki-utils";
import { yoneticiMi } from "@/lib/asistan/gorunum";
import { sayfaGecisiBaslat } from "@/components/sayfa-gecisi";
import { PROFORMA_EVRENI_AC, useTamEkranEvren } from "@/lib/evren-durumu";
import { LayoutDashboard, FolderOpen, FileUp, Archive, LogOut, Menu, X, Weight, User, Anchor, Settings, ChevronDown, ShieldCheck, Ship, FileCheck2, Wheat, FileSignature, ShoppingCart, BookOpen, ClipboardCheck, ClipboardList, Store, Mail, DatabaseBackup, Link2, ListTodo, Radar, Truck } from "lucide-react";

type MenuItem = {
  label: string;
  href: string;
  icon: React.ReactNode;
  yetkiKey: keyof import("@/lib/auth-context").SayfaYetkileri;
  /** Yetkisi olmayana hic gosterilmez (soluk/kilitli hali de yok). */
  yalnizYetkili?: boolean;
};

const mainItems: MenuItem[] = [
  // 28.10.2026: eski Kontrol Merkezi (/dashboard) kaldirildi; Analiz sayfasi "Kontrol
  // Merkezi" adiyla en uste geldi (adres ve yetki "analiz" ayni). 4 ozet karti Ana Panel'de.
  { label: "Kontrol Merkezi", href: "/analiz", icon: <LayoutDashboard size={18} />, yetkiKey: "analiz" },
  // 10.11.2026: PAZAR (UNEX Satis CRM) - Kontrol Merkezi'nin hemen alti (kullanici karari); yalniz yetkiliye gorunur
  { label: "Pazar", href: "/pazar", icon: <Store size={18} />, yetkiKey: "pazar", yalnizYetkili: true },
  { label: "Ana Panel",     href: "/panel",       icon: <FolderOpen size={18} />,      yetkiKey: "panel" },
  // Proforma olusturucu: 17.12.2026'dan beri listenin EN USTUNDE, alevli giris (AlevliProformaGirisi, asagida)
  // 25.10.2026: "Yeni Dosya Ac" -> "Proforma Yukle" (kullanici karari; adres ve yetki ayni)
  { label: "Proforma Yükle", href: "/yeni-dosya", icon: <FileUp size={18} />,        yetkiKey: "yeni_dosya" },
  // 11.11.2026: Siparis Listesi + Yukleme Plani - Excel'leri kimse doldurmaz; proforma/dosya/rezervasyondan otomatik
  { label: "Sipariş Listesi", href: "/siparisler", icon: <ClipboardList size={18} />, yetkiKey: "proformalar", yalnizYetkili: true },
  { label: "İhracatlar",    href: "/ihracatlar",  icon: <Archive size={18} />,         yetkiKey: "ihracatlar" },
  // 28.10.2026: "Draft Onay" -> "İhracat Evrakları" (kullanici karari; adres ve yetki ayni)
  { label: "İhracat Evrakları", href: "/draft-onay", icon: <FileCheck2 size={18} />, yetkiKey: "draft_onay" },
  // 04.11.2026: DIIB (Dahilde Isleme Izin Belgesi) ihracat taahhudu takibi; yetki "ihracatlar"
  { label: "DİİB Takibi", href: "/diib", icon: <ClipboardCheck size={18} />, yetkiKey: "ihracatlar" },
];

const opsItems: MenuItem[] = [
  { label: "ETD/ETA",       href: "/etd-eta", icon: <Ship size={18} />,      yetkiKey: "etd_eta" },
  // 27.11.2026: Hat Takip (Hapag-Lloyd T&T, Asama 1 deneme modu) - ETD/ETA yetkisiyle; yalniz yetkiliye gorunur
  { label: "Hat Takip", href: "/hat-takip", icon: <Radar size={18} />, yetkiKey: "etd_eta", yalnizYetkili: true },
  { label: "Kantar Paneli", href: "/kantar",  icon: <Weight size={18} />,    yetkiKey: "kantar" },
  // 02.12.2026: Arac Atama (Suleyman Bey) - kamyonlari is emirlerine surukle, sofor linkleri, konteyner onayi; yetki "kantar"
  { label: "Araç Atama", href: "/arac-atama", icon: <Truck size={18} />, yetkiKey: "kantar" },
  // 10.11.2026: Navlun Bildirimi - acente teklifleri maillerden otomatik. 16.11.2026: kendi yetkisi "navlun"
  // (Yetkilendirme > Operasyon); eskiden Kontrol Merkezi ("analiz") ile aciliyordu.
  { label: "Navlun Bildirimi", href: "/navlun", icon: <Anchor size={18} />, yetkiKey: "navlun", yalnizYetkili: true },
];

// Ic Piyasa (11.10.2026): SADECE yetkisi olan kullaniciya gorunur (diger
// menulerin aksine soluk/kilitli hali de gosterilmez - bu bolum ihracat
// kullanicilarinin ekranini degistirmesin).
// 22.10.2026: acilis sayfasi Is Emirleri (kullanici karari); tum /ic-piyasa alt sayfalarinda aktif.
// 16.12.2026 (kullanici): "Ic piyasa tiklandiginda siparis raporu sayfasi acilmali" -> acilis Ozet (/ic-piyasa/rapor).
// 02.12.2026 (kullanici: "Ic piyasa ve ic piyasa alis sayfalari fazlalik ... Sadece ic piyasa olacak"): TEK menu ogesi;
// Alis, Siparis Formu Olustur ve digerleri ust sekmelerde (IcPiyasaSekmeler). Yalniz "ic_alis" yetkisi olan
// kullanicida oge Alis'a gider (yetkiler degismedi).
function icPiyasaMenusu(y: Record<string, boolean | undefined>): MenuItem[] {
  if (y.ic_piyasa) return [{ label: "İç Piyasa", href: "/ic-piyasa/rapor", icon: <Wheat size={18} />, yetkiKey: "ic_piyasa" }];
  if (y.ic_alis) return [{ label: "İç Piyasa", href: "/ic-piyasa/alis", icon: <Wheat size={18} />, yetkiKey: "ic_alis" }];
  return [];
}

// Satin Alma (26.10.2026): departman ihtiyac listelerinin onayi. Ic Piyasa gibi
// SADECE yetkisi olana gorunur.
const sirketIciItems: MenuItem[] = [
  { label: "Satın Alma", href: "/satin-alma", icon: <ShoppingCart size={18} />, yetkiKey: "satin_alma" },
];

const ayarlarAltMenu = [
  { label: "Yetkilendirme", href: "/ayarlar/yetkilendirme", icon: <ShieldCheck size={15} /> },
  { label: "Rapor Alıcıları", href: "/ayarlar/raporlar", icon: <Mail size={15} /> },
  { label: "Veri Yedekleri", href: "/ayarlar/yedekler", icon: <DatabaseBackup size={15} /> },
  { label: "Liman ve Firma Eşleri", href: "/ayarlar/esler", icon: <Link2 size={15} /> },
];

const NAVY = "#10B981";
const BORDER = "#1E2530";
const TEXT_MUTED = "#8B95A5";

// Marka (11.11.2026, kullanici): logonun yaninda yalniz "IHRACAT YONETIM". 20.11.2026: program adi "UNEX-AI".
export default function Sidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const { signOut, user, yetkiler, isSuperAdmin } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [ayarlarAcik, setAyarlarAcik] = useState(pathname.startsWith("/ayarlar"));
  // 17.12.2026: tam ekran evren (Proforma Olustur) acikken kenar cubugu yok (lib/evren-durumu.ts)
  const tamEkran = useTamEkranEvren();

  const isActive = (href: string) => {
    // 02.12.2026: tek "Ic Piyasa" ogesi tum /ic-piyasa alt sayfalarinda (Alis dahil) aktif
    if (href.startsWith("/ic-piyasa")) return pathname.startsWith("/ic-piyasa");
    return pathname.startsWith(href);
  };

  const closeMobile = () => setMobileOpen(false);

  // macOS tarzi (22.10.2026): yuzen, kenarlari yuvarlak cam panel; arka plan gorseli
  // her zaman acik oldugu icin yari saydam + bulanik (harita alttan sezilir).
  const panelStil: React.CSSProperties = {
    // 17.12.2026 performans: arkada hareketli yildiz alani var; tam boy buzlu cam (backdrop-filter) her karede yeniden
    // bulaniklastiriliyordu (kasma). Bulaniklik kaldirildi, panel daha opak (okunurluk ayni).
    backgroundColor: "rgba(14,18,25,0.9)", borderColor: "rgba(255,255,255,0.08)",
  };

  const renderItem = (item: MenuItem) => {
    const active = isActive(item.href);
    const accessible = yetkiler.sayfa_yetkileri[item.yetkiKey];

    if (accessible) {
      return (
        <Link
          key={item.href}
          href={item.href}
          onClick={closeMobile}
          aria-current={active ? "page" : undefined}
          className={`group relative flex items-center gap-2.5 h-9 px-2.5 rounded-lg text-[13px] font-medium transition-colors duration-150 ${
            active ? "text-white" : "hover:bg-white/[0.06] hover:text-white"
          }`}
          style={active ? { backgroundColor: "rgba(16,185,129,0.16)" } : { color: TEXT_MUTED }}
        >
          {active && <span aria-hidden="true" className="absolute left-0 top-2 bottom-2 w-[3px] rounded-full" style={{ backgroundColor: NAVY }} />}
          <span className="shrink-0" style={active ? { color: NAVY } : undefined}>{item.icon}</span>
          <span className="truncate">{item.label}</span>
        </Link>
      );
    }

    return (
      <div
        key={item.href}
        className="flex items-center gap-2.5 h-9 px-2.5 rounded-lg text-[13px] font-medium cursor-not-allowed select-none opacity-40"
        style={{ color: TEXT_MUTED }}
        title="Bu bölüme erişim yetkiniz yok"
      >
        <span className="shrink-0">{item.icon}</span>
        <span className="truncate">{item.label}</span>
      </div>
    );
  };

  const Bolum = ({ baslik }: { baslik: string }) => (
    <p className="px-2.5 pt-4 pb-1.5 text-[10px] font-semibold uppercase tracking-[0.08em]" style={{ color: "#5B6576" }}>{baslik}</p>
  );

  const basHarf = (user?.email || "?").trim().charAt(0).toLocaleUpperCase("tr");

  const navContent = (
    <>
      <Link href={ilkErisilebilirSayfa(yetkiler.sayfa_yetkileri) || "/panel"} onClick={closeMobile} className="mx-2 mt-2 px-3 py-3 rounded-xl flex items-center gap-3 hover:bg-white/[0.05] transition-colors">
        <img src="/images/logo.png" alt="Unex" className="w-9 h-9 object-contain shrink-0" />
        <div className="min-w-0">
          <h1 className="font-semibold text-[14px] leading-tight tracking-[0.06em] text-white whitespace-nowrap">UNEX-AI</h1>
        </div>
      </Link>
      <div className="mx-4 h-px" style={{ backgroundColor: "rgba(255,255,255,0.06)" }} />

      <nav className="flex-1 px-2 pb-3 overflow-y-auto overscroll-contain" aria-label="Ana menü">
        <Bolum baslik="İhracat" />
        <AlevliProformaGirisi
          erisim={!!yetkiler.sayfa_yetkileri.proformalar}
          aktif={isActive("/proformalar")}
          onAc={(e) => {
            // ctrl / cmd / orta tik: tarayicinin kendi davranisi (yeni sekme)
            if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
            e.preventDefault();
            closeMobile();
            if (pathname.startsWith("/proformalar")) { window.dispatchEvent(new Event(PROFORMA_EVRENI_AC)); return; }
            sayfaGecisiBaslat("/proformalar", "Proforma Oluştur");
            router.push("/proformalar");
          }}
        />
        <div className="space-y-0.5">{mainItems.filter((i) => !i.yalnizYetkili || yetkiler.sayfa_yetkileri[i.yetkiKey]).map(renderItem)}</div>

        <Bolum baslik="Operasyon" />
        <div className="space-y-0.5">{opsItems.map(renderItem)}</div>

        {icPiyasaMenusu(yetkiler.sayfa_yetkileri as unknown as Record<string, boolean | undefined>).length > 0 && (
          <>
            <Bolum baslik="Yurt İçi" />
            <div className="space-y-0.5">{icPiyasaMenusu(yetkiler.sayfa_yetkileri as unknown as Record<string, boolean | undefined>).map(renderItem)}</div>
          </>
        )}

        {sirketIciItems.some((i) => yetkiler.sayfa_yetkileri[i.yetkiKey]) && (
          <>
            <Bolum baslik="Şirket İçi" />
            <div className="space-y-0.5">{sirketIciItems.filter((i) => yetkiler.sayfa_yetkileri[i.yetkiKey]).map(renderItem)}</div>
          </>
        )}

        {/* Ayarlar accordion — SADECE süper admin e-postaları görebilir (bkz. lib/auth-context.tsx) */}
        {isSuperAdmin ? (
          <>
            <Bolum baslik="Yönetim" />
            {/* Yonetici Asistani (21.11.2026): yalniz yonetici (execution@); sayfa ve RPC de ayni e-postayi kontrol eder */}
            {yoneticiMi(user?.email) && (
              <Link
                href="/asistan"
                onClick={closeMobile}
                aria-current={isActive("/asistan") ? "page" : undefined}
                data-testid="menu-asistan"
                className={`flex items-center gap-2.5 h-9 px-2.5 rounded-lg text-[13px] font-medium transition-colors duration-150 ${isActive("/asistan") ? "text-white" : "hover:bg-white/[0.06] hover:text-white"}`}
                style={{ color: isActive("/asistan") ? "#FFFFFF" : TEXT_MUTED, backgroundColor: isActive("/asistan") ? "rgba(16,185,129,0.16)" : undefined }}
              >
                <span className="shrink-0" style={isActive("/asistan") ? { color: NAVY } : undefined}><ListTodo size={18} /></span>
                <span className="flex-1 truncate">Yönetici Asistanı</span>
              </Link>
            )}
            <button
              onClick={() => setAyarlarAcik(!ayarlarAcik)}
              aria-expanded={ayarlarAcik}
              className="w-full flex items-center gap-2.5 h-9 px-2.5 rounded-lg text-[13px] font-medium transition-colors duration-150 hover:bg-white/[0.06] hover:text-white"
              style={{ color: pathname.startsWith("/ayarlar") ? "#FFFFFF" : TEXT_MUTED }}
            >
              <span className="shrink-0"><Settings size={18} /></span>
              <span className="flex-1 text-left">Ayarlar</span>
              <ChevronDown size={14} className={`transition-transform duration-200 ${ayarlarAcik ? "rotate-180" : ""}`} />
            </button>
            {ayarlarAcik && (
              <div className="ml-[18px] mt-0.5 space-y-0.5 border-l pl-2.5" style={{ borderColor: "rgba(255,255,255,0.08)" }}>
                {ayarlarAltMenu.map((item) => (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={closeMobile}
                    aria-current={isActive(item.href) ? "page" : undefined}
                    className={`flex items-center gap-2 h-8 px-2 rounded-lg text-[13px] transition-colors duration-150 ${
                      isActive(item.href) ? "font-medium text-white" : "hover:bg-white/[0.06] hover:text-white"
                    }`}
                    style={{ color: isActive(item.href) ? "#FFFFFF" : TEXT_MUTED, backgroundColor: isActive(item.href) ? "rgba(16,185,129,0.16)" : undefined }}
                  >
                    <span className="shrink-0" style={isActive(item.href) ? { color: NAVY } : undefined}>{item.icon}</span>
                    <span className="truncate">{item.label}</span>
                  </Link>
                ))}
              </div>
            )}
          </>
        ) : null /* Süper admin değilse Ayarlar/Yetkilendirme menüde hiç görünmez — soluk placeholder bile göstermiyoruz */}
      </nav>

      <div className="m-2 p-2 rounded-xl border space-y-0.5" style={{ borderColor: "rgba(255,255,255,0.06)", backgroundColor: "rgba(255,255,255,0.025)" }}>
        {user?.email && (
          <div className="flex items-center gap-2.5 px-1.5 py-1.5">
            <span aria-hidden="true" className="w-7 h-7 shrink-0 rounded-full flex items-center justify-center text-[12px] font-semibold text-white" style={{ background: "linear-gradient(135deg, #10B981, #283474)" }}>{basHarf}</span>
            <p className="text-xs leading-snug truncate min-w-0" style={{ color: TEXT_MUTED }} title={user.email}>{user.email}</p>
          </div>
        )}
        {/* Kullanim Kilavuzu (28.10.2026): her kullaniciya acik (sayfa yetkisi gerekmez) */}
        <Link
          href="/kilavuz"
          onClick={closeMobile}
          className="flex items-center gap-2.5 w-full h-8 px-2 rounded-lg text-[13px] font-medium hover:bg-white/[0.06] hover:text-white transition-colors duration-150"
          style={{ color: TEXT_MUTED }}
        >
          <BookOpen size={16} />
          Kullanım Kılavuzu
        </Link>
        <button
          onClick={() => { signOut(); closeMobile(); }}
          className="flex items-center gap-2.5 w-full h-8 px-2 rounded-lg text-[13px] font-medium hover:bg-red-500/10 hover:text-red-400 transition-colors duration-150"
          style={{ color: TEXT_MUTED }}
        >
          <LogOut size={16} />
          Çıkış Yap
        </button>
      </div>
    </>
  );

  if (tamEkran) return null;

  return (
    <>
      <button
        onClick={() => setMobileOpen(true)}
        aria-label="Menüyü aç"
        className="fixed top-4 left-4 z-[60] md:hidden p-2 rounded-lg text-white shadow-lg transition-transform duration-150 active:scale-95"
        style={{ backgroundColor: NAVY }}
      >
        <Menu size={22} />
      </button>

      {mobileOpen && (
        <div className="fixed inset-0 z-[55] bg-black/50 md:hidden transition-opacity duration-200" onClick={closeMobile} />
      )}

      <aside
        className={`fixed left-2 top-2 bottom-2 w-[240px] flex flex-col z-[56] rounded-2xl border shadow-2xl transition-transform duration-300 ease-out md:hidden ${
          mobileOpen ? "translate-x-0" : "-translate-x-[110%]"
        }`}
        style={panelStil}
      >
        <button onClick={closeMobile} aria-label="Menüyü kapat" className="absolute top-4 right-4 hover:text-white transition-colors" style={{ color: TEXT_MUTED }}>
          <X size={20} />
        </button>
        {navContent}
      </aside>

      {/* Masaustu: yuzen panel (sol/ust/alt 12px bosluk); icerik md:ml-[240px] ile cakismaz */}
      <aside className="hidden md:flex fixed left-3 top-3 bottom-3 w-[224px] flex-col z-50 rounded-2xl border shadow-[0_8px_32px_rgba(0,0,0,0.35)]" style={panelStil} aria-label="Kenar çubuğu">
        {navContent}
      </aside>
    </>
  );
}

/**
 * ALEVLI PROFORMA GIRISI (17.12.2026). Kullanici: "Proforma olustur Kontrol merkezinin hemen ustune sari alevler ile
 * parliyor sekilde gozukmeli. Ve tikladiginda unex logo gecisi ile beraber acilmali."
 * Tiklama: logolu sayfa gecisi ("Proforma Oluştur" yazarak; components/sayfa-gecisi.tsx) ve tam ekran evren.
 * Zaten Proforma sayfasindaysa (klasik gorunum) sayfa yeniden yuklenmez; evren acilir (PROFORMA_EVRENI_AC).
 * Alevler yalniz CSS (globals.css .alev-*); "hareketi azalt" acikken durur, parilti sabit kalir.
 * Yetkisi olmayana diger ogeler gibi soluk ve tiklanamaz.
 */
export function AlevliProformaGirisi({ erisim, aktif, onAc }: { erisim: boolean; aktif: boolean; onAc: (e: React.MouseEvent<HTMLAnchorElement>) => void }) {
  if (!erisim) {
    return (
      <div className="mb-1 flex items-center gap-2.5 h-9 px-2.5 rounded-lg text-[13px] font-medium cursor-not-allowed select-none opacity-40"
        style={{ color: TEXT_MUTED }} title="Bu bölüme erişim yetkiniz yok">
        <span className="shrink-0"><FileSignature size={18} /></span>
        <span className="truncate">Proforma Oluştur</span>
      </div>
    );
  }
  return (
    <a href="/proformalar" onClick={onAc} aria-current={aktif ? "page" : undefined} data-testid="menu-proforma-alev"
      className={`alev-giris group mb-1.5 ${aktif ? "alev-aktif" : ""}`}>
      <span className="alev-zemin" aria-hidden="true" />
      <span className="alev-diller" aria-hidden="true">
        {[0, 1, 2, 3, 4, 5, 6].map((i) => <span key={i} className={`alev-dil alev-dil-${i}`} />)}
      </span>
      <span className="alev-kivilcim" aria-hidden="true"><span /><span /><span /></span>
      <span className="relative z-10 shrink-0 alev-ikon"><FileSignature size={18} /></span>
      <span className="relative z-10 truncate alev-yazi">Proforma Oluştur</span>
    </a>
  );
}
