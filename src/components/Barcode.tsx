import { useEffect, useRef, useState } from "react";

/** CODE128 barkod. viewBox ile ölçeklenir; çizgiler tam modül genişliğinde ve keskin kenarlı kalır (termal yazıcı). */
export function Barcode({ value }: { value: string }) {
  const ref = useRef<SVGSVGElement>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    let active = true;
    import("jsbarcode").then(({ default: barcode }) => {
      const svg = ref.current;
      if (!svg || !active) return;
      try {
        barcode(svg, value, { format: "CODE128", height: 44, width: 2, margin: 10, marginTop: 2, marginBottom: 2, displayValue: true, fontSize: 16, textMargin: 1, background: "#ffffff", lineColor: "#000000" });
        const w = parseFloat(svg.getAttribute("width") ?? "0"), h = parseFloat(svg.getAttribute("height") ?? "0");
        if (w && h) svg.setAttribute("viewBox", `0 0 ${w} ${h}`);
        setError(false);
      } catch { setError(true); }
    });
    return () => { active = false; };
  }, [value]);
  return error ? <span className="text-xs text-destructive">Barkod oluşturulamadı</span> : <svg ref={ref} shapeRendering="crispEdges" className="h-auto max-h-16 max-w-full" aria-label={`Barkod ${value}`} />;
}
