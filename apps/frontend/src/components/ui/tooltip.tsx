import { Tooltip as TooltipPrimitive } from "radix-ui";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

export const TooltipProvider = TooltipPrimitive.Provider;
export const Tooltip = TooltipPrimitive.Root;
export const TooltipTrigger = TooltipPrimitive.Trigger;

export function TooltipContent({
  className,
  sideOffset = 6,
  ...props
}: ComponentProps<typeof TooltipPrimitive.Content>) {
  return (
    <TooltipPrimitive.Portal>
      <TooltipPrimitive.Content
        sideOffset={sideOffset}
        className={cn(
          "rfz-mica-floating z-50 overflow-hidden rounded-[var(--rfz-radius-sm)] border border-[var(--rfz-border-strong)] px-2.5 py-1 text-xs text-[var(--rfz-fg)] shadow-[var(--rfz-shadow-md)]",
          className,
        )}
        {...props}
      />
    </TooltipPrimitive.Portal>
  );
}
