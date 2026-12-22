import { AlertTriangle } from "lucide-react";
import { qty } from "@/lib/format";
import type { Shortage } from "@/lib/backorders";
import { Button } from "@/components/ui/button";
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

export function BackorderApprovalDialog({
  shortages,
  customer,
  customerRequired = false,
  busy,
  onCancel,
  onConfirm,
}: {
  shortages: Shortage[];
  customer: string;
  customerRequired?: boolean;
  busy: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !busy) onCancel();
      }}
    >
      <DialogContent className="max-h-[90vh] max-w-3xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <AlertTriangle className="size-5 text-warning" />
            Stok yetersiz · Sipariş verilecek ürünler
          </DialogTitle>
          <DialogDescription>
            Satış onaylandığında eksik miktarlar tedarik ve müşteri teslimatı için kaydedilecek.
          </DialogDescription>
        </DialogHeader>
        <p className="text-sm">
          Müşteri <strong>{customer}</strong>
        </p>
        {customerRequired && (
          <p role="alert" className="rounded-md border border-warning/40 bg-warning/10 p-3 text-sm">
            Teslimatı takip edebilmek için kayıtlı bir müşteri seçin veya yeni müşteri oluşturun.
          </p>
        )}
        <div className="overflow-x-auto rounded-lg border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Ürün</TableHead>
                <TableHead className="text-right">Mevcut</TableHead>
                <TableHead className="text-right">Satış</TableHead>
                <TableHead className="text-right">Sipariş verilecek</TableHead>
                <TableHead className="text-right">Yeni stok</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {shortages.map((row) => (
                <TableRow key={row.productId}>
                  <TableCell>
                    <div className="font-medium">{row.name}</div>
                    <div className="text-xs text-muted-foreground">
                      {row.sku} · {row.unit}
                    </div>
                  </TableCell>
                  <TableCell className="num text-right">{qty(row.stock)}</TableCell>
                  <TableCell className="num text-right">{qty(row.requested)}</TableCell>
                  <TableCell className="num text-right font-semibold text-warning">
                    {qty(row.missing)}
                  </TableCell>
                  <TableCell className="num text-right text-destructive">
                    {qty(row.after)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
        <DialogFooter>
          <Button variant="outline" disabled={busy} onClick={onCancel}>
            Satışa dön
          </Button>
          <Button disabled={busy || customerRequired} onClick={onConfirm}>
            {busy ? "Kaydediliyor…" : "Eksik stokla satışı onayla"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
