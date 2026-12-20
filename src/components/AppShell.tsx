import { useEffect, useState, type ReactNode } from "react";
import { Link, useLocation, useNavigate } from "@tanstack/react-router";
import {
  LayoutDashboard,
  Package,
  Users,
  Wallet,
  LogOut,
  Loader2,
  FileText,
  CreditCard,
  Receipt,
  ChartNoAxesCombined,
  Shield,
  Settings,
  ClipboardList,
  ScanBarcode,
  Truck,
  UserRound,
  KeyRound,
  CalendarClock,
  ShoppingCart,
  Warehouse,
  ChevronDown,
  ChevronRight,
  Grid2X2,
  Building2,
} from "lucide-react";
import { BrandLogo, BrandMark } from "@/components/BrandLogo";
import { PageHeader } from "@/components/PageHeader";
import { Partner360Provider } from "@/components/partners/Partner360Drawer";
import { GlobalSearch } from "@/components/GlobalSearch";
import { WorkspaceTools, WorkspaceRates } from "@/components/WorkspaceTools";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { CompanyProvider, useCompany } from "@/lib/company";
import { pageAllowed, usePermissions } from "@/lib/permissions";
import { APPS, appForPath, pageLicensed } from "@/lib/apps";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { ThemeToggle } from "@/components/Theme";

const NAV = [
  { to: "/ozet", label: "Özet", icon: LayoutDashboard },
  { to: "/urunler", label: "Ürün & Stok", icon: Package },
  { to: "/faturalar", label: "Faturalar & Belgeler", icon: FileText },
  { to: "/cariler", label: "Cari Hesaplar", icon: Users },
  { to: "/kasa-banka", label: "Kasa & Banka", icon: Wallet },
  { to: "/tahsilatlar", label: "Tahsilat & Ödeme", icon: CreditCard },
  { to: "/cek-senet", label: "Çek & Senet", icon: Receipt },
  { to: "/pos", label: "POS Satış", icon: CreditCard },
  { to: "/raporlar", label: "Kâr & Zarar", icon: ChartNoAxesCombined },
  { to: "/vade-takibi", label: "Vade Takibi", icon: CalendarClock },
  { to: "/satin-alma-onerisi", label: "Satın Alma Önerisi", icon: ShoppingCart },
  { to: "/kullanicilar", label: "Kullanıcı Yetkileri", icon: Shield },
  { to: "/stok-hareketleri", label: "Stok Hareketleri", icon: ClipboardList },
  { to: "/sayim", label: "Stok Sayımı", icon: ClipboardList },
  { to: "/depolar", label: "Depolar & Transfer", icon: Warehouse },
  { to: "/etiketler", label: "Barkod & Raf Etiketi", icon: ScanBarcode },
  { to: "/irsaliyeler", label: "İrsaliyeler", icon: Truck },
  { to: "/hesabim", label: "Hesabım", icon: UserRound },
  { to: "/personel", label: "Personel Yönetimi", icon: Users },
  { to: "/ayarlar", label: "Ayarlar", icon: Settings },
] as const;
const APP_ICONS = { cloud: LayoutDashboard, stock: Package, sales: ShoppingCart, finance: Wallet, people: Users };

const GROUPS = APPS.map((a) => ({ id: a.id, label: a.name, paths: a.paths }));

function FullScreenLoader() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background">
      <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
    </div>
  );
}

export function AppShell({
  title,
  actions,
  children,
}: {
  title: string;
  actions?: ReactNode;
  children: ReactNode;
}) {
  const { user, loading } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (!loading && !user) navigate({ to: "/auth" });
  }, [loading, user, navigate]);

  if (loading || !user) return <FullScreenLoader />;
  return (
    <CompanyProvider>
      <Shell title={title} actions={actions}>
        {children}
      </Shell>
    </CompanyProvider>
  );
}

function Shell({
  title,
  actions,
  children,
}: {
  title: string;
  actions?: ReactNode;
  children: ReactNode;
}) {
  const { companyId, memberships, loading } = useCompany();
  const { user } = useAuth();
  const qc = useQueryClient();
  const navigate = useNavigate();

  const access = useQuery({
    queryKey: ["license-access", companyId, user?.id],
    enabled: !!companyId && !!user,
    queryFn: async () => {
      const [l, r] = await Promise.all([
        supabase
          .from("tenant_licenses")
          .select("modules, apps, expires_at")
          .eq("company_id", companyId ?? "")
          .maybeSingle(),
        supabase.from("user_roles").select("role").eq("user_id", user?.id ?? ""),
      ]);
      if (l.error || r.error) throw l.error ?? r.error;
      return {
        expiresAt: l.data?.expires_at ?? null,
        modules: l.data?.modules ?? null,
        apps: l.data?.apps ?? null,
        platformAdmin: (r.data ?? []).some((x) => x.role === "platform_admin"),
      };
    },
  });
  const guest = memberships.find((m) => m.company_id === companyId)?.is_platform_guest ?? false;
  const activeMembership = memberships.find((m) => m.company_id === companyId) ?? memberships[0];
  const roleLabel =
    activeMembership?.role === "owner"
      ? "Şirket sahibi"
      : activeMembership?.role === "admin"
        ? "Yönetici"
        : "Personel";
  const { permissions } = usePermissions();
  const [appMenuOpen, setAppMenuOpen] = useState(false);
  const nav = NAV.filter(n => pageLicensed(n.to,access.data?.apps,access.data?.modules) && pageAllowed(n.to,permissions));
  const path = useLocation({ select: l => l.pathname });
  const expired = !!access.data?.expiresAt && new Date(access.data.expiresAt).getTime() <= Date.now();
  const blocked = (!!permissions && !pageAllowed(path,permissions)) || !pageLicensed(path,access.data?.apps,access.data?.modules) || (expired && path !== "/ayarlar");
  const appId = appForPath(path);
  const apps = GROUPS.map((g) => ({
    ...APPS.find((a) => a.id === g.id),
    items: nav.filter((n) => g.paths.includes(n.to)),
  }))
    .filter((a) => a.items.length > 0)
    .map((a) => ({ ...a, home: a.items[0]?.to ?? "/ozet" }));
  const activeApp = apps.find((a) => a.id === appId) ?? apps[0];
  const appNav = activeApp?.items ?? [];

  if (loading || (companyId && access.isLoading)) return <FullScreenLoader />;
  if (access.error) return <div role="alert" className="p-8">Lisans bilgileri alınamadı. Sayfayı yenileyin.</div>;
  if (!companyId)
    return access.isLoading && !companyId ? <FullScreenLoader /> : <AdminOrOnboarding />;

  return (
    <Partner360Provider>
    <div className="flex min-h-screen bg-background">
      <aside className="sticky top-0 hidden h-screen w-60 shrink-0 flex-col overflow-y-auto border-r border-sidebar-border bg-sidebar text-sidebar-foreground md:flex print:!hidden">
        <BrandLogo className="h-16 px-5" />
        <div className="mx-3 mb-5 flex items-center gap-3 rounded-lg border border-sidebar-border bg-card px-3 py-3">
          <div className="flex size-8 shrink-0 items-center justify-center rounded-md bg-accent text-accent-foreground"><Building2 className="size-4" /></div>
          <div className="min-w-0">
            <div className="truncate text-sm font-semibold">{activeMembership?.companies?.name ?? "Şirket"}</div>
            <div className="text-xs text-muted-foreground">{guest ? "Denetim modu" : roleLabel}</div>
          </div>
        </div>
        <nav className="flex-1 space-y-2 px-3 pb-4" aria-label="Çalışma alanı menüsü">
          {apps.map(a => {
            if (!a.id) return null;
            const Icon = APP_ICONS[a.id];
            const active = a.id === activeApp?.id;
            return <div key={a.id}>
              <Link to={a.home} data-active={active} className="flex items-center gap-3 rounded-md px-3 py-2.5 text-sm font-medium transition-colors hover:bg-sidebar-accent data-[active=true]:bg-sidebar-accent data-[active=true]:text-sidebar-accent-foreground">
                <Icon className="size-4 shrink-0" />
                <span className="flex-1">{a.id === "cloud" ? "Genel Bakış" : a.name?.replace("ZNDX ", "")}</span>
                {active ? <ChevronDown className="size-4 text-muted-foreground"/> : <ChevronRight className="size-4 text-muted-foreground"/>}
              </Link>
              {active && <div className="ml-5 mt-1 space-y-0.5 border-l border-sidebar-border pl-3">
                {a.items.map(n => <Link key={n.to} to={n.to} activeOptions={{ exact: n.to === "/ozet" }} className="flex items-center gap-2 rounded-md px-2 py-2 text-sm text-muted-foreground transition-colors hover:bg-sidebar-accent hover:text-sidebar-foreground" activeProps={{ className: "bg-sidebar-accent text-sidebar-primary font-semibold" }}><n.icon className="size-3.5 shrink-0" />{n.label}</Link>)}
              </div>}
            </div>;
          })}
        </nav>
        <div className="border-t border-sidebar-border p-3">
          <div className="truncate px-3 py-2 text-xs text-muted-foreground">{user?.email}</div>
          <Button variant="ghost" onClick={async () => { await qc.cancelQueries(); qc.clear(); await supabase.auth.signOut(); navigate({ to: "/auth", replace: true }); }} className="w-full justify-start gap-3 text-muted-foreground"><LogOut className="size-4" />Çıkış yap</Button>
        </div>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="sticky top-0 z-20 flex min-h-16 flex-wrap items-center gap-2 border-b bg-card/95 px-3 py-2 backdrop-blur print:hidden md:px-6">
          <BrandMark className="md:hidden" />
          <Popover open={appMenuOpen} onOpenChange={setAppMenuOpen}>
            <PopoverTrigger asChild><Button variant="ghost" className="shrink-0 gap-2"><Grid2X2 className="size-4 text-primary"/><span className="hidden sm:inline">Uygulamalar</span><ChevronDown className="size-3.5 text-muted-foreground"/></Button></PopoverTrigger>
            <PopoverContent align="start" className="w-64 p-2">
              {apps.map(a => {
                if (!a.id) return null;
                const Icon = APP_ICONS[a.id];
                return <Link key={a.id} to={a.home} className="flex items-center gap-3 rounded-md p-3 hover:bg-accent" onClick={() => setAppMenuOpen(false)}>
                  <span className="rounded-md bg-accent p-2 text-accent-foreground"><Icon className="size-4"/></span><span><span className="block text-sm font-semibold">{a.name}</span><span className="block text-xs text-muted-foreground">{a.tagline}</span></span>
                </Link>;
              })}
            </PopoverContent>
          </Popover>
          <div className="min-w-0 flex-1"><GlobalSearch /></div>
          <WorkspaceTools />
          <div className="hidden max-w-44 items-center gap-2 border-l pl-4 lg:flex"><span className="truncate text-sm font-medium">{activeMembership?.companies?.name ?? "Şirket"}</span><span title={user?.email ?? ""} className="flex size-8 shrink-0 items-center justify-center rounded-full bg-accent text-xs font-semibold uppercase text-accent-foreground">{(user?.email ?? "U").slice(0, 2)}</span></div>
        </div>
        <nav className="flex gap-1 overflow-x-auto border-b bg-sidebar px-2 py-2 md:hidden print:hidden" aria-label="Sayfalar">
          {appNav.map(n => <Link key={n.to} to={n.to} activeOptions={{ exact: n.to === "/ozet" }} className="flex shrink-0 items-center gap-2 rounded-md px-3 py-1.5 text-xs text-sidebar-foreground" activeProps={{ className: "bg-sidebar-accent text-sidebar-primary" }}><n.icon className="size-3.5" />{n.label}</Link>)}
          <Button size="sm" variant="ghost" className="shrink-0" onClick={async () => { await qc.cancelQueries(); qc.clear(); await supabase.auth.signOut(); navigate({ to: "/auth", replace: true }); }}><LogOut className="size-4"/>Çıkış</Button>
        </nav>
        <PageHeader
          eyebrow={activeApp?.id === "cloud" ? "ZNDX ERP" : `ZNDX ERP · ${activeApp?.name}`}
          title={title}
          badges={
            <>
              {guest && (
                <span className="flex flex-wrap items-center gap-2 rounded-md border border-destructive/40 bg-destructive/10 px-3 py-1 text-xs font-medium text-destructive">
                  Admin misafir modu — işlemleriniz denetim kaydına "Platform admin" olarak yazılır
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-6 px-2 text-xs"
                    onClick={async () => {
                      await supabase.rpc("platform_exit_company", { _company_id: companyId ?? "" });
                      window.location.href = "/admin";
                    }}
                  >
                    Çık
                  </Button>
                </span>
              )}
              {access.data?.platformAdmin && (
                <Link to="/admin" className="text-xs underline">
                  Admin paneli
                </Link>
              )}
            </>
          }
          actions={actions}
        />
        <WorkspaceRates />
        <main className="min-w-0 flex-1 p-4 md:p-6">
          {blocked ? (
            <div role="alert" className="rounded-xl border bg-card p-6 text-muted-foreground">
              {expired ? "Lisans süreniz dolmuş. Yenileme için ZNDX ERP ile iletişime geçin." : !pageLicensed(path,access.data?.apps,access.data?.modules) ? "Bu uygulama veya modül lisansınızda yer almıyor." : "Bu sayfaya erişim yetkiniz yok. Şirket yöneticinizden yetki isteyin."}
            </div>
          ) : (
            children
          )}
        </main>
      </div>
    </div>
    </Partner360Provider>
  );
}

function PendingAccess() {
  return <div className="mx-auto flex min-h-screen max-w-md flex-col justify-center gap-5 px-6"><div className="flex justify-between"><BrandLogo/><ThemeToggle/></div><h1 className="text-2xl font-semibold">Şirket erişimi bekleniyor</h1><p className="text-muted-foreground">Henüz onaylanmış bir şirketiniz yok. Başvurunuz onaylandıktan sonra giriş yapabilirsiniz.</p><Button asChild><Link to="/on-kayit">Ön kayıt başvurusu</Link></Button><Button variant="outline" onClick={() => supabase.auth.signOut()}>Çıkış yap</Button></div>;
}

function AdminOrOnboarding() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const q = useQuery({
    queryKey: ["is-platform-admin", user?.id],
    enabled: !!user,
    queryFn: async () =>
      (await supabase.from("user_roles").select("role").eq("user_id", user?.id ?? "")).data?.some(
        (r) => r.role === "platform_admin",
      ) ?? false,
  });
  useEffect(() => {
    if (q.data) navigate({ to: "/admin" });
  }, [q.data, navigate]);
  if (q.isLoading || q.data) return <FullScreenLoader />;
  return <PendingAccess />;
}
