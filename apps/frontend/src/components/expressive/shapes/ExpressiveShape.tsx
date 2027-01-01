import type { SVGProps } from "react";
import { cn } from "@/lib/utils";
import {
  EXPRESSIVE_SHAPE_PATHS,
  type ExpressiveShapeKind,
  type ExpressiveShapeTone,
} from "./shapePaths";

const TONE_FILL: Record<ExpressiveShapeTone, string> = {
  current: "currentColor",
  primary: "var(--md-sys-color-primary)",
  "primary-container": "var(--md-sys-color-primary-container)",
  secondary: "var(--md-sys-color-secondary)",
  "secondary-container": "var(--md-sys-color-secondary-container)",
  tertiary: "var(--md-sys-color-tertiary)",
  "tertiary-container": "var(--md-sys-color-tertiary-container)",
  "surface-high": "var(--md-sys-color-surface-container-high)",
  "surface-highest": "var(--md-sys-color-surface-container-highest)",
};

export interface ExpressiveShapeProps extends Omit<SVGProps<SVGSVGElement>, "fill"> {
  shape: ExpressiveShapeKind;
  tone?: ExpressiveShapeTone;
  morphStyle?: boolean;
}

/**
 * Authoritative Material 3 Expressive organic SVG shape primitive.
 * Automatically adapts to light/dark themes and all Referenzo seed presets.
 */
export function ExpressiveShape({
  shape,
  tone = "current",
  morphStyle = true,
  className,
  style,
  ...rest
}: ExpressiveShapeProps) {
  return (
    <svg
      viewBox="0 0 100 100"
      className={cn("shrink-0", className)}
      style={style}
      aria-hidden="true"
      {...rest}
    >
      <path
        d={EXPRESSIVE_SHAPE_PATHS[shape]}
        fill={TONE_FILL[tone]}
        style={
          morphStyle
            ? {
                transition:
                  "d var(--md-sys-motion-duration-long) var(--md-sys-ease-shape), fill var(--md-sys-motion-duration-medium) var(--md-sys-spring-effects)",
              }
            : undefined
        }
      />
    </svg>
  );
}
