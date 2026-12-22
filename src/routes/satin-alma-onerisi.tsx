import { useMemo, useRef, useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  BarChart3,
  Download,
  Package,
  Printer,
  ShoppingCart,
  TrendingUp,
} from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { AppShell } from "@/components/AppShell";
import { EmptyState } from "@/components/PageHeader";
import { BackorderList } from "@/components/documents/BackorderList";
import { ListPagination, usePagination } from "@/components/ListPagination";
import { useCompanyId } from "@/lib/company";
import { errMsg, money, newOperationKey, qty, calcTotals } from "@/lib/format";
import { companyRows } from "@/lib/operations";
import { MAX_SANE_CRITICAL, bestSellingProducts, purchaseSuggestions } from "@/lib/insights";
import { useLatestRates, toTry } from "@/lib/fx";
import { discountedCost } from "@/lib/product-pricing";
import { usePermissions } from "@/lib/permissions";
import { useLicenseModules } from "@/lib/license";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

export const Route = createFileRoute("/satin-alma-onerisi")({
  head: () => ({
    meta: [
      { title: "Satın Alma Önerisi | ZNDX ERP" },
      {
        name: "description",
        content: "Satış hızı, mevcut stok ve bekleyen siparişlere göre satın alma planı.",
      },
      { property: "og:title", content: "Satın Alma Önerisi | ZNDX ERP" },
      {
        property: "og:description",
        content: "Satış hızı ve stok ihtiyacına göre tedarikçi bazlı satın alma planı.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: () => (
    <AppShell title="Kritik Stok & Satın Alma Önerisi">
      <Page />
    </AppShell>
  ),
});

const PERIODS = [7, 30, 60, 90, 180];
const NONE = "none";

function stockEndDate(days: number) {
  const date = new Date();
  date.setDate(date.getDate() + Math.ceil(days));
  return Number.isFinite(date.getTime())
    ? date.toLocaleDateString("tr-TR", { day: "numeric", month: "short", year: "numeric" })
    : "—";
}

async function loadPlanning(companyId: string, period: number) {
  const now = new Date();
  const since = new Date(now.getTime() - period * 86400000).toISOString();
  const suppliers: Tables<"product_suppliers">[] = [];
  const sold = new Map<string, number>();
  const incoming = new Map<string, number>();
  async function readSuppliers() {
    for (let offset = 0; ; offset += 1000) {
      const { data, error } = await supabase
        .from("product_suppliers")
        .select("*")
        .eq("company_id", companyId)
        .order("id")
        .range(offset, offset + 999);
      if (error) throw error;
      suppliers.push(...data);
      if (data.length < 1000) break;
    }
  }
  async function readSales() {
    for (let offset = 0; ; offset += 1000) {
      const { data, error } = await supabase
        .from("document_items")
        .select("product_id, quantity, documents!inner(type, status, doc_date)")
        .eq("company_id", companyId)
        .eq("documents.company_id", companyId)
        .in("documents.type", ["sale_invoice", "pos_sale", "sales_return"])
        .in("documents.status", ["approved", "paid", "partially_paid", "completed"])
        .gte("documents.doc_date", since)
        .lte("documents.doc_date", now.toISOString())
        .order("id")
        .range(offset, offset + 999);
      if (error) throw error;
      for (const row of data) {
        const sign = row.documents.type === "sales_return" ? -1 : 1;
        sold.set(row.product_id, (sold.get(row.product_id) ?? 0) + sign * Number(row.quantity));
      }
      if (data.length < 1000) break;
    }
  }
  async function readIncoming() {
    for (let offset = 0; ; offset += 1000) {
      const { data, error } = await supabase
        .from("document_items")
        .select("product_id, quantity, documents!inner(type, status)")
        .eq("company_id", companyId)
        .eq("documents.company_id", companyId)
        .eq("documents.type", "purchase_order")
        .in("documents.status", ["approved", "sent"])
        .order("id")
        .range(offset, offset + 999);
      if (error) throw error;
      for (const row of data)
        incoming.set(row.product_id, (incoming.get(row.product_id) ?? 0) + Number(row.quantity));
      if (data.length < 1000) break;
    }
  }
  const [products, partners] = await Promise.all([
    companyRows("products", companyId),
    companyRows("business_partners", companyId),
    readSuppliers(),
    readSales(),
    readIncoming(),
  ]);
  return { products, partners, suppliers, sold, incoming };
}

type PlanningData = Awaited<ReturnType<typeof loadPlanning>>;

function Page() {
  const cid = useCompanyId();
  const [period, setPeriod] = useState(90);
  const query = useQuery({
    queryKey: ["purchase-suggest", cid, period],
    queryFn: () => loadPlanning(cid, period),
  });
  return (
    <div className="space-y-4">
      <BackorderList initiallyOpen />
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <div>
          <h2 className="text-lg font-semibold">Satın alma planı</h2>
          <p className="text-sm text-muted-foreground">
            Satış performansı ve stok ihtiyacınızı izleyin.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-sm text-muted-foreground">Satış dönemi</span>
          <Select value={String(period)} onValueChange={(value) => setPeriod(Number(value))}>
            <SelectTrigger className="w-36" aria-label="Satış dönemi">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {PERIODS.map((days) => (
                <SelectItem key={days} value={String(days)}>
                  Son {days} gün
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>
      {query.error ? (
        <p role="alert" className="text-destructive">
          {errMsg(query.error)}
        </p>
      ) : query.data ? (
        <PlanningContent key={`${cid}-${period}`} data={query.data} period={period} />
      ) : (
        <p className="text-muted-foreground">Yükleniyor…</p>
      )}
    </div>
  );
}

function PlanningContent({ data, period }: { data: PlanningData; period: number }) {
  const companyId = useCompanyId();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const { data: rates } = useLatestRates();
  const { can } = usePermissions();
  const { hasModule } = useLicenseModules();
  const canOrder = can("documents.create") && hasModule("documents");
  const [cover, setCover] = useState(30);
  const [search, setSearch] = useState("");
  const [supplierFilter, setSupplierFilter] = useState("all");
  const [choices, setChoices] = useState<Record<string, string>>({});
  const [quantities, setQuantities] = useState<Record<string, string>>({});
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [exporting, setExporting] = useState(false);
  const [order, setOrder] = useState<{
    partner: string;
    key: string;
    date: string;
    items: {
      product_id: string;
      quantity: number;
      unit_price: number;
      discount_rate: number;
      vat_rate: number;
    }[];
    names: string[];
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const saving = useRef(false);
  const [attempted, setAttempted] = useState(false);
  const partners = useMemo(
    () =>
      new Map(
        data.partners
          .filter((p) => p.is_active && ["supplier", "both"].includes(p.type))
          .map((p) => [p.id, p]),
      ),
    [data.partners],
  );
  const products = useMemo(() => new Map(data.products.map((p) => [p.id, p])), [data.products]);
  const suggestions = useMemo(
    () => purchaseSuggestions(data.products, data.sold, period, cover, data.incoming),
    [data, period, cover],
  );
  const top = useMemo(() => bestSellingProducts(data.products, data.sold), [data]);
  const suggestedById = new Map(suggestions.map((s) => [s.productId, s.suggested]));
  const supplierOptions = useMemo(() => {
    const result = new Map<
      string,
      { id: string; name: string; price: number | null; originalPrice: number; currency: string }[]
    >();
    for (const supplier of data.suppliers) {
      const partner = partners.get(supplier.business_partner_id);
      if (!partner) continue;
      const originalPrice = Number(supplier.last_purchase_price);
      const options = result.get(supplier.product_id) ?? [];
      options.push({
        id: partner.id,
        name: partner.name,
        price: originalPrice > 0 ? toTry(originalPrice, supplier.currency, rates) : null,
        originalPrice,
        currency: supplier.currency,
      });
      result.set(supplier.product_id, options);
    }
    for (const options of result.values())
      options.sort(
        (a, b) =>
          (a.price ?? Infinity) - (b.price ?? Infinity) || a.name.localeCompare(b.name, "tr"),
      );
    return result;
  }, [data.suppliers, partners, rates]);
  const rows = suggestions
    .map((s) => {
      const product = products.get(s.productId)!;
      const options = supplierOptions.get(s.productId) ?? [];
      const supplier = options.find((option) => option.id === choices[s.productId]) ?? options[0];
      const amount = quantities[s.productId] ?? String(s.suggested);
      const quantity = Number(amount);
      const cardPrice = toTry(discountedCost(product), product.cost_currency, rates);
      const price = supplier?.price ?? (cardPrice && cardPrice > 0 ? cardPrice : null);
      return {
        ...s,
        product,
        options,
        supplier,
        amount,
        quantity,
        price,
        cost:
          price !== null && Number.isFinite(quantity) && quantity > 0
            ? Math.round(price * quantity * 100) / 100
            : null,
      };
    })
    .sort(
      (a, b) =>
        (a.supplier?.name ?? "").localeCompare(b.supplier?.name ?? "", "tr") || a.stock - b.stock,
    );
  const visible = rows.filter((row) => {
    const term = search.trim().toLocaleLowerCase("tr-TR");
    return (
      (supplierFilter === "all" || (row.supplier?.id ?? NONE) === supplierFilter) &&
      [row.product.name, row.product.sku, row.product.barcode, row.product.brand].some((value) =>
        (value ?? "").toLocaleLowerCase("tr-TR").includes(term),
      )
    );
  });
  const pagination = usePagination(visible, `${supplierFilter}-${search}-${cover}`);
  const selectedRows = rows.filter((row) => selected.has(row.productId));
  const supplierIds = new Set(selectedRows.map((row) => row.supplier?.id));
  const zero = data.products.filter((p) => p.is_active && Number(p.quantity) <= 0).length;
  const bad = data.products.filter(
    (p) => p.is_active && Number(p.critical_stock_level) > MAX_SANE_CRITICAL,
  );
  const totalCost = rows.reduce((sum, row) => sum + (row.cost ?? 0), 0);
  const missingCost = rows.filter((row) => row.cost === null).length;

  function toggle(ids: string[], checked: boolean) {
    setSelected((previous) => {
      const next = new Set(previous);
      for (const id of ids)
        if (checked) next.add(id);
        else next.delete(id);
      return next;
    });
  }
  function beginOrder() {
    const partner = selectedRows[0]?.supplier?.id;
    if (
      !partner ||
      supplierIds.size !== 1 ||
      selectedRows.some(
        (row) =>
          !row.supplier ||
          row.price === null ||
          !Number.isFinite(row.quantity) ||
          row.quantity < 0.0001 ||
          Math.abs(row.quantity * 10000 - Math.round(row.quantity * 10000)) > 0.000001,
      )
    ) {
      toast.error("Aynı tedarikçiye ait, miktarı ve fiyatı geçerli ürünleri seçin.");
      return;
    }
    setAttempted(false);
    setOrder({
      partner,
      key: newOperationKey(),
      date: new Date().toISOString(),
      names: selectedRows.map((row) => row.product.name),
      items: selectedRows.map((row) => ({
        product_id: row.productId,
        quantity: row.quantity,
        unit_price: row.price!,
        discount_rate: 0,
        vat_rate: row.product.vat_rate,
      })),
    });
  }
  async function saveOrder() {
    if (!order || saving.current) return;
    saving.current = true;
    setBusy(true);
    setAttempted(true);
    try {
      const { data: id, error } = await supabase.rpc("document_create", {
        _company_id: companyId,
        _type: "purchase_order",
        _business_partner_id: order.partner,
        _doc_date: order.date,
        _due_date: null as never,
        _description: "Satın alma önerisi üzerinden oluşturuldu.",
        _items: order.items,
        _operation_key: order.key,
        _approve: true,
      });
      if (error) throw error;
      toggle(
        order.items.map((item) => item.product_id),
        false,
      );
      setQuantities((previous) => {
        const next = { ...previous };
        for (const item of order.items) delete next[item.product_id];
        return next;
      });
      await qc.invalidateQueries();
      setOrder(null);
      toast.success("Alış siparişi oluşturuldu", {
        action: {
          label: "Belgeyi aç",
          onClick: () => {
            void navigate({ to: "/faturalar/$id", params: { id } });
          },
        },
      });
    } catch (error) {
      toast.error(errMsg(error));
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }
  async function closeOrder() {
    if (!order || saving.current) return;
    if (attempted) {
      saving.current = true;
      setBusy(true);
      toggle(
        order.items.map((item) => item.product_id),
        false,
      );
      try {
        await qc.invalidateQueries({ queryKey: ["purchase-suggest", companyId] });
      } finally {
        saving.current = false;
        setBusy(false);
      }
    }
    setOrder(null);
  }
  async function exportExcel() {
    setExporting(true);
    try {
      const { default: ExcelJS } = await import("exceljs");
      const book = new ExcelJS.Workbook();
      const sheet = book.addWorksheet("Satın alma önerisi");
      sheet.columns = [
        "Tedarikçi",
        "SKU",
        "Ürün",
        "Birim",
        "Stok",
        "Kritik",
        `${period} günlük net satış`,
        "Bekleyen sipariş",
        "Stok günü",
        "Öneri",
        "Sipariş miktarı",
        "Birim fiyat (TL)",
        "Tahmini maliyet (TL)",
      ].map((header) => ({ header, width: 22 }));
      for (const row of visible)
        sheet.addRow([
          row.supplier?.name ?? "Tedarikçi atanmamış",
          row.product.sku,
          row.product.name,
          row.product.unit,
          row.stock,
          row.critical,
          row.sold,
          row.incoming,
          row.dailyRate > 0 ? Math.max(0, row.stock) / row.dailyRate : null,
          row.suggested,
          row.quantity,
          row.price,
          row.cost,
        ]);
      sheet.views = [{ state: "frozen", ySplit: 1 }];
      const buffer = await book.xlsx.writeBuffer();
      const url = URL.createObjectURL(
        new Blob([new Uint8Array(buffer)], {
          type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        }),
      );
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = "ZNDX-satin-alma-onerisi.xlsx";
      anchor.click();
      URL.revokeObjectURL(url);
    } catch (error) {
      toast.error(errMsg(error));
    } finally {
      setExporting(false);
    }
  }
  return (
    <>
      <div className="space-y-4 print:hidden">
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <Kpi icon={ShoppingCart} label="Önerilen ürün" value={qty(rows.length)} />
          <Kpi icon={AlertTriangle} label="Sıfır / eksi stok" value={qty(zero)} />
          <Kpi icon={Package} label="Bekleyen siparişteki ürün" value={qty(data.incoming.size)} />
          <Kpi
            icon={BarChart3}
            label="Tahmini maliyet (KDV hariç)"
            value={money(totalCost)}
            note={missingCost ? `${missingCost} ürünün fiyatı veya miktarı eksik` : undefined}
          />
        </div>
        <section className="rounded-xl border bg-card p-4 sm:p-5">
          <div className="flex items-center gap-2">
            <TrendingUp className="size-5 text-primary" />
            <h2 className="font-semibold">En çok satan ürünler</h2>
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            Son {period} gün · İadeler düşülmüş net satış miktarı
          </p>
          {top.length === 0 ? (
            <p className="mt-4 text-sm text-muted-foreground">Bu dönemde net satış kaydı yok.</p>
          ) : (
            <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
              {top.map(({ product, sold }, index) => {
                const stock = Number(product.quantity);
                const critical = stock <= Number(product.critical_stock_level);
                return (
                  <div key={product.id} className="min-w-0 rounded-lg border bg-background/40 p-3">
                    <div className="mb-2 flex justify-between gap-2 text-xs text-muted-foreground">
                      <span>
                        #{index + 1} · {product.sku}
                      </span>
                      {!product.is_active && <span>Pasif</span>}
                    </div>
                    <div className="line-clamp-2 min-h-10 text-sm font-medium" title={product.name}>
                      {product.name}
                    </div>
                    <div className="num mt-2 text-xl font-semibold">
                      {qty(sold)}{" "}
                      <span className="text-xs font-normal text-muted-foreground">
                        {product.unit}
                      </span>
                    </div>
                    <div className="my-2 h-1.5 overflow-hidden rounded-full bg-muted">
                      <div
                        className="h-full rounded-full bg-primary"
                        style={{ width: `${(sold / top[0]!.sold) * 100}%` }}
                      />
                    </div>
                    <div className="flex justify-between gap-2 text-xs">
                      <span className="text-muted-foreground">Mevcut stok</span>
                      <span
                        className={`num font-medium ${stock <= 0 ? "text-destructive" : critical ? "text-warning" : ""}`}
                      >
                        {qty(stock)}
                      </span>
                    </div>
                    <div className="mt-1 flex justify-between gap-2 text-xs">
                      <span className="text-muted-foreground">Tahmini stok süresi</span>
                      <span className="num">{qty((Math.max(0, stock) * period) / sold)} gün</span>
                    </div>
                    <div className="mt-1 flex justify-between gap-2 text-xs">
                      <span className="text-muted-foreground">Tahmini tükenme</span>
                      <span>{stockEndDate((Math.max(0, stock) * period) / sold)}</span>
                    </div>
                    {(suggestedById.get(product.id) ?? 0) > 0 && (
                      <div className="mt-2 rounded-md bg-primary/10 px-2 py-1 text-xs font-medium text-primary">
                        Alış önerisi {qty(suggestedById.get(product.id))} {product.unit}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
        <section className="space-y-3">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="font-semibold">Satın alma önerileri</h2>
              <p className="text-xs text-muted-foreground">
                Bekleyen alış siparişleri miktardan düşülür.
              </p>
            </div>
            <div className="flex flex-wrap items-end gap-2">
              <label className="text-xs text-muted-foreground">
                Kapsama süresi (gün)
                <Input
                  type="number"
                  min={1}
                  max={180}
                  className="mt-1 w-32"
                  value={cover}
                  onChange={(e) =>
                    setCover(Math.min(180, Math.max(1, Number(e.target.value) || 30)))
                  }
                />
              </label>
              <Button
                variant="outline"
                disabled={!visible.length || exporting}
                onClick={exportExcel}
              >
                <Download className="mr-1 size-4" />
                Excel
              </Button>
              <Button variant="outline" disabled={!visible.length} onClick={() => window.print()}>
                <Printer className="mr-1 size-4" />
                PDF / Yazdır
              </Button>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Input
              aria-label="Ürün ara"
              placeholder="Ürün, SKU, barkod veya marka ara…"
              className="max-w-sm"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <Select value={supplierFilter} onValueChange={setSupplierFilter}>
              <SelectTrigger aria-label="Tedarikçi filtresi" className="w-56">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Tüm tedarikçiler</SelectItem>
                <SelectItem value={NONE}>Tedarikçi atanmamış</SelectItem>
                {[...partners.values()]
                  .sort((a, b) => a.name.localeCompare(b.name, "tr"))
                  .map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.name}
                    </SelectItem>
                  ))}
              </SelectContent>
            </Select>
            {canOrder && (
              <Button disabled={!selectedRows.length} onClick={beginOrder}>
                <ShoppingCart className="mr-1 size-4" />
                Alış siparişi oluştur ({selectedRows.length})
              </Button>
            )}
            {selectedRows.length > 0 && (
              <Button variant="ghost" onClick={() => setSelected(new Set())}>
                Seçimi temizle
              </Button>
            )}
          </div>
          {bad.length > 0 && (
            <p
              role="alert"
              className="rounded-lg border border-warning/40 bg-warning/10 p-3 text-sm"
            >
              {bad.length} ürünün kritik stok seviyesi hatalı görünüyor (ör.{" "}
              {bad
                .slice(0, 3)
                .map((p) => p.sku)
                .join(", ")}
              ); hatalı kritik seviyeler hesaplamaya katılmadı. Eksi stok ihtiyacı gösterilmeye devam eder.
            </p>
          )}
          {visible.length === 0 ? (
            <EmptyState
              title={
                rows.length ? "Filtreye uygun ürün yok" : "Şu an satın alma gerektiren ürün yok"
              }
              description={
                rows.length
                  ? "Arama veya tedarikçi filtresini değiştirin."
                  : "Kritik stok ve satış hızı nedeniyle alış gerektiren ürünler burada listelenir."
              }
            />
          ) : (
            <>
              <div className="overflow-x-auto rounded-xl border bg-card">
                <Table>
                  <TableHeader>
                    <TableRow>
                      {canOrder && (
                        <TableHead>
                          <Checkbox
                            aria-label="Bu sayfadaki ürünleri seç"
                            checked={
                              pagination.rows.every((r) => selected.has(r.productId))
                                ? true
                                : pagination.rows.some((r) => selected.has(r.productId))
                                  ? "indeterminate"
                                  : false
                            }
                            onCheckedChange={(value) =>
                              toggle(
                                pagination.rows.map((r) => r.productId),
                                value === true,
                              )
                            }
                          />
                        </TableHead>
                      )}
                      <TableHead>Ürün</TableHead>
                      <TableHead>Tedarikçi</TableHead>
                      <TableHead className="text-right">Stok / Kritik</TableHead>
                      <TableHead className="text-right">Net satış</TableHead>
                      <TableHead className="text-right">Tükenme tahmini</TableHead>
                      <TableHead className="text-right">Bekleyen</TableHead>
                      <TableHead className="text-right">Öneri</TableHead>
                      <TableHead>Alış miktarı</TableHead>
                      <TableHead className="text-right">Tahmini maliyet</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {pagination.rows.map((row) => (
                      <TableRow
                        key={row.productId}
                        data-state={selected.has(row.productId) ? "selected" : undefined}
                      >
                        {canOrder && (
                          <TableCell>
                            <Checkbox
                              aria-label={`${row.product.name} seç`}
                              checked={selected.has(row.productId)}
                              onCheckedChange={(value) => toggle([row.productId], value === true)}
                            />
                          </TableCell>
                        )}
                        <TableCell>
                          <div className="min-w-36 font-medium">{row.product.name}</div>
                          <div className="num text-xs text-muted-foreground">
                            {row.product.sku} · {row.product.unit}
                          </div>
                        </TableCell>
                        <TableCell>
                          {row.options.length ? (
                            <Select
                              value={row.supplier?.id ?? ""}
                              onValueChange={(value) =>
                                setChoices((previous) => ({ ...previous, [row.productId]: value }))
                              }
                            >
                              <SelectTrigger
                                aria-label={`${row.product.name} tedarikçisi`}
                                className="w-48"
                              >
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                {row.options.map((option) => (
                                  <SelectItem key={option.id} value={option.id}>
                                    {option.name} ·{" "}
                                    {option.originalPrice > 0
                                      ? money(option.originalPrice, option.currency)
                                      : "Fiyat yok"}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          ) : (
                            <span className="text-xs text-muted-foreground">
                              Tedarikçi atanmamış
                            </span>
                          )}
                        </TableCell>
                        <TableCell
                          className={`num text-right ${row.stock <= 0 ? "text-destructive" : ""}`}
                        >
                          {qty(row.stock)}{" "}
                          <span className="text-muted-foreground">/ {qty(row.critical)}</span>
                          {row.stock < 0 && <div className="text-xs font-medium text-warning">Sipariş verilecek</div>}
                        </TableCell>
                        <TableCell className="num text-right">{qty(row.sold)}</TableCell>
                        <TableCell className="num text-right">
                          {row.dailyRate > 0 ? (
                            <>
                              <div>{qty(Math.max(0, row.stock) / row.dailyRate)} gün</div>
                              <div className="text-xs text-muted-foreground">
                                {stockEndDate(Math.max(0, row.stock) / row.dailyRate)}
                              </div>
                            </>
                          ) : (
                            "—"
                          )}
                        </TableCell>
                        <TableCell className="num text-right">{qty(row.incoming)}</TableCell>
                        <TableCell className="num text-right font-semibold text-primary">
                          {qty(row.suggested)}
                        </TableCell>
                        <TableCell>
                          <Input
                            type="number"
                            min={0.0001}
                            step="0.0001"
                            aria-label={`${row.product.name} alış miktarı`}
                            value={row.amount}
                            className="w-24 text-right"
                            onChange={(e) =>
                              setQuantities((previous) => ({
                                ...previous,
                                [row.productId]: e.target.value,
                              }))
                            }
                          />
                        </TableCell>
                        <TableCell className="num text-right">
                          <div className="font-medium">
                            {row.cost === null ? "—" : money(row.cost)}
                          </div>
                          <div className="text-xs text-muted-foreground">
                            {row.price === null
                              ? "Fiyat eksik"
                              : `${money(row.price)} / ${row.product.unit}${row.supplier?.price == null ? " (kart)" : ""}`}
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
              <ListPagination {...pagination} />
            </>
          )}
          <p className="text-xs text-muted-foreground">
            Hedef stok, kritik seviyenin iki katı veya {cover} günlük net satış hızının yüksek
            olanıdır. Mevcut stok ve bekleyen sipariş miktarı düşülür. Maliyetler güncel TL
            karşılığıyla KDV hariç tahmin edilir.
          </p>
        </section>
      </div>
      <div className="hidden print:block print-doc">
        <h1 className="mb-2 text-lg font-bold">ZNDX ERP · Satın Alma Önerisi</h1>
        <p className="mb-3">
          Son {period} günlük satış · {cover} günlük kapsama
        </p>
        <table className="print-table w-full">
          <thead>
            <tr>
              {[
                "Tedarikçi",
                "SKU / Ürün",
                "Stok",
                "Net satış",
                "Bekleyen",
                "Öneri",
                "Alış miktarı",
                "Tahmini maliyet",
              ].map((header) => (
                <th key={header}>{header}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {visible.map((row) => (
              <tr key={row.productId}>
                <td>{row.supplier?.name ?? "—"}</td>
                <td>
                  {row.product.sku} / {row.product.name}
                </td>
                <td>{qty(row.stock)}</td>
                <td>{qty(row.sold)}</td>
                <td>{qty(row.incoming)}</td>
                <td>{qty(row.suggested)}</td>
                <td>
                  {qty(row.quantity)} {row.product.unit}
                </td>
                <td>{row.cost === null ? "—" : money(row.cost)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {order && (
        <Dialog
          open
          onOpenChange={(open) => {
            if (!open && !busy) void closeOrder();
          }}
        >
          <DialogContent className="max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>Alış siparişini onayla</DialogTitle>
            </DialogHeader>
            <div className="space-y-3 text-sm">
              <p>
                Tedarikçi <strong>{partners.get(order.partner)?.name}</strong>
              </p>
              <ul className="divide-y rounded-lg border px-3">
                {order.items.map((item, i) => (
                  <li key={item.product_id} className="flex justify-between gap-3 py-2">
                    <span>
                      {order.names[i]} · {qty(item.quantity)}
                    </span>
                    <span className="num">{money(item.unit_price * item.quantity)}</span>
                  </li>
                ))}
              </ul>
              <div className="flex justify-between font-semibold">
                <span>KDV dahil toplam</span>
                <span>{money(calcTotals(order.items).grand)}</span>
              </div>
              <p className="text-muted-foreground">
                Sipariş oluşturulur ve bekleyen alış miktarına eklenir.
              </p>
              {attempted && !busy && (
                <p className="text-warning">
                  Gönderim sonucu doğrulanamadıysa aynı siparişi tekrar deneyin.
                </p>
              )}
            </div>
            <DialogFooter>
              <Button variant="outline" disabled={busy} onClick={closeOrder}>
                {attempted ? "Kapat" : "Vazgeç"}
              </Button>
              <Button disabled={busy} onClick={saveOrder}>
                {busy ? "Kaydediliyor…" : attempted ? "Tekrar dene" : "Siparişi oluştur"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </>
  );
}

function Kpi({
  label,
  value,
  icon: Icon,
  note,
}: {
  label: string;
  value: string;
  icon: typeof Package;
  note?: string | undefined;
}) {
  return (
    <div className="rounded-xl border bg-card p-4">
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <Icon className="size-4 text-primary" />
        {label}
      </div>
      <div className="num mt-2 text-2xl font-semibold">{value}</div>
      {note && <p className="mt-1 text-xs text-warning">{note}</p>}
    </div>
  );
}
