import { amountInWords } from "@/lib/amount-words";
import { vatBreakdown } from "@/lib/print";

/** GİB UBL-TR 1.2 e-Fatura / e-Arşiv ortak veri modeli. Entegratör sürücüleri bu modeli veya toUblTr çıktısını gönderir. */
export type EInvoiceProfile = "EARSIVFATURA" | "TEMELFATURA" | "TICARIFATURA";
export const EINVOICE_PROFILE_LABEL: Record<EInvoiceProfile, string> = {
  EARSIVFATURA: "e-Arşiv Fatura (alıcı e-Fatura mükellefi değil)",
  TEMELFATURA: "e-Fatura · Temel",
  TICARIFATURA: "e-Fatura · Ticari (kabul/ret)",
};
export const EINVOICE_DOC_TYPES = ["sale_invoice", "pos_sale"];

export type EInvoiceParty = { name: string; taxNumber: string; taxOffice: string; street: string; district: string; city: string; phone: string; email: string };
export type EInvoiceLine = { no: number; name: string; code: string; quantity: number; unitCode: string; unitPrice: number; gross: number; discounts: { rate: number; base: number; amount: number }[]; net: number; vatRate: number; vat: number };
export type EInvoice = {
  uuid: string; number: string; profile: EInvoiceProfile; typeCode: "SATIS"; issueDate: string; issueTime: string;
  currency: string; exchangeRate: number; notes: string[]; supplier: EInvoiceParty; customer: EInvoiceParty; lines: EInvoiceLine[];
  taxes: { rate: number; base: number; vat: number }[]; totals: { gross: number; discount: number; net: number; vat: number; payable: number };
};

type Num = number | string | null;
type PartyInput = { name?: string | null; tax_number?: string | null; tax_office?: string | null; address?: string | null; city?: string | null; district?: string | null; phone?: string | null; email?: string | null };
export type EInvoiceSource = {
  doc: { id: string; type: string; status: string; doc_number: string; doc_date: string; currency: string; exchange_rate: Num; description: string | null; grand_total: Num };
  items: { product_name_snapshot: string | null; product_sku_snapshot: string | null; product_unit_snapshot: string | null; quantity: Num; unit_price: Num; discount_rate: Num; discount_rate2: Num; discount_rate3: Num; discount_rate4: Num; vat_rate: Num }[];
  company: PartyInput;
  partner: PartyInput | null;
};

const r2 = (n: number) => Math.round(n * 100) / 100;
const UNIT_CODES: Record<string, string> = { adet: "C62", ad: "C62", kg: "KGM", gr: "GRM", g: "GRM", lt: "LTR", l: "LTR", m: "MTR", mt: "MTR", metre: "MTR", m2: "MTK", m3: "MTQ", kutu: "BX", paket: "PA", koli: "CT", set: "SET", takım: "SET", çift: "PR", saat: "HUR", gün: "DAY", ton: "TNE" };

const UNIT_NAMES: Record<string, string> = { C62: "Adet", KGM: "kg", GRM: "gr", LTR: "lt", MTR: "m", MTK: "m²", MTQ: "m³", BX: "Kutu", PA: "Paket", CT: "Koli", SET: "Set", PR: "Çift", HUR: "Saat", DAY: "Gün", TNE: "Ton" };
/** Görsel önizlemede birim kodunun okunur adı. */
export const unitName = (code: string) => UNIT_NAMES[code] ?? code;

export function unitCode(unit: string | null | undefined) {
  return UNIT_CODES[(unit ?? "").trim().toLocaleLowerCase("tr-TR")] ?? "C62";
}

/** Eski kayıtlar için: serbest metin adresi "… İlçe/İl" ile bitiyorsa ilçe ve ili ayırır. */
export function splitAddress(address: string | null | undefined) {
  const text = (address ?? "").trim();
  const m = /^(.*?)[\s,]*(\p{L}+)\s*\/\s*(\p{L}+)$/su.exec(text);
  return m ? { street: (m[1] ?? "").trim(), district: m[2] ?? "", city: m[3] ?? "" } : { street: text, district: "", city: "" };
}

/** GİB belge numarası biçimi: 3 karakter seri + yıl + 9 hane sıra (ör. SF02026000000024). */
export function gibNumber(docNumber: string, year: string) {
  if (/^[A-Z0-9]{3}\d{13}$/.test(docNumber)) return docNumber;
  const serie = (docNumber.toUpperCase().match(/^[A-Z0-9]+/)?.[0] ?? "").slice(0, 3).padEnd(3, "0");
  const seq = (docNumber.match(/(\d+)\D*$/)?.[1] ?? "0").slice(-9).padStart(9, "0");
  return `${serie}${year}${seq}`;
}

function party(p: PartyInput | null): EInvoiceParty {
  const city = (p?.city ?? "").trim(), district = (p?.district ?? "").trim();
  const where = city || district ? { street: (p?.address ?? "").trim(), district, city } : splitAddress(p?.address);
  return { name: (p?.name ?? "").trim(), taxNumber: (p?.tax_number ?? "").replace(/\D/g, ""), taxOffice: (p?.tax_office ?? "").trim(), ...where, phone: (p?.phone ?? "").trim(), email: (p?.email ?? "").trim() };
}

/** Kayıtlı belgeden e-belge modelini kurar; gönderime engel eksikleri `issues` içinde döndürür. */
export function buildEInvoice(src: EInvoiceSource, profile: EInvoiceProfile): { invoice: EInvoice; issues: string[] } {
  const issues: string[] = [];
  const { doc } = src;
  if (!EINVOICE_DOC_TYPES.includes(doc.type)) issues.push("Bu belge türü için e-belge üretilmez.");
  if (["draft", "cancelled"].includes(doc.status)) issues.push("Taslak veya iptal edilmiş belge gönderilemez.");

  const supplier = party(src.company);
  if (![10, 11].includes(supplier.taxNumber.length)) issues.push("Şirket VKN/TCKN bilgisi eksik veya hatalı (Ayarlar).");
  if (!supplier.taxOffice) issues.push("Şirket vergi dairesi eksik (Ayarlar).");
  if (!supplier.city || !supplier.district) issues.push("Şirketin il ve ilçe bilgisi eksik (Ayarlar).");

  const customer = party(src.partner);
  if (profile === "EARSIVFATURA") {
    if (!customer.name) customer.name = "Nihai Tüketici";
    if (!customer.taxNumber) customer.taxNumber = "11111111111";
  } else {
    if (!src.partner) issues.push("e-Fatura için cari seçilmiş olmalı.");
    if (customer.taxNumber.length !== 10 && customer.taxNumber.length !== 11) issues.push("Alıcının VKN/TCKN bilgisi eksik veya hatalı (cari kartı).");
    if (!customer.taxOffice) issues.push("Alıcının vergi dairesi eksik (cari kartı).");
  }
  if (profile === "EARSIVFATURA" && ![10, 11].includes(customer.taxNumber.length)) issues.push("Alıcı VKN 10, TCKN 11 haneli olmalı (cari kartı).");
  if (src.partner && (!customer.city || !customer.district)) issues.push("Alıcının il ve ilçe bilgisi eksik (cari kartı).");

  const lines = src.items.map((it, i): EInvoiceLine => {
    const quantity = Number(it.quantity), unitPrice = Number(it.unit_price), vatRate = Number(it.vat_rate);
    const rates = [it.discount_rate, it.discount_rate2, it.discount_rate3, it.discount_rate4].map((r) => Number(r) || 0);
    const calc = vatBreakdown([{ quantity, unit_price: unitPrice, discount_rate: rates[0] ?? 0, discount_rate2: rates[1] ?? 0, discount_rate3: rates[2] ?? 0, discount_rate4: rates[3] ?? 0, vat_rate: vatRate }])[0];
    const gross = r2(quantity * unitPrice), net = calc?.base ?? gross;
    const discounts: EInvoiceLine["discounts"] = [];
    let base = gross;
    for (const rate of rates) if (rate > 0) { const amount = r2((base * rate) / 100); discounts.push({ rate, base, amount }); base = r2(base - amount); }
    const last = discounts[discounts.length - 1];
    if (last) last.amount = r2(last.amount + (base - net)); // kuruş farkı son iskontoda kapanır
    return { no: i + 1, name: it.product_name_snapshot ?? "", code: it.product_sku_snapshot ?? "", quantity, unitCode: unitCode(it.product_unit_snapshot), unitPrice, gross, discounts, net, vatRate, vat: calc?.vat ?? 0 };
  });
  if (!lines.length) issues.push("Belgede kalem yok.");
  if (lines.some((l) => l.vatRate === 0)) issues.push("KDV’siz kalemler için istisna kodu gerekir; henüz desteklenmiyor.");

  const taxes = vatBreakdown(lines.map((l) => ({ quantity: 1, unit_price: l.net, discount_rate: 0, vat_rate: l.vatRate }))).map((t) => ({ rate: t.rate, base: t.base, vat: r2(lines.filter((l) => l.vatRate === t.rate).reduce((s, l) => s + l.vat, 0)) }));
  const gross = r2(lines.reduce((s, l) => s + l.gross, 0)), net = r2(lines.reduce((s, l) => s + l.net, 0)), vat = r2(taxes.reduce((s, t) => s + t.vat, 0));
  const totals = { gross, discount: r2(gross - net), net, vat, payable: r2(net + vat) };
  if (Math.abs(totals.payable - Number(doc.grand_total)) > 0.005) issues.push("Kalem toplamı belge toplamıyla uyuşmuyor.");

  const exchangeRate = doc.currency === "TRY" ? 1 : Number(doc.exchange_rate) || 0;
  if (!exchangeRate) issues.push("Dövizli belgede kur bilgisi eksik.");
  const local = new Date(doc.doc_date).toLocaleString("sv-SE", { timeZone: "Europe/Istanbul" });
  const issueDate = local.slice(0, 10), issueTime = local.slice(11, 19);
  const notes = [amountInWords(totals.payable, doc.currency), ...(doc.description ? [doc.description] : [])];
  return { invoice: { uuid: doc.id, number: gibNumber(doc.doc_number, issueDate.slice(0, 4)), profile, typeCode: "SATIS", issueDate, issueTime, currency: doc.currency, exchangeRate, notes, supplier, customer, lines, taxes, totals }, issues };
}

const esc = (v: string | number) => String(v).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const tag = (name: string, value: string | number, attrs = "") => `<cbc:${name}${attrs}>${esc(value)}</cbc:${name}>`;
const opt = (name: string, value: string) => (value ? tag(name, value) : "");

function partyXml(wrapper: string, p: EInvoiceParty) {
  const isPerson = p.taxNumber.length === 11;
  const cut = p.name.lastIndexOf(" ");
  const person = isPerson ? `<cac:Person>${tag("FirstName", cut > 0 ? p.name.slice(0, cut) : p.name)}${tag("FamilyName", cut > 0 ? p.name.slice(cut + 1) : p.name)}</cac:Person>` : "";
  const contact = p.phone || p.email ? `<cac:Contact>${opt("Telephone", p.phone)}${opt("ElectronicMail", p.email)}</cac:Contact>` : "";
  return `<cac:${wrapper}><cac:Party><cac:PartyIdentification>${tag("ID", p.taxNumber, ` schemeID="${isPerson ? "TCKN" : "VKN"}"`)}</cac:PartyIdentification><cac:PartyName>${tag("Name", p.name)}</cac:PartyName><cac:PostalAddress>${opt("StreetName", p.street)}${tag("CitySubdivisionName", p.district)}${tag("CityName", p.city)}<cac:Country>${tag("Name", "Türkiye")}</cac:Country></cac:PostalAddress>${p.taxOffice ? `<cac:PartyTaxScheme><cac:TaxScheme>${tag("Name", p.taxOffice)}</cac:TaxScheme></cac:PartyTaxScheme>` : ""}${contact}${person}</cac:Party></cac:${wrapper}>`;
}

/** UBL-TR 1.2 fatura XML'i. İmza (mali mühür) entegratör tarafından eklenir. */
export function toUblTr(inv: EInvoice) {
  const cur = ` currencyID="${esc(inv.currency)}"`;
  const amt = (name: string, v: number) => tag(name, v.toFixed(2), cur);
  const subtotal = (t: { rate: number; base: number; vat: number }) => `<cac:TaxSubtotal>${amt("TaxableAmount", t.base)}${amt("TaxAmount", t.vat)}${tag("CalculationSequenceNumeric", 1)}${tag("Percent", t.rate)}<cac:TaxCategory><cac:TaxScheme>${tag("Name", "KDV")}${tag("TaxTypeCode", "0015")}</cac:TaxScheme></cac:TaxCategory></cac:TaxSubtotal>`;
  const lines = inv.lines.map((l) => `<cac:InvoiceLine>${tag("ID", l.no)}${tag("InvoicedQuantity", l.quantity, ` unitCode="${l.unitCode}"`)}${amt("LineExtensionAmount", l.net)}${l.discounts.map((d) => `<cac:AllowanceCharge>${tag("ChargeIndicator", "false")}${tag("MultiplierFactorNumeric", r2(d.rate) / 100)}${amt("Amount", d.amount)}${amt("BaseAmount", d.base)}</cac:AllowanceCharge>`).join("")}<cac:TaxTotal>${amt("TaxAmount", l.vat)}${subtotal({ rate: l.vatRate, base: l.net, vat: l.vat })}</cac:TaxTotal><cac:Item>${tag("Name", l.name)}${l.code ? `<cac:SellersItemIdentification>${tag("ID", l.code)}</cac:SellersItemIdentification>` : ""}</cac:Item><cac:Price>${tag("PriceAmount", l.unitPrice, cur)}</cac:Price></cac:InvoiceLine>`);
  return [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<Invoice xmlns="urn:oasis:names:specification:ubl:schema:xsd:Invoice-2" xmlns:cac="urn:oasis:names:specification:ubl:schema:xsd:CommonAggregateComponents-2" xmlns:cbc="urn:oasis:names:specification:ubl:schema:xsd:CommonBasicComponents-2">`,
    tag("UBLVersionID", "2.1"), tag("CustomizationID", "TR1.2"), tag("ProfileID", inv.profile), tag("ID", inv.number), tag("CopyIndicator", "false"), tag("UUID", inv.uuid),
    tag("IssueDate", inv.issueDate), tag("IssueTime", inv.issueTime), tag("InvoiceTypeCode", inv.typeCode), ...inv.notes.map((n) => tag("Note", n)),
    tag("DocumentCurrencyCode", inv.currency), tag("LineCountNumeric", inv.lines.length),
    partyXml("AccountingSupplierParty", inv.supplier), partyXml("AccountingCustomerParty", inv.customer),
    inv.currency === "TRY" ? "" : `<cac:PricingExchangeRate>${tag("SourceCurrencyCode", inv.currency)}${tag("TargetCurrencyCode", "TRY")}${tag("CalculationRate", inv.exchangeRate)}</cac:PricingExchangeRate>`,
    `<cac:TaxTotal>${amt("TaxAmount", inv.totals.vat)}${inv.taxes.map(subtotal).join("")}</cac:TaxTotal>`,
    `<cac:LegalMonetaryTotal>${amt("LineExtensionAmount", inv.totals.gross)}${amt("TaxExclusiveAmount", inv.totals.net)}${amt("TaxInclusiveAmount", inv.totals.payable)}${amt("AllowanceTotalAmount", inv.totals.discount)}${amt("PayableAmount", inv.totals.payable)}</cac:LegalMonetaryTotal>`,
    ...lines, `</Invoice>`,
  ].filter(Boolean).join("\n");
}
