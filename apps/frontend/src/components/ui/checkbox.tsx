import { Check } from "lucide-react";
import { Checkbox as CheckboxPrimitive } from "radix-ui";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

export function Checkbox({ className, ...props }: ComponentProps<typeof CheckboxPrimitive.Root>) {
  return (
    <CheckboxPrimitive.Root
      className={cn(
        "peer h-4 w-4 shrink-0 rounded-[var(--rfz-radius-sm)] border border-[var(--rfz-border-strong)] bg-[var(--rfz-input-bg)] text-[var(--rfz-primary-fg)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rfz-ring)] disabled:cursor-not-allowed disabled:opacity-50 data-[state=checked]:border-[var(--rfz-primary)] data-[state=checked]:bg-[var(--rfz-primary)]",
        className,
      )}
      {...props}
    >
      <CheckboxPrimitive.Indicator className="flex items-center justify-center text-current">
        <Check className="h-3 w-3 stroke-[2.5]" />
      </CheckboxPrimitive.Indicator>
    </CheckboxPrimitive.Root>
  );
}
