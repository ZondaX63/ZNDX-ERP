import { useState } from "react";
import { ArrowUpRight, Check, Maximize2 } from "lucide-react";
import { Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ModulePreview } from "@/components/marketing/ModulePreview";
export const SHOWCASE = [
 {id:"stock",name:"ZNDX Stok",title:"Her ürünün yerini, her hareketin izini bilin.",subtitle:"Ürün ve stok yönetimi",features:["OEM, barkod ve stok koduyla ürün arama","Çoklu depo, transfer ve stok sayımı","Excel aktarımı, fiyat ve raf etiketleri","Kritik stok ve satın alma önerileri"]},
 {id:"sales",name:"ZNDX Satış",title:"Tezgahtan faturaya, satış kesintisiz ilerlesin.",subtitle:"Satış ve POS",features:["Barkodla hızlı POS satışı","Teklif, sipariş, fatura ve irsaliye","Dört ardışık iskonto ve özel KDV","Faturaya bağlı kısmi iade ve A4 çıktılar"]},
 {id:"finance",name:"ZNDX Finans",title:"Paranızın nereden geldiğini, nereye gittiğini görün.",subtitle:"Cari ve finans yönetimi",features:["Cari hesaplar, ekstre ve müşteri geçmişi","Kasa, banka, tahsilat ve ödeme","Çek-senet ve vade takibi","Maliyet bazlı kâr-zarar ve gün sonu raporu"]},
 {id:"people",name:"ZNDX Personel",title:"Ekibinizi ve gerçekleşen ödemeleri birlikte yönetin.",subtitle:"Personel ve ödemeler",features:["Personel kartları ve korumalı özlük bilgileri","Maaş, avans ve prim ödemeleri","Kasa bağlantılı personel ödeme makbuzları","Çalışanın kendi bilgilerini gördüğü portal"]},
] as const;
export function ProductShowcase() {
  const [active, setActive] = useState("stock");
  const [open, setOpen] = useState(false);
  const item = SHOWCASE.find(a => a.id === active) ?? SHOWCASE[0];
  if (!item) return null;
  return (
    <section className="mx-auto max-w-7xl px-5 py-16 lg:px-8">
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4"><h2 className="text-3xl font-semibold tracking-tight sm:text-4xl">Dört uygulama. Tek çalışma alanı.</h2><Button asChild variant="outline"><Link to="/uygulamalar">Tümünü keşfet<ArrowUpRight /></Link></Button></div>
      <Tabs value={active} onValueChange={setActive}>
        <TabsList aria-label="Uygulama ekranları" className="mb-5 flex h-auto max-w-full justify-start overflow-x-auto rounded-lg border bg-card p-1">
          {SHOWCASE.map(a => <TabsTrigger key={a.id} value={a.id} className="shrink-0 px-4 py-2">{a.name}</TabsTrigger>)}
        </TabsList>
        {SHOWCASE.map(a => <TabsContent key={a.id} value={a.id} className="grid items-center gap-8 rounded-xl border bg-card p-5 lg:grid-cols-[1fr_1.65fr] lg:p-8">
          <div><p className="mb-3 text-sm font-medium text-primary">{a.subtitle}</p><h3 className="text-2xl font-semibold leading-snug">{a.title}</h3><ul className="mt-5 space-y-3">{a.features.map(f => <li key={f} className="flex gap-3 text-sm text-muted-foreground"><Check className="mt-0.5 size-4 shrink-0 text-primary"/>{f}</li>)}</ul><Button asChild className="mt-7"><Link to="/on-kayit">İşletmem için başvur<ArrowUpRight/></Link></Button></div>
          <div>
            <ModulePreview app={a.id}/>
            <div className="mt-2 flex justify-end"><Button size="sm" variant="ghost" aria-label="Örnek ekranı büyüt" onClick={() => setOpen(true)}><Maximize2/>Büyüt</Button></div>
          </div>
        </TabsContent>)}
      </Tabs>
      <Dialog open={open} onOpenChange={setOpen}><DialogContent className="max-h-[95vh] max-w-6xl overflow-y-auto"><DialogHeader><DialogTitle>{item.name}</DialogTitle></DialogHeader><ModulePreview app={item.id}/></DialogContent></Dialog>
    </section>
  );
}
