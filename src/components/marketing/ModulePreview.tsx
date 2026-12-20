import { BadgeCheck, ChartNoAxesCombined, CreditCard, Package, Search, ShoppingCart, Users, Wallet, Warehouse } from "lucide-react";
import { BrandMark } from "@/components/BrandLogo";
import { cn } from "@/lib/utils";
import type { LicensedApp } from "@/lib/apps";

const previews = {
  stock: {
    title: "Ürün & stok",
    icon: Package,
    metrics: [["Aktif ürün", "248"], ["Toplam stok", "1.482"], ["Kritik stok", "3"]],
    columns: ["Ürün", "Stok", "Satış fiyatı"],
    rows: [
      { cells: ["Endüstriyel rulman", "124 adet", "₺450,00"], status: "Normal", tone: "success" },
      { cells: ["Montaj seti", "38 adet", "₺735,00"], status: "Normal", tone: "success" },
      { cells: ["Bağlantı elemanı", "4 adet", "₺95,00"], status: "Kritik", tone: "warning" },
      { cells: ["Filtre grubu", "62 adet", "₺320,00"], status: "Normal", tone: "success" },
    ],
    summary: "3 depoda stok takibi", summaryIcon: Warehouse,
  },
  sales: {
    title: "Satış & belgeler",
    icon: ShoppingCart,
    metrics: [["Bugünkü satış", "₺24.690"], ["Satış faturası", "12"], ["Açık teklif", "5"]],
    columns: ["Belge", "Müşteri", "Tutar"],
    rows: [
      { cells: ["SAT-0048", "Atlas Ticaret", "₺12.450"], status: "Ödendi", tone: "success" },
      { cells: ["SAT-0049", "Mavi Market", "₺8.520"], status: "Açık", tone: "neutral" },
      { cells: ["POS-0182", "Perakende", "₺3.720"], status: "Ödendi", tone: "success" },
      { cells: ["TKL-0024", "Yıldız Yapı", "₺16.800"], status: "Teklif", tone: "neutral" },
    ],
    summary: "POS, teklif, sipariş ve faturalar", summaryIcon: ShoppingCart,
  },
  finance: {
    title: "Cari & finans",
    icon: Wallet,
    metrics: [["Kasa & banka", "₺103.750"], ["Alacaklar", "₺82.420"], ["Borçlar", "₺28.600"]],
    columns: ["Cari hesap", "Bakiye", "Yön"],
    rows: [
      { cells: ["Atlas Ticaret", "₺24.600", "Alacak"], status: "Takipte", tone: "neutral" },
      { cells: ["Mavi Market", "₺8.520", "Alacak"], status: "Vadesinde", tone: "success" },
      { cells: ["Demir Tedarik", "₺16.400", "Borç"], status: "Vade yakın", tone: "warning" },
      { cells: ["Yıldız Yapı", "₺49.300", "Alacak"], status: "Takipte", tone: "neutral" },
    ],
    summary: "Cari, tahsilat ve vade takibi", summaryIcon: ChartNoAxesCombined,
  },
  people: {
    title: "Personel yönetimi",
    icon: Users,
    metrics: [["Aktif personel", "12"], ["Bu ay ödeme", "₺242.500"], ["Ödeme kaydı", "10"]],
    columns: ["Personel", "Birim", "Ödeme"],
    rows: [
      { cells: ["Deniz A.", "Satış", "₺26.500"], status: "Ödendi", tone: "success" },
      { cells: ["Ekin K.", "Depo", "₺23.000"], status: "Ödendi", tone: "success" },
      { cells: ["Mert Y.", "Finans", "₺3.000"], status: "Avans", tone: "neutral" },
      { cells: ["Selin T.", "Operasyon", "₺24.500"], status: "Bekliyor", tone: "warning" },
    ],
    summary: "Maaş, avans ve prim ödemeleri", summaryIcon: CreditCard,
  },
} as const;

const tones = {
  success: "bg-success/15 text-success",
  warning: "bg-warning/15 text-warning-foreground",
  neutral: "bg-muted text-muted-foreground",
};

/** Self-contained illustrative screens using only fictional example records. */
export function ModulePreview({ app, className }: { app: LicensedApp; className?: string }) {
  const preview = previews[app];
  const Icon = preview.icon;
  const SummaryIcon = preview.summaryIcon;
  return (
    <figure className={cn("overflow-hidden rounded-xl border bg-background text-foreground", className)}>
      <div className="flex items-center justify-between gap-3 border-b bg-card px-3 py-2.5 sm:px-4">
        <div className="flex min-w-0 items-center gap-2"><BrandMark className="size-5"/><span className="truncate text-xs font-semibold">ZNDX ERP</span></div>
        <span className="rounded-md bg-accent px-2 py-1 text-[10px] font-medium text-accent-foreground">Örnek şirket</span>
      </div>
      <div className="space-y-3 p-3 sm:space-y-4 sm:p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="flex items-center gap-2 text-sm font-semibold sm:text-lg"><Icon className="size-4 text-primary sm:size-5"/>{preview.title}</h4>
          <span className="flex items-center gap-1.5 rounded-md border bg-card px-2 py-1.5 text-[10px] text-muted-foreground"><Search className="size-3"/>Kayıt ara</span>
        </div>
        <div className="grid grid-cols-3 gap-2">
          {preview.metrics.map(([label, value]) => <div key={label} className="min-w-0 rounded-lg border bg-card p-2 sm:p-3"><div className="text-[10px] leading-tight text-muted-foreground sm:text-xs">{label}</div><div className="mt-2 text-xs font-semibold tracking-tight tabular-nums sm:text-lg">{value}</div></div>)}
        </div>
        <div className="overflow-x-auto rounded-lg border bg-card">
          <table className="w-full min-w-[385px] text-left text-[10px] sm:text-xs">
            <thead className="border-b bg-muted/60 text-muted-foreground"><tr>{[...preview.columns, "Durum"].map(column => <th scope="col" key={column} className="whitespace-nowrap px-2.5 py-2.5 font-medium sm:px-3">{column}</th>)}</tr></thead>
            <tbody className="divide-y">{preview.rows.map(row => <tr key={row.cells[0]}>{row.cells.map((cell, index) => <td key={index} className={cn("whitespace-nowrap px-2.5 py-3 sm:px-3", index === 0 ? "font-medium" : "tabular-nums text-muted-foreground")}>{cell}</td>)}<td className="whitespace-nowrap px-2.5 py-3 sm:px-3"><span className={cn("rounded-full px-2 py-1 font-medium", tones[row.tone])}>{row.status}</span></td></tr>)}</tbody>
          </table>
        </div>
        <div className="flex items-center justify-between gap-2 text-[10px] text-muted-foreground sm:text-xs"><span className="flex items-center gap-1.5"><SummaryIcon className="size-3.5 text-primary"/>{preview.summary}</span><span className="flex shrink-0 items-center gap-1"><BadgeCheck className="size-3.5 text-primary"/>4 örnek kayıt</span></div>
      </div>
      <figcaption className="border-t bg-card px-3 py-2 text-right text-[10px] text-muted-foreground">Örnek verilerle hazırlanmış uygulama görünümü</figcaption>
    </figure>
  );
}
