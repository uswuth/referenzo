import { useRef, useState, type CSSProperties, type MouseEvent } from "react";
import { M3Shape, type M3ShapeKind } from "../shared/m3/M3Shapes";
import "./warm-wordmark.css";

/** Original brand palette extracted directly from 1 · Warm wordmark-html.zip */
export const WARM_TERRACOTTA = "#A8492F";
export const WARM_IVORY = "#F3EDE4";
export const WARM_INK = "#1D1B20";

export type WarmTone = "dynamic" | "ivory" | "terracotta" | "ink" | "mono";
export type WarmVariant = "horizontal" | "stacked" | "symbol" | "wordmark";
export type WarmAnimate = "none" | "micro" | "reveal" | "loading" | "outro";

function resolveColor(tone: WarmTone) {
  if (tone === "dynamic") return "var(--md-sys-color-primary, #A8492F)";
  if (tone === "ivory") return WARM_IVORY;
  if (tone === "terracotta") return WARM_TERRACOTTA;
  if (tone === "ink") return WARM_INK;
  return "currentColor";
}

const POP_SHAPES: M3ShapeKind[] = ["pill", "clover", "arch", "cookie", "sunburst"];

/**
 * Exact untouched SVG paths from uploaded `1 · Warm wordmark-html.zip`
 * Preserved as the historical/design reference so comparisons stay exact.
 * Supports optional dynamic M3 color engine `tone` and click-to-pop M3 shape bursts.
 */
export function OriginalWarmWordmark({
  width = 480,
  color = WARM_IVORY,
  tone,
  interactive = false,
}: {
  width?: number;
  color?: string;
  tone?: WarmTone;
  interactive?: boolean;
}) {
  const height = Math.round((width * 220) / 1320);
  const resolvedFill = tone ? resolveColor(tone) : color;
  const [bursts, setBursts] = useState<BurstPiece[]>([]);
  const seq = useRef(0);

  const handleClickPop = (e: MouseEvent<HTMLSpanElement>) => {
    if (!interactive) return;
    const x = e.clientX;
    const y = e.clientY;
    const colors = [
      "var(--md-sys-color-primary)",
      "var(--md-sys-color-tertiary)",
      "var(--md-sys-color-secondary)",
      "var(--md-sys-color-primary-container)",
    ];
    const items: BurstPiece[] = Array.from({ length: 10 }).map((_, i) => {
      const angle = (Math.PI * 2 * i) / 10 + (Math.random() - 0.5) * 0.4;
      const dist = 62 + Math.random() * 68;
      return {
        id: ++seq.current,
        x,
        y,
        bx: Math.cos(angle) * dist,
        by: Math.sin(angle) * dist - 14,
        br: Math.round((Math.random() - 0.5) * 260),
        shape: POP_SHAPES[i % POP_SHAPES.length],
        color: colors[i % colors.length],
      };
    });
    setBursts((prev) => [...prev, ...items]);
    window.setTimeout(() => {
      const ids = new Set(items.map((b) => b.id));
      setBursts((prev) => prev.filter((p) => !ids.has(p.id)));
    }, 800);
  };

  const svg = (
    <svg
      width={width}
      height={height}
      viewBox="-10 -58 1316 220"
      fill={resolvedFill}
      fillRule="evenodd"
      role="img"
      aria-label="Referenzo wordmark"
      style={{
        overflow: "visible",
        flexShrink: 0,
        transition: "fill 320ms var(--md-sys-spring-effects)",
      }}
    >
      <path transform="translate(0 0)" d="M0 0H36L56 150H20ZM48 60L98 8L124 34L74 86Z" />
      <path transform="translate(132 0)" d="M0 75A75 75 0 0 1 150 75V90H0ZM37 62H113C109 46 94 35 75 35S41 46 37 62ZM0 90H38C42 105 57 115 76 115Q92 115 103 105L132 129Q110 150 75 150C35 150 5 125 0 90Z" />
      <path transform="translate(290 0)" d="M18 150V52H0V20H18V16C18-24 44-48 80-48H96V-12H80C64-12 54-2 54 16V20H92V52H54V150Z" />
      <path transform="translate(394 0)" d="M0 75A75 75 0 0 1 150 75V90H0ZM37 62H113C109 46 94 35 75 35S41 46 37 62ZM0 90H38C42 105 57 115 76 115Q92 115 103 105L132 129Q110 150 75 150C35 150 5 125 0 90Z" />
      <path transform="translate(552 0)" d="M0 0H36L56 150H20ZM48 60L98 8L124 34L74 86Z" />
      <path transform="translate(684 0)" d="M0 75A75 75 0 0 1 150 75V90H0ZM37 62H113C109 46 94 35 75 35S41 46 37 62ZM0 90H38C42 105 57 115 76 115Q92 115 103 105L132 129Q110 150 75 150C35 150 5 125 0 90Z" />
      <path transform="translate(842 0)" d="M0 150V75A75 75 0 0 1 150 75V150H114V75A39 39 0 0 0 36 75V150Z" />
      <path transform="translate(1000 0)" d="M0 0H134V34L52 116H134V150H0V116L82 34H0Z" />
      <path transform="translate(1142 0)" d="M0 75a75 75 0 1 0 150 0a75 75 0 1 0-150 0ZM36 75a39 39 0 1 0 78 0a39 39 0 1 0-78 0Z" />
    </svg>
  );

  if (!interactive) return svg;

  return (
    <span
      className="rfz-warm-wm-interactive"
      onClick={handleClickPop}
      style={{ display: "inline-flex", alignItems: "center" }}
    >
      {svg}
      {bursts.length > 0 ? (
        <span className="rfz-wm-burst-layer" aria-hidden="true">
          {bursts.map((b) => (
            <span
              key={b.id}
              className="rfz-wm-burst-shape"
              style={
                {
                  left: b.x,
                  top: b.y,
                  "--bx": `${b.bx}px`,
                  "--by": `${b.by}px`,
                  "--br": `${b.br}deg`,
                } as CSSProperties
              }
            >
              <M3Shape
                shape={b.shape}
                morphStyle={false}
                style={{ width: "100%", height: "100%", fill: b.color }}
              />
            </span>
          ))}
        </span>
      ) : null}
    </span>
  );
}

/**
 * Extracted Standalone Symbol — Evolved directly from the original tilted `r` + diagonal arm.
 */
export function ReferenzoWarmSymbol({
  size = 48,
  tone = "dynamic",
  accentColor,
}: {
  size?: number;
  tone?: WarmTone;
  accentColor?: string;
}) {
  const fill = resolveColor(tone);
  const dot = accentColor ?? (tone === "dynamic" ? "var(--md-sys-color-tertiary, #7D5260)" : fill);

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 160 160"
      fill="none"
      role="img"
      aria-label="Referenzo evolved symbol"
      style={{ overflow: "visible", flexShrink: 0 }}
    >
      <path
        className="rfz-warm-part rfz-warm-stem"
        d="M16 14 C16 8.48 20.48 4 26 4 H52 L74 150 C74 153.31 71.31 156 68 156 H44 C38.48 156 34 151.52 34 146 L16 14 Z"
        fill={fill}
        style={{ transition: "fill 320ms var(--md-sys-spring-effects)" }}
      />
      <path
        className="rfz-warm-part rfz-warm-arm"
        d="M68 68 L116 18 C120.2 13.6 127.2 13.6 131.4 17.8 L144.2 30.6 C148.4 34.8 148.4 41.8 144.2 46 L94 94 Z"
        fill={fill}
        style={{ transition: "fill 320ms var(--md-sys-spring-effects)" }}
      />
      <circle
        className="rfz-warm-part rfz-warm-dot"
        cx="124"
        cy="128"
        r="16"
        fill={dot}
        opacity={accentColor ? 1 : 0.85}
        style={{ transition: "fill 320ms var(--md-sys-spring-effects)" }}
      />
    </svg>
  );
}

interface BurstPiece {
  id: number;
  x: number;
  y: number;
  bx: number;
  by: number;
  br: number;
  shape: M3ShapeKind;
  color: string;
}

/**
 * Evolved Referenzo Custom Wordmark — M3 Dynamic Color + Hover Wave + Click Pop Shapes
 */
export function ReferenzoWarmWordmark({
  width = 480,
  tone = "dynamic",
  interactive = true,
}: {
  width?: number;
  tone?: WarmTone;
  interactive?: boolean;
}) {
  const fill = resolveColor(tone);
  const height = Math.round((width * 224) / 1324);
  const [bursts, setBursts] = useState<BurstPiece[]>([]);
  const seq = useRef(0);

  const handleClickPop = (e: MouseEvent<HTMLSpanElement>) => {
    if (!interactive) return;
    const x = e.clientX;
    const y = e.clientY;
    const colors = [
      "var(--md-sys-color-primary)",
      "var(--md-sys-color-tertiary)",
      "var(--md-sys-color-secondary)",
      "var(--md-sys-color-primary-container)",
    ];
    const items: BurstPiece[] = Array.from({ length: 10 }).map((_, i) => {
      const angle = (Math.PI * 2 * i) / 10 + (Math.random() - 0.5) * 0.4;
      const dist = 62 + Math.random() * 68;
      return {
        id: ++seq.current,
        x,
        y,
        bx: Math.cos(angle) * dist,
        by: Math.sin(angle) * dist - 14,
        br: Math.round((Math.random() - 0.5) * 260),
        shape: POP_SHAPES[i % POP_SHAPES.length],
        color: colors[i % colors.length],
      };
    });
    setBursts((prev) => [...prev, ...items]);
    window.setTimeout(() => {
      const ids = new Set(items.map((b) => b.id));
      setBursts((prev) => prev.filter((p) => !ids.has(p.id)));
    }, 800);
  };

  const chars: Array<{ tx: number; d: string; key: string }> = [
    { key: "r1", tx: 0, d: "M0 6 C0 2.7 2.7 0 6 0 H34 L56 144 C56 147.3 53.3 150 50 150 H22 L0 6 Z M48 60 L96 10 C99 7 104 7 107 10 L122 25 C125 28 125 33 122 36 L74 86 Z" },
    { key: "e1", tx: 132, d: "M0 75A75 75 0 0 1 150 75V90H0ZM37 62H113C109 46 94 35 75 35S41 46 37 62ZM0 90H38C42 105 57 115 76 115Q92 115 103 105L132 129Q110 150 75 150C35 150 5 125 0 90Z" },
    { key: "f", tx: 290, d: "M18 150V52H0V20H18V16C18-24 44-48 80-48H96V-12H80C64-12 54-2 54 16V20H92V52H54V150Z" },
    { key: "e2", tx: 394, d: "M0 75A75 75 0 0 1 150 75V90H0ZM37 62H113C109 46 94 35 75 35S41 46 37 62ZM0 90H38C42 105 57 115 76 115Q92 115 103 105L132 129Q110 150 75 150C35 150 5 125 0 90Z" },
    { key: "r2", tx: 552, d: "M0 6 C0 2.7 2.7 0 6 0 H34 L56 144 C56 147.3 53.3 150 50 150 H22 L0 6 Z M48 60 L96 10 C99 7 104 7 107 10 L122 25 C125 28 125 33 122 36 L74 86 Z" },
    { key: "e3", tx: 684, d: "M0 75A75 75 0 0 1 150 75V90H0ZM37 62H113C109 46 94 35 75 35S41 46 37 62ZM0 90H38C42 105 57 115 76 115Q92 115 103 105L132 129Q110 150 75 150C35 150 5 125 0 90Z" },
    { key: "n", tx: 842, d: "M0 150V75A75 75 0 0 1 150 75V150H114V75A39 39 0 0 0 36 75V150Z" },
    { key: "z", tx: 1000, d: "M0 0H134V34L52 116H134V150H0V116L82 34H0Z" },
    { key: "o", tx: 1142, d: "M0 75a75 75 0 1 0 150 0a75 75 0 1 0-150 0ZM36 75a39 39 0 1 0 78 0a39 39 0 1 0-78 0Z" },
  ];

  return (
    <span
      className={interactive ? "rfz-warm-wm-interactive" : undefined}
      onClick={handleClickPop}
    >
      <svg
        width={width}
        height={height}
        viewBox="-10 -58 1320 224"
        fill={fill}
        fillRule="evenodd"
        role="img"
        aria-label="Referenzo"
        style={{
          overflow: "visible",
          flexShrink: 0,
          transition: "fill 320ms var(--md-sys-spring-effects)",
        }}
      >
        {chars.map((c, idx) => (
          <g key={c.key} transform={`translate(${c.tx} 0)`}>
            <path
              className="rfz-warm-part rfz-warm-char"
              style={{ "--ci": idx } as CSSProperties}
              d={c.d}
            />
          </g>
        ))}
      </svg>

      {bursts.length > 0 ? (
        <span className="rfz-wm-burst-layer" aria-hidden="true">
          {bursts.map((b) => (
            <span
              key={b.id}
              className="rfz-wm-burst-shape"
              style={
                {
                  left: b.x,
                  top: b.y,
                  "--bx": `${b.bx}px`,
                  "--by": `${b.by}px`,
                  "--br": `${b.br}deg`,
                } as CSSProperties
              }
            >
              <M3Shape
                shape={b.shape}
                morphStyle={false}
                style={{ width: "100%", height: "100%", fill: b.color }}
              />
            </span>
          ))}
        </span>
      ) : null}
    </span>
  );
}

interface ReferenzoWarmLogoProps {
  variant?: WarmVariant;
  tone?: WarmTone;
  size?: number;
  animate?: WarmAnimate;
}

export function ReferenzoWarmLogo({
  variant = "wordmark",
  tone = "dynamic",
  size = 44,
  animate = "micro",
}: ReferenzoWarmLogoProps) {
  const wordmarkWidth =
    variant === "stacked" ? Math.round(size * 3.8) : Math.round(size * 5.2);

  return (
    <span
      className={`rfz-warm-logo ${variant === "stacked" ? "rfz-warm-logo--stacked" : ""}`}
      data-animate={animate}
    >
      {variant !== "wordmark" ? <ReferenzoWarmSymbol size={size} tone={tone} /> : null}
      {variant !== "symbol" ? <ReferenzoWarmWordmark width={wordmarkWidth} tone={tone} /> : null}
    </span>
  );
}
