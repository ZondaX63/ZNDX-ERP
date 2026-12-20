import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Bell, ChevronRight, Package, CalendarClock, Receipt, ClipboardList } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useCompanyId } from "@/lib/company";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { ThemeToggle } from "@/components/Theme";
import { RatesBar } from "@/components/RatesBar";

function useWorkspaceAlerts() {
  const cid = useCompanyId();
  return useQuery({ queryKey: ["workspace-alerts", cid], refetchInterval: 60000, queryFn: async () => {
    const today = new Date().toISOString().slice(0, 10);
    const loadStock = async () => {
      const items: { id: string; name: string; quantity: number; critical_stock_level: number }[] = [];
      let count = 0;
      for (let offset = 0; ; offset += 1000) {
        const { data, error } = await supabase.from("products").select("id,name,quantity,critical_stock_level").eq("company_id", cid).eq("is_active", true).gt("critical_stock_level", 0).order("id").range(offset, offset + 999);
        if (error) throw error;
        const critical = data.filter(p => Number(p.quantity) <= Number(p.critical_stock_level));
        count += critical.length;
        items.push(...critical.slice(0, Math.max(5 - items.length, 0)));
        if (data.length < 1000) return { count, items };
      }
    };
    const [stock, documents, instruments, tasks] = await Promise.all([
      loadStock(),
      supabase.from("documents").select("id", { count: "exact", head: true }).eq("company_id", cid).in("status", ["approved", "partially_paid"]).lt("due_date", new Date().toISOString()),
      supabase.from("payment_instruments").select("id", { count: "exact", head: true }).eq("company_id", cid).eq("status", "pending").lt("due_date", today),
      supabase.from("partner_notes").select("id", { count: "exact", head: true }).eq("company_id", cid).eq("kind", "task").eq("done", false).lte("due_date", today),
    ]);
    if (documents.error || instruments.error || tasks.error) throw documents.error || instruments.error || tasks.error;
    return { stock, overdue: documents.count ?? 0, instruments: instruments.count ?? 0, tasks: tasks.count ?? 0 };
  } });
}

function AlertList({ alerts }: { alerts: ReturnType<typeof useWorkspaceAlerts> }) {
  if (alerts.isLoading) return <p className="text-sm text-muted-foreground">Bildirimler yükleniyor…</p>;
  if (alerts.error) return <p role="alert" className="text-sm text-destructive">Bildirimler alınamadı.</p>;
  const data = alerts.data;
  const entries = [
    { label: "Kritik stok", count: data?.stock.count ?? 0, icon: Package, to: "/urunler" },
    { label: "Vadesi geçen belgeler", count: data?.overdue ?? 0, icon: CalendarClock, to: "/tahsilatlar" },
    { label: "Vadesi geçen çek / senet", count: data?.instruments ?? 0, icon: Receipt, to: "/cek-senet" },
    { label: "Bekleyen takip görevleri", count: data?.tasks ?? 0, icon: ClipboardList, to: "/cariler" },
  ] as const;
  const active = entries.filter(entry => entry.count > 0);
  if (!active.length) return <p className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">Yeni bildirim yok.</p>;
  return <div className="divide-y">{active.map(({ label, count, icon: Icon, to }) => <Link key={to} to={to} className="flex items-center gap-3 py-3 text-sm hover:text-primary"><div className="rounded-md bg-accent p-2 text-accent-foreground"><Icon className="size-4"/></div><span className="flex-1">{label}</span><span className="rounded-md bg-muted px-2 py-1 text-xs tabular-nums">{count}</span><ChevronRight className="size-4 text-muted-foreground"/></Link>)}</div>;
}

export function WorkspaceAlertOverview() {
  const alerts = useWorkspaceAlerts();
  return <section className="rounded-xl border bg-card p-5"><h2 className="mb-3 flex items-center gap-2 font-semibold"><Bell className="size-4 text-primary"/>Bildirimler</h2><AlertList alerts={alerts}/></section>;
}

export function WorkspaceTools() {
  const alerts = useWorkspaceAlerts();
  const data = alerts.data;
  const count = (data?.stock.count ?? 0) + (data?.overdue ?? 0) + (data?.instruments ?? 0) + (data?.tasks ?? 0);
  return <div className="flex items-center gap-1"><ThemeToggle/><Popover><PopoverTrigger asChild><Button size="icon" variant="ghost" title="Bildirimler" aria-label={`Bildirimler (${count})`} className="relative"><Bell className="size-4"/>{count > 0 && <span className="absolute right-0 top-0 rounded-full bg-primary px-1 text-[10px] text-primary-foreground">{count}</span>}</Button></PopoverTrigger><PopoverContent align="end" className="w-80 max-w-[90vw] space-y-3"><h2 className="font-semibold">Bildirimler</h2><AlertList alerts={alerts}/>{data?.stock.items.map(p => <p key={p.id} className="text-xs text-muted-foreground">{p.name} · {p.quantity}</p>)}</PopoverContent></Popover></div>;
}

export function WorkspaceRates() { return <div className="px-4 py-2 print:hidden md:px-6"><RatesBar /></div>; }
