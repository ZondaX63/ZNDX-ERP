import { useQuery } from "@tanstack/react-query";
import { ShoppingCart, ChartNoAxesCombined, Package, Users, ArrowUpRight } from "lucide-react";
import { Link } from "@tanstack/react-router";
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid } from "recharts";
import { supabase } from "@/integrations/supabase/client";
import { WorkspaceAlertOverview } from "@/components/WorkspaceTools";
import { useCompanyId } from "@/lib/company";
import { dateTime, errMsg, money, qty } from "@/lib/format";

export function DashboardOverview() {
  const cid = useCompanyId();
  const q = useQuery({ queryKey: ["dashboard-overview", cid], queryFn: async () => {
    const activeCount = async (table: "products" | "business_partners") => { const { count, error } = await supabase.from(table).select("id", { count: "exact", head: true }).eq("company_id", cid).eq("is_active", true); if (error) throw error; return count ?? 0; };
    const now = new Date(); const tr = (d: Date) => new Date(d.getTime() + 3 * 3600000).toISOString(); const trNow = tr(now); const startKey = (() => { const y = Number(trNow.slice(0, 4)), m = Number(trNow.slice(5, 7)) - 6; const d = new Date(Date.UTC(y, m, 1)); return d.toISOString().slice(0, 10); })();
    const sinceUtc = new Date(new Date(startKey + "T00:00:00Z").getTime() - 3 * 3600000).toISOString();
    const loadDocs = async () => { const out: { id: string; type: string; status: string; doc_date: string; doc_number: string; grand_total: number; created_at: string }[] = []; for (let off = 0; ; off += 1000) { const { data, error } = await supabase.from("documents").select("id,type,status,doc_date,doc_number,grand_total,created_at").eq("company_id", cid).gte("doc_date", sinceUtc).order("doc_date").order("id").range(off, off + 999); if (error) throw error; out.push(...(data as typeof out)); if (data.length < 1000) break; } return out.map(d => ({ ...d, trKey: tr(new Date(d.doc_date)) })); };
    const [documents, activeProducts, activePartners] = await Promise.all([loadDocs(), activeCount("products"), activeCount("business_partners")]);
    const valid = documents.filter(d => !["cancelled", "draft", "rejected"].includes(d.status));
    const sales = valid.filter(d => ["sale_invoice", "pos_sale", "sales_return"].includes(d.type));
    const today = trNow.slice(0, 10); const month = today.slice(0, 7); const cy = Number(today.slice(0, 4)), cm = Number(today.slice(5, 7)) - 1;
    const amount = (d: typeof documents[number]) => Number(d.grand_total) * (d.type === "sales_return" ? -1 : 1);
    const chart = Array.from({ length: 6 }, (_, i) => { const date = new Date(cy, cm - 5 + i, 1); const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`; return { month: date.toLocaleDateString("tr-TR", { month: "short" }), total: sales.filter(d => d.trKey.startsWith(key)).reduce((s, d) => s + amount(d), 0) }; });
    return { activeProducts, activePartners, today: sales.filter(d => d.trKey.startsWith(today)).reduce((s,d) => s + amount(d), 0), month: sales.filter(d => d.trKey.startsWith(month)).reduce((s,d) => s + amount(d), 0), chart, recent: valid.filter(d => d.type === "pos_sale").sort((a,b) => b.created_at.localeCompare(a.created_at)).slice(0, 6) };
  } });
  if (q.error) return <p role="alert" className="text-destructive">{errMsg(q.error)}</p>;
  const metrics = [
    { label: "Bugünkü satış", value: money(q.data?.today), icon: ShoppingCart },
    { label: "Bu ay satış", value: money(q.data?.month), icon: ChartNoAxesCombined },
    { label: "Aktif ürün", value: String(q.data?.activeProducts ?? 0), icon: Package },
    { label: "Aktif cari", value: String(q.data?.activePartners ?? 0), icon: Users },
  ];
  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {metrics.map(({ label, value, icon: Icon }) => (
          <div key={label} className="rounded-xl border bg-card p-5">
            <div className="flex items-center gap-2 text-sm text-muted-foreground"><Icon className="size-4 text-primary"/>{label}</div>
            <div className="mt-3 text-2xl font-semibold tracking-tight tabular-nums">{q.isLoading ? "…" : value}</div>
          </div>
        ))}
      </div>
      <section className="grid gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div className="min-w-0 rounded-xl border bg-card p-5">
          <div className="mb-5 flex items-center justify-between gap-3"><h2 className="font-semibold">Satış trendi</h2><span className="rounded-md border bg-background px-3 py-1.5 text-xs text-muted-foreground">Son 6 ay</span></div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%"><BarChart data={q.data?.chart ?? []} margin={{ left: 4, right: 4 }}><CartesianGrid stroke="var(--border)" vertical={false}/><XAxis dataKey="month" stroke="var(--muted-foreground)" fontSize={12} tickLine={false}/><YAxis width={64} stroke="var(--muted-foreground)" fontSize={11} tickFormatter={v => qty(v)} tickLine={false}/><Tooltip formatter={v => money(Number(v))} contentStyle={{ background: "var(--popover)", borderColor: "var(--border)", color: "var(--foreground)", borderRadius: 8 }}/><Bar dataKey="total" name="Satış" fill="var(--chart-1)" radius={[5,5,0,0]} /></BarChart></ResponsiveContainer>
          </div>
        </div>
        <WorkspaceAlertOverview />
      </section>
      <section className="min-w-0 rounded-xl border bg-card p-5">
          <div className="mb-3 flex items-center justify-between gap-2"><h2 className="font-semibold">Son POS satışları</h2><Link to="/faturalar" className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline">Tümü<ArrowUpRight className="size-3.5"/></Link></div>
          {q.data?.recent.map(d => <Link key={d.id} to="/faturalar/$id" params={{ id: d.id }} className="flex items-center justify-between gap-3 border-b py-3 text-sm last:border-b-0 hover:text-primary"><div className="min-w-0 truncate">{d.doc_number}<div className="text-xs text-muted-foreground">{dateTime(d.doc_date)}</div></div><span className="shrink-0 tabular-nums font-medium">{money(d.grand_total)}</span></Link>)}
          {q.isLoading ? <p className="text-sm text-muted-foreground">Yükleniyor…</p> : !q.data?.recent.length && <p className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">Henüz POS satışı yok.</p>}
      </section>
    </div>
  );
}
