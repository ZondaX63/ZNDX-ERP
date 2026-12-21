import { describe, expect, it } from "vitest";
import { discountLabels, receiptLayout, receiptPageHeightMm, signatureLabels, vatBreakdown } from "@/lib/print";

describe("print helpers", () => {
  it("KDV oran bazında matrah ve tutar ayrılır", () => {
    const r = vatBreakdown([
      { quantity: 2, unit_price: 100, discount_rate: 10, vat_rate: 20 },
      { quantity: 1, unit_price: 50, discount_rate: 0, vat_rate: 10 },
      { quantity: 1, unit_price: 100, discount_rate: 0, vat_rate: 20 },
    ]);
    expect(r).toEqual([{ rate: 10, base: 50, vat: 5 }, { rate: 20, base: 280, vat: 56 }]);
  });
  it("sıfır iskontolar basılmaz", () => {
    expect(discountLabels([10, 0, "0", 5])).toEqual(["İsk. 1: %10", "İsk. 4: %5"]);
  });
  it("belge türüne göre imza alanı", () => {
    expect(signatureLabels("offer")).toEqual(["Hazırlayan", "Müşteri Onayı"]);
    expect(signatureLabels("sales_return")[0]).toBe("İade Eden");
  });
  it("termal fiş 80 mm ruloda 72 mm, 58 mm ruloda 48 mm basılır; sayfa boyu içeriğe göre uzar", () => {
    expect(receiptLayout(80)).toMatchObject({ paper: 80, inner: 72 });
    expect(receiptLayout(58)).toMatchObject({ paper: 58, inner: 48 });
    expect(receiptPageHeightMm(378)).toBe(115);
    expect(receiptPageHeightMm(756)).toBeGreaterThan(receiptPageHeightMm(378));
  });
});
