import { useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { errMsg, money, newOperationKey, qty } from "@/lib/format";
import { returnableQuantities } from "@/lib/returns";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

type Item = { id: string; product_id: string; quantity: number; unit_price: number; product_name_snapshot: string | null; product_unit_snapshot: string | null; backorder_quantity?: number | null };

/** Orijinal faturaya bağlı, satır bazında (kısmi) iade sihirbazı. */
export function ReturnDialog({ doc, onClose }: { doc: { id: string; type: string; doc_number: string; document_items: Item[] }; onClose: () => void }) {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [opKey] = useState(newOperationKey);
  const [amounts, setAmounts] = useState<Record<string, string>>({});
  const [cancelAmounts, setCancelAmounts] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const returnType = doc.type === "purchase_invoice" ? "purchase_return" : "sales_return";
  const prior = useQuery({
    queryKey: ["returns-of", doc.id],
    queryFn: async () => {
      const { data, error } = await supabase.from("documents").select("document_items(product_id, quantity)").eq("source_document_id", doc.id).eq("type", returnType).neq("status", "cancelled");
      if (error) throw error;
      return (data ?? []).flatMap((d) => d.document_items);
    },
  });
  const left = returnableQuantities(doc.document_items, prior.data ?? []);
  const hasBackorders = doc.document_items.some((item) => Number(item.backorder_quantity ?? 0) > 0);
  const backorders = useQuery({ queryKey: ["sale-backorders", "return", doc.id], enabled: hasBackorders, queryFn: async () => {
    const pending = new Map<string, number>();
    for (let offset=0;;offset+=1000) {
      const {data,error} = await supabase.from("sale_backorders").select("product_id,remaining_quantity").eq("document_id",doc.id).order("product_id").range(offset,offset+999);
      if (error) throw error;
      for (const row of data) pending.set(row.product_id, Number(row.remaining_quantity));
      if (data.length<1000) return pending;
    }
  }});
  const pendingFor = (item: Item) => backorders.data?.get(item.product_id) ?? 0;
  const cancelFor = (item: Item, amount: number) => cancelAmounts[item.id] === undefined ? Math.min(pendingFor(item),amount) : Number(cancelAmounts[item.id]?.replace(",","."));

  async function submit() {
    const lines = Object.entries(amounts).map(([item_id, v]) => {
      const quantity=Number(v.replace(",", "."));
      const item=doc.document_items.find((it) => it.id===item_id);
      return {item_id,quantity,...(item && hasBackorders ? {backorder_cancel_quantity: cancelFor(item,quantity)} : {})};
    }).filter((l) => l.quantity > 0);
    if (!lines.length) { toast.error("En az bir satırda iade miktarı girin"); return; }
    const over = lines.find((l) => l.quantity > (left[l.item_id] ?? 0));
    if (over) { toast.error("İade miktarı kalan miktarı aşıyor"); return; }
    if (hasBackorders && lines.some(line => {const item=doc.document_items.find(it=>it.id===line.item_id)!; const cancelled=line.backorder_cancel_quantity ?? 0;return !Number.isFinite(cancelled)||cancelled<0||cancelled>Math.min(line.quantity,pendingFor(item))||line.quantity-cancelled>(left[line.item_id]??0)-pendingFor(item);})) { toast.error("Teslim edilen ve teslim bekleyen iade miktarlarını kontrol edin."); return; }
    setBusy(true);
    const { data, error } = await supabase.rpc("document_return_create", { _source_id: doc.id, _lines: lines, _operation_key: opKey });
    setBusy(false);
    if (error) { toast.error(errMsg(error)); return; }
    toast.success("İade belgesi oluşturuldu; stok ve cari güncellendi");
    qc.invalidateQueries();
    onClose();
    navigate({ to: "/faturalar/$id", params: { id: data as string } });
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{doc.doc_number} için iade</DialogTitle>
          <DialogDescription>Fiyat, iskonto ve KDV orijinal faturadan alınır. Her satırda en fazla kalan miktar iade edilebilir.</DialogDescription>
          {hasBackorders && <p className="text-xs text-muted-foreground">Teslim edilmemiş ürünü iptal ediyorsanız sipariş iptal miktarını, fiziksel olarak iade alınan ürünler için kalan iade miktarını girin.</p>}
          {backorders.error && <p role="alert" className="text-sm text-destructive">{errMsg(backorders.error)}</p>}
        </DialogHeader>
        <div className="max-h-[60vh] overflow-auto">
          <Table>
            <TableHeader><TableRow><TableHead>Ürün</TableHead><TableHead className="text-right">Satılan</TableHead><TableHead className="text-right">Kalan</TableHead><TableHead className="text-right">Birim</TableHead><TableHead className="w-28">İade</TableHead>{hasBackorders && <TableHead>Sipariş iptali</TableHead>}</TableRow></TableHeader>
            <TableBody>
              {doc.document_items.map((it) => (
                <TableRow key={it.id}>
                  <TableCell className="text-sm">{it.product_name_snapshot}</TableCell>
                  <TableCell className="num text-right">{qty(it.quantity)}</TableCell>
                  <TableCell className="num text-right">{qty(left[it.id] ?? 0)}</TableCell>
                  <TableCell className="num text-right">{money(it.unit_price)}</TableCell>
                  <TableCell>
                    <Input inputMode="decimal" aria-label={`${it.product_name_snapshot} iade miktarı`} disabled={!left[it.id]} value={amounts[it.id] ?? ""} onChange={(e) => setAmounts({ ...amounts, [it.id]: e.target.value })} />
                  </TableCell>
                  {hasBackorders && <TableCell>{pendingFor(it)>0 ? <><Input aria-label={`${it.product_name_snapshot} sipariş iptal miktarı`} inputMode="decimal" className="w-24" value={cancelAmounts[it.id] ?? String(cancelFor(it,Number((amounts[it.id]??"0").replace(",","."))||0))} onChange={e=>setCancelAmounts({...cancelAmounts,[it.id]:e.target.value})}/><span className="text-xs text-muted-foreground">Bekleyen {qty(pendingFor(it))}</span></> : "—"}</TableCell>}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={() => { setAmounts(Object.fromEntries(Object.entries(left).map(([k, v]) => [k, String(v)])));setCancelAmounts({}); }}>Tümünü iade et</Button>
          <Button disabled={busy || prior.isLoading || (hasBackorders && (!backorders.data || !!backorders.error))} onClick={submit}>İade belgesini oluştur</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
