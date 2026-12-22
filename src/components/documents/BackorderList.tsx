import { useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronDown, ChevronUp, PackageCheck, Truck } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";
import { useCompanyId } from "@/lib/company";
import { usePermissions } from "@/lib/permissions";
import { errMsg, newOperationKey, qty } from "@/lib/format";
import { pagerProps, useServerPage } from "@/lib/server-page";
import { ListPagination } from "@/components/ListPagination";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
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

type Backorder = Database["public"]["Views"]["sale_backorders"]["Row"];

/** The same tenant-scoped delivery queue is visible from sales, POS and purchasing. */
export function BackorderList({
  documentId,
  initiallyOpen = false,
}: {
  documentId?: string;
  initiallyOpen?: boolean;
}) {
  const companyId = useCompanyId();
  const qc = useQueryClient();
  const { can } = usePermissions();
  const [open, setOpen] = useState(initiallyOpen || !!documentId);
  const [delivery, setDelivery] = useState<{
    row: Backorder;
    quantity: string;
    key: string;
    attempted: boolean;
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const posting = useRef(false);
  const pager = useServerPage(documentId ?? "all", 10);
  const query = useQuery({
    queryKey: ["sale-backorders", companyId, documentId, pager.page, pager.size],
    queryFn: async () => {
      let request = supabase
        .from("sale_backorders")
        .select("*", { count: "exact" })
        .eq("company_id", companyId)
        .order("created_at")
        .order("document_id")
        .order("product_id")
        .range(pager.from, pager.to);
      if (documentId) request = request.eq("document_id", documentId);
      else request = request.gt("remaining_quantity", 0);
      const { data, error, count } = await request;
      if (error) throw error;
      return { rows: data, total: count ?? 0 };
    },
  });
  async function markDelivered() {
    if (!delivery || posting.current) return;
    const amount = Number(delivery.quantity);
    if (
      !Number.isFinite(amount) ||
      amount <= 0 ||
      amount > Number(delivery.row.ready_quantity) ||
      Math.abs(amount * 10000 - Math.round(amount * 10000)) > 0.000001
    ) {
      toast.error("Teslime hazır miktarı aşmayacak geçerli bir miktar girin.");
      return;
    }
    posting.current = true;
    setBusy(true);
    setDelivery({ ...delivery, attempted: true });
    try {
      const { error, status } = await supabase.rpc("backorder_deliver", {
        _document_id: delivery.row.document_id,
        _product_id: delivery.row.product_id,
        _quantity: amount,
        _operation_key: delivery.key,
      });
      if (error) {
        if (status >= 400 && status < 500) setDelivery(null);
        throw error;
      }
      toast.success("Teslimat kaydedildi");
      setDelivery(null);
      await qc.invalidateQueries();
    } catch (error) {
      toast.error(errMsg(error));
      await qc.invalidateQueries({ queryKey: ["sale-backorders", companyId] });
    } finally {
      posting.current = false;
      setBusy(false);
    }
  }
  if (query.error)
    return (
      <p role="alert" className="print:hidden text-sm text-destructive">
        Teslim bekleyen ürünler yüklenemedi: {errMsg(query.error)}
      </p>
    );
  if (!query.data?.total) return null;
  const { rows, total } = query.data;
  return (
    <section className="rounded-xl border bg-card print:hidden">
      <Button
        variant="ghost"
        className="flex h-auto w-full justify-between gap-2 p-4 text-left"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
      >
        <span className="flex min-w-0 items-center gap-2">
          <Truck className="size-5 shrink-0 text-primary" />
          <span className="font-semibold">
            {documentId ? "Tedarik ve teslimat durumu" : "Teslim bekleyen müşteri ürünleri"}
          </span>
          <Badge variant="secondary">{total}</Badge>
        </span>
        {open ? <ChevronUp className="size-4" /> : <ChevronDown className="size-4" />}
      </Button>
      {open && (
        <div className="space-y-2 px-4 pb-4">
          <p className="text-xs text-muted-foreground">
            Alış veya stok girişi kaydedildiğinde en eski talepler sırayla teslimata hazır olur.
          </p>
          <div className="overflow-x-auto rounded-lg border">
            <Table>
              <TableHeader>
                <TableRow>
                  {!documentId && <TableHead>Müşteri / Belge</TableHead>}
                  <TableHead>Ürün</TableHead>
                  <TableHead className="text-right">Eksik satılan</TableHead>
                  <TableHead className="text-right">Teslim edilen</TableHead>
                  <TableHead className="text-right">Sipariş verilecek</TableHead>
                  <TableHead className="text-right">Siparişte</TableHead>
                  <TableHead className="text-right">Teslime hazır</TableHead>
                  <TableHead>Durum</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((row) => {
                  const ready = Number(row.ready_quantity);
                  const remaining = Number(row.remaining_quantity);
                  const allowed =
                    can("documents.create") ||
                    (row.document_type === "pos_sale" && can("pos.sell"));
                  return (
                    <TableRow key={`${row.document_id}-${row.product_id}`}>
                      {!documentId && (
                        <TableCell>
                          <div className="font-medium">{row.partner_name ?? "—"}</div>
                          {row.partner_phone && (
                            <div className="text-xs text-muted-foreground">{row.partner_phone}</div>
                          )}
                          <Link
                            className="text-xs text-primary underline"
                            to="/faturalar/$id"
                            params={{ id: row.document_id }}
                          >
                            {row.doc_number}
                          </Link>
                        </TableCell>
                      )}
                      <TableCell>
                        <div className="font-medium">{row.product_name}</div>
                        <div className="text-xs text-muted-foreground">
                          {row.sku} · {row.unit}
                        </div>
                      </TableCell>
                      <TableCell className="num text-right">
                        {qty(row.backorder_quantity)}
                      </TableCell>
                      <TableCell className="num text-right">
                        {qty(row.delivered_quantity)}
                      </TableCell>
                      <TableCell className="num text-right text-warning">
                        {qty(row.purchase_needed)}
                      </TableCell>
                      <TableCell className="num text-right">{qty(row.ordered_quantity)}</TableCell>
                      <TableCell className="num text-right text-success">{qty(ready)}</TableCell>
                      <TableCell>
                        <div className="flex flex-wrap items-center gap-2">
                          {remaining === 0 ? (
                            <Badge variant="secondary">
                              {Number(row.delivered_quantity) >= Number(row.backorder_quantity)
                                ? "Teslim edildi"
                                : "Talep kapandı"}
                            </Badge>
                          ) : <>
                            {ready > 0 && <Badge className="bg-success/10 text-success hover:bg-success/10">Teslime hazır</Badge>}
                            {Number(row.ordered_quantity) > 0 && <Badge variant="secondary">Tedarik bekliyor</Badge>}
                            {Number(row.purchase_needed) > 0 && <Badge className="bg-warning/10 text-warning hover:bg-warning/10">Sipariş verilecek</Badge>}
                          </>}
                          {ready > 0 && allowed && (
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() =>
                                setDelivery({
                                  row,
                                  quantity: String(ready),
                                  key: newOperationKey(),
                                  attempted: false,
                                })
                              }
                            >
                              <PackageCheck className="mr-1 size-4" />
                              Teslim et
                            </Button>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
          {(total > pager.size || pager.page > 1) && (
            <ListPagination {...pagerProps(pager, total)} />
          )}
        </div>
      )}
      {delivery && (
        <Dialog
          open
          onOpenChange={(value) => {
            if (!value && !busy) setDelivery(null);
          }}
        >
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Müşteriye teslimatı kaydet</DialogTitle>
              <DialogDescription>
                Bu işlem daha önce satışta düşülen stoku veya cari bakiyesini yeniden değiştirmez.
              </DialogDescription>
            </DialogHeader>
            <p className="text-sm font-medium">
              {delivery.row.partner_name} · {delivery.row.product_name}
            </p>
            <Label htmlFor="delivery-qty">
              Teslim miktarı (hazır {qty(delivery.row.ready_quantity)})
            </Label>
            <Input
              id="delivery-qty"
              type="number"
              min={0.0001}
              step="0.0001"
              max={delivery.row.ready_quantity}
              value={delivery.quantity}
              disabled={busy || delivery.attempted}
              onChange={(e) => setDelivery({ ...delivery, quantity: e.target.value })}
            />
            <DialogFooter>
              <Button variant="outline" disabled={busy} onClick={() => setDelivery(null)}>
                Vazgeç
              </Button>
              <Button disabled={busy} onClick={markDelivered}>
                {busy ? "Kaydediliyor…" : delivery.attempted ? "Tekrar dene" : "Teslimatı onayla"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </section>
  );
}
