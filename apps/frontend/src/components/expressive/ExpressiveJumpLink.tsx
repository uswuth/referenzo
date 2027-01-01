import { ArrowUpRight } from "lucide-react";
import { forwardRef, type ButtonHTMLAttributes } from "react";
import { cn } from "@/lib/utils";
import { ExpressiveShape } from "./shapes";

export type JumpLinkAffordance = "circle-to-squircle" | "sunburst" | "pill";
export type JumpLinkTone = "primary" | "on-container" | "surface";

export interface ExpressiveJumpLinkProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  affordance?: JumpLinkAffordance;
  tone?: JumpLinkTone;
  underline?: boolean;
}

const TONE_TEXT: Record<JumpLinkTone, string> = {
  primary: "text-[var(--md-sys-color-primary)]",
  "on-container": "text-[var(--md-sys-color-on-primary-container)]",
  surface: "text-[var(--md-sys-color-on-surface)]",
};

const TONE_BADGE: Record<JumpLinkTone, string> = {
  primary: "bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)]",
  "on-container": "bg-[var(--md-sys-color-surface-container-lowest)] text-[var(--md-sys-color-primary)]",
  surface: "bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)]",
};

/**
 * Signature Material 3 Expressive JumpLink.
 * At rest it reads as calm editorial text; on hover/focus an expressive
 * trailing shape container reveals/morphs around the arrow with zero layout shift.
 */
export const ExpressiveJumpLink = forwardRef<HTMLButtonElement, ExpressiveJumpLinkProps>(
  (
    {
      affordance = "circle-to-squircle",
      tone = "primary",
      underline = true,
      className,
      children,
      type = "button",
      ...rest
    },
    ref,
  ) => {
    return (
      <button
        ref={ref}
        type={type}
        className={cn(
          "group/jump m3-focus-ring inline-flex cursor-pointer items-center gap-2.5 py-1.5 text-sm font-semibold tracking-[0.01em] whitespace-nowrap select-none disabled:cursor-not-allowed disabled:opacity-[var(--md-sys-state-disabled-content-opacity)]",
          TONE_TEXT[tone],
          className,
        )}
        {...rest}
      >
        <span className="relative">
          {children}
          {underline ? (
            <span
              aria-hidden="true"
              className="absolute inset-x-0 -bottom-0.5 h-[1.5px] origin-left scale-x-0 rounded-full bg-current transition-transform duration-[var(--md-sys-motion-duration-medium)] ease-[var(--md-sys-ease-shape)] group-hover/jump:scale-x-100 group-focus-visible/jump:scale-x-100"
            />
          ) : null}
        </span>

        <span
          aria-hidden="true"
          className={cn(
            "relative inline-flex h-7 w-7 shrink-0 items-center justify-center transition-[transform,border-radius,background-color] duration-[var(--md-sys-motion-duration-medium)] ease-[var(--md-sys-ease-shape)]",
            affordance === "circle-to-squircle" &&
              "rounded-full opacity-80 group-hover/jump:scale-110 group-hover/jump:rounded-[10px] group-hover/jump:opacity-100 group-focus-visible/jump:rounded-[10px] group-focus-visible/jump:opacity-100",
            affordance === "pill" &&
              "w-8 rounded-full opacity-80 group-hover/jump:w-10 group-hover/jump:opacity-100 group-focus-visible/jump:w-10",
            affordance === "sunburst" &&
              "opacity-85 group-hover/jump:scale-115 group-hover/jump:opacity-100",
            affordance !== "sunburst" && TONE_BADGE[tone],
          )}
        >
          {affordance === "sunburst" ? (
            <ExpressiveShape
              shape="sunburst"
              tone={tone === "on-container" ? "surface-high" : "primary-container"}
              className="absolute inset-0 h-full w-full transition-transform duration-[var(--md-sys-motion-duration-long)] ease-[var(--md-sys-ease-shape)] group-hover/jump:rotate-45"
            />
          ) : null}
          <ArrowUpRight className="relative z-10 h-3.5 w-3.5 transition-transform duration-[var(--md-sys-motion-duration-medium)] ease-[var(--md-sys-ease-shape)] group-hover/jump:translate-x-[1px] group-hover/jump:-translate-y-[1px]" />
        </span>
      </button>
    );
  },
);

ExpressiveJumpLink.displayName = "ExpressiveJumpLink";
