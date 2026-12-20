import { cn } from "@/lib/utils";

/** ZNDX monogram, using the shared sidebar theme colors. */
export function BrandMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" aria-hidden="true" className={cn("h-8 w-8 shrink-0", className)}>
      <path d="M12 12h40v10L28 42h24v10H12V42l24-20H12z" className="fill-primary" />
      <path d="M12 12h40L36 22H12z" className="fill-primary-foreground opacity-20" />
    </svg>
  );
}

export function BrandLogo({ className }: { className?: string }) {
  return (
    <div className={cn("flex items-center gap-2", className)}>
      <BrandMark />
      <span className="text-lg font-bold tracking-tight whitespace-nowrap">
        ZNDX<span className="text-primary"> ERP</span>
      </span>
    </div>
  );
}
