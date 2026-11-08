import type { LabelDTO } from "@/lib/board/types";
import { cn } from "@/lib/cn";

export function LabelChip({
  label,
  size = "sm",
  className,
}: {
  label: Pick<LabelDTO, "name" | "color">;
  size?: "xs" | "sm";
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex max-w-full items-center gap-1 rounded-full font-medium",
        size === "xs" ? "h-[18px] px-1.5 text-[11px]" : "h-6 px-2 text-xs",
        className,
      )}
      style={{
        background: `var(--label-${label.color}-bg)`,
        color: `var(--label-${label.color}-fg)`,
      }}
    >
      <span
        className="size-1.5 shrink-0 rounded-full"
        style={{ background: `var(--label-${label.color}-dot)` }}
        aria-hidden
      />
      <span className="truncate">{label.name}</span>
    </span>
  );
}
