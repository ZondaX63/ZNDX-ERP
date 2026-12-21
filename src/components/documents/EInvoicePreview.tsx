import { EINVOICE_PROFILE_LABEL, unitName, type EInvoice, type EInvoiceParty } from "@/lib/einvoice";
import { money, qty } from "@/lib/format";

const trDate = (iso: string) => iso.split("-").reverse().join("-");
const pct = (n: number) => `%${n.toLocaleString("tr-TR", { maximumFractionDigits: 2 })}`;
const cell = "border border-paper-ink px-1.5 py-1";

function Party({ title, p }: { title?: string; p: EInvoiceParty }) {
  const where = [p.district, p.city].filter(Boolean).join(" / ");
  return (
    <div className="min-w-0 border-y-2 border-paper-ink py-1.5 leading-snug">
      {title && <div className="font-bold">{title}</div>}
      <div className="font-bold">{p.name}</div>
      {p.street && <div>{p.street}</div>}
      {where && <div>{where}</div>}
      {p.phone && <div>Tel: {p.phone}</div>}
      {p.email && <div>E-Posta: {p.email}</div>}
      {p.taxOffice && <div>Vergi Dairesi: {p.taxOffice}</div>}
      <div>{p.taxNumber.length === 11 ? "TCKN" : "VKN"}: {p.taxNumber}</div>
    </div>
  );
}

/** Gönderim öncesi görsel önizleme: e-Fatura / e-Arşiv belgelerinin yaygın A4 düzeni. Mali mühür ve karekod içermez. */
export function EInvoicePreview({ invoice }: { invoice: EInvoice }) {
  const cur = invoice.currency;
  const title = invoice.profile === "EARSIVFATURA" ? "e-Arşiv Fatura" : "e-Fatura";
  const info: [string, string][] = [
    ["Özelleştirme No", "TR1.2"],
    ["Senaryo", invoice.profile],
    ["Fatura Tipi", invoice.typeCode],
    ["Fatura No", invoice.number],
    ["Fatura Tarihi", trDate(invoice.issueDate)],
    ["Düzenleme Saati", invoice.issueTime],
    ...(cur !== "TRY" ? [["Döviz Kuru", `1 ${cur} = ${invoice.exchangeRate.toLocaleString("tr-TR", { minimumFractionDigits: 4 })} TL`] as [string, string]] : []),
  ];
  const totals: [string, number][] = [
    ["Mal Hizmet Toplam Tutarı", invoice.totals.gross],
    ["Toplam İskonto", invoice.totals.discount],
    ...invoice.taxes.map((t) => [`Hesaplanan KDV (${pct(t.rate)})`, t.vat] as [string, number]),
    ["Vergiler Dahil Toplam Tutar", invoice.totals.payable],
    ["Ödenecek Tutar", invoice.totals.payable],
  ];
  return (
    <div className="overflow-x-auto rounded-lg border">
      <div data-testid="einvoice-preview" aria-label={`${EINVOICE_PROFILE_LABEL[invoice.profile]} önizlemesi`} className="relative min-w-[44rem] bg-paper p-8 font-sans text-[11px] text-paper-ink">
        <div aria-hidden className="pointer-events-none absolute inset-0 grid place-items-center overflow-hidden">
          <span className="-rotate-[28deg] text-7xl font-bold tracking-widest opacity-[0.07]">ÖNİZLEME</span>
        </div>
        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-4">
          <Party p={invoice.supplier} />
          <div className="px-4 text-center text-lg font-bold">{title}</div>
          <div />
        </div>
        <div className="mt-6 grid grid-cols-[1fr_auto] items-end gap-6">
          <div className="max-w-sm"><Party title="SAYIN" p={invoice.customer} /></div>
          <table className="border-collapse"><tbody>
            {info.map(([k, v]) => <tr key={k}><td className={`${cell} font-bold`}>{k}:</td><td className={`${cell} num`}>{v}</td></tr>)}
          </tbody></table>
        </div>
        <div className="mt-3"><b>ETTN:</b> <span className="num">{invoice.uuid}</span></div>
        <table className="mt-3 w-full border-collapse">
          <thead><tr>
            {["Sıra No", "Mal Hizmet", "Miktar", "Birim Fiyat", "İskonto Oranı", "İskonto Tutarı", "KDV Oranı", "KDV Tutarı", "Mal Hizmet Tutarı"].map((h) => <th key={h} className={`${cell} text-center font-bold`}>{h}</th>)}
          </tr></thead>
          <tbody>{invoice.lines.map((l) => (
            <tr key={l.no}>
              <td className={`${cell} num text-center`}>{l.no}</td>
              <td className={cell}>{l.name}{l.code && <span className="num opacity-70"> ({l.code})</span>}</td>
              <td className={`${cell} num whitespace-nowrap text-right`}>{qty(l.quantity)} {unitName(l.unitCode)}</td>
              <td className={`${cell} num whitespace-nowrap text-right`}>{money(l.unitPrice, cur)}</td>
              <td className={`${cell} num whitespace-nowrap text-right`}>{l.discounts.map((d) => pct(d.rate)).join(" + ")}</td>
              <td className={`${cell} num whitespace-nowrap text-right`}>{l.discounts.length ? money(l.gross - l.net, cur) : ""}</td>
              <td className={`${cell} num text-right`}>{pct(l.vatRate)}</td>
              <td className={`${cell} num whitespace-nowrap text-right`}>{money(l.vat, cur)}</td>
              <td className={`${cell} num whitespace-nowrap text-right`}>{money(l.net, cur)}</td>
            </tr>
          ))}</tbody>
        </table>
        <div className="mt-3 flex justify-end">
          <table className="w-[21rem] border-collapse"><tbody>
            {totals.map(([k, v], i) => <tr key={k}><td className={`${cell} text-right font-bold`}>{k}</td><td className={`${cell} num text-right ${i === totals.length - 1 ? "font-bold" : ""}`}>{money(v, cur)}</td></tr>)}
          </tbody></table>
        </div>
        <div className="mt-4 space-y-1 border border-paper-ink p-2">
          {invoice.notes.map((n, i) => <div key={i}><b>Not:</b> {n}</div>)}
        </div>
        <p className="mt-4 text-center text-[10px] opacity-70">Bu görüntü gönderim öncesi önizlemedir; mali mühür ve GİB onayı içermez, resmî belge yerine geçmez.</p>
      </div>
    </div>
  );
}
