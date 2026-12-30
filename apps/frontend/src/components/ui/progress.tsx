import { Progress as ProgressPrimitive } from "radix-ui";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

export function Progress({
  className,
  value,
  ...props
}: ComponentProps<typeof ProgressPrimitive.Root>) {
  return (
    <ProgressPrimitive.Root
      className={cn(
        "relative h-2 w-full overflow-hidden rounded-[var(--md-sys-shape-corner-full)] bg-[var(--md-sys-color-surface-container-highest)]",
        className,
      )}
      {...props}
    >
      <ProgressPrimitive.Indicator
        className="h-full w-full flex-1 rounded-[var(--md-sys-shape-corner-full)] bg-[var(--md-sys-color-primary)] transition-transform duration-[var(--md-sys-motion-duration-medium)] ease-[var(--md-sys-spring-effects)]"
        style={{ transform: `translateX(-${100 - (value ?? 0)}%)` }}
      />
    </ProgressPrimitive.Root>
  );
}
