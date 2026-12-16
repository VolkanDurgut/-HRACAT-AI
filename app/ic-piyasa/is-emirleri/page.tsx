"use client";

/**
 * Ic Piyasa - Is Emirleri (12.10.2026; 05.12.2026 Faz 2 pilotu).
 * Acik tema pilot kullanicilari (lib/tema/acik-tema.ts: execution@, lojistik@) YENI gorunumu (acik tema + Master-Detail)
 * gorur ve "Klasik görünüm" ile bugunku ekrana donebilir. Diger herkes klasik gorunumu (bugunku sayfa, aynen) gorur.
 */
import React from "react";
import AppShell from "@/components/app-shell";
import SayfaYukleniyor from "@/components/sayfa-yukleniyor";
import { useAuth } from "@/lib/auth-context";
import { useAcikTema } from "@/lib/tema/acik-tema";
import { IsEmirleriEskiGorunum } from "./_bilesenler/eski-gorunum";
import { IsEmirleriYeniGorunum } from "./_bilesenler/yeni-gorunum";

export default function IsEmirleriPage() {
  const { loading } = useAuth();
  const tema = useAcikTema();
  if (loading || (tema.izinli && !tema.hazir)) {
    return (
      <AppShell>
        <SayfaYukleniyor />
      </AppShell>
    );
  }
  if (tema.acik) return <IsEmirleriYeniGorunum klasigeGec={tema.klasigeGec} />;
  // 16.12.2026 (kullanici): klasik gorunumdeki yuzen "Yeni görünüm" dugmesi kaldirildi (Sorun Bildir ile ust uste biniyordu).
  return <IsEmirleriEskiGorunum />;
}
