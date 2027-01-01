import { cva, type VariantProps } from "class-variance-authority";
import type { HTMLAttributes } from "react";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-1 rounded-[var(--md-sys-shape-corner-full)] px-2.5 py-0.5 text-[11px] font-bold tracking-wide",
  {
    variants: {
      variant: {
        default:
          "bg-[var(--md-sys-color-surface-container-highest)] text-[var(--md-sys-color-on-surface-variant)]",
        primary:
          "bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)]",
        success:
          "bg-[var(--md-sys-color-success-container)] text-[var(--md-sys-color-on-success-container)]",
        warning:
          "bg-[var(--md-sys-color-warning-container)] text-[var(--md-sys-color-on-warning-container)]",
        destructive:
          "bg-[var(--md-sys-color-error-container)] text-[var(--md-sys-color-on-error-container)]",
        info: "bg-[var(--md-sys-color-info-container)] text-[var(--md-sys-color-on-info-container)]",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  },
);

export interface BadgeProps
  extends HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <div className={cn(badgeVariants({ variant }), className)} {...props} />;
}
