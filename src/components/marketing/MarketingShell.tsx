import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowUpRight } from "lucide-react";
import { BrandLogo } from "@/components/BrandLogo";
import { ThemeToggle } from "@/components/Theme";
import { useAuth } from "@/lib/auth";
import { Button } from "@/components/ui/button";

export function MarketingShell({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  return (
    <div className="marketing-page min-h-screen bg-background text-foreground">
      <header className="sticky top-0 z-30 border-b bg-background/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-5 py-4 lg:px-8">
          <Link to="/" aria-label="ZNDX ERP ana sayfa"><BrandLogo /></Link>
          <nav aria-label="Ana menü" className="order-3 flex w-full justify-center gap-5 text-sm font-medium text-muted-foreground sm:order-none sm:w-auto sm:gap-6">
            <Link to="/uygulamalar" className="hover:text-primary" activeProps={{ className: "text-primary" }}>Ürünler</Link>
            <Link to="/" hash="cozumler" className="hover:text-primary">Çözümler</Link>
            <Link to="/" hash="paketler" className="hover:text-primary">Paketler</Link>
          </nav>
          <div className="flex items-center gap-2">
            <ThemeToggle />
            <Button asChild variant="outline"><Link to={user ? "/ozet" : "/auth"}>{user ? "Panele git" : "Giriş yap"}<ArrowUpRight className="size-4" /></Link></Button>
          </div>
        </div>
      </header>
      {children}
      <footer className="border-t bg-card">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-6 px-5 py-8 lg:px-8">
          <div><BrandLogo /><p className="mt-2 text-sm text-muted-foreground">İşletmenizin kontrolü sizde.</p></div>
          <div className="flex flex-wrap gap-5 text-sm text-muted-foreground">
            <Link to="/uygulamalar" className="hover:text-primary">Ürünler</Link>
            <Link to="/" hash="paketler" className="hover:text-primary">Paketler</Link>
            <Link to="/on-kayit" className="hover:text-primary">Başvuru</Link>
            <Link to="/admin/giris" className="hover:text-primary">Yönetici girişi</Link>
            <span>© {new Date().getFullYear()} ZNDX ERP</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
