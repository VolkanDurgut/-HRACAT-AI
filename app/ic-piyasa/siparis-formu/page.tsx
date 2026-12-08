"use client";

/**
 * Ic Piyasa - Siparis Formu (02.12.2026; 08.12.2026 Faz 2 adim 2).
 * Acik tema pilot kullanicilari (lib/tema/acik-tema.ts: execution@, lojistik@) YENI gorunumu (acik tema + Master-Detail)
 * gorur ve "Klasik görünüm" ile bugunku ekrana donebilir. Diger herkes klasik gorunumu (bugunku sayfa, aynen) gorur.
 * Secim Is Emirleri ile ortak (localStorage "ua-gorunum").
 */
import React from "react";
import AppShell from "@/components/app-shell";
import SayfaYukleniyor from "@/components/sayfa-yukleniyor";
import { useAuth } from "@/lib/auth-context";
import { useAcikTema } from "@/lib/tema/acik-tema";
import { SiparisFormuEskiGorunum } from "./_bilesenler/eski-gorunum";
import { SiparisFormuYeniGorunum } from "./_bilesenler/yeni-gorunum";

export default function SiparisFormuPage() {
  const { loading } = useAuth();
  const tema = useAcikTema();
  if (loading || (tema.izinli && !tema.hazir)) {
    return (
      <AppShell>
        <SayfaYukleniyor />
      </AppShell>
    );
  }
  if (tema.acik) return <SiparisFormuYeniGorunum klasigeGec={tema.klasigeGec} />;
  return (
    <>
      <SiparisFormuEskiGorunum />
      {tema.izinli && (
        <button type="button" onClick={tema.yeniyeGec} data-testid="yeni-gorunum"
          className="fixed bottom-20 right-5 z-30 inline-flex items-center gap-1.5 h-10 px-4 rounded-full text-sm font-semibold text-white shadow-lg hover:brightness-110"
          style={{ backgroundColor: "#047857" }}>
          Yeni görünüm
        </button>
      )}
    </>
  );
}
