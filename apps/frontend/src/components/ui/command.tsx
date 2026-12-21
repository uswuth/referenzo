import { Command as CommandPrimitive } from "cmdk";
import { Search } from "lucide-react";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

export function Command({ className, ...props }: ComponentProps<typeof CommandPrimitive>) {
  return (
    <CommandPrimitive
      className={cn(
        "rfz-mica-floating flex w-full flex-col overflow-hidden rounded-[var(--rfz-radius-popover)] border border-[var(--rfz-border-strong)] text-[var(--rfz-fg)] shadow-[var(--rfz-shadow-md)]",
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
    <div className="flex items-center gap-2 border-b border-[var(--rfz-border)] px-3">
      <Search className="h-3.5 w-3.5 shrink-0 text-[var(--rfz-fg-muted)]" />
      <CommandPrimitive.Input
        className={cn(
          "flex h-[var(--rfz-row-height)] w-full bg-transparent text-xs text-[var(--rfz-fg)] placeholder:text-[var(--rfz-fg-subtle)] outline-none",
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
      className={cn("py-4 text-center text-xs text-[var(--rfz-fg-muted)]", className)}
      {...props}
    />
  );
}

export function CommandItem({ className, ...props }: ComponentProps<typeof CommandPrimitive.Item>) {
  return (
    <CommandPrimitive.Item
      className={cn(
        "relative flex cursor-pointer select-none items-center justify-between rounded-[var(--rfz-radius-sm)] px-2.5 py-1.5 text-xs outline-none data-[selected=true]:bg-[var(--rfz-selection)] data-[selected=true]:text-[var(--rfz-fg)]",
        className,
      )}
      {...props}
    />
  );
}
