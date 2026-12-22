import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";

export type SaleQuantity = { product_id: string; quantity: number };
export type StockSnapshot = Pick<Tables<"products">, "id" | "name" | "sku" | "unit" | "quantity">;
export type Shortage = {
  productId: string;
  name: string;
  sku: string;
  unit: string;
  stock: number;
  requested: number;
  missing: number;
  after: number;
};
const r4 = (value: number) => Math.round(value * 10000) / 10000;

/** Compute the exact missing amount per line, using available stock only once. */
export function planBackorders<T extends SaleQuantity>(items: T[], products: StockSnapshot[]) {
  const byId = new Map(products.map((p) => [p.id, p]));
  const byProduct = new Map<string, Shortage>();
  const approvedItems = items.map((item): T & { backorder_approved_quantity?: number } => {
    const product = byId.get(item.product_id);
    if (!product) throw new Error("Ürün bulunamadı veya artık aktif değil.");
    if (
      !Number.isFinite(item.quantity) ||
      item.quantity <= 0 ||
      Math.abs(item.quantity - r4(item.quantity)) > 0.00000001
    )
      throw new Error(`${product.name}: geçerli bir miktar girin (en fazla dört ondalık).`);
    const stock = Number(product.quantity);
    const row = byProduct.get(product.id) ?? {
      productId: product.id,
      name: product.name,
      sku: product.sku,
      unit: product.unit,
      stock,
      requested: 0,
      missing: 0,
      after: stock,
    };
    const missing = r4(Math.max(0, item.quantity - Math.max(0, row.after)));
    row.requested = r4(row.requested + item.quantity);
    row.missing = r4(row.missing + missing);
    row.after = r4(row.after - item.quantity);
    byProduct.set(product.id, row);
    return missing > 0 ? { ...item, backorder_approved_quantity: missing } : item;
  });
  return {
    items: approvedItems,
    shortages: [...byProduct.values()].filter((row) => row.missing > 0),
  };
}

export async function prepareBackorderSale<T extends SaleQuantity>(companyId: string, items: T[]) {
  const ids = [...new Set(items.map((item) => item.product_id))];
  const products: StockSnapshot[] = [];
  for (let offset = 0; offset < ids.length; offset += 100) {
    const { data, error } = await supabase
      .from("products")
      .select("id,name,sku,unit,quantity")
      .eq("company_id", companyId)
      .eq("is_active", true)
      .in("id", ids.slice(offset, offset + 100));
    if (error) throw error;
    products.push(...data);
  }
  return planBackorders(items, products);
}

/** Physical inventory includes units already sold but not yet handed to a customer. */
export async function openBackorderQuantities(companyId: string, productId?: string) {
  const result = new Map<string, number>();
  for (let offset = 0; ; offset += 1000) {
    let request = supabase
      .from("sale_backorders")
      .select("product_id,remaining_quantity")
      .eq("company_id", companyId)
      .gt("remaining_quantity", 0)
      .order("document_id")
      .order("product_id")
      .range(offset, offset + 999);
    if (productId) request = request.eq("product_id", productId);
    const { data, error } = await request;
    if (error) throw error;
    for (const row of data)
      result.set(
        row.product_id,
        r4((result.get(row.product_id) ?? 0) + Number(row.remaining_quantity)),
      );
    if (data.length < 1000) return result;
  }
}
