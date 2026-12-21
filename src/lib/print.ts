import type { LineInput } from "@/lib/format";

const r2 = (n: number) => Math.round(n * 100) / 100;

/** Oran bazlı KDV matrahı/tutarı (calcTotals ile aynı yuvarlama). */
export function vatBreakdown(lines: LineInput[]) {
  const map = new Map<number, { base: number; vat: number }>();
  for (const l of lines) {
    const gross = r2(l.quantity * l.unit_price);
    const net = r2(gross * (1 - l.discount_rate / 100) * (1 - (l.discount_rate2 ?? 0) / 100) * (1 - (l.discount_rate3 ?? 0) / 100) * (1 - (l.discount_rate4 ?? 0) / 100));
    const cur = map.get(l.vat_rate) ?? { base: 0, vat: 0 };
    cur.base = r2(cur.base + net); cur.vat = r2(cur.vat + r2((net * l.vat_rate) / 100));
    map.set(l.vat_rate, cur);
  }
  return [...map.entries()].sort((a, b) => a[0] - b[0]).map(([rate, v]) => ({ rate, ...v }));
}

/** Sıfır olmayan iskontoları "İsk. n: %x" olarak döndürür. */
export function discountLabels(rates: (number | string | null | undefined)[]) {
  return rates.map((r, i) => ({ i: i + 1, r: Number(r) || 0 })).filter((x) => x.r > 0).map((x) => `İsk. ${x.i}: %${x.r}`);
}

/** Belge türüne uygun imza alanları. */
export function signatureLabels(type: string) {
  if (type === "offer") return ["Hazırlayan", "Müşteri Onayı"];
  if (type.endsWith("_order")) return ["Siparişi Veren", "Siparişi Alan"];
  if (type.endsWith("_return")) return ["İade Eden", "Teslim Alan"];
  return ["Teslim Eden", "Teslim Alan"];
}

export type ReceiptWidth = 58 | 80;
const RECEIPT_KEY = "noxstock.receiptWidth";
export const AUTO_RECEIPT_KEY = "noxstock.posAutoReceipt";
export const PENDING_RECEIPT_KEY = "noxstock.printReceipt";
export function receiptWidth(): ReceiptWidth { try { return localStorage.getItem(RECEIPT_KEY) === "58" ? 58 : 80; } catch { return 80; } }
export function saveReceiptWidth(w: ReceiptWidth) { try { localStorage.setItem(RECEIPT_KEY, String(w)); } catch { /* özel mod */ } }
/** Rulo kâğıtta yazdırılabilir genişlik ve yazı boyu. */
export function receiptLayout(w: ReceiptWidth) { return w === 58 ? { paper: 58, inner: 48, font: 9 } : { paper: 80, inner: 72, font: 10 }; }
/** Fiş sayfa boyu: içerik (px → mm) + üst kenar ve kesici payı. */
export function receiptPageHeightMm(contentPx: number) { return Math.ceil((contentPx * 25.4) / 96) + 14; }

/** Termal fişi rulo ölçüsünde yazdırır: sayfa genişliği kâğıda, boyu fişin içeriğine göre ayarlanır. */
export function printThermal() {
  const el = document.querySelector<HTMLElement>(".thermal-receipt");
  if (!el) return;
  const l = receiptLayout(receiptWidth());
  const body = document.body;
  body.style.setProperty("--receipt-w", `${l.inner}mm`);
  body.style.setProperty("--receipt-font", `${l.font}px`);
  body.classList.add("thermal-print");
  const style = document.createElement("style");
  style.textContent = `@page { size: ${l.paper}mm ${receiptPageHeightMm(el.getBoundingClientRect().height)}mm; margin: 3mm ${(l.paper - l.inner) / 2}mm 0; @bottom-right { content: none; } }`;
  document.head.appendChild(style);
  window.addEventListener("afterprint", () => { body.classList.remove("thermal-print"); style.remove(); }, { once: true });
  window.print();
}
