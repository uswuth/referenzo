import type { HTMLAttributes } from "react";
import { cn } from "@/lib/utils";

export type ExpressiveBadgeTone =
  | "neutral"
  | "primary"
  | "secondary"
  | "tertiary"
  | "success"
  | "warning"
  | "error"
  | "info";

export interface ExpressiveBadgeProps extends HTMLAttributes<HTMLSpanElement> {
  tone?: ExpressiveBadgeTone;
}

const TONE_CLASSES: Record<ExpressiveBadgeTone, string> = {
  neutral:
    "bg-[var(--md-sys-color-surface-container-highest)] text-[var(--md-sys-color-on-surface-variant)]",
  primary:
    "bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)]",
  secondary:
    "bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)]",
  tertiary:
    "bg-[var(--md-sys-color-tertiary-container)] text-[var(--md-sys-color-on-tertiary-container)]",
  success:
    "bg-[var(--md-sys-color-success-container)] text-[var(--md-sys-color-on-success-container)]",
  warning:
    "bg-[var(--md-sys-color-warning-container)] text-[var(--md-sys-color-on-warning-container)]",
  error:
    "bg-[var(--md-sys-color-error-container)] text-[var(--md-sys-color-on-error-container)]",
  info:
    "bg-[var(--md-sys-color-info-container)] text-[var(--md-sys-color-on-info-container)]",
};

export function ExpressiveBadge({
  tone = "neutral",
  className,
  children,
  ...rest
}: ExpressiveBadgeProps) {
  return (
    <span
      className={cn(
        "m3-shape-badge m3-type-label-small inline-flex shrink-0 items-center gap-1 px-2.5 py-0.5 whitespace-nowrap",
        TONE_CLASSES[tone],
        className,
      )}
      {...rest}
    >
      {children}
    </span>
  );
}
