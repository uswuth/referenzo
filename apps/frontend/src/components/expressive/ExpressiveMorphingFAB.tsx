import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from "react";
import { cn } from "@/lib/utils";

export interface ExpressiveMorphingFABProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  icon: ReactNode;
  label: string;
  extended?: boolean;
  tone?: "primary" | "secondary" | "tertiary";
}

const TONE_CLASSES = {
  primary:
    "bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)]",
  secondary:
    "bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)]",
  tertiary:
    "bg-[var(--md-sys-color-tertiary-container)] text-[var(--md-sys-color-on-tertiary-container)]",
} as const;

/**
 * Material 3 Expressive Morphing FAB.
 * Rests as a confident rounded square (or extended pill) and morphs corner
 * geometry smoothly on hover/press using non-overshooting --md-sys-ease-shape.
 */
export const ExpressiveMorphingFAB = forwardRef<HTMLButtonElement, ExpressiveMorphingFABProps>(
  ({ icon, label, extended = false, tone = "primary", className, type = "button", ...rest }, ref) => {
    return (
      <button
        ref={ref}
        type={type}
        aria-label={label}
        title={label}
        className={cn(
          "m3-interactive inline-flex cursor-pointer items-center justify-center shadow-[var(--md-sys-elevation-level-3)] hover:shadow-[var(--md-sys-elevation-level-4)] active:scale-[0.95] active:rounded-[var(--md-sys-shape-role-fab-pressed)]",
          extended
            ? "m3-shape-fab h-14 gap-2.5 px-5 hover:rounded-[var(--md-sys-shape-role-button)]"
            : "m3-shape-fab h-14 w-14 hover:rounded-[var(--md-sys-shape-role-button)]",
          TONE_CLASSES[tone],
          className,
        )}
        {...rest}
      >
        <span className="relative z-10 inline-flex shrink-0 items-center justify-center" aria-hidden="true">
          {icon}
        </span>
        {extended ? (
          <span className="relative z-10 m3-type-label-large whitespace-nowrap">{label}</span>
        ) : null}
      </button>
    );
  },
);

ExpressiveMorphingFAB.displayName = "ExpressiveMorphingFAB";
