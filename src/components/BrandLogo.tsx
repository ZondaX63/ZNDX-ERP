import { cn } from "@/lib/utils";

/** ZNDX monogram, using the shared sidebar theme colors. */
export function BrandMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" aria-hidden="true" className={cn("h-8 w-8 shrink-0", className)}>
      <rect width="64" height="64" rx="14" className="fill-sidebar-accent" />
      <path
        d="M14 17h36L14 47h36"
        fill="none"
        strokeWidth="5"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="stroke-sidebar-primary"
      />
      <circle cx="49" cy="17" r="3" className="fill-sidebar-foreground" />
    </svg>
  );
}

export function BrandLogo({ className }: { className?: string }) {
  return (
    <div className={cn("flex items-center gap-2", className)}>
      <BrandMark />
      <span className="text-lg font-semibold tracking-tight">
        ZNDX<span className="text-sidebar-primary"> ERP</span>
      </span>
    </div>
  );
}
