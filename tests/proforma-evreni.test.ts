/**
 * Proforma Olustur tam ekran evren + uygulama geneli evren zemini + alevli giris + PDF sonuc penceresi (17.12.2026).
 * Veriler KURGUSALDIR.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ASAMALAR, SON_ASAMA, asamaEksikleri, asamaSinirla, durumOzeti } from "@/lib/proforma/asamalar";
import { bosTaslak, eksikler } from "@/lib/proforma/belge";
import { tamEkranEvrenAc, tamEkranEvrenAcikMi } from "@/lib/evren-durumu";

const oku = (f: string) => readFileSync(f, "utf8");

test("uc evren: Musteri -> Urunler -> Odeme ve Sevkiyat", () => {
  assert.deepEqual(ASAMALAR.map((a) => a.id), ["musteri", "urunler", "odeme"]);
  assert.equal(SON_ASAMA, 2);
  assert.equal(asamaSinirla(9), 2);
  assert.equal(asamaSinirla("x"), 0);
});

test("klasik gorunum yok: sayfa her zaman evren; Kayitli / Silinen listeleri evrenin icinde", () => {
  const s = oku("app/proformalar/page.tsx");
  assert.doesNotMatch(s, /gorunum|Klasik|altCubuk|onizlemeKarti|SayfaBasligi/);
  assert.match(s, /liste=\{listeKatmani\}/);
  assert.match(s, /<SilinenProformalar /);
  assert.match(s, /<KayitliProformalar /);
  const e = oku("components/proforma/proforma-evreni.tsx");
  assert.doesNotMatch(e, /onKlasik|Klasik görünüm|data-asama-kayda-gec|Kaydet ve PDF aşamasına geç/);
  assert.match(e, /data-testid="evren-silinen"/);
  assert.match(e, /data-testid="evren-liste"/);
});

test("eksikler evrenlere bolunur, hicbiri kaybolmaz; alt cubuk ozeti", () => {
  const e = eksikler(bosTaslak("2026-12-17"));
  const b = asamaEksikleri(e);
  assert.equal(b.flat().length, e.length);
  assert.ok(b[0].length > 0 && b[1].length > 0 && b[2].length > 0);
  assert.deepEqual(asamaEksikleri([{ alan: "bilinmeyen", mesaj: "KURGU" }]).map((x) => x.length), [0, 0, 1]);
  assert.deepEqual(durumOzeti([]), { hazir: true, metin: "Proforma hazır · önizlemeyi kontrol edip indirin" });
  assert.equal(durumOzeti([{ alan: "a", mesaj: "Müşteri seçin" }, { alan: "b", mesaj: "X" }]).metin, "Müşteri seçin · +1 eksik");
});

test("tam ekran durumu: sayacli, cift kapatma bir kez duser", () => {
  assert.equal(tamEkranEvrenAcikMi(), false);
  const k1 = tamEkranEvrenAc();
  const k2 = tamEkranEvrenAc();
  assert.equal(tamEkranEvrenAcikMi(), true);
  k1(); k1();
  assert.equal(tamEkranEvrenAcikMi(), true);
  k2();
  assert.equal(tamEkranEvrenAcikMi(), false);
});

test("kabuk: evren zemini tum kabuklu sayfalarda; tam ekranda kenar cubugu ve Sorun Bildir gizli", () => {
  assert.match(oku("components/app-shell.tsx"), /<EvrenZemini \/>/);
  const zemin = oku("components/evren/evren-zemini.tsx");
  assert.match(zemin, /if \(tamEkran\) return null;/);
  assert.match(zemin, /sayi=\{240\} dprUst=\{1\.5\} kareMs=\{33\}/);
  assert.match(oku("components/sidebar.tsx"), /if \(tamEkran\) return null;/);
  assert.match(oku("components/destek-widget.tsx"), /if \(tamEkran\) return null;/);
  // kilavuz varsayilanlari degismedi
  assert.match(oku("components/kilavuz/yildiz-alani.tsx"), /sayi = 420, dprUst = 2, kareMs = 0/);
});

test("kenar cubugu: alevli Proforma Olustur, Kontrol Merkezi'nin hemen ustunde, logolu gecisle", () => {
  const s = oku("components/sidebar.tsx");
  const alev = s.indexOf("<AlevliProformaGirisi");
  const liste = s.indexOf('<div className="space-y-0.5">{mainItems');
  assert.ok(alev > 0 && alev < liste, "alevli giris ana listeden once");
  assert.doesNotMatch(s, /label: "Proforma Oluştur", href: "\/proformalar"/);
  assert.match(s, /sayfaGecisiBaslat\("\/proformalar", "Proforma Oluştur"\)/);
  assert.match(s, /PROFORMA_EVRENI_AC/);
  const css = oku("app/globals.css");
  assert.match(css, /\.alev-giris \{/);
  assert.match(css, /@keyframes alev-yuksel/);
});

test("proforma sayfasi: evren ve klasik ayni bolumleri kullanir; Kaydet / PDF evrende alt cubukta; PDF sonucu acik", () => {
  const s = oku("app/proformalar/page.tsx");
  assert.match(s, /bolum=\{\[musteriBolumu, urunBolumu, odemeBolumu\]\[asama\]\}/);
  assert.match(s, /durum=\{durum\} eylemler=\{eylemDugmeleri\}/);
  assert.match(s, /\{eylemDugmeleri\}/);
  assert.match(s, /<IndirmeSonucu pdf=\{indirilen\}/);
  assert.doesNotMatch(s, /\.save\(proformaDosyaAdi\(belge\)\)/);
  const e = oku("components/proforma/proforma-evreni.tsx");
  assert.match(e, /height: "100dvh"/);
  assert.match(e, /data-testid="evren-alt-cubuk"/);
  assert.match(e, /tamEkranEvrenAc\(\)/);
  assert.match(e, /prefers-reduced-motion/);
});

test("evren 17.12 duzeltmeleri: Kaydet / PDF yalniz son asamada, Ana Panel cikisi onayli, buzlu cam yok", () => {
  const e = oku("components/proforma/proforma-evreni.tsx");
  assert.match(e, /\{asama === SON_ASAMA && \(\s*<div key="eylem"[^>]*data-testid="evren-eylemler">\{p\.eylemler\}<\/div>/);
  assert.equal((e.match(/\{p\.eylemler\}/g) || []).length, 1, "eylemler tek yerde (son asama)");
  assert.match(e, /data-testid="evren-cik"/);
  assert.match(e, /onClick=\{p\.onCik\}/);
  assert.doesNotMatch(e, /backdropFilter/);
  const s = oku("app/proformalar/page.tsx");
  assert.match(s, /onCik=\{evrendenCik\}/);
  assert.match(s, /const evrendenCik = \(\) => \(degisti \? setOnay\(\{ tur: "cik" \}\) : anaPaneleGit\(\)\);/);
  assert.match(s, /sayfaGecisiBaslat\("\/panel", "Ana Panel"\); router\.push\("\/panel"\)/);
  assert.doesNotMatch(oku("components/sidebar.tsx"), /backdropFilter/);
  const css = oku("app/globals.css");
  assert.doesNotMatch(css, /@keyframes alev-nefes \{[^}]*box-shadow/);
  assert.doesNotMatch(css, /\.alev-diller \{[^}]*filter:/);
});
