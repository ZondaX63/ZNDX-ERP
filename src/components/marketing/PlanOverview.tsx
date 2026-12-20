import { Link } from "@tanstack/react-router";
import { Check, ArrowUpRight } from "lucide-react";
import { APPS, PLAN_TEMPLATES } from "@/lib/apps";
import { Button } from "@/components/ui/button";

const plans = PLAN_TEMPLATES.filter(plan => ["starter", "growth", "enterprise"].includes(plan.id));

export function PlanOverview() {
  return (
    <section id="paketler" className="mx-auto max-w-7xl scroll-mt-28 px-5 py-16 lg:px-8">
      <div className="mb-8 max-w-2xl"><h2 className="text-3xl font-semibold tracking-tight sm:text-4xl">İşletmenize uygun paketle başlayın.</h2><p className="mt-3 leading-relaxed text-muted-foreground">Hazır paketlerden birini seçin, ihtiyacınız olan uygulama ve modülleri başvurunuzda belirleyin.</p></div>
      <div className="grid gap-4 md:grid-cols-3">
        {plans.map(plan => <div key={plan.id} className={`flex flex-col rounded-xl border bg-card p-6 ${plan.id === "growth" ? "border-primary ring-1 ring-primary/25" : ""}`}>
          <h3 className="text-xl font-semibold">{plan.name}</h3>
          <p className="mt-2 text-sm text-muted-foreground">{plan.id === "starter" ? "Stok ve ürün yönetimiyle başlayın." : plan.id === "growth" ? "Ticari işlemlerinizi tek çalışma alanında yönetmek için." : "Daha geniş kapasite ve tüm uygulamalar için."}</p>
          <ul className="my-6 flex-1 space-y-3 text-sm">
            {plan.apps.map(id => <li key={id} className="flex items-center gap-2"><Check className="size-4 shrink-0 text-primary"/>{APPS.find(app => app.id === id)?.name}</li>)}
            <li className="flex items-center gap-2"><Check className="size-4 shrink-0 text-primary"/>{plan.max_products.toLocaleString("tr-TR")} ürün</li>
            <li className="flex items-center gap-2"><Check className="size-4 shrink-0 text-primary"/>{plan.max_users} kullanıcı</li>
          </ul>
          <Button asChild variant={plan.id === "growth" ? "default" : "outline"} className="w-full"><Link to="/on-kayit" search={{ plan: plan.id }}>Başvuru yap<ArrowUpRight className="size-4"/></Link></Button>
        </div>)}
      </div>
      <p className="mt-4 text-sm text-muted-foreground">Lisans, ek modüller ve fiyat teklifi başvurunuz değerlendirildiğinde belirlenir.</p>
    </section>
  );
}
