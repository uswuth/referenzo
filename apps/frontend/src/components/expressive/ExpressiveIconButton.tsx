import { forwardRef, type ButtonHTMLAttributes } from "react";
import { cn } from "@/lib/utils";

export type ExpressiveIconButtonVariant = "standard" | "tonal" | "filled" | "outlined";
export type ExpressiveIconButtonSize = "sm" | "md" | "lg";

export interface ExpressiveIconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ExpressiveIconButtonVariant;
  size?: ExpressiveIconButtonSize;
  label: string;
}

const VARIANT_CLASSES: Record<ExpressiveIconButtonVariant, string> = {
  standard: "bg-transparent text-[var(--md-sys-color-on-surface-variant)]",
  tonal:
    "bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)]",
  filled: "bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)]",
  outlined:
    "bg-transparent text-[var(--md-sys-color-on-surface-variant)] ring-1 ring-inset ring-[var(--md-sys-color-outline-variant)]",
};

const SIZE_CLASSES: Record<ExpressiveIconButtonSize, string> = {
  sm: "h-8 w-8",
  md: "h-10 w-10",
  lg: "h-12 w-12",
};

export const ExpressiveIconButton = forwardRef<HTMLButtonElement, ExpressiveIconButtonProps>(
  (
    { variant = "standard", size = "md", label, className, type = "button", children, ...rest },
    ref,
  ) => (
    <button
      ref={ref}
      type={type}
      aria-label={label}
      title={label}
      className={cn(
        "m3-interactive m3-shape-button inline-flex shrink-0 cursor-pointer items-center justify-center active:scale-[0.94] active:rounded-[var(--md-sys-shape-role-button-pressed)]",
        VARIANT_CLASSES[variant],
        SIZE_CLASSES[size],
        className,
      )}
      {...rest}
    >
      <span className="relative z-10 inline-flex items-center justify-center">{children}</span>
    </button>
  ),
);

ExpressiveIconButton.displayName = "ExpressiveIconButton";
