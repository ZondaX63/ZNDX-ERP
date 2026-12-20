import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Shared page title bar: app label, title, optional badges and right-aligned actions. Wraps on narrow screens. */
export function PageHeader({
  eyebrow,
  title,
  badges,
  actions,
  className,
}: {
  eyebrow?: string;
  title: ReactNode;
  badges?: ReactNode;
  actions?: ReactNode;
  className?: string;
}) {
  return (
    <header
      className={cn(
        "print:hidden flex flex-wrap items-center justify-between gap-3 px-4 pb-3 pt-6 md:px-6",
        className,
      )}
    >
      <div className="min-w-0">
        {eyebrow && (
          <div className="text-xs font-medium text-muted-foreground">
            {eyebrow}
          </div>
        )}
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="break-words text-2xl font-semibold tracking-tight">{title}</h1>
          {badges}
        </div>
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}

/** Shared empty-state block for lists and panels. */
export function EmptyState({
  title,
  description,
  action,
  className,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-col items-center gap-2 rounded-lg border border-dashed bg-card px-6 py-10 text-center",
        className,
      )}
    >
      <p className="font-medium">{title}</p>
      {description && <p className="max-w-md text-sm text-muted-foreground">{description}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}
