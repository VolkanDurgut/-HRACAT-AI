/**
 * MAERSK API - baglanti katmani (16.12.2026, GOREV 012/A · Asama 1). TEK YER: edge maersk ve tests/maersk.test.ts.
 *
 * Maersk Developer Portal uygulamasi "UNEX AI". Kimlik:
 *  - Consumer-Key basligi: TUM isteklerde (token istegi dahil). Deger = portal "API key" (= OAuth client_id).
 *  - OAuth 2.0 client credentials: musteri kodu gerektiren API'lerde Authorization: Bearer <access_token>.
 *    Token: POST {kok}/customer-identity/oauth/v2/access_token (x-www-form-urlencoded:
 *    grant_type=client_credentials, client_id, client_secret).
 * Anahtarlar YALNIZ Supabase Edge Function Secrets'tan okunur (MAERSK_CONSUMER_KEY, MAERSK_CLIENT_SECRET);
 * bu dosya hicbir anahtari, token'i veya Maersk'in ham hata govdesini disari vermez. Depo herkese aciktir.
 *
 * Bu asamada YALNIZ okuma: token istegi disinda Maersk'e yalniz GET gonderilir (istemci baska yontem sunmaz).
 * Yollar tek yerde (MAERSK_YOLLARI); canli baglanti testinde dogrulanacaktir (docs/claude/altyapi.md).
 *
 * Saf fonksiyonlar (ag / veritabani yok) ve istemci ayrik: istemci fetch / saat / bekleme disaridan alir (testte sahte).
 */

export const MAERSK_KOK = "https://api.maersk.com";

export const MAERSK_YOLLARI = {
  token: "/customer-identity/oauth/v2/access_token",
  gemiler: "/reference-data/vessels",
  kesimler: "/shipment-deadlines",
} as const;

/** Token suresi dolmadan bu kadar once yenilenir (saat kaymasi / yolda gecen sure payi). */
export const TOKEN_PAYI_MS = 60_000;
/** Maersk expires_in dondurmezse varsayilan omur. */
export const TOKEN_VARSAYILAN_SN = 3600;
export const ISTEK_ZAMAN_ASIMI_MS = 15_000;
/** 429 / 5xx / ag hatasinda en fazla bu kadar EK deneme (toplam = 1 + bu). */
export const EN_FAZLA_TEKRAR = 2;

// ---------------------------------------------------------------------------
// Saf yardimcilar
// ---------------------------------------------------------------------------

const metin = (v: unknown): string | null => {
  if (typeof v === "string") { const t = v.trim(); return t ? t : null; }
  if (typeof v === "number" && Number.isFinite(v)) return String(v);
  return null;
};

export type MaerskToken = { token: string; bitis_ms: number };

/** Token yanitini ayristirir. Gecersizse null (token degeri hicbir hata metnine konmaz). */
export function tokenYanitiAyristir(govde: unknown, simdiMs: number): MaerskToken | null {
  if (!govde || typeof govde !== "object") return null;
  const g = govde as Record<string, unknown>;
  const token = typeof g.access_token === "string" ? g.access_token.trim() : "";
  if (!token) return null;
  const tur = typeof g.token_type === "string" ? g.token_type.trim().toLowerCase() : "bearer";
  if (tur && tur !== "bearer") return null;
  const sn = Number(g.expires_in);
  const omurSn = Number.isFinite(sn) && sn > 0 ? sn : TOKEN_VARSAYILAN_SN;
  return { token, bitis_ms: simdiMs + omurSn * 1000 };
}

/** Token hala kullanilabilir mi (bitisten TOKEN_PAYI_MS once yenilenir). */
export function tokenGecerli(t: MaerskToken | null, simdiMs: number): t is MaerskToken {
  return !!t && t.bitis_ms - TOKEN_PAYI_MS > simdiMs;
}

/** Yeniden denenecek durum mu (429 ve 5xx). 4xx (429 haric) tekrar edilmez. */
export function tekrarEdilir(durum: number): boolean {
  return durum === 429 || (durum >= 500 && durum <= 599);
}

/** n. ek deneme oncesi bekleme (ms). Retry-After (saniye) varsa onu kullanir, ust sinir 10 sn. */
export function beklemeSuresi(deneme: number, retryAfter: string | null): number {
  const ra = retryAfter !== null ? Number(retryAfter) : NaN;
  if (Number.isFinite(ra) && ra >= 0) return Math.min(10_000, Math.round(ra * 1000));
  return Math.min(10_000, 800 * 2 ** Math.max(0, deneme - 1));
}

/**
 * Kullaniciya gosterilecek Turkce hata metni. Maersk'in ham govdesi, token veya anahtar ASLA eklenmez;
 * yalniz HTTP durum kodu ve sabit aciklama.
 */
export function maerskHataMetni(durum: number): string {
  if (durum === 0) return "Maersk'e bağlanılamadı (ağ hatası veya zaman aşımı). Biraz sonra tekrar deneyin.";
  if (durum === 400) return "Maersk isteği kabul etmedi (400): gönderilen bilgileri kontrol edin.";
  if (durum === 401) return "Maersk kimlik doğrulaması başarısız (401): API anahtarı veya secret hatalı ya da süresi dolmuş.";
  if (durum === 403) return "Maersk bu API için erişim izni vermedi (403): ürün onayı bekliyor olabilir.";
  if (durum === 404) return "Maersk'te kayıt bulunamadı (404).";
  if (durum === 429) return "Maersk istek sınırına ulaşıldı (429). Biraz sonra tekrar deneyin.";
  if (durum >= 500) return `Maersk sunucusu yanıt veremedi (${durum}). Biraz sonra tekrar deneyin.`;
  return `Maersk beklenmeyen yanıt verdi (${durum}).`;
}

// --- Girdi dogrulama (Maersk'e gitmeden once) --------------------------------

const IMO = /^\d{7}$/;
const ULKE = /^[A-Z]{2}$/;
const SEFER = /^[A-Z0-9]{2,10}$/;
const LIMAN_ADI = /^[A-Za-zÀ-ÿĞğİıŞşÇçÖöÜü .'-]{2,60}$/;
const GEMI_KODU = /^[A-Z0-9]{2,8}$/;

/** IMO numarasi: 7 hane ve IMO kontrol hanesi tutmali. */
export function imoGecerli(v: string): boolean {
  if (!IMO.test(v)) return false;
  let toplam = 0;
  for (let i = 0; i < 6; i++) toplam += Number(v[i]) * (7 - i);
  return toplam % 10 === Number(v[6]);
}

export type GemiSorgusu = { imolar: string[]; kodlar: string[] };

/** "vessels" girdisi: virgul / bosluk ayrik IMO veya carrier gemi kodu; en az biri, en fazla 20. */
export function gemiSorgusuHazirla(imo: unknown, kod: unknown): GemiSorgusu | { hata: string } {
  const parcala = (v: unknown) =>
    (Array.isArray(v) ? v.map(String) : typeof v === "string" ? v.split(/[\s,;]+/) : [])
      .map((x) => x.trim().toUpperCase()).filter(Boolean);
  const imolar = Array.from(new Set(parcala(imo)));
  const kodlar = Array.from(new Set(parcala(kod)));
  if (!imolar.length && !kodlar.length) return { hata: "En az bir IMO numarası veya gemi kodu girin." };
  if (imolar.length + kodlar.length > 20) return { hata: "Tek sorguda en fazla 20 gemi sorgulanabilir." };
  const kotuImo = imolar.find((x) => !imoGecerli(x));
  if (kotuImo) return { hata: `Geçersiz IMO numarası: ${kotuImo.slice(0, 12)}` };
  const kotuKod = kodlar.find((x) => !GEMI_KODU.test(x));
  if (kotuKod) return { hata: `Geçersiz gemi kodu: ${kotuKod.slice(0, 12)}` };
  return { imolar, kodlar };
}

export type KesimSorgusu = { ulke: string; liman: string; imo: string; sefer: string };

/** "deadlines" girdisi: ulke (ISO-2), yukleme limani (sehir/liman adi), gemi IMO, sefer no. */
export function kesimSorgusuHazirla(g: Record<string, unknown>): KesimSorgusu | { hata: string } {
  const ulke = String(g.ulke ?? "").trim().toUpperCase();
  const liman = String(g.liman ?? "").trim().replace(/\s+/g, " ");
  const imo = String(g.imo ?? "").trim();
  const sefer = String(g.sefer ?? "").trim().toUpperCase();
  if (!ULKE.test(ulke)) return { hata: "Ülke kodu 2 harf olmalı (örnek: TR)." };
  if (!LIMAN_ADI.test(liman)) return { hata: "Yükleme limanı adı geçersiz (örnek: Istanbul)." };
  if (!imoGecerli(imo)) return { hata: "Gemi IMO numarası geçersiz (7 hane)." };
  if (!SEFER.test(sefer)) return { hata: "Sefer numarası geçersiz (örnek: 643S)." };
  return { ulke, liman, imo, sefer };
}

/** Sorgu dizesi (deger sirasi sabit; bos degerler atlanir). */
export function sorguDizesi(p: Record<string, string | null | undefined>): string {
  const q = Object.entries(p)
    .filter(([, v]) => typeof v === "string" && v.length > 0)
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v as string)}`)
    .join("&");
  return q ? `?${q}` : "";
}

export function gemiYolu(s: GemiSorgusu): string {
  return MAERSK_YOLLARI.gemiler + sorguDizesi({
    vesselIMONumbers: s.imolar.join(",") || null,
    carrierVesselCodes: s.kodlar.join(",") || null,
  });
}

export function kesimYolu(s: KesimSorgusu): string {
  return MAERSK_YOLLARI.kesimler + sorguDizesi({
    ISOCountryCode: s.ulke, portOfLoad: s.liman, vesselIMONumber: s.imo, voyage: s.sefer,
  });
}

// --- Yanit ayristirma ----------------------------------------------------------

export type MaerskGemi = { imo: string | null; kod: string | null; ad: string | null; bayrak: string | null; cagri_isareti: string | null };

/** Vessels yaniti -> sade liste. Tanimsiz / bozuk ogeler atlanir. */
export function gemileriNormalle(govde: unknown): MaerskGemi[] {
  const liste = Array.isArray(govde) ? govde
    : govde && typeof govde === "object" && Array.isArray((govde as Record<string, unknown>).vessels)
      ? ((govde as Record<string, unknown>).vessels as unknown[]) : [];
  const sonuc: MaerskGemi[] = [];
  for (const o of liste) {
    if (!o || typeof o !== "object") continue;
    const g = o as Record<string, unknown>;
    const gemi: MaerskGemi = {
      imo: metin(g.vesselIMONumber), kod: metin(g.carrierVesselCode), ad: metin(g.vesselName),
      bayrak: metin(g.vesselFlagCode), cagri_isareti: metin(g.vesselCallSign),
    };
    if (gemi.imo || gemi.kod || gemi.ad) sonuc.push(gemi);
  }
  return sonuc;
}

export type MaerskKesim = { ad: string; yerel: string | null };
export type MaerskTerminalKesimleri = { terminal: string | null; kesimler: MaerskKesim[] };

/** Shipment deadlines yaniti -> terminal bazli kesim listesi (yerel saatler oldugu gibi; saat dilimi cevrilmez). */
export function kesimleriNormalle(govde: unknown): MaerskTerminalKesimleri[] {
  const kaynak: unknown[] = Array.isArray(govde) ? govde : govde ? [govde] : [];
  const sonuc: MaerskTerminalKesimleri[] = [];
  for (const kok of kaynak) {
    if (!kok || typeof kok !== "object") continue;
    const sd = (kok as Record<string, unknown>).shipmentDeadlines;
    const terminaller: unknown[] = Array.isArray(sd) ? sd : sd ? [sd] : [kok];
    for (const t of terminaller) {
      if (!t || typeof t !== "object") continue;
      const tt = t as Record<string, unknown>;
      const ham = Array.isArray(tt.deadlines) ? tt.deadlines : [];
      const kesimler: MaerskKesim[] = [];
      for (const d of ham) {
        if (!d || typeof d !== "object") continue;
        const ad = metin((d as Record<string, unknown>).deadlineName);
        if (ad) kesimler.push({ ad, yerel: metin((d as Record<string, unknown>).deadlineLocal) });
      }
      if (kesimler.length || metin(tt.terminalName)) sonuc.push({ terminal: metin(tt.terminalName), kesimler });
    }
  }
  return sonuc;
}

// ---------------------------------------------------------------------------
// Istemci (ag erisimi disaridan verilir)
// ---------------------------------------------------------------------------

export type MaerskOrtam = {
  anahtar: string;
  gizli: string;
  kok?: string;
  fetch: typeof fetch;
  simdi?: () => number;
  bekle?: (ms: number) => Promise<void>;
  zamanAsimiMs?: number;
};

export type MaerskYanit = { ok: boolean; durum: number; govde: unknown; sure_ms: number; deneme: number };

export type MaerskIstemcisi = {
  /** Token alir (onbellekte gecerli varsa yeniden istemez). Hata durumunda null + durum. */
  tokenAl: (zorla?: boolean) => Promise<{ ok: true } | { ok: false; durum: number }>;
  /** Yalniz GET. oauth=true ise Bearer eklenir; 401'de token BIR kez yenilenip tekrar denenir. */
  getir: (yol: string, secenek?: { oauth?: boolean }) => Promise<MaerskYanit>;
  /** Test icin: onbellekteki token var mi (degeri disari verilmez). */
  tokenVar: () => boolean;
};

export function maerskIstemcisi(o: MaerskOrtam): MaerskIstemcisi {
  const kok = (o.kok || MAERSK_KOK).replace(/\/+$/, "");
  const simdi = o.simdi || (() => Date.now());
  const bekle = o.bekle || ((ms: number) => new Promise<void>((c) => setTimeout(c, ms)));
  const zamanAsimi = o.zamanAsimiMs ?? ISTEK_ZAMAN_ASIMI_MS;
  let onbellek: MaerskToken | null = null;
  let yolda: Promise<{ ok: true } | { ok: false; durum: number }> | null = null;

  async function cagir(url: string, init: RequestInit): Promise<{ durum: number; govde: unknown; retryAfter: string | null }> {
    const ac = new AbortController();
    const sayac = setTimeout(() => ac.abort(), zamanAsimi);
    try {
      const r = await o.fetch(url, { ...init, signal: ac.signal });
      const ham = await r.text();
      let govde: unknown = null;
      try { govde = ham ? JSON.parse(ham) : null; } catch { govde = null; } // ham metin disari verilmez
      return { durum: r.status, govde, retryAfter: r.headers.get("Retry-After") };
    } catch {
      return { durum: 0, govde: null, retryAfter: null };
    } finally {
      clearTimeout(sayac);
    }
  }

  async function tokenIste(): Promise<{ ok: true } | { ok: false; durum: number }> {
    if (!o.anahtar || !o.gizli) return { ok: false, durum: 401 };
    const govde = new URLSearchParams({ grant_type: "client_credentials", client_id: o.anahtar, client_secret: o.gizli });
    let son = 0;
    for (let deneme = 0; deneme <= EN_FAZLA_TEKRAR; deneme++) {
      const r = await cagir(`${kok}${MAERSK_YOLLARI.token}`, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded", "Cache-Control": "no-cache", "Consumer-Key": o.anahtar, Accept: "application/json" },
        body: govde.toString(),
      });
      son = r.durum;
      if (r.durum >= 200 && r.durum < 300) {
        const t = tokenYanitiAyristir(r.govde, simdi());
        if (!t) return { ok: false, durum: 502 };
        onbellek = t;
        return { ok: true };
      }
      if (!(r.durum === 0 || tekrarEdilir(r.durum)) || deneme === EN_FAZLA_TEKRAR) break;
      await bekle(beklemeSuresi(deneme + 1, r.retryAfter));
    }
    onbellek = null;
    return { ok: false, durum: son };
  }

  async function tokenAl(zorla = false): Promise<{ ok: true } | { ok: false; durum: number }> {
    if (!zorla && tokenGecerli(onbellek, simdi())) return { ok: true };
    if (zorla) onbellek = null;
    if (!yolda) yolda = tokenIste().finally(() => { yolda = null; });
    return yolda;
  }

  async function getir(yol: string, secenek: { oauth?: boolean } = {}): Promise<MaerskYanit> {
    if (!yol.startsWith("/") || yol.startsWith("//")) throw new Error("Geçersiz Maersk yolu.");
    const t0 = simdi();
    let tokenYenilendi = false;
    let deneme = 0;
    let ekDeneme = 0;
    for (;;) {
      deneme++;
      const basliklar: Record<string, string> = { Accept: "application/json", "Consumer-Key": o.anahtar };
      if (secenek.oauth) {
        const t = await tokenAl();
        if (!t.ok) return { ok: false, durum: t.durum, govde: null, sure_ms: simdi() - t0, deneme };
        basliklar.Authorization = `Bearer ${(onbellek as MaerskToken).token}`;
      }
      const r = await cagir(`${kok}${yol}`, { method: "GET", headers: basliklar });
      if (r.durum >= 200 && r.durum < 300) return { ok: true, durum: r.durum, govde: r.govde, sure_ms: simdi() - t0, deneme };
      if (r.durum === 401 && secenek.oauth && !tokenYenilendi) {
        tokenYenilendi = true;
        const t = await tokenAl(true);
        if (!t.ok) return { ok: false, durum: t.durum, govde: null, sure_ms: simdi() - t0, deneme };
        continue;
      }
      if ((r.durum === 0 || tekrarEdilir(r.durum)) && ekDeneme < EN_FAZLA_TEKRAR) {
        ekDeneme++;
        await bekle(beklemeSuresi(ekDeneme, r.retryAfter));
        continue;
      }
      return { ok: false, durum: r.durum, govde: null, sure_ms: simdi() - t0, deneme };
    }
  }

  return { tokenAl, getir, tokenVar: () => tokenGecerli(onbellek, simdi()) };
}
