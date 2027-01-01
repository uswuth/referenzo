import { Tabs as TabsPrimitive } from "radix-ui";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

export const Tabs = TabsPrimitive.Root;

/**
 * M3 Expressive Connected Button Group tabs:
 * Unselected tabs render as soft rounded-rectangle segments; the active tab
 * spring-morphs into a full pill in bold primary-container tone.
 */
export function TabsList({ className, ...props }: ComponentProps<typeof TabsPrimitive.List>) {
  return (
    <TabsPrimitive.List
      className={cn(
        "inline-flex flex-wrap items-center gap-1 rounded-[var(--md-sys-shape-corner-full)] bg-transparent p-0 text-[var(--md-sys-color-on-surface-variant)]",
        className,
      )}
      {...props}
    />
  );
}

export function TabsTrigger({
  className,
  ...props
}: ComponentProps<typeof TabsPrimitive.Trigger>) {
  return (
    <TabsPrimitive.Trigger
      className={cn(
        "inline-flex h-10 cursor-pointer items-center justify-center whitespace-nowrap rounded-[var(--md-sys-shape-corner-small)] bg-[var(--md-sys-color-surface-container-high)] px-4 text-xs font-semibold transition-[background-color,color,border-radius,transform] duration-[var(--md-sys-motion-duration-short)] ease-[var(--md-sys-ease-shape)] hover:bg-[var(--md-sys-color-surface-container-highest)] hover:text-[var(--md-sys-color-on-surface)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--md-sys-color-focus-ring)] disabled:pointer-events-none disabled:opacity-40 active:scale-[0.96] data-[state=active]:rounded-[var(--md-sys-shape-corner-full)] data-[state=active]:bg-[var(--md-sys-color-primary)] data-[state=active]:text-[var(--md-sys-color-on-primary)]",
        className,
      )}
      {...props}
    />
  );
}

export function TabsContent({
  className,
  ...props
}: ComponentProps<typeof TabsPrimitive.Content>) {
  return (
    <TabsPrimitive.Content
      className={cn(
        "mt-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--md-sys-color-focus-ring)]",
        className,
      )}
      {...props}
    />
  );
}
