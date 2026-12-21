import type { HTMLAttributes } from "react";
import { cn } from "@/lib/utils";

export function Card({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        "rounded-[var(--rfz-radius-panel)] border border-[var(--rfz-border)] bg-[var(--rfz-surface-primary)] text-[var(--rfz-fg)] shadow-[var(--rfz-shadow-sm)] transition-[border-radius,padding,background-color] duration-[var(--rfz-duration-layout)] ease-[var(--rfz-ease-standard)]",
        className,
      )}
      {...props}
    />
  );
}

export function CardHeader({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn("flex flex-col space-y-1 p-[var(--rfz-panel-padding)]", className)}
      {...props}
    />
  );
}

export function CardTitle({ className, ...props }: HTMLAttributes<HTMLHeadingElement>) {
  return (
    <h3
      className={cn("text-sm font-semibold leading-none tracking-tight text-[var(--rfz-fg)]", className)}
      {...props}
    />
  );
}

export function CardDescription({ className, ...props }: HTMLAttributes<HTMLParagraphElement>) {
  return <p className={cn("text-xs text-[var(--rfz-fg-muted)]", className)} {...props} />;
}

export function CardContent({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn("p-[var(--rfz-panel-padding)] pt-0", className)} {...props} />
  );
}
