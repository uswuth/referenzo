import { Switch as SwitchPrimitive } from "radix-ui";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

export function Switch({ className, ...props }: ComponentProps<typeof SwitchPrimitive.Root>) {
  return (
    <SwitchPrimitive.Root
      className={cn(
        "peer inline-flex h-[var(--rfz-switch-h)] w-[var(--rfz-switch-w)] shrink-0 cursor-pointer items-center rounded-[var(--rfz-radius-pill)] border border-transparent bg-[var(--rfz-surface-elevated)] transition-colors duration-[var(--rfz-duration-fast)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rfz-ring)] disabled:cursor-not-allowed disabled:opacity-50 data-[state=checked]:bg-[var(--rfz-primary)]",
        className,
      )}
      {...props}
    >
      <SwitchPrimitive.Thumb
        className={cn(
          "pointer-events-none block h-[var(--rfz-switch-thumb)] w-[var(--rfz-switch-thumb)] rounded-[var(--rfz-radius-pill)] bg-white shadow-sm transition-transform duration-[var(--rfz-duration-fast)] data-[state=checked]:translate-x-[var(--rfz-switch-translate)] data-[state=unchecked]:translate-x-0.5",
        )}
      />
    </SwitchPrimitive.Root>
  );
}
