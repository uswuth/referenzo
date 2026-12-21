import { cva, type VariantProps } from "class-variance-authority";
import type { HTMLAttributes } from "react";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-1 rounded-[var(--rfz-radius-pill)] border px-2.5 py-0.5 text-[11px] font-medium tracking-wide",
  {
    variants: {
      variant: {
        default:
          "border-[var(--rfz-border)] bg-[var(--rfz-surface-secondary)] text-[var(--rfz-fg-secondary)]",
        success:
          "border-[var(--rfz-success)]/30 bg-[var(--rfz-success-subtle)] text-[var(--rfz-success)]",
        warning:
          "border-[var(--rfz-warning)]/30 bg-[var(--rfz-warning-subtle)] text-[var(--rfz-warning)]",
        destructive:
          "border-[var(--rfz-destructive)]/30 bg-[var(--rfz-destructive-subtle)] text-[var(--rfz-destructive)]",
        info: "border-[var(--rfz-info)]/30 bg-[var(--rfz-info-subtle)] text-[var(--rfz-info)]",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  },
);

export interface BadgeProps
  extends HTMLAttributes<HTMLDivElement>, VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <div className={cn(badgeVariants({ variant }), className)} {...props} />;
}
