import { Command as CommandPrimitive } from "cmdk";
import { Search } from "lucide-react";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

export function Command({ className, ...props }: ComponentProps<typeof CommandPrimitive>) {
  return (
    <CommandPrimitive
      className={cn(
        "m3-surface-glass m3-surface-glass--high flex w-full flex-col overflow-hidden rounded-[var(--md-sys-shape-corner-medium)] border text-[var(--md-sys-color-on-surface)] shadow-[var(--md-sys-elevation-level-2)]",
        className,
      )}
      {...props}
    />
  );
}

export function CommandInput({
  className,
  ...props
}: ComponentProps<typeof CommandPrimitive.Input>) {
  return (
    <div className="flex items-center gap-2 border-b border-[var(--md-sys-color-outline-variant)] px-3">
      <Search className="h-3.5 w-3.5 shrink-0 text-[var(--md-sys-color-on-surface-variant)]" />
      <CommandPrimitive.Input
        className={cn(
          "flex h-10 w-full bg-transparent text-xs text-[var(--md-sys-color-on-surface)] placeholder:text-[var(--md-sys-color-on-surface-variant)]/70 outline-none",
          className,
        )}
        {...props}
      />
    </div>
  );
}

export function CommandList({ className, ...props }: ComponentProps<typeof CommandPrimitive.List>) {
  return (
    <CommandPrimitive.List className={cn("max-h-56 overflow-y-auto p-1", className)} {...props} />
  );
}

export function CommandEmpty({
  className,
  ...props
}: ComponentProps<typeof CommandPrimitive.Empty>) {
  return (
    <CommandPrimitive.Empty
      className={cn("py-4 text-center text-xs text-[var(--md-sys-color-on-surface-variant)]", className)}
      {...props}
    />
  );
}

export function CommandItem({ className, ...props }: ComponentProps<typeof CommandPrimitive.Item>) {
  return (
    <CommandPrimitive.Item
      className={cn(
        "relative flex cursor-pointer select-none items-center justify-between rounded-[var(--md-sys-shape-corner-extra-small)] px-2.5 py-1.5 text-xs outline-none data-[selected=true]:bg-[var(--md-sys-color-secondary-container)] data-[selected=true]:text-[var(--md-sys-color-on-secondary-container)]",
        className,
      )}
      {...props}
    />
  );
}
