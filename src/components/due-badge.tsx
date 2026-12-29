import type * as React from "react"
import { cn } from "@/lib/utils"

export function DueBadge({
  count,
  className,
  ...props
}: React.ComponentProps<"span"> & { count: number }) {
  return (
    <span
      className={cn(
        "grid h-5 min-w-5 place-items-center rounded-full bg-destructive px-1 text-[11px] font-semibold leading-none text-background tabular-nums",
        className,
      )}
      {...props}
    >
      {count > 9 ? "9+" : count}
    </span>
  )
}
