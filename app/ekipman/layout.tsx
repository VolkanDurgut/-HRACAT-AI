import type { Metadata } from "next";

// Sofor ekipman fotografi sayfasi (02.12.2026): arama motorlarina kapali (baglanti araca ozel).
export const metadata: Metadata = {
  title: "Ekipman Fotoğrafı · Unex Gıda",
  description: "Unex Gıda konteyner ekipman fotoğrafı",
  robots: { index: false, follow: false },
};

export default function EkipmanLayout({ children }: { children: React.ReactNode }) {
  return children;
}
