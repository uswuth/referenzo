import { Fragment, useId } from "react";
import { cn } from "@/lib/utils";

export type MiniAgentVariant = "bot" | "spark" | "orb" | "chip";

export interface MiniAgentColors {
  primary: string;
  secondary: string;
  accent: string;
  background: string;
}

const defaultColors: MiniAgentColors = {
  primary: "var(--md-sys-color-primary)",
  secondary: "var(--md-sys-color-on-surface-variant)",
  accent: "var(--md-sys-color-surface-container-high)",
  background: "var(--md-sys-color-surface-container)",
};

export interface MiniAgentAvatarProps {
  variant?: MiniAgentVariant;
  colors?: Partial<MiniAgentColors>;
  animated?: boolean;
  label?: string;
  className?: string;
}

function BotFace({ c, id }: { c: MiniAgentColors; id: string }) {
  return (
    <g>
      <line x1="60" y1="26" x2="60" y2="40" stroke={c.accent} strokeWidth="4" strokeLinecap="round" />
      <circle cx="60" cy="22" r="6" fill={c.accent} className="aa-antenna" />
      <rect x="28" y="40" width="64" height="52" rx="16" fill={`url(#${id}-body)`} />
      <g className="aa-eyes">
        <rect x="42" y="58" width="10" height="14" rx="5" fill={c.accent} />
        <rect x="68" y="58" width="10" height="14" rx="5" fill={c.accent} />
      </g>
      <path d="M48 82 h24" stroke={c.accent} strokeWidth="4" strokeLinecap="round" className="aa-mouth" />
      <rect x="20" y="58" width="8" height="18" rx="4" fill={c.secondary} />
      <rect x="92" y="58" width="8" height="18" rx="4" fill={c.secondary} />
    </g>
  );
}

function SparkFace({ c, id }: { c: MiniAgentColors; id: string }) {
  return (
    <g>
      <path
        d="M60 22 C74 38 92 46 92 66 C92 86 78 100 60 100 C42 100 28 86 28 66 C28 46 46 38 60 22 Z"
        fill={`url(#${id}-body)`}
      />
      <g className="aa-eyes">
        <circle cx="48" cy="62" r="6" fill={c.accent} />
        <circle cx="72" cy="62" r="6" fill={c.accent} />
      </g>
      <path d="M48 78 Q60 88 72 78" stroke={c.accent} strokeWidth="4" fill="none" strokeLinecap="round" className="aa-mouth" />
      <circle cx="60" cy="12" r="4" fill={c.accent} className="aa-orbit" />
    </g>
  );
}

function OrbFace({ c, id }: { c: MiniAgentColors; id: string }) {
  return (
    <g>
      <circle cx="60" cy="62" r="40" fill={`url(#${id}-body)`} />
      <circle cx="60" cy="62" r="40" fill="none" stroke={c.accent} strokeWidth="2" opacity="0.5" />
      <g className="aa-eyes">
        <ellipse cx="46" cy="58" rx="6" ry="8" fill={c.accent} />
        <ellipse cx="74" cy="58" rx="6" ry="8" fill={c.accent} />
      </g>
      <path d="M46 76 Q60 84 74 76" stroke={c.accent} strokeWidth="4" fill="none" strokeLinecap="round" className="aa-mouth" />
      <g className="aa-orbit-spin">
        <circle cx="60" cy="12" r="4" fill={c.accent} />
      </g>
    </g>
  );
}

function ChipFace({ c, id }: { c: MiniAgentColors; id: string }) {
  return (
    <g>
      <rect x="26" y="34" width="68" height="60" rx="10" fill={`url(#${id}-body)`} />
      {[40, 52, 64, 76].map((x) => (
        <Fragment key={x}>
          <line x1={x} y1="34" x2={x} y2="24" stroke={c.accent} strokeWidth="4" strokeLinecap="round" />
          <line x1={x} y1="94" x2={x} y2="104" stroke={c.accent} strokeWidth="4" strokeLinecap="round" />
        </Fragment>
      ))}
      <path d="M34 62 h14 l6 -8 h18" stroke={c.accent} strokeWidth="3" fill="none" opacity="0.7" className="aa-trace" />
      <g className="aa-eyes">
        <rect x="40" y="52" width="12" height="10" rx="3" fill={c.accent} />
        <rect x="68" y="52" width="12" height="10" rx="3" fill={c.accent} />
      </g>
      <rect x="46" y="74" width="28" height="6" rx="3" fill={c.accent} opacity="0.8" className="aa-mouth" />
    </g>
  );
}

const faces: Record<MiniAgentVariant, typeof BotFace> = {
  bot: BotFace,
  spark: SparkFace,
  orb: OrbFace,
  chip: ChipFace,
};

/**
 * Custom animated SVG fallback avatar extracted from mini-agent-avatar.zip.
 * Uses Referenzo design tokens and honors both system and app reduced-motion settings.
 */
export function MiniAgentAvatar({
  variant = "bot",
  colors,
  animated = true,
  label = "MCP Connection",
  className,
}: MiniAgentAvatarProps) {
  const rawId = useId();
  const id = `rfz-aa-${rawId.replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const c = { ...defaultColors, ...colors };
  const Face = faces[variant];

  return (
    <svg
      viewBox="0 0 120 120"
      width="100%"
      height="100%"
      role="img"
      aria-label={label}
      data-slot="mini-agent-avatar"
      data-variant={variant}
      className={cn("block shrink-0", animated && "aa-animated", className)}
    >
      <defs>
        <radialGradient id={`${id}-bg`} cx="50%" cy="40%" r="70%">
          <stop offset="0%" stopColor={c.background} stopOpacity="0.85" />
          <stop offset="100%" stopColor={c.background} stopOpacity="0.2" />
        </radialGradient>
        <linearGradient id={`${id}-body`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={c.primary} />
          <stop offset="100%" stopColor={c.secondary} />
        </linearGradient>
      </defs>
      <circle cx="60" cy="62" r="56" fill={`url(#${id}-bg)`} />
      <Face c={c} id={id} />
    </svg>
  );
}
