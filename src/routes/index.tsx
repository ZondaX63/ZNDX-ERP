import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowUpRight, ShieldCheck, Layers, History, Package, ShoppingCart, Wallet, Users } from "lucide-react";
import { MarketingShell } from "@/components/marketing/MarketingShell";
import { ProductShowcase } from "@/components/marketing/ProductShowcase";
import { DashboardPreview } from "@/components/marketing/DashboardPreview";
import { PlanOverview } from "@/components/marketing/PlanOverview";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/")({
  head: () => ({ meta: [
    { title: "ZNDX ERP | Stok, Satış, Finans ve Personel" },
    { name: "description", content: "ZNDX ERP ile stok, POS, cari hesap, kasa-banka ve personel yönetimini bir araya getirin." },
    { property: "og:title", content: "ZNDX ERP — İşletmenizin kontrolü sizde." },
    { property: "og:description", content: "Stok, satış, finans ve personel süreçlerinizi tek bulut ERP platformunda yönetin." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" },
  ] }),
  component: Home,
});

const products = [
  { name: "Stok", icon: Package, text: "Ürün, depo, barkod ve stok hareketlerini anlık takip edin." },
  { name: "Satış", icon: ShoppingCart, text: "POS satıştan teklif, sipariş ve faturaya kadar işlemlerinizi yönetin." },
  { name: "Finans", icon: Wallet, text: "Tahsilat, ödeme, cari, kasa ve banka hesaplarını kontrol edin." },
  { name: "Personel", icon: Users, text: "Personel kartlarını, maaş, avans ve prim ödemelerini yönetin." },
];

function Home() {
  return (
    <MarketingShell><main>
      <section className="marketing-hero relative overflow-hidden border-b">
        <div className="mx-auto grid max-w-7xl items-center gap-12 px-5 py-16 lg:grid-cols-[1fr_1.15fr] lg:px-8 lg:py-24">
          <div>
            <h1 className="max-w-xl text-5xl font-bold leading-[1.08] tracking-tight sm:text-6xl">İşletmenizin kontrolü <span className="text-primary">sizde.</span></h1>
            <p className="mt-6 max-w-lg text-lg leading-relaxed text-muted-foreground">Stok, satış, finans ve personel süreçlerinizi tek bir bulut ERP platformunda yönetin.</p>
            <div className="mt-8 flex flex-wrap gap-3"><Button asChild size="lg"><Link to="/on-kayit">Deneme başvurusu<ArrowUpRight /></Link></Button><Button asChild variant="outline" size="lg"><Link to="/uygulamalar">Ürünü incele</Link></Button></div>
          </div>
          <DashboardPreview />
        </div>
      </section>
      <section id="cozumler" className="mx-auto max-w-7xl scroll-mt-24 px-5 py-12 lg:px-8">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{products.map(({ name, icon: Icon, text }) => <div key={name} className="rounded-xl border bg-card p-5"><div className="flex items-center gap-3"><Icon className="size-6 text-primary"/><h2 className="text-lg font-semibold">{name}</h2></div><p className="mt-3 text-sm leading-relaxed text-muted-foreground">{text}</p></div>)}</div>
      </section>
      <PlanOverview />
      <ProductShowcase />
      <section className="border-y bg-card"><div className="mx-auto max-w-7xl px-5 py-16 lg:px-8">
        <h2 className="text-3xl font-semibold tracking-tight">İşletmenizin bütününü görün.</h2>
        <div className="mt-8 grid gap-6 md:grid-cols-3">{[
          { icon: Layers, title: "İhtiyacınız kadar", text: "İşletmenize uygun uygulama, modül, kota ve lisans süresiyle başlayın." },
          { icon: History, title: "İzi kaybolmayan işlemler", text: "Stok, cari ve kasa hareketleri bağlantılı ilerler; iptal ve yeniden giriş kayıtları korunur." },
          { icon: ShieldCheck, title: "Şirketinize özel alan", text: "Kullanıcı yetkileri, şirket bazlı erişim ve yedekleme araçlarıyla verilerinizi yönetin." },
        ].map(({ icon: Icon, title, text }) => <div key={title}><Icon className="mb-4 size-6 text-primary" /><h3 className="text-lg font-semibold">{title}</h3><p className="mt-2 text-sm leading-relaxed text-muted-foreground">{text}</p></div>)}</div>
      </div></section>
      <section className="mx-auto max-w-7xl px-5 py-16 lg:px-8"><div className="rounded-xl border border-primary/25 bg-card p-8 sm:flex sm:items-center sm:justify-between sm:gap-8"><div><h2 className="text-3xl font-semibold tracking-tight">Birlikte başlayalım.</h2><p className="mt-3 max-w-xl text-muted-foreground">Şirket bilgilerinizi gönderin. Başvurunuz incelendikten sonra ZNDX ERP çalışma alanınız hazırlanır.</p></div><Button asChild size="lg" className="mt-5 shrink-0 sm:mt-0"><Link to="/on-kayit">Deneme başvurusu<ArrowUpRight/></Link></Button></div></section>
    </main></MarketingShell>
  );
}
