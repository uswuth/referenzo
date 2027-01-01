import type { HTMLAttributes } from "react";
import { cn } from "@/lib/utils";

export type ExpressiveCardSurface = "low" | "container" | "high" | "highest" | "expressive";
export type ExpressiveCardRadius = "default" | "expressive" | "panel";

export interface ExpressiveCardProps extends HTMLAttributes<HTMLDivElement> {
  surface?: ExpressiveCardSurface;
  radius?: ExpressiveCardRadius;
  interactive?: boolean;
}

const SURFACE_CLASSES: Record<ExpressiveCardSurface, string> = {
  low: "m3-surface-low",
  container: "m3-surface-container",
  high: "m3-surface-high",
  highest: "m3-surface-highest",
  expressive: "m3-surface-expressive",
};

const RADIUS_CLASSES: Record<ExpressiveCardRadius, string> = {
  default: "m3-shape-card",
  expressive: "m3-shape-card-expressive",
  panel: "m3-shape-panel",
};

export function ExpressiveCard({
  surface = "low",
  radius = "default",
  interactive = false,
  className,
  children,
  ...rest
}: ExpressiveCardProps) {
  return (
    <div
      className={cn(
        SURFACE_CLASSES[surface],
        RADIUS_CLASSES[radius],
        "p-5",
        interactive && "m3-interactive cursor-pointer hover:shadow-[var(--md-sys-elevation-level-2)]",
        className,
      )}
      {...rest}
    >
      {children}
    </div>
  );
}
