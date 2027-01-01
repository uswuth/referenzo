import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from "react";
import { cn } from "@/lib/utils";

export type ExpressiveButtonVariant =
  | "filled"
  | "tonal"
  | "tertiary"
  | "outlined"
  | "text"
  | "danger";

export type ExpressiveButtonSize = "sm" | "md" | "lg" | "xl";
export type ExpressiveButtonShape = "pill" | "squircle" | "rounded";

export interface ExpressiveButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ExpressiveButtonVariant;
  size?: ExpressiveButtonSize;
  shape?: ExpressiveButtonShape;
  leadingIcon?: ReactNode;
  trailingIcon?: ReactNode;
  loading?: boolean;
}

const VARIANT_CLASSES: Record<ExpressiveButtonVariant, string> = {
  filled:
    "bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)]",
  tonal:
    "bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)]",
  tertiary:
    "bg-[var(--md-sys-color-tertiary-container)] text-[var(--md-sys-color-on-tertiary-container)]",
  outlined:
    "bg-transparent text-[var(--md-sys-color-on-surface)] ring-1 ring-inset ring-[var(--md-sys-color-outline)]",
  text:
    "bg-transparent text-[var(--md-sys-color-primary)]",
  danger:
    "bg-[var(--md-sys-color-error-container)] text-[var(--md-sys-color-on-error-container)]",
};

const SIZE_CLASSES: Record<ExpressiveButtonSize, string> = {
  sm: "h-9 px-4 text-xs gap-1.5",
  md: "h-11 px-6 text-sm gap-2",
  lg: "h-13 px-7 text-sm gap-2.5",
  xl: "h-14 px-8 text-base gap-3 font-bold",
};

const SHAPE_CLASSES: Record<ExpressiveButtonShape, string> = {
  pill: "m3-shape-button active:rounded-[var(--md-sys-shape-role-button-pressed)]",
  squircle: "m3-shape-field active:rounded-[var(--md-sys-shape-role-chip)]",
  rounded: "m3-shape-card active:rounded-[var(--md-sys-shape-role-chip)]",
};

export const ExpressiveButton = forwardRef<HTMLButtonElement, ExpressiveButtonProps>(
  (
    {
      variant = "filled",
      size = "md",
      shape = "pill",
      leadingIcon,
      trailingIcon,
      loading = false,
      disabled,
      className,
      children,
      type = "button",
      ...rest
    },
    ref,
  ) => {
    const isDisabled = disabled || loading;

    return (
      <button
        ref={ref}
        type={type}
        disabled={isDisabled}
        aria-busy={loading || undefined}
        className={cn(
          "m3-interactive inline-flex shrink-0 cursor-pointer items-center justify-center font-semibold tracking-[0.01em] whitespace-nowrap select-none active:scale-[0.97]",
          SHAPE_CLASSES[shape],
          VARIANT_CLASSES[variant],
          SIZE_CLASSES[size],
          isDisabled && "cursor-not-allowed",
          className,
        )}
        {...rest}
      >
        {leadingIcon ? (
          <span className="relative z-10 inline-flex shrink-0 items-center" aria-hidden="true">
            {leadingIcon}
          </span>
        ) : null}
        <span className="relative z-10 inline-flex items-center">{children}</span>
        {trailingIcon ? (
          <span className="relative z-10 inline-flex shrink-0 items-center" aria-hidden="true">
            {trailingIcon}
          </span>
        ) : null}
      </button>
    );
  },
);

ExpressiveButton.displayName = "ExpressiveButton";
