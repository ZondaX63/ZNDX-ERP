import { useMemo, useState } from "react";
import { AlertTriangle, CheckCircle2, Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { buildEInvoice, EINVOICE_PROFILE_LABEL, toUblTr, type EInvoiceProfile, type EInvoiceSource } from "@/lib/einvoice";
import { money } from "@/lib/format";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { EInvoicePreview } from "@/components/documents/EInvoicePreview";

/** Kayıtlı belgeden GİB UBL-TR e-Fatura / e-Arşiv dosyası üretir; gönderim entegratör bağlantısıyla yapılır. */
export function EInvoiceDialog({ source, onClose }: { source: EInvoiceSource; onClose: () => void }) {
  const [profile, setProfile] = useState<EInvoiceProfile>("EARSIVFATURA");
  const { invoice, issues } = useMemo(() => buildEInvoice(source, profile), [source, profile]);
  const xml = useMemo(() => toUblTr(invoice), [invoice]);

  function download() {
    const url = URL.createObjectURL(new Blob([xml], { type: "application/xml;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url; a.download = `${invoice.number}.xml`; a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <Dialog open onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="max-h-[92vh] max-w-4xl overflow-y-auto">
        <DialogHeader><DialogTitle>e-Fatura / e-Arşiv</DialogTitle></DialogHeader>
        <div className="min-w-0 space-y-3 text-sm">
          <div className="space-y-1">
            <Label>Belge senaryosu</Label>
            <Select value={profile} onValueChange={(v) => setProfile(v as EInvoiceProfile)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>{(Object.keys(EINVOICE_PROFILE_LABEL) as EInvoiceProfile[]).map((k) => <SelectItem key={k} value={k}>{EINVOICE_PROFILE_LABEL[k]}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <dl className="grid grid-cols-2 gap-x-4 gap-y-1 rounded-lg border p-3 text-xs sm:grid-cols-4">
            <div><dt className="text-muted-foreground">Belge no</dt><dd className="num">{invoice.number}</dd></div>
            <div><dt className="text-muted-foreground">Alıcı</dt><dd className="truncate">{invoice.customer.name}</dd></div>
            <div><dt className="text-muted-foreground">KDV</dt><dd className="num">{money(invoice.totals.vat, invoice.currency)}</dd></div>
            <div><dt className="text-muted-foreground">Ödenecek</dt><dd className="num font-semibold">{money(invoice.totals.payable, invoice.currency)}</dd></div>
            <div className="col-span-2 sm:col-span-4"><dt className="text-muted-foreground">ETTN</dt><dd className="num break-all">{invoice.uuid}</dd></div>
          </dl>
          {issues.length ? (
            <div className="rounded-lg border border-destructive/40 p-3">
              <div className="mb-1 flex items-center gap-1.5 font-medium text-destructive"><AlertTriangle className="h-4 w-4" />Gönderimden önce tamamlanmalı</div>
              <ul className="list-disc space-y-0.5 pl-5 text-xs">{issues.map((i) => <li key={i}>{i}</li>)}</ul>
            </div>
          ) : (
            <div className="flex items-center gap-1.5 rounded-lg border p-3 font-medium"><CheckCircle2 className="h-4 w-4 text-primary" />Belge GİB biçimine uygun hazırlandı.</div>
          )}
          <Tabs defaultValue="preview" className="min-w-0">
            <TabsList><TabsTrigger value="preview">Görsel önizleme</TabsTrigger><TabsTrigger value="xml">XML</TabsTrigger></TabsList>
            <TabsContent value="preview"><EInvoicePreview invoice={invoice} /></TabsContent>
            <TabsContent value="xml"><pre className="max-h-96 overflow-auto rounded-lg border bg-muted p-2 text-[10px] leading-4">{xml}</pre></TabsContent>
          </Tabs>
          <p className="text-xs text-muted-foreground">Dosya mali mühür içermez ve resmî belge yerine geçmez. GİB’e gönderim, entegratör bağlantısı kurulduğunda bu dosya üzerinden yapılır; resmî numara entegratör serisinden atanabilir.</p>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>Kapat</Button>
          <Button onClick={download}><Download className="mr-1 h-4 w-4" />XML indir</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
