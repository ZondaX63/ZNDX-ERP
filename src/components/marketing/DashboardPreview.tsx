import { ChartNoAxesCombined, LayoutDashboard, Package, ShoppingCart, Users, Wallet } from "lucide-react";
import { BrandLogo } from "@/components/BrandLogo";

const metrics = [
  { label: "Toplam satış", value: "₺248.560", icon: ShoppingCart },
  { label: "Kasa & banka", value: "₺103.750", icon: Wallet },
  { label: "Aktif ürün", value: "1.248", icon: Package },
];

/** Illustrative, theme-aware product preview. It contains only example data. */
export function DashboardPreview() {
  return (
    <figure className="marketing-preview relative z-10 overflow-hidden rounded-xl border border-primary/35 bg-card text-card-foreground">
      <div className="flex min-h-[310px] text-xs sm:min-h-[360px]">
        <div className="hidden w-28 shrink-0 border-r bg-sidebar p-3 sm:block">
          <BrandLogo className="origin-left scale-[.72]" />
          <div className="mt-4 space-y-2">
            {[{ name: "Özet", icon: LayoutDashboard }, { name: "Stok", icon: Package }, { name: "Satış", icon: ShoppingCart }, { name: "Finans", icon: Wallet }, { name: "Personel", icon: Users }].map(({ name, icon: Icon }, i) => (
              <div key={name} className={`flex items-center gap-2 rounded-md p-2 ${i === 0 ? "bg-accent font-medium text-accent-foreground" : "text-muted-foreground"}`}><Icon className="size-3.5 shrink-0"/>{name}</div>
            ))}
          </div>
        </div>
        <div className="min-w-0 flex-1 p-4 sm:p-5">
          <div className="mb-4 flex items-center justify-between"><div className="font-semibold">İşletme özeti</div><span className="rounded border bg-background px-2 py-1 text-[10px] text-muted-foreground">Bu ay</span></div>
          <div className="grid grid-cols-3 gap-2">{metrics.map(({ label, value, icon: Icon }) => <div key={label} className="rounded-lg border bg-background p-2.5"><Icon className="mb-2 size-3.5 text-primary"/><span className="block text-[10px] text-muted-foreground">{label}</span><strong className="mt-1 block text-sm tabular-nums sm:text-base">{value}</strong></div>)}</div>
          <div className="mt-3 rounded-lg border p-3">
            <div className="mb-4 flex items-center gap-2 font-semibold"><ChartNoAxesCombined className="size-3.5 text-primary"/>Satış trendi</div>
            <div className="flex h-28 items-end gap-2 sm:h-36" aria-hidden="true">{[33, 49, 42, 67, 56, 82].map((height, i) => <div key={i} className="flex h-full flex-1 flex-col justify-end"><div className="rounded-t-sm bg-primary/80" style={{ height: `${height}%` }}/><span className="mt-2 text-center text-[10px] text-muted-foreground">{["Ağu", "Eyl", "Eki", "Kas", "Ara", "Oca"][i]}</span></div>)}</div>
          </div>
          <div className="mt-3 rounded-lg border p-3"><div className="font-semibold">Son satışlar</div><div className="mt-2 flex items-center justify-between border-t pt-2 text-muted-foreground"><span>Örnek Ticaret A.Ş.</span><span className="font-medium text-foreground">₺12.450</span><span className="rounded-full bg-success/15 px-2 py-0.5 text-success">Tahsil edildi</span></div></div>
        </div>
      </div>
      <figcaption className="border-t px-4 py-2 text-right text-[11px] text-muted-foreground">Örnek şirket verileriyle ürün görünümü</figcaption>
    </figure>
  );
}
