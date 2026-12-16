// @ts-nocheck
// URETILMIS DOSYA - ELLE DUZENLEMEYIN. Uretici: scripts/fatura-talimati-paketi.mjs
// kaynak-ozeti: 49d0ff57b3ef6f2d
// girdiler: lib/fonts/inter-tr-base64.ts lib/konsimento/talimat-ek.ts lib/konsimento/talimat-pdf.ts lib/konsimento/talimat.ts
// lib/konsimento/talimat.ts
import { ambalajTurkce, navlunAliciyaAitMi } from "./ihracat-ortak.ts";
import { konsimentoSablonuBul } from "./konsimento-sablon.ts";
var UNEX_SHIPPER_STANDART = [
  "UNEX GIDA SAN. VE TIC. LTD. STI.",
  "ISTIKLAL MAH. CEMAL UNLU",
  "SARAC CAD. NO:20",
  "SULEYMANPASA / TEKIRDAG",
  "VERGI NO: 8920645297 VERGI DAIRESI: SULEYMANPASA"
];
var UNEX_SHIPPER_AKKON = [
  "UNEX GIDA SAN. VE TIC.LTD.STI.",
  "İstiklal Mah. Cemal Ünlü Saraç Cad. No:20",
  "Süleymanpaşa / TEKİRDAĞ",
  "Vergi No: 8920645297",
  "Vergi Dairesi: Süleymanpaşa",
  "Mail: info@unex.com.tr",
  "Web Site: www.unex.com.tr"
];
var UNEX_TELEFON = "+90 533 592 16 89";
var UNEX_FATURA_TARAFI = "UNEX GIDA SAN. VE TIC.LTD.STI";
var VARSAYILAN_MAL_EN = "WHEAT FLOUR";
var VARSAYILAN_MAL_TR = "BUĞDAY UNU";
var VARSAYILAN_GTIP = "11010015";
var VARSAYILAN_BL_TIPI = "BILL OF LADING";
var num = (v) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};
var sayiTr = (n, ondalik = 0) => n.toLocaleString("tr-TR", { minimumFractionDigits: ondalik, maximumFractionDigits: ondalik });
var temiz = (s) => (typeof s === "string" ? s : "").replace(/\r/g, "").trim();
var satirlar = (s) => temiz(s).split("\n").map((x) => x.trim()).filter(Boolean);
var buyuk = (s) => s.toLocaleUpperCase("en-US");
var buyukTr = (s) => s.toLocaleUpperCase("tr-TR");
var AMBARLI_TERMINALLERI = ["MARPORT", "KUMPORT", "MARDAS", "MARDAŞ"];
function talimatAyari(hamVeri) {
  const a = hamVeri?.konsimento_talimati;
  return a && typeof a === "object" && !Array.isArray(a) ? a : {};
}
function dosyaNotifyListesi(hamVeri) {
  const n = hamVeri?.notify;
  return Array.isArray(n) ? n.map((x) => temiz(x)).filter(Boolean) : [];
}
function tahliyeLimani(varis) {
  const ilk = buyuk(temiz(varis).split(",")[0] || "");
  return ilk.replace(/\bPORT\b/g, "").replace(/\s+/g, " ").trim();
}
function cogulAmbalaj(a) {
  const s = buyuk(a).replace(/\s+/g, " ").trim();
  return /\bBAG$/.test(s) ? `${s}S` : s;
}
function cokluAmbalaj(s) {
  return (s.match(/\d[\d.,]*\s*(PIECES|PCS|BAGS?|ADET)\b/gi) || []).length > 1;
}
function ambalajIngilizce(detayli, ambalaj, toplamKap) {
  let s = buyuk(temiz(detayli)).replace(/\s*\([^)]*\)\s*/g, " ").replace(/\s+/g, " ").trim();
  if (s) {
    if (toplamKap > 0 && !cokluAmbalaj(s)) s = s.replace(/^[\d.,]+\s+PIECES?\s+OF\s+/, `${sayiTr(toplamKap)} PIECES OF `);
    return s;
  }
  const a = cogulAmbalaj(temiz(ambalaj));
  return [toplamKap ? `${sayiTr(toplamKap)} PIECES OF` : "", a].filter(Boolean).join(" ");
}
function ambalajTurkceTalimat(ambalajEn) {
  return ambalajTurkce(ambalajEn).replace(/\bPP\s+(?=ÇUVAL)/g, "").replace(/ÇUVAL(?=\s*(?:&|$))/g, "ÇUVALLARDA");
}
function guvenliAd(s) {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ı/g, "i").replace(/İ/g, "I").replace(/ş/g, "s").replace(/Ş/g, "S").replace(/ğ/g, "g").replace(/Ğ/g, "G").replace(/[^A-Za-z0-9 ._-]/g, "").replace(/\s+/g, " ").trim();
}
function talimatModeli(g) {
  const d = g.dosya;
  const ayar = talimatAyari(d.ham_veri);
  const rez = g.rezervasyonlar || [];
  const r0 = rez[0];
  const bul = konsimentoSablonuBul(r0?.acente_ismi);
  const sablon = ayar.sablon && ["standart", "akkon", "msc_web"].includes(ayar.sablon) ? ayar.sablon : bul.sablon;
  const sablonVarsayilan = !ayar.sablon && bul.varsayilan;
  const akkon2 = sablon === "akkon";
  const kont = (g.konteynerler || []).map((k) => ({
    no: buyuk(temiz(k.konteyner_no)).replace(/\s+/g, ""),
    tip: buyuk(temiz(k.tip)).replace(/^(\d{2})\s*([A-Z]{2})$/, "$1 $2"),
    muhur: temiz(k.muhur_no),
    kap: num(k.pieces),
    net: num(k.net_agirlik_kg),
    brut: num(k.brut_agirlik_kg)
  }));
  const toplamKap = kont.reduce((s, k) => s + k.kap, 0);
  const toplamNet = kont.reduce((s, k) => s + k.net, 0);
  const toplamBrut = kont.reduce((s, k) => s + k.brut, 0);
  const booking = rez.map((r) => temiz(r.booking_no)).filter((b, i, a) => b && a.indexOf(b) === i).join(" + ");
  const gemiAdi = buyuk(temiz(r0?.gemi_adi));
  const sefer = buyuk(temiz(r0?.sefer_no));
  const gemi = akkon2 ? [/^M\/?[VS]\b/.test(gemiAdi) ? gemiAdi : gemiAdi ? `M/V ${gemiAdi}` : "", sefer].filter(Boolean).join(" / ") : [gemiAdi, sefer].filter(Boolean).join(" ");
  const polAnahtar = buyuk(temiz(r0?.yuklenme_limani || d.yuklenme_limani)).replace(/\s+/g, " ");
  const ambarli = AMBARLI_TERMINALLERI.some((t2) => polAnahtar.includes(t2));
  const pol = !polAnahtar ? "" : akkon2 ? ambarli && !polAnahtar.includes("AMBARLI") ? `${polAnahtar} - AMBARLI` : polAnahtar : ambarli && !polAnahtar.includes("ISTANBUL") ? `ISTANBUL-${polAnahtar}` : polAnahtar;
  const pod = tahliyeLimani(d.varis_limani);
  const malEnAd = buyuk(temiz(ayar.mal_en)) || VARSAYILAN_MAL_EN;
  const malTrAd = buyukTr(temiz(ayar.mal_tr)) || VARSAYILAN_MAL_TR;
  const ambalajEn = ambalajIngilizce(d.detayli_ambalaj, d.ambalaj, toplamKap);
  const gtip = VARSAYILAN_GTIP;
  const malEn = akkon2 ? [malEnAd, ambalajEn, `NET WEIGHT: ${sayiTr(toplamNet)} KGS GROSS WEIGHT: ${sayiTr(toplamBrut)} KGS`] : [malEnAd, ambalajEn, `NET WEIGHT: ${sayiTr(toplamNet, 2)} KGS GROSS WEIGHT: ${sayiTr(toplamBrut, 2)} KGS`, `Hs Code :${gtip}`];
  const malTr = [malTrAd, ambalajTurkceTalimat(ambalajEn), `NET: ${sayiTr(toplamNet)} KG BRÜT: ${sayiTr(toplamBrut)} KG`];
  const consignee = temiz(d.consignee);
  const notify = dosyaNotifyListesi(d.ham_veri);
  const shipperEk = buyuk(temiz(ayar.shipper_ek));
  const shipper = [...akkon2 ? UNEX_SHIPPER_AKKON : UNEX_SHIPPER_STANDART, ...shipperEk ? [shipperEk] : []];
  const navlun = navlunAliciyaAitMi(d.teslim_sekli) ? "COLLECT" : "PREPAID";
  const consigneeIlk = satirlar(consignee)[0] || "";
  const navlunFaturaTarafi = navlun === "PREPAID" ? UNEX_FATURA_TARAFI : consigneeIlk && consigneeIlk !== "TO ORDER" ? consigneeIlk : "";
  const eksikler = [];
  if (!booking) eksikler.push("Booking no");
  if (!consignee) eksikler.push("Consignee");
  if (!notify.length) eksikler.push("Notify");
  if (!gemiAdi) eksikler.push("Gemi adı");
  if (!polAnahtar) eksikler.push("Yükleme limanı");
  if (!pod) eksikler.push("Tahliye limanı");
  if (!kont.length) eksikler.push("Konteynerler");
  if (kont.some((k) => !k.muhur)) eksikler.push("Mühür no");
  if (kont.some((k) => !k.kap || !k.net || !k.brut)) eksikler.push("Kap / net / brüt");
  const t = g.tarih || /* @__PURE__ */ new Date();
  const gun = String(t.getDate()).padStart(2, "0"), ay = String(t.getMonth() + 1).padStart(2, "0");
  const aliciKisa = buyuk(temiz(d.alici_firma)).split(/\s+/)[0] || "";
  const dosyaAdi = `${guvenliAd([booking.replace(/\s*\+\s*/g, "_") || d.dosya_no || "", aliciKisa, "KONSIMENTO TALIMATI"].filter(Boolean).join(" "))}.pdf`;
  return {
    sablon,
    sablonVarsayilan,
    sablonNotu: ayar.sablon ? "Dosyada elle seçildi." : bul.not,
    dosyaNo: temiz(d.dosya_no),
    aliciFirma: temiz(d.alici_firma),
    booking,
    shipper,
    consignee,
    notify,
    gemi,
    gemiAdi,
    sefer,
    pol,
    polAnahtar,
    pod,
    malEn,
    malTr,
    gtip,
    ambalajEn,
    blTipi: buyuk(temiz(ayar.bl_tipi)) || VARSAYILAN_BL_TIPI,
    blOrijinal: num(ayar.bl_orijinal) || 3,
    blKopya: num(ayar.bl_kopya) || 3,
    navlun,
    navlunFaturaTarafi,
    ozelIbare: temiz(ayar.ozel_ibare),
    beyannameNo: temiz(d.beyanname_no),
    gumrukMusaviri: temiz(g.gumrukMusaviri),
    konteynerler: kont,
    toplamKap,
    toplamNet,
    toplamBrut,
    tarih: `${gun} /${ay}/${t.getFullYear()}`,
    eksikler,
    dosyaAdi
  };
}

// shim:jspdf-shim
import { jsPDF } from "npm:jspdf@4.2.1";
var jspdf_shim_default = jsPDF;

// shim:autotable-shim
import { autoTable } from "npm:jspdf-autotable@5.0.8";
var autotable_shim_default = autoTable;

// lib/fonts/inter-tr-base64.ts
import { INTER_REGULAR_BASE64, INTER_SEMIBOLD_BASE64, INTER_BOLD_BASE64 } from "./inter-tr-base64.ts";

// lib/konsimento/talimat-pdf.ts
var SARI = [255, 255, 0];
var YESIL = [146, 208, 80];
var SIYAH = [0, 0, 0];
function yeniBelge() {
  const doc = new jspdf_shim_default({ unit: "pt", format: "a4", compress: true });
  doc.addFileToVFS("Inter-Regular.ttf", INTER_REGULAR_BASE64);
  doc.addFont("Inter-Regular.ttf", "CAL", "normal");
  doc.addFileToVFS("Inter-Bold.ttf", INTER_BOLD_BASE64);
  doc.addFont("Inter-Bold.ttf", "CAL", "bold");
  doc.setFont("CAL", "normal");
  doc.setLineHeightFactor(1.15);
  return doc;
}
function standart(doc, m) {
  const sol = 40, gen = 515;
  const etiket = (t, ek = {}) => ({ content: t, styles: { fontStyle: "bold", ...ek } });
  const deger = (t, ek = {}) => ({ content: t, styles: { ...ek } });
  const bos = [{ content: "", colSpan: 2, styles: { minCellHeight: 5, cellPadding: 0 } }];
  const navlunSatiri = (baslik, odeme, taraf, renk) => [
    [etiket(baslik, { fillColor: renk }), deger(odeme, { fontStyle: "bold" })],
    [etiket("INVOICE and CREDIT PARTY (FATURA KIME KESILECEK)", { fillColor: renk }), deger(taraf)]
  ];
  const body = [
    [{ content: "SHIPPING INSTRUCTION (KONŞİMENTO TALİMATI)", colSpan: 2, styles: { fillColor: SARI, fontStyle: "bold", halign: "center", fontSize: 9.5 } }],
    [etiket("BOOKING NUMBER (KONSIMENTO NUMARASI)"), deger(m.booking)],
    [etiket("SHIPPER (YUKLEYICI)"), deger(m.shipper.join("\n"), { minCellHeight: 52 })],
    [etiket("CONSIGNEE (ALICI)"), deger(m.consignee, { minCellHeight: 62 })],
    [etiket("NOTIFY (IHBAR ADRESI)"), deger(m.notify.join("\n\n"), { minCellHeight: 62 })],
    [etiket("VESSEL NAME AND VOYAGE (GEMI ADI VE SEFERI)"), deger(m.gemi)],
    [etiket("DESCRIPTION OF GOODS(MAL TANIMI)"), deger(m.malEn.join("\n"))],
    [etiket("HS CODE(GTIP NUMARASI/ HTS CODE)"), deger(m.gtip)],
    [etiket("MARKS / NUMBERS (MARKA / NUMARALAR)"), deger("")],
    [etiket("PLACE OF RECEIPT (ALINDIGI YER)"), deger("")],
    [etiket("PORT OF LOADING (YUKLEME LIMANI)"), deger(m.pol)],
    [etiket("PORT OF DISCHARGE (BOSALTMA LIMANI)"), deger(m.pod)],
    [etiket("PLACE OF DELIVERY (TESIM YERI)"), deger("")],
    [etiket("TYPE OF BL (KONSIMENTO TIPI)"), deger(m.blTipi)],
    bos,
    ...navlunSatiri("SEA FREIGHT (NAVLUN)", m.navlun, m.navlunFaturaTarafi, SARI),
    bos,
    ...navlunSatiri("LOCAL CHARGES (YUKLEME LIMAN MASRAFLARI )", "PREPAID", "UNEX GIDA SAN. VE TIC.LTD.STI", SARI),
    bos,
    ...navlunSatiri("DESTINATION CHARGES (BOSALTMA LIMANI MASRAFLARI)", "COLLECT", "", YESIL),
    bos
  ];
  autotable_shim_default(doc, {
    startY: 40,
    margin: { left: sol, right: 595 - sol - gen },
    tableWidth: gen,
    theme: "grid",
    body,
    styles: { font: "CAL", fontSize: 7.3, textColor: SIYAH, lineColor: SIYAH, lineWidth: 0.5, cellPadding: { top: 2, bottom: 2, left: 4, right: 4 }, valign: "middle" },
    columnStyles: { 0: { cellWidth: 245 }, 1: { cellWidth: gen - 245 } }
  });
  const y = doc.lastAutoTable.finalY;
  const bas = (t) => ({ content: t, styles: { fillColor: SARI, fontStyle: "bold", halign: "center" } });
  autotable_shim_default(doc, {
    startY: y,
    margin: { left: sol, right: 595 - sol - gen },
    tableWidth: gen,
    theme: "grid",
    head: [[bas("CONTAINER NO (KONTEYNER NO)"), bas("TYPE OF\nCONT.\n(KONT. TIPI)"), bas("SEAL NO\n(MÜHÜR NO)"), bas("PIECE\n(ADET)"), bas("NET WEIGHT\n(NET AĞIRLIK)"), bas("GROSS WEIGHT\n(BRUT AGIRLIK)")]],
    body: [
      ...m.konteynerler.map((k) => [k.no, k.tip, k.muhur, String(k.kap || ""), String(k.net || ""), String(k.brut || "")]),
      [{ content: "", colSpan: 6, styles: { minCellHeight: 8, cellPadding: 0 } }],
      [
        { content: "TOTAL", colSpan: 3, styles: { fontStyle: "bold", halign: "center" } },
        { content: sayiTr(m.toplamKap, 2), styles: { fontStyle: "bold" } },
        { content: sayiTr(m.toplamNet, 2), styles: { fontStyle: "bold" } },
        { content: sayiTr(m.toplamBrut, 2), styles: { fontStyle: "bold" } }
      ]
    ],
    styles: { font: "CAL", fontSize: 7.3, textColor: SIYAH, lineColor: SIYAH, lineWidth: 0.5, halign: "center", cellPadding: 2, valign: "middle" },
    headStyles: { textColor: SIYAH, fontSize: 6.8, lineColor: SIYAH, lineWidth: 0.5 },
    columnStyles: { 0: { cellWidth: 200 }, 1: { cellWidth: 52 }, 2: { cellWidth: 95 }, 3: { cellWidth: 48 }, 4: { cellWidth: 60 }, 5: { cellWidth: gen - 455 } }
  });
}
var AKKON_UST = [
  "AKKON DENİZCİLİK NAKLİYAT VE TİCARET A.Ş.",
  "Kısıklı Mah. Alemdağ Cad. No:17/1 Üsküdar, İstanbul Tel: 0216 5203035 Faks: 0216 5203037",
  "info@akkonlines.com / www.akkonlines.com"
];
var AKKON_BEYAN = "Yukarıdaki beyanımızın doğruluğunu, beyanımızdaki farklılık nedeni ile resmi kurumlara ve 3. şahıslara karşı doğabilecek sorumluluğun tarafımıza ait olduğunu beyan ve taahhüt ederiz.";
function akkon(doc, m) {
  const sol = 58, gen = 480, sag = sol + gen;
  const ust = () => {
    doc.setFont("CAL", "bold");
    doc.setFontSize(12.5);
    doc.text(AKKON_UST[0], 297.5, 52, { align: "center" });
    doc.setFont("CAL", "normal");
    doc.setFontSize(9);
    doc.text(AKKON_UST[1], 297.5, 64, { align: "center" });
    doc.text(AKKON_UST[2], 297.5, 75, { align: "center" });
    doc.setFont("CAL", "bold");
    doc.setFontSize(14);
    doc.text("KONİŞMENTO TALİMAT FORMU / BILL OF LADING INSTRUCTION FORM", 297.5, 95, { align: "center" });
  };
  const alt = () => {
    doc.setFont("CAL", "normal");
    doc.setFontSize(8.5);
    doc.text(doc.splitTextToSize(AKKON_BEYAN, gen), sol, 770);
    doc.text(`Tarih        ${m.tarih}`, sol, 805);
    doc.text("Ad Soyad / Kaşe / İmza :", 360, 805);
  };
  const kutu = (y2, icerik, minH = 0) => {
    doc.setFontSize(9);
    let yy = y2 + 16;
    for (const s of icerik) {
      if (typeof s === "string") {
        doc.setFont("CAL", "bold");
        for (const l of doc.splitTextToSize(s, gen - 20)) {
          doc.text(l, sol + 8, yy);
          yy += 11.5;
        }
        yy += 4;
      } else {
        const [et, de] = s;
        doc.setFont("CAL", "bold");
        doc.text(et, sol + 8, yy);
        const sat = de ? doc.splitTextToSize(de, gen - 220) : [""];
        doc.text(`: ${sat[0]}`, sol + 200, yy);
        for (const l of sat.slice(1)) {
          yy += 11.5;
          doc.text(l, sol + 207, yy);
        }
        yy += 17;
      }
    }
    const h = Math.max(yy - y2, minH);
    doc.setLineWidth(0.6);
    doc.rect(sol, y2, gen, h);
    return y2 + h;
  };
  const blok = (y2, baslik, metin, minH) => {
    doc.setFontSize(9);
    doc.setFont("CAL", "bold");
    doc.text(baslik, sol + 8, y2 + 12);
    if (baslik.length < 32) doc.text(":", sol + 200, y2 + 12);
    let yy = y2 + 24;
    for (const l of metin.split("\n").flatMap((x) => doc.splitTextToSize(x, gen - 20))) {
      doc.text(l, sol + 8, yy);
      yy += 11.2;
    }
    const h = Math.max(yy - y2 + 4, minH);
    doc.setLineWidth(0.6);
    doc.rect(sol, y2, gen, h);
    return y2 + h;
  };
  ust();
  let y = 112;
  y = kutu(y, [m.shipper.join("\n"), ["TELEFON NO (PHONE NO)", UNEX_TELEFON]], 120) + 18;
  y = blok(y, "ALICI (CONSIGNEE)", m.consignee, 90);
  y = blok(y, "İHBAR (NOTIFY PARTY)", m.notify.join("\n\n"), 90) + 18;
  kutu(y, [["GEMİ / SEFER (vessel/voyage)", m.gemi], ["YÜKLEME LİMANI (port of loading)", m.pol], ["TAHLİYE LİMANI (port of discharge)", m.pod], ["KONTEYNER NO / Mühür No", "(Cntr No / Seal No)"]], 120);
  alt();
  doc.addPage();
  ust();
  y = kutu(112, [
    ["MAL TANIMI (TÜRKÇE)*", ""],
    m.malTr.join("\n"),
    ["Description of Goods (English)*", ""],
    m.malEn.join("\n"),
    ["HS CODES / GTIP NO", m.gtip],
    ["Beyanname No (Customs Doc No)", m.beyannameNo],
    ["KAP ADEDİ VE CİNSİ", `${m.ambalajEn}
TOTAL ${sayiTr(m.toplamKap)} PIECES`],
    ["BRÜT AĞIRLIK (kgs)", `${sayiTr(m.toplamBrut)} KGS`]
  ]);
  autotable_shim_default(doc, {
    startY: y + 4,
    margin: { left: sol + 8, right: 595 - sag + 8 },
    theme: "grid",
    head: [["KONTEYNER NUMARASI", "MÜHÜR NO", "KAP", "NET", "BRÜT"]],
    body: m.konteynerler.map((k) => [k.no, k.muhur, String(k.kap || ""), String(k.net || ""), String(k.brut || "")]),
    styles: { font: "CAL", fontStyle: "bold", fontSize: 10, textColor: SIYAH, lineColor: SIYAH, lineWidth: 0.6, halign: "center", cellPadding: 2.2 },
    headStyles: { fillColor: [255, 255, 255], textColor: SIYAH, fontSize: 9 },
    columnStyles: { 0: { cellWidth: 158 }, 1: { cellWidth: 140 }, 2: { cellWidth: 56 }, 3: { cellWidth: 50 }, 4: { cellWidth: 60 } }
  });
  y = doc.lastAutoTable.finalY + 14;
  y = kutu(y, [
    ["NAVLUN (freight)", `PREPAID ( ${m.navlun === "PREPAID" ? "X" : "  "} )          COLLECT ( ${m.navlun === "COLLECT" ? "X" : "  "} )`],
    ["ÖZEL İBARELER (remarks)", m.ozelIbare],
    ["KONŞİMENTO ADEDİ (number of b/l)", `ORIGINAL ( ${m.blOrijinal} )          COPY ( ${m.blKopya} )`]
  ]) + 8;
  if (m.gumrukMusaviri) blok(y, "Gümrük Müşaviri TEL/FAX (customs broker tel/fax)", m.gumrukMusaviri, 60);
  alt();
}
function talimatPdfBelgesi(m) {
  if (m.sablon === "msc_web") return null;
  const doc = yeniBelge();
  doc.setProperties({ title: `Konşimento Talimatı ${m.booking || m.dosyaNo}`, creator: "İhracat AI" });
  if (m.sablon === "akkon") akkon(doc, m);
  else standart(doc, m);
  return doc;
}

// lib/konsimento/talimat-ek.ts
function konsimentoTalimatiEki(g) {
  const m = talimatModeli(g);
  const doc = talimatPdfBelgesi(m);
  if (!doc) return null;
  const uri = doc.output("datauristring");
  const i = uri.indexOf("base64,");
  if (i < 0) throw new Error("PDF base64 olarak alınamadı.");
  return { ad: m.dosyaAdi, base64: uri.slice(i + 7), eksikler: m.eksikler };
}
export {
  konsimentoTalimatiEki
};
