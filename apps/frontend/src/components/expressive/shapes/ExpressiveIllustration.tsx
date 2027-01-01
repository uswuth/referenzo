import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { ExpressiveShape } from "./ExpressiveShape";
import type { ExpressiveShapeKind } from "./shapePaths";

export type IllustrationVariant = "spaces" | "directives" | "graph" | "agents";

interface IllustrationConfig {
  backdrop: ExpressiveShapeKind;
  accentLeft: ExpressiveShapeKind;
  accentRight: ExpressiveShapeKind;
  center: ExpressiveShapeKind;
}

const VARIANT_CONFIG: Record<IllustrationVariant, IllustrationConfig> = {
  spaces: {
    backdrop: "cookie",
    accentLeft: "pill",
    accentRight: "sunburst",
    center: "squircle",
  },
  directives: {
    backdrop: "flower",
    accentLeft: "gem",
    accentRight: "bun",
    center: "arch",
  },
  graph: {
    backdrop: "clover",
    accentLeft: "squircle",
    accentRight: "soft-burst",
    center: "cookie",
  },
  agents: {
    backdrop: "soft-burst",
    accentLeft: "clover",
    accentRight: "gem",
    center: "pill",
  },
};

export interface ExpressiveIllustrationProps {
  variant?: IllustrationVariant;
  icon?: ReactNode;
  size?: "sm" | "md" | "lg";
  className?: string;
}

const SIZE_CLASSES = {
  sm: "h-24 w-28",
  md: "h-36 w-44",
  lg: "h-48 w-56",
} as const;

/**
 * Token-driven organic illustration composition for empty states, onboarding,
 * and feature headers. Uses layered M3 Expressive shapes with no hardcoded colors.
 */
export function ExpressiveIllustration({
  variant = "spaces",
  icon,
  size = "md",
  className,
}: ExpressiveIllustrationProps) {
  const cfg = VARIANT_CONFIG[variant];

  return (
    <div
      className={cn(
        "relative flex items-center justify-center select-none",
        SIZE_CLASSES[size],
        className,
      )}
      aria-hidden="true"
    >
      <ExpressiveShape
        shape={cfg.backdrop}
        tone="surface-high"
        className="absolute inset-0 h-full w-full scale-95 opacity-90"
      />
      <ExpressiveShape
        shape={cfg.accentLeft}
        tone="tertiary-container"
        className="absolute bottom-2 left-2 h-[42%] w-[42%] -rotate-12"
      />
      <ExpressiveShape
        shape={cfg.accentRight}
        tone="secondary-container"
        className="absolute right-2 top-2 h-[38%] w-[38%] rotate-12"
      />
      <div className="relative z-10 flex h-[54%] w-[54%] items-center justify-center">
        <ExpressiveShape
          shape={cfg.center}
          tone="primary-container"
          className="absolute inset-0 h-full w-full"
        />
        {icon ? (
          <span className="relative z-10 flex items-center justify-center text-[var(--md-sys-color-on-primary-container)]">
            {icon}
          </span>
        ) : null}
      </div>
    </div>
  );
}
