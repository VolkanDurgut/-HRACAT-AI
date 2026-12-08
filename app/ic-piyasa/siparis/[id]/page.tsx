"use client";

/**
 * Ic Piyasa - Siparis detay sayfasi (08.12.2026). Ihracat dosyasinin (/dosya/[id]) karsiligi; kayit = is emri.
 * Icerik: ../_bilesenler/siparis-detayi.tsx
 */
import React from "react";
import { useParams } from "next/navigation";
import AppShell from "@/components/app-shell";
import { SiparisDetayi } from "../_bilesenler/siparis-detayi";

export default function IcSiparisDetayPage() {
  const params = useParams();
  const id = typeof params?.id === "string" ? params.id : Array.isArray(params?.id) ? params.id[0] : "";
  return (
    <AppShell>
      <SiparisDetayi id={id} />
    </AppShell>
  );
}
