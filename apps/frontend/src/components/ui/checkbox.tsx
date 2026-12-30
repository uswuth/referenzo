import { Check } from "lucide-react";
import { Checkbox as CheckboxPrimitive } from "radix-ui";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

export function Checkbox({ className, ...props }: ComponentProps<typeof CheckboxPrimitive.Root>) {
  return (
    <CheckboxPrimitive.Root
      className={cn(
        "peer h-[18px] w-[18px] shrink-0 rounded-[2px] border-2 border-[var(--md-sys-color-on-surface-variant)] bg-transparent text-[var(--md-sys-color-on-primary)] transition-[background-color,border-color] duration-[var(--md-sys-motion-duration-short)] ease-[var(--md-sys-spring-effects)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--md-sys-color-focus-ring)] disabled:cursor-not-allowed disabled:opacity-40 data-[state=checked]:border-[var(--md-sys-color-primary)] data-[state=checked]:bg-[var(--md-sys-color-primary)]",
        className,
      )}
      {...props}
    >
      <CheckboxPrimitive.Indicator className="flex items-center justify-center text-current">
        <Check className="h-3.5 w-3.5 stroke-[2.75]" />
      </CheckboxPrimitive.Indicator>
    </CheckboxPrimitive.Root>
  );
}
