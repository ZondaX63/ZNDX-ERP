import { useState } from "react";
import { ArrowUpRight, Check, Maximize2 } from "lucide-react";
import { Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import stock from "@/assets/stock-screen.png.asset.json";
import sales from "@/assets/sales-screen.png.asset.json";
import finance from "@/assets/finance-screen.png.asset.json";
import people from "@/assets/people-screen.png.asset.json";
export const SHOWCASE = [
 {id:"stock",name:"ZNDX Stok",title:"Her ürünün yerini, her hareketin izini bilin.",subtitle:"Ürün ve stok yönetimi",image:stock.url,features:["OEM, barkod ve stok koduyla ürün arama","Çoklu depo, transfer ve stok sayımı","Excel aktarımı, fiyat ve raf etiketleri","Kritik stok ve satın alma önerileri"]},
 {id:"sales",name:"ZNDX Satış",title:"Tezgahtan faturaya, satış kesintisiz ilerlesin.",subtitle:"Satış ve POS",image:sales.url,features:["Barkodla hızlı POS satışı","Teklif, sipariş, fatura ve irsaliye","Dört ardışık iskonto ve özel KDV","Faturaya bağlı kısmi iade ve A4 çıktılar"]},
 {id:"finance",name:"ZNDX Finans",title:"Paranızın nereden geldiğini, nereye gittiğini görün.",subtitle:"Cari ve finans yönetimi",image:finance.url,features:["Cari hesaplar, ekstre ve müşteri geçmişi","Kasa, banka, tahsilat ve ödeme","Çek-senet ve vade takibi","Maliyet bazlı kâr-zarar ve gün sonu raporu"]},
 {id:"people",name:"ZNDX Personel",title:"Ekibinizi ve gerçekleşen ödemeleri birlikte yönetin.",subtitle:"Personel ve ödemeler",image:people.url,features:["Personel kartları ve korumalı özlük bilgileri","Maaş, avans ve prim ödemeleri","Kasa bağlantılı personel ödeme makbuzları","Çalışanın kendi bilgilerini gördüğü portal"]},
];
/** Focus the product previews on the workspace content from the original demo captures. */
export function ShowcaseScreen({ src, alt, className, loading }: { src: string; alt: string; className?: string; loading?: "lazy" | "eager" }) {
  return (
    <div className={cn("relative aspect-[40/29] overflow-hidden", className)}>
      <img
        src={src}
        alt={alt}
        loading={loading}
        className="absolute left-0 top-0 w-[120%] max-w-none -translate-x-[16.6667%] -translate-y-[9.375%]"
      />
    </div>
  );
}

export function ProductShowcase() {
 const [active,setActive]=useState("stock");const [open,setOpen]=useState(false);const item=SHOWCASE.find(a=>a.id===active) ?? SHOWCASE[0];if(!item)return null;
 return <section className="mx-auto max-w-7xl px-5 py-16 lg:px-8 lg:py-20"><div className="mb-8 flex flex-wrap items-end justify-between gap-5"><div><p className="mb-3 text-xs font-semibold uppercase text-muted-foreground">ZNDX ERP UYGULAMALARI</p><h2 className="text-3xl font-semibold sm:text-4xl">Dört uygulama. Tek çalışma alanı.</h2></div><Button asChild variant="outline"><Link to="/uygulamalar">Tümünü keşfet<ArrowUpRight className="ml-2 size-4"/></Link></Button></div><div role="tablist" aria-label="Uygulama ekranları" className="mb-8 flex gap-2 overflow-x-auto border-b pb-3">{SHOWCASE.map(a=><Button key={a.id} role="tab" aria-selected={active===a.id} variant={active===a.id?"default":"ghost"} className="shrink-0" onClick={()=>setActive(a.id)}>{a.name}</Button>)}</div><div role="tabpanel" className="grid items-start gap-8 lg:grid-cols-[1fr_2fr]"><div><p className="mb-3 text-sm text-muted-foreground">{item.subtitle}</p><h3 className="text-2xl font-semibold leading-snug">{item.title}</h3><ul className="mt-6 space-y-4">{item.features.map(f=><li key={f} className="flex gap-3 text-sm"><Check className="mt-0.5 size-4 shrink-0 text-success"/>{f}</li>)}</ul><Button asChild className="mt-8"><Link to="/on-kayit">İşletmem için başvur<ArrowUpRight className="ml-2 size-4"/></Link></Button></div><div><div className="relative overflow-hidden rounded-lg border"><ShowcaseScreen src={item.image} alt={`${item.name} uygulaması, örnek şirket verileriyle`} loading="lazy"/><Button size="icon" variant="secondary" className="absolute bottom-3 right-3" aria-label="Ekran görüntüsünü büyüt" onClick={()=>setOpen(true)}><Maximize2 className="size-4"/></Button></div><p className="mt-2 text-right text-xs text-muted-foreground">Örnek şirket verileriyle uygulama ekranı</p></div></div><Dialog open={open} onOpenChange={setOpen}><DialogContent className="max-h-[95vh] max-w-6xl overflow-y-auto"><DialogHeader><DialogTitle>{item.name}</DialogTitle></DialogHeader><ShowcaseScreen src={item.image} alt={`${item.name} ekranı`}/></DialogContent></Dialog></section>;
}
