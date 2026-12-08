/**
 * KALICI KABUK YOLLARI (Faz 1 adim 2, 04.12.2026). Kullanici: "Tarayici ama sanki bir program gibi hizli olmasi."
 *
 * Eskiden her sayfa kendi <AppShell>'ini cizdigi icin menu, arka plan ve ust uyarilar HER sayfa gecisinde
 * sifirdan kuruluyordu. Artik bu listedeki yollarda kabuk kok layout'ta (components/kalici-kabuk.tsx) bir
 * kez kurulur ve gecislerde yerinde kalir; sayfadaki <AppShell> bu durumda yalniz icerigi gosterir.
 *
 * Liste, app/ altinda <AppShell> kullanan sayfalarin birebir karsiligidir (tests/kalici-kabuk.test.ts
 * dosya sisteminden dogrular). Listede olmayan bir sayfa <AppShell> kullanirsa eski davranis (kendi kabugu)
 * gecerli kalir; yani eksik kalan yol bozulmaz, yalniz hizlanmaz.
 */
export const KABUKLU_SAYFALAR: readonly string[] = [
  "/analiz",
  "/arac-atama",
  "/asistan",
  "/ayarlar/esler",
  "/ayarlar/raporlar",
  "/ayarlar/yedekler",
  "/ayarlar/yetkilendirme",
  "/belge/irsaliye",
  "/belge/irsaliyeler",
  "/belge/konsimento",
  "/diib",
  "/dosya/[id]",
  "/draft-onay",
  "/etd-eta",
  "/fatura-onay",
  "/hat-takip",
  "/ic-piyasa",
  "/ic-piyasa/alis",
  "/ic-piyasa/bildirimler",
  "/ic-piyasa/gemi",
  "/ic-piyasa/is-emirleri",
  "/ic-piyasa/musteriler",
  "/ic-piyasa/rapor",
  "/ic-piyasa/siparis-formu",
  "/ic-piyasa/siparis-yukle",
  "/ic-piyasa/siparis/[id]",
  "/ihracatlar",
  "/navlun",
  "/panel",
  "/pazar",
  "/proformalar",
  "/satin-alma",
  "/siparisler",
  "/yeni-dosya",
];

const DESENLER = KABUKLU_SAYFALAR.map((s) => {
  const kalip = s.split("/").map((p) => (/^\[.+\]$/.test(p) ? "[^/]+" : p.replace(/[.*+?^${}()|\\]/g, "\\$&"))).join("/");
  return new RegExp(`^${kalip}$`);
});

/** Bu yol kalici kabukta mi acilir? Sondaki "/" ve sorgu yok sayilir. */
export function kabukluYol(yol: string | null | undefined): boolean {
  if (!yol) return false;
  const y = yol.split("?")[0].split("#")[0].replace(/\/+$/, "") || "/";
  return DESENLER.some((d) => d.test(y));
}
