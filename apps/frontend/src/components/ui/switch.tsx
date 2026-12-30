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
        "peer group/switch relative inline-flex shrink-0 cursor-pointer items-center rounded-[var(--md-sys-shape-corner-full)] border-2 border-[var(--md-sys-color-outline)] bg-[var(--md-sys-color-surface-container-highest)] outline-none transition-[background-color,border-color] duration-[var(--md-sys-motion-duration-short)] ease-[var(--md-sys-spring-effects)] after:absolute after:-inset-x-2 after:-inset-y-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--md-sys-color-focus-ring)] disabled:cursor-not-allowed disabled:opacity-40 data-[state=checked]:border-[var(--md-sys-color-primary)] data-[state=checked]:bg-[var(--md-sys-color-primary)] data-[size=default]:h-7 data-[size=default]:w-12 data-[size=sm]:h-5 data-[size=sm]:w-9",
        className,
      )}
      {...props}
    >
      <SwitchPrimitive.Thumb
        data-slot="switch-thumb"
        className="pointer-events-none block rounded-[var(--md-sys-shape-corner-full)] bg-[var(--md-sys-color-outline)] ring-0 transition-[transform,background-color,width,height] duration-[var(--md-sys-motion-duration-short)] ease-[var(--md-sys-spring-spatial)] data-[state=checked]:bg-[var(--md-sys-color-on-primary)] group-data-[size=default]/switch:size-4 group-data-[size=default]/switch:data-[state=checked]:size-5 group-data-[size=sm]/switch:size-3 data-[state=unchecked]:translate-x-1 group-data-[size=default]/switch:data-[state=checked]:translate-x-[22px] group-data-[size=sm]/switch:data-[state=checked]:translate-x-[17px]"
      />
    </SwitchPrimitive.Root>
  );
}

export { Switch };
