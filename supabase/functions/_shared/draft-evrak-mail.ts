// ============================================================================
// DRAFT EVRAK SETI MAILI (24.11.2026) - SAF (Deno/Next bagimliligi yok)
// ============================================================================
// Kullanici: "Hazirlanan draft evraklar (yuklemesi tamamlanmis, beyannamesi iletilmis) 1-2-3-4-5-6 numarali evraklar
// mail ekte PDF olarak, Unex AI basligi altinda 'Draft Evrak Seti ektedir' seklinde konsimento talimati gibi
// gonderilebilir mi? PDF ekte cam gibi gelmeli. Musteri ismi, maili, telefonu gibi bilgiler yer almali. Ilk etapta
// test adresine. Dosya isimleri Taslak Onay Paketi'ndeki gibi."
// Kalip: operasyon-mail.ts (konsimento talimati ile ayni). Ekler tarayicida vektor PDF olarak uretilir
// (lib/html-vektor-pdf.ts); edge yalniz dogrular ve Resend ile gonderir.
// 25.11.2026 (kullanici: Gmail'de mailin devami "..." olarak gizleniyordu): Gmail ayni konulu mailleri tek yazismada toplar ve
//   onceki maille AYNI olan bolumleri kirpar. Her gonderimde bilgi tablosu ve alt notlara gorunmez benzersiz isaret +
//   gorunur gonderim zamani eklenir (secenek.benzersiz). Telefon satiri yalniz numara kayitliysa gorunur.
// ============================================================================
// 07.12.2026 (kullanici): bant "UNEX AI · İHRACAT EVRAKLARI"; musteri draft onayini verince ORIJINAL evraklar
//   "İhracat Evrakları Hazır" mailiyle (evrakHazirMail) gider - ilk etapta yalniz execution@ (edge draft-evrak-mail, tur "orijinal").
//   Quality / Fumigation musterinin son sevkiyat ayarlariyla dolar: mailde "kontrol edilmeden paylasilmamali" uyarisi.
// ============================================================================
import { OP_UNEX_AI_EVRAK_ETIKETI, operasyonMailHtml, opKacis, type OpUyari } from "./operasyon-mail.ts";

/** Taslak Onay Paketi adi: "DRAFT- 1- INVOICE- <booking>- <proforma>.pdf" (lib/evrak-dosya-adi.ts ile ayni) */
// 24.11.2026: yalniz 1-6 (7 Quality / 8 Fumigation bu maile girmez - kullanici karari)
export const DRAFT_EK_ADI = /^DRAFT- ([1-6])- (INVOICE|PACKING|BL|COO|PHYTO|HEALTH)- [^\/\\:*?"<>|]{1,80}- [^\/\\:*?"<>|]{1,80}\.pdf$/;
export const DRAFT_EK_AZAMI_ADET = 6;
/** Resend siniri 40 MB (base64 dahil); tek belge 8 MB, toplam 20 MB ile genis pay */
export const DRAFT_EK_AZAMI_BAYT = 8 * 1024 * 1024;
export const DRAFT_TOPLAM_AZAMI_BAYT = 20 * 1024 * 1024;

export type DraftEk = { ad: string; icerik: string };

/** base64 metnin cozulmus bayt boyutu */
export function base64Boyut(b64: string): number {
  const temiz = b64.replace(/\s/g, "");
  const dolgu = temiz.endsWith("==") ? 2 : temiz.endsWith("=") ? 1 : 0;
  return Math.floor((temiz.length * 3) / 4) - dolgu;
}

/**
 * Ekleri dogrular: ad kalibi, sira tekrarsiz, PDF imzasi (%PDF -> base64 "JVBERi"), boyut sinirlari.
 * Hata varsa kullaniciya gosterilecek Turkce mesaj; yoksa null.
 */
export function draftEkleriDogrula(ekler: unknown): { hata: string | null; ekler: DraftEk[] } {
  return ekleriDogrula(ekler, "draft");
}

/**
 * 07.12.2026: ORIJINAL set (musteri draft onayindan sonra): "ORIJINAL- <sira>- <KOD>- <booking>- <proforma>.pdf"
 * (lib/evrak-dosya-adi.ts buildEvrakPdfDosyaAdi("orijinal") ile ayni). Sistemde orijinal BL olmadigi icin 3 YOK;
 * 7 Quality / 8 Fumigation musteri istiyorsa eklenir. Sira-kod eslesmesi sabit.
 */
export const ORIJINAL_EK_ADI = /^ORIJINAL- ([1-8])- (INVOICE|PACKING|COO|PHYTO|HEALTH|QUALITY|FUMIGATION)- [^\/\\:*?"<>|]{1,80}- [^\/\\:*?"<>|]{1,80}\.pdf$/;
export const ORIJINAL_SIRA_KODU: Record<string, string> = { "1": "INVOICE", "2": "PACKING", "4": "COO", "5": "PHYTO", "6": "HEALTH", "7": "QUALITY", "8": "FUMIGATION" };
export const ORIJINAL_EK_AZAMI_ADET = 7;
export type EvrakSetiTuru = "draft" | "orijinal";

export function ekleriDogrula(ekler: unknown, tur: EvrakSetiTuru): { hata: string | null; ekler: DraftEk[] } {
  const kalip = tur === "orijinal" ? ORIJINAL_EK_ADI : DRAFT_EK_ADI;
  const azami = tur === "orijinal" ? ORIJINAL_EK_AZAMI_ADET : DRAFT_EK_AZAMI_ADET;
  if (!Array.isArray(ekler) || ekler.length === 0) return { hata: "Ek bulunamadı.", ekler: [] };
  if (ekler.length > azami) return { hata: `En fazla ${azami} belge gönderilebilir.`, ekler: [] };
  const sonuc: DraftEk[] = [];
  const siralar = new Set<string>();
  let toplam = 0;
  for (const e of ekler) {
    const ad = typeof (e as DraftEk)?.ad === "string" ? (e as DraftEk).ad : "";
    const icerik = typeof (e as DraftEk)?.icerik === "string" ? (e as DraftEk).icerik.replace(/\s/g, "") : "";
    const m = kalip.exec(ad);
    if (!m || (tur === "orijinal" && ORIJINAL_SIRA_KODU[m[1]] !== m[2])) return { hata: `Geçersiz belge adı: ${ad.slice(0, 80) || "(boş)"}`, ekler: [] };
    if (siralar.has(m[1])) return { hata: `Aynı sıra numarası iki kez: ${m[1]}`, ekler: [] };
    siralar.add(m[1]);
    if (!/^[A-Za-z0-9+/]+={0,2}$/.test(icerik) || !icerik.startsWith("JVBERi")) return { hata: `${ad} geçerli bir PDF değil.`, ekler: [] };
    const boyut = base64Boyut(icerik);
    if (boyut > DRAFT_EK_AZAMI_BAYT) return { hata: `${ad} çok büyük (${(boyut / 1048576).toFixed(1)} MB).`, ekler: [] };
    toplam += boyut;
    sonuc.push({ ad, icerik });
  }
  if (toplam > DRAFT_TOPLAM_AZAMI_BAYT) return { hata: `Eklerin toplamı çok büyük (${(toplam / 1048576).toFixed(1)} MB).`, ekler: [] };
  sonuc.sort((a, b) => Number(kalip.exec(a.ad)![1]) - Number(kalip.exec(b.ad)![1]));
  return { hata: null, ekler: sonuc };
}

export type DraftMailVeri = {
  dosya_id: string;
  dosya_no: string | null;
  proforma_no: string | null;
  alici_firma: string | null;
  alici_email: string | null;
  alici_tel: string | null;
  alici_adresi: string | null;
  booking_no: string | null;
  gemi_adi: string | null;
  sefer_no: string | null;
  yuklenme_limani: string | null;
  varis_limani: string | null;
  gemi_kalkis_tarihi: string | null;
  konteyner_adedi: number;
};

const tarihYazi = (iso: string | null) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || "");
  return m ? `${m[3]}.${m[2]}.${m[1]}` : null;
};

/** Gmail kirpmasini onleyen gorunmez isaret (metin olarak benzersiz, gorunumde yok). */
export function gizliIsaret(isaret: string | null | undefined): string {
  const t = String(isaret || "").replace(/[^A-Za-z0-9:.\- ]/g, "").slice(0, 60);
  return t ? `<span style="display:none !important;font-size:0;line-height:0;max-height:0;max-width:0;opacity:0;overflow:hidden;mso-hide:all;">${t}</span>` : "";
}

export function draftMail(
  v: DraftMailVeri,
  ekAdlari: string[],
  secenek: { site: string; test: boolean; gonderen?: string | null; benzersiz?: string | null; zaman?: string | null },
): { konu: string; html: string } {
  const k = opKacis;
  const iz = gizliIsaret(secenek.benzersiz);
  const konu = `${secenek.test ? "[TEST] " : ""}Draft Evrak Seti · ${v.proforma_no || v.dosya_no || "-"}${v.booking_no ? ` · ${v.booking_no}` : ""}${v.alici_firma ? ` · ${v.alici_firma}` : ""}`;
  const telHref = (v.alici_tel || "").replace(/[^\d+]/g, "");
  const gemi = [v.gemi_adi, v.sefer_no].filter(Boolean).join(" / ");
  const bilgiler: [string, string][] = [
    ["Müşteri", `${v.alici_firma ? `<b>${k(v.alici_firma)}</b>` : "-"}${iz}`],
    ["E-posta", v.alici_email ? `<a href="mailto:${k(v.alici_email)}" style="color:#283474;">${k(v.alici_email)}</a>` : "<span style=\"color:#B45309;\">Dosyada kayıtlı değil</span>"],
  ];
  // 25.11.2026 (kullanici): telefon kayitliysa gorunur; yoksa satir hic yok
  if (v.alici_tel && v.alici_tel.trim()) {
    bilgiler.push(["Telefon", telHref ? `<a href="tel:${k(telHref)}" style="color:#283474;text-decoration:none;">${k(v.alici_tel)}</a>` : k(v.alici_tel)]);
  }
  bilgiler.push(["Proforma No", k(v.proforma_no || "-")], ["Booking No", k(v.booking_no || "-")]);
  if (gemi) bilgiler.push(["Gemi / Sefer", k(gemi)]);
  const rota = [v.yuklenme_limani, v.varis_limani].filter(Boolean).join(" → ");
  if (rota) bilgiler.push(["Rota", k(rota)]);
  const etd = tarihYazi(v.gemi_kalkis_tarihi);
  if (etd) bilgiler.push(["Gemi Kalkış", k(etd)]);
  if (v.konteyner_adedi) bilgiler.push(["Konteyner", `${v.konteyner_adedi} adet`]);
  bilgiler.push(["Ekler", ekAdlari.map((a) => k(a)).join("<br>")]);

  const html = operasyonMailHtml({
    site: secenek.site,
    ustEtiket: OP_UNEX_AI_EVRAK_ETIKETI,
    baslik: "Draft Evrak Seti ektedir",
    testMetni: secenek.test ? "TEST · Bu e-posta yalnızca test adresine gönderildi. Dosya “gönderildi” olarak işaretlenmedi; 48 saatlik yanıt süresi başlamadı." : null,
    girisHtml: `<b>${k(v.dosya_no || "-")}</b>${v.alici_firma ? ` · ${k(v.alici_firma)}` : ""} dosyasının draft evrak seti hazırlandı. <b>${ekAdlari.length} belge</b> PDF olarak ektedir; müşteri onayına gönderebilirsiniz.`,
    bilgiler,
    dugmeler: [
      { metin: "İhracat Evraklarını Aç", href: `${secenek.site}/draft-onay`, birincil: true },
      { metin: "Dosyayı aç", href: `${secenek.site}/dosya/${v.dosya_id}?tab=evraklar` },
    ],
    dugmeNotuHtml: `Müşteriye gönderdikten sonra İhracat Evrakları'nda “Gönderildi İşaretle” ile 48 saatlik yanıt süresini başlatın.${iz}`,
    altNotHtml: `Bu e-posta UNEX-AI tarafından${secenek.gonderen ? ` ${k(secenek.gonderen)} isteğiyle` : ""} gönderildi${secenek.zaman ? ` (${k(secenek.zaman)})` : ""}. Belgeler sistemdeki güncel bilgilerle oluşturuldu; Draft BL yüklenen dosyanın kendisidir.${iz}`,
  });
  return { konu, html };
}

/** Musteri onayi (edge ihracat_dosyalari'ndan okur) */
export type EvrakHazirVeri = DraftMailVeri & { onay_tarihi: string | null; onaylayan: string | null };

/** Eklenemeyen belge notlari (tarayicidan gelir): en fazla 8 kisa metin, duz metin olarak kacislanir. */
export function eklenmeyenleriTemizle(l: unknown): string[] {
  return (Array.isArray(l) ? l : []).filter((x) => typeof x === "string" && x.trim()).slice(0, 8).map((x) => (x as string).trim().slice(0, 160));
}

/**
 * 07.12.2026 "İhracat Evrakları Hazır" (musteri draft onayini verdikten sonra; ORIJINAL belgeler ekli).
 * Draft seti mailiyle ayni kalip ve bilgi tablosu + onay satiri + Quality / Fumigation uyarisi.
 */
export function evrakHazirMail(
  v: EvrakHazirVeri,
  ekAdlari: string[],
  secenek: { site: string; gonderen?: string | null; benzersiz?: string | null; zaman?: string | null; eklenmeyenler?: string[] },
): { konu: string; html: string } {
  const k = opKacis;
  const iz = gizliIsaret(secenek.benzersiz);
  const konu = `İhracat Evrakları Hazır · ${v.proforma_no || v.dosya_no || "-"}${v.booking_no ? ` · ${v.booking_no}` : ""}${v.alici_firma ? ` · ${v.alici_firma}` : ""}`;
  const gemi = [v.gemi_adi, v.sefer_no].filter(Boolean).join(" / ");
  const rota = [v.yuklenme_limani, v.varis_limani].filter(Boolean).join(" → ");
  const etd = tarihYazi(v.gemi_kalkis_tarihi);
  const onay = tarihYazi(v.onay_tarihi);
  const bilgiler: [string, string][] = [
    ["Müşteri", `${v.alici_firma ? `<b>${k(v.alici_firma)}</b>` : "-"}${iz}`],
    ["E-posta", v.alici_email ? `<a href="mailto:${k(v.alici_email)}" style="color:#283474;">${k(v.alici_email)}</a>` : "<span style=\"color:#B45309;\">Dosyada kayıtlı değil</span>"],
    ["Proforma No", k(v.proforma_no || "-")],
    ["Booking No", k(v.booking_no || "-")],
  ];
  if (gemi) bilgiler.push(["Gemi / Sefer", k(gemi)]);
  if (rota) bilgiler.push(["Rota", k(rota)]);
  if (etd) bilgiler.push(["Gemi Kalkış", k(etd)]);
  if (v.konteyner_adedi) bilgiler.push(["Konteyner", `${v.konteyner_adedi} adet`]);
  bilgiler.push(["Draft onayı", onay ? `<b>${k(onay)}</b>${v.onaylayan ? ` · ${k(v.onaylayan)}` : ""}` : "Alındı"]);
  bilgiler.push(["Ekler", ekAdlari.map((a) => k(a)).join("<br>")]);

  const uyarilar: OpUyari[] = [];
  const kalite = ekAdlari.some((a) => /^ORIJINAL- 7- QUALITY- /.test(a));
  const fumigation = ekAdlari.some((a) => /^ORIJINAL- 8- FUMIGATION- /.test(a));
  if (kalite || fumigation) {
    const adlar = [kalite ? "Quality Certificate" : null, fumigation ? "Fumigation Certificate" : null].filter(Boolean).map((x) => `<b>${x}</b>`).join(" ve ");
    uyarilar.push({ ton: "amber", html: `${adlar} müşteriye ait son sevkiyatın bilgileriyle doldurulmuştur. <b>Kontrol edilmeden müşteriyle paylaşılmamalıdır.</b>` });
  }
  const eklenmeyen = (secenek.eklenmeyenler || []).map((x) => k(x));
  if (eklenmeyen.length) uyarilar.push({ ton: "kirmizi", html: `<b>Eklenemeyen belge:</b> ${eklenmeyen.join(" · ")}` });

  const html = operasyonMailHtml({
    site: secenek.site,
    ustEtiket: OP_UNEX_AI_EVRAK_ETIKETI,
    baslik: "İhracat Evrakları Hazır",
    girisHtml: `<b>${k(v.dosya_no || "-")}</b>${v.alici_firma ? ` · ${k(v.alici_firma)}` : ""} dosyasının draft onayı alındı. Orijinal ihracat evrakları hazırlandı; <b>${ekAdlari.length} belge</b> PDF olarak ektedir.`,
    bilgiler,
    uyarilar,
    dugmeler: [
      { metin: "İhracat Evraklarını Aç", href: `${secenek.site}/draft-onay`, birincil: true },
      { metin: "Dosyayı aç", href: `${secenek.site}/dosya/${v.dosya_id}?tab=evraklar` },
    ],
    dugmeNotuHtml: `Orijinal BL sistemde bulunmadığı için bu sete eklenmez.${iz}`,
    altNotHtml: `Bu e-posta UNEX-AI tarafından${secenek.gonderen ? ` ${k(secenek.gonderen)} isteğiyle` : ""} gönderildi${secenek.zaman ? ` (${k(secenek.zaman)})` : ""}. Belgeler sistemdeki güncel bilgilerle, filigransız (orijinal) olarak oluşturuldu.${iz}`,
  });
  return { konu, html };
}
