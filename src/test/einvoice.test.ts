import { describe, expect, it } from "vitest";
import { buildEInvoice, gibNumber, splitAddress, toUblTr, type EInvoiceSource } from "@/lib/einvoice";

const item = { product_name_snapshot: "Fren Balatası <Ön>", product_sku_snapshot: "FB-1", product_unit_snapshot: "Adet", quantity: 3, unit_price: 100, discount_rate: 10, discount_rate2: 5, discount_rate3: 0, discount_rate4: 2, vat_rate: 20 };
const source: EInvoiceSource = {
  doc: { id: "0b0e7a52-1111-4222-8333-444455556666", type: "sale_invoice", status: "approved", doc_number: "SF-2026-00024", doc_date: "2026-12-21T21:30:00Z", currency: "TRY", exchange_rate: 1, description: null, grand_total: 301.64 },
  items: [item],
  company: { name: "Atlas Dağıtım A.Ş.", tax_number: "1234567801", tax_office: "Kadıköy", address: "Bağdat Cad. No:1 Kadıköy/İstanbul", phone: "", email: "" },
  partner: { name: "Demir Oto Ltd.", tax_number: "9876543210", tax_office: "Çankaya", address: "Atatürk Blv. 5, Çankaya / Ankara" },
};

describe("e-fatura", () => {
  it("dört ardışık iskontoyu, KDV'yi ve toplamları belge ile aynı hesaplar", () => {
    const { invoice, issues } = buildEInvoice(source, "TEMELFATURA");
    expect(issues).toEqual([]);
    expect(invoice.totals).toEqual({ gross: 300, discount: 48.63, net: 251.37, vat: 50.27, payable: 301.64 });
    const d = invoice.lines[0]?.discounts ?? [];
    expect(d.map((x) => x.rate)).toEqual([10, 5, 2]);
    expect(d.reduce((s, x) => s + x.amount, 0)).toBeCloseTo(48.63, 2);
  });

  it("belge tarihini Türkiye saatine, numarayı GİB biçimine çevirir", () => {
    const { invoice } = buildEInvoice(source, "TEMELFATURA");
    expect([invoice.issueDate, invoice.issueTime]).toEqual(["2026-12-22", "00:30:00"]);
    expect(invoice.number).toBe("SF02026000000024");
    expect(gibNumber("ABC2026000000001", "2026")).toBe("ABC2026000000001");
  });

  it("adresin sonundaki ilçe/ili ayırır", () => {
    expect(splitAddress("Atatürk Blv. 5, Çankaya / Ankara")).toEqual({ street: "Atatürk Blv. 5", district: "Çankaya", city: "Ankara" });
    expect(splitAddress("Sanayi Sitesi 3").city).toBe("");
    expect(splitAddress("Sanayi Sit. No: 5/3")).toEqual({ street: "Sanayi Sit. No: 5/3", district: "", city: "" });
  });

  it("il ve ilçe kart alanlarından alınır; eksikse gönderim engellenir", () => {
    const ok = buildEInvoice({ ...source, partner: { name: "Demir Oto Ltd.", tax_number: "9876543210", tax_office: "Çankaya", address: "Atatürk Blv. No: 5/3", district: "Çankaya", city: "Ankara" } }, "TEMELFATURA");
    expect(ok.issues).toEqual([]);
    expect(ok.invoice.customer).toMatchObject({ street: "Atatürk Blv. No: 5/3", district: "Çankaya", city: "Ankara" });
    const missing = buildEInvoice({ ...source, partner: { name: "Demir Oto Ltd.", tax_number: "9876543210", tax_office: "Çankaya", address: "Atatürk Blv. No: 5/3" } }, "TEMELFATURA");
    expect(missing.issues).toEqual(["Alıcının il ve ilçe bilgisi eksik (cari kartı)."]);
  });

  it("eksik vergi bilgisi ve iptal belgede uyarır; e-Arşivde nihai tüketici kabul edilir", () => {
    const bad = buildEInvoice({ ...source, doc: { ...source.doc, status: "cancelled" }, partner: { name: "Ali", tax_number: "12" } }, "TEMELFATURA");
    expect(bad.issues.length).toBeGreaterThanOrEqual(3);
    const pos = buildEInvoice({ ...source, partner: null }, "EARSIVFATURA");
    expect(pos.issues).toEqual([]);
    expect(pos.invoice.customer.taxNumber).toBe("11111111111");
  });

  it("geçerli ve kaçışlı UBL-TR XML üretir", () => {
    const xml = toUblTr(buildEInvoice(source, "TEMELFATURA").invoice);
    const dom = new DOMParser().parseFromString(xml, "application/xml");
    expect(dom.getElementsByTagName("parsererror").length).toBe(0);
    const text = (n: string) => dom.getElementsByTagName(n)[0]?.textContent;
    expect(text("cbc:ProfileID")).toBe("TEMELFATURA");
    expect(text("cbc:UUID")).toBe(source.doc.id);
    expect(text("cbc:PayableAmount")).toBe("301.64");
    expect(dom.getElementsByTagName("cac:AllowanceCharge").length).toBe(3);
    expect(xml).toContain("Fren Balatası &lt;Ön&gt;");
  });
});
