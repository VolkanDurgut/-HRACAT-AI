/**
 * UNVAN KISALTMASI (18.12.2026). Saf modul (test: tests/kisaltma.test.ts).
 *
 * Fatura ve beyannamede alici unvani noktali kisaltmayla yazilabiliyor; bas harf deseni (O.D.T.L) her bicimi yakalamiyordu:
 *  - "S.A.SAR"   = STE AYRA SARL            (son parca kelimenin basi: SAR -> SARL)
 *  - "D.U.F.I"   = DE UNITED FOODS INDUSTRIES GHANA LIMITED (sondaki kelimeler yazilmamis)
 *  - "B.A.A.S.Y" = BOULANGERIE ALI SALAH YOUSSOUF (kisaltmada fazladan bir harf var)
 *  - Beyanname metninde onceki kutuya yapisik gelebiliyor: "V.D.S.A.SAR" (vergi dairesi "V.D." + kisaltma).
 * Kural: kisaltmanin parcalari (1-4 harf) unvanin ILK kelimesinden baslayip sirayla kelime BASLARINA oturmali; en az 3 parca
 * ve unvanin en az 3 kelimesi (ya da tamami) eslesmeli; en fazla 1 fazladan parca atlanabilir; sondaki kelimeler yazilmayabilir.
 * Kisaltmanin onunde baska parcalar olabilir (yapisik metin): her baslangic noktasi denenir.
 */

const sade = (s: string) =>
  s.toLocaleUpperCase("tr-TR").replace(/İ/g, "I").replace(/Ş/g, "S").replace(/Ğ/g, "G").replace(/Ü/g, "U").replace(/Ö/g, "O").replace(/Ç/g, "C");

/** Metindeki noktali kisaltma adaylari ("S.A.SAR", "V.D.D.U.F.I", "TIC.LTD.STI"). */
export function kisaltmaAdaylari(metin: string): string[] {
  return Array.from(sade(metin).matchAll(/(?:^|[^A-Z0-9.])((?:[A-Z]{1,4}\.){2,}[A-Z]{1,4})(?=[^A-Z0-9]|$)/g)).map((m) => m[1]);
}

/** Parca listesi (baslangici belli) unvan kelimelerine oturuyorsa atlanan parca sayisi (0-1), oturmuyorsa -1. */
function oturur(parcalar: string[], kelimeler: string[]): number {
  if (parcalar.length < 3 || !kelimeler.length || !kelimeler[0].startsWith(parcalar[0])) return -1;
  let k = 0, atlama = 0, eslesen = 0;
  for (const p of parcalar) {
    if (k < kelimeler.length && kelimeler[k].startsWith(p)) { k++; eslesen++; continue; }
    if (++atlama > 1) return -1;
  }
  return eslesen >= Math.min(3, kelimeler.length) && eslesen >= parcalar.length - 1 ? atlama : -1;
}

/**
 * Unvanin metinde noktali kisaltmayla yazildigi parca (bulunamazsa null). Birden cok baslangic oturursa atlamasiz olan
 * secilir ("V.D.D.U.F.I" -> "D.U.F.I", "D.D.U.F.I" degil).
 */
export function kisaltmaBul(unvan: string, metin: string): string | null {
  const kelimeler = sade(unvan).split(/[^A-Z0-9]+/).filter(Boolean);
  if (kelimeler.length < 2) return null;
  let enIyi: { parca: string; atlama: number } | null = null;
  for (const aday of kisaltmaAdaylari(metin)) {
    const parcalar = aday.split(".").filter(Boolean);
    for (let bas = 0; bas <= parcalar.length - 3; bas++) {
      const p = parcalar.slice(bas);
      const atlama = oturur(p, kelimeler);
      if (atlama >= 0 && (!enIyi || atlama < enIyi.atlama)) enIyi = { parca: p.join("."), atlama };
      if (enIyi && enIyi.atlama === 0) return enIyi.parca;
    }
  }
  return enIyi ? enIyi.parca : null;
}
