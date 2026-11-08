import { cn } from "@/lib/cn";

/** Replace this mark and product name to rebrand. */
export const PRODUCT_NAME = "Kanban";

export function LogoMark({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "grid size-7 place-items-center rounded-lg bg-primary text-primary-foreground shadow-xs",
        className,
      )}
      aria-hidden
    >
      <svg viewBox="0 0 16 16" className="size-4" fill="currentColor">
        <rect x="2" y="2.5" width="3.2" height="11" rx="1.2" />
        <rect x="6.4" y="2.5" width="3.2" height="7" rx="1.2" opacity="0.85" />
        <rect x="10.8" y="2.5" width="3.2" height="9" rx="1.2" opacity="0.7" />
      </svg>
    </span>
  );
}

export function Logo({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2 text-[15px] font-semibold tracking-tight", className)}>
      <LogoMark />
      {PRODUCT_NAME}
    </span>
  );
}
