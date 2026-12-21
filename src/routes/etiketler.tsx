import { matchesAll } from "@/lib/search";
import { useDeferredValue, useEffect, useMemo, useState } from "react";
import { ListPagination, usePagination } from "@/components/ListPagination";
import {createFileRoute} from "@tanstack/react-router";
import {useQuery} from "@tanstack/react-query";
import {Printer} from "lucide-react";
import {AppShell} from "@/components/AppShell";
import {Barcode} from "@/components/Barcode";
import {useCompanyId} from "@/lib/company";
import {companyRows} from "@/lib/operations";
import {financeHead} from "@/lib/finance";
import {productPricing} from "@/lib/product-pricing";
import {useLatestRates} from "@/lib/fx";
import {errMsg,money} from "@/lib/format";
import {Button} from "@/components/ui/button";
import {Checkbox} from "@/components/ui/checkbox";
import {Input} from "@/components/ui/input";
import {Tabs,TabsList,TabsTrigger} from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
export const Route=createFileRoute("/etiketler")({head:()=>financeHead("Barkod ve Raf Etiketleri","Ürün barkodları ve fiyatlı raf etiketlerini yazdırın."),component:()=> <AppShell title="Barkod & Raf Etiketi"><Page/></AppShell>});
const SIZES: [number, number][] = [[40, 20], [40, 30], [50, 30], [60, 40], [80, 40], [100, 50]];
const PRINTER_KEY = "noxstock.labelPrinter";
/** Çıktıda yalnızca etiketler kalır; uygulama kenar boşlukları boş sayfa üretmez. */
const ISOLATE = `@media print {
  *:not(:has(.label-sheet)):not(.label-sheet):not(.label-sheet *) { display: none !important; }
  html, body, *:has(.label-sheet) { display: block !important; position: static !important; margin: 0 !important; padding: 0 !important; border: 0 !important; min-height: 0 !important; height: auto !important; width: auto !important; }
}`;
const A4_CSS = `${ISOLATE}
@page { size: A4; margin: 8mm 7mm; @bottom-right { content: none; } }`;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
/** Rulo etiket yazıcısı: her etiket kendi ölçüsünde ayrı bir sayfa olur; A4 tabaka düzeni devre dışı kalır. */
function rollCss(w: number, h: number) {
  const name = clamp(h * 0.24, 5.5, 10), price = clamp(h * 0.42, 8, 20);
  return `${ISOLATE}
@page { size: ${w}mm ${h}mm; margin: 0; @bottom-right { content: none; } }
@page labels { size: ${w}mm ${h}mm; margin: 0; }
@media print {
  .label-sheet { display: block !important; margin: 0 !important; padding: 0 !important; }
  .label-sheet .label-item { display: flex !important; box-sizing: border-box; width: ${w}mm; height: ${h - 0.4}mm; margin: 0 !important; padding: 1mm 1.5mm !important; gap: 0.3mm; border: 0 !important; overflow: hidden; break-inside: avoid; }
  .label-sheet .label-item:not(:last-child) { break-after: page; }
  .label-sheet .label-name { flex-shrink: 0; font-size: ${name}pt; line-height: 1.1; max-height: 2.2em; overflow: hidden; }
  .label-sheet .label-price { flex-shrink: 0; margin: 0 !important; font-size: ${price}pt; line-height: 1.1; }
  .label-sheet .label-meta { flex-shrink: 0; font-size: ${Math.max(5, name - 1.5)}pt; line-height: 1.1; ${h < 30 ? "display: none;" : ""} }
  .label-sheet .label-item svg { flex: 1 1 0; min-height: 0; max-height: none; width: 100%; }
}`;
}
function Page() {
  const cid = useCompanyId();
  const rates = useLatestRates();
  const [selected, setSelected] = useState<string[]>([]);
  const [copies, setCopies] = useState(1);
  const [mode, setMode] = useState("shelf");
  const [search, setSearch] = useState("");
  const [printer, setPrinter] = useState({ roll: false, w: 50, h: 30 });
  useEffect(() => { try { const v = JSON.parse(localStorage.getItem(PRINTER_KEY) || "null"); if (v && Number(v.w) > 0 && Number(v.h) > 0) setPrinter({ roll: !!v.roll, w: Number(v.w), h: Number(v.h) }); } catch { /* varsayılan */ } }, []);
  function change(next: Partial<typeof printer>) { const v = { ...printer, ...next }; setPrinter(v); try { localStorage.setItem(PRINTER_KEY, JSON.stringify(v)); } catch { /* özel mod */ } }
  const w = clamp(printer.w || 50, 20, 110), h = clamp(printer.h || 30, 10, 150);
  const q = useQuery({ queryKey: ["label-products", cid], queryFn: () => companyRows("products", cid) });
  const ds = useDeferredValue(search);
  const filtered = useMemo(() => (q.data ?? []).filter((p) => p.is_active && matchesAll(`${p.name} ${p.sku} ${p.barcode ?? ""}`, ds)), [q.data, ds]);
  const pg = usePagination(filtered, ds, 25);
  const preset = SIZES.some(([a, b]) => a === printer.w && b === printer.h) ? `${printer.w}x${printer.h}` : "custom";
  return (
    <div className="space-y-5">
      <style>{printer.roll ? rollCss(w, h) : A4_CSS}</style>
      <div className="flex flex-wrap items-center gap-3 print:hidden">
        <Tabs value={mode} onValueChange={setMode}><TabsList><TabsTrigger value="shelf">Raf etiketi</TabsTrigger><TabsTrigger value="barcode">Barkod</TabsTrigger></TabsList></Tabs>
        <Select value={printer.roll ? "roll" : "a4"} onValueChange={(v) => change({ roll: v === "roll" })}>
          <SelectTrigger aria-label="Yazıcı türü" className="w-56"><SelectValue /></SelectTrigger>
          <SelectContent><SelectItem value="roll">Barkod yazıcısı (rulo etiket)</SelectItem><SelectItem value="a4">A4 yazıcı (tabaka etiket)</SelectItem></SelectContent>
        </Select>
        {printer.roll && <>
          <Select value={preset} onValueChange={(v) => { const s = SIZES.find(([a, b]) => `${a}x${b}` === v); if (s) change({ w: s[0], h: s[1] }); }}>
            <SelectTrigger aria-label="Etiket ölçüsü" className="w-36"><SelectValue /></SelectTrigger>
            <SelectContent>{SIZES.map(([a, b]) => <SelectItem key={`${a}x${b}`} value={`${a}x${b}`}>{a} × {b} mm</SelectItem>)}<SelectItem value="custom" disabled>Özel ölçü</SelectItem></SelectContent>
          </Select>
          <Input aria-label="Etiket genişliği (mm)" title="Genişlik (mm)" type="number" min="20" max="110" className="w-20" value={printer.w || ""} onChange={(e) => change({ w: Number(e.target.value) })} />
          <span className="text-sm text-muted-foreground">×</span>
          <Input aria-label="Etiket yüksekliği (mm)" title="Yükseklik (mm)" type="number" min="10" max="150" className="w-20" value={printer.h || ""} onChange={(e) => change({ h: Number(e.target.value) })} />
        </>}
        <Input aria-label="Kopya sayısı" title="Kopya sayısı" type="number" min="1" max="100" className="w-20" value={copies} onChange={(e) => setCopies(Math.min(100, Math.max(1, Number(e.target.value) || 1)))} />
        <Button disabled={!selected.length} onClick={() => window.print()}><Printer className="mr-2 size-4" />Yazdır</Button>
      </div>
      {printer.roll && <p className="text-sm text-muted-foreground print:hidden">Yazdırma penceresinde kâğıt boyutu olarak {w} × {h} mm, kenar boşluğu “Yok”, ölçek %100 seçili olmalı. Her etiket ayrı sayfa olarak gönderilir.</p>}
      {q.error && <p className="text-destructive">{errMsg(q.error)}</p>}
      <div className="grid gap-6 lg:grid-cols-[300px_1fr]">
        <div className="space-y-3 print:hidden">
          <Input placeholder="Ürün ara" value={search} onChange={(e) => setSearch(e.target.value)} />
          {pg.rows.map((p) => <label key={p.id} className="flex items-center gap-3 border-b py-2 text-sm"><Checkbox checked={selected.includes(p.id)} onCheckedChange={(v) => setSelected((s) => (v ? [...s, p.id] : s.filter((id) => id !== p.id)))} /><span className="min-w-0 break-words">{p.name}<span className="num block text-xs text-muted-foreground">{p.sku}</span></span></label>)}
          <ListPagination {...pg} />
        </div>
        <div className="label-sheet grid content-start gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {q.data?.filter((p) => selected.includes(p.id)).flatMap((p) => Array.from({ length: copies }, (_, i) => (
            <div key={`${p.id}-${i}`} className="label-item flex min-h-40 flex-col items-center justify-center rounded-md border bg-card p-3 text-center">
              <div className="label-name text-sm font-medium">{p.name}</div>
              {mode === "shelf" && <div className="label-price num my-2 text-xl font-semibold">{money(productPricing(p, rates.data).final)}</div>}
              <Barcode value={p.barcode || p.sku} />
              {mode === "shelf" && <div className="label-meta text-xs text-muted-foreground">{p.shelf_location || p.sku} · KDV dahil</div>}
            </div>
          )))}
        </div>
      </div>
    </div>
  );
}
