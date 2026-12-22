import { describe, expect, it } from "vitest";
import { planBackorders } from "@/lib/backorders";
import { purchaseSuggestions } from "@/lib/insights";

const product = { id: "p", name: "Test ürün", sku: "SKU", unit: "Adet", quantity: 2 };

describe("eksik stok satış onayı", () => {
  it("yalnızca eksik miktarı onaya ekler", () => {
    const result = planBackorders([{ product_id: "p", quantity: 5 }], [product]);
    expect(result.shortages[0]).toMatchObject({ stock: 2, missing: 3, after: -3 });
    expect(result.items[0]).toMatchObject({ backorder_approved_quantity: 3 });
  });
  it("mevcut negatif bakiye önceki müşterinin eksikliğini yeni satışa eklemez", () => {
    const result = planBackorders(
      [{ product_id: "p", quantity: 2 }],
      [{ ...product, quantity: -3 }],
    );
    expect(result.shortages[0]).toMatchObject({ stock: -3, missing: 2, after: -5 });
  });
  it("stok yeterliyse ek onay istemez", () => {
    expect(planBackorders([{ product_id: "p", quantity: 2 }], [product]).shortages).toEqual([]);
  });
  it("aynı ürüne ayrılan miktarı ikinci kalemde tekrar kullanmaz", () => {
    const result = planBackorders(
      [
        { product_id: "p", quantity: 1 },
        { product_id: "p", quantity: 2 },
      ],
      [product],
    );
    expect(result.shortages[0]).toMatchObject({ requested: 3, missing: 1, after: -1 });
    expect(result.items[0]).not.toHaveProperty("backorder_approved_quantity");
    expect(result.items[1]).toHaveProperty("backorder_approved_quantity", 1);
  });
  it("negatif stok yakın dönemde satış olmasa bile satın alma önerisine girer", () => {
    const p = { id: "p", quantity: -5, critical_stock_level: 0, is_active: true };
    expect(purchaseSuggestions([p], new Map(), 30, 30, new Map([["p", 2]]))[0]?.suggested).toBe(3);
  });
});
