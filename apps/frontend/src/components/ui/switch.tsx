import { Switch as SwitchPrimitive } from "radix-ui";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

function Switch({
  className,
  size = "default",
  ...props
}: ComponentProps<typeof SwitchPrimitive.Root> & {
  size?: "sm" | "default";
}) {
  return (
    <SwitchPrimitive.Root
      data-slot="switch"
      data-size={size}
      className={cn(
        "peer group/switch relative inline-flex shrink-0 cursor-pointer items-center rounded-[var(--rfz-radius-pill)] border border-transparent bg-[var(--rfz-surface-elevated)] outline-none transition-all duration-[var(--rfz-duration-fast)] after:absolute after:-inset-x-3 after:-inset-y-2 focus-visible:border-[var(--rfz-ring)] focus-visible:ring-2 focus-visible:ring-[var(--rfz-ring)]/30 disabled:cursor-not-allowed disabled:opacity-50 data-[state=checked]:bg-[var(--rfz-primary)] data-[size=default]:h-[var(--rfz-switch-h)] data-[size=default]:w-[var(--rfz-switch-w)] data-[size=sm]:h-[16px] data-[size=sm]:w-[28px]",
        className,
      )}
      {...props}
    >
      <SwitchPrimitive.Thumb
        data-slot="switch-thumb"
        className="pointer-events-none block rounded-[var(--rfz-radius-pill)] bg-white ring-0 transition-transform duration-[var(--rfz-duration-fast)] group-data-[size=default]/switch:size-[var(--rfz-switch-thumb)] group-data-[size=sm]/switch:size-3 data-[state=unchecked]:translate-x-[1px] group-data-[size=default]/switch:data-[state=checked]:translate-x-[calc(var(--rfz-switch-translate)+1px)] group-data-[size=sm]/switch:data-[state=checked]:translate-x-[13px]"
      />
    </SwitchPrimitive.Root>
  );
}

export { Switch };
