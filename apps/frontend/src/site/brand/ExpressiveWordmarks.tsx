import { useRef, useState, type CSSProperties, type MouseEvent } from "react";
import { M3Shape, type M3ShapeKind } from "../shared/m3/M3Shapes";
import type { WarmTone } from "./WarmWordmark";
import "./warm-wordmark.css";

export type WordmarkStyle = "soft" | "modular" | "ribbon";

export const WORDMARK_STYLE_META: Array<{
  id: WordmarkStyle;
  label: string;
  tagline: string;
}> = [
  {
    id: "soft",
    label: "A · Softened Warm",
    tagline: "Original custom silhouette harmonized with M3 rounded terminals and pill arm geometry.",
  },
  {
    id: "modular",
    label: "B · Modular Shapes",
    tagline: "Playful geometric letterforms weaving arches, pills, and a squircle-o into the wordmark.",
  },
  {
    id: "ribbon",
    label: "C · Pill Ribbon",
    tagline: "Uniform rounded-stroke custom construction tuned to match M3 icons and wavy progress rails.",
  },
];

function resolveToneFill(tone: WarmTone) {
  if (tone === "dynamic") return "var(--md-sys-color-primary, #6750A4)";
  if (tone === "ivory") return "#F3EDE4";
  if (tone === "terracotta") return "#A8492F";
  if (tone === "ink") return "#1D1B20";
  return "currentColor";
}

function resolveToneAccent(tone: WarmTone) {
  if (tone === "dynamic") return "var(--md-sys-color-tertiary, #7D5260)";
  if (tone === "ivory") return "#F3EDE4";
  if (tone === "terracotta") return "#A8492F";
  if (tone === "ink") return "#1D1B20";
  return "currentColor";
}

const POP_SHAPES: M3ShapeKind[] = ["pill", "clover", "arch", "cookie", "sunburst"];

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

interface ExpressiveWordmarkProps {
  styleVariant?: WordmarkStyle;
  width?: number;
  tone?: WarmTone;
  interactive?: boolean;
}

/**
 * Three bespoke Material 3 Expressive custom vector wordmarks for Referenzo.
 * Zero standard font rendering — every letterform is crafted from vector geometry.
 */
export function ExpressiveWordmark({
  styleVariant = "soft",
  width = 160,
  tone = "dynamic",
  interactive = true,
}: ExpressiveWordmarkProps) {
  const fill = resolveToneFill(tone);
  const accent = resolveToneAccent(tone);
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
      const dist = 56 + Math.random() * 64;
      return {
        id: ++seq.current,
        x,
        y,
        bx: Math.cos(angle) * dist,
        by: Math.sin(angle) * dist - 12,
        br: Math.round((Math.random() - 0.5) * 240),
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

  return (
    <span
      className={interactive ? "rfz-warm-wm-interactive" : undefined}
      onClick={handleClickPop}
      style={{ display: "inline-flex", alignItems: "center" }}
    >
      {styleVariant === "soft" && (
        <SoftenedWarmSvg width={width} fill={fill} accent={accent} />
      )}
      {styleVariant === "modular" && (
        <ModularShapesSvg width={width} fill={fill} accent={accent} />
      )}
      {styleVariant === "ribbon" && (
        <PillRibbonSvg width={width} fill={fill} accent={accent} />
      )}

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
 * Variant A — Softened Warm
 * Preserves the exact tilted `r` & lowercase rhythm of the original warm wordmark,
 * re-engineered with continuous rounded caps, soft pill joints, and optical M3 balance.
 */
function SoftenedWarmSvg({
  width,
  fill,
  accent,
}: {
  width: number;
  fill: string;
  accent: string;
}) {
  const height = Math.round((width * 216) / 1360);
  const svgStyle: CSSProperties = {
    overflow: "visible",
    flexShrink: 0,
    transition: "fill 320ms var(--md-sys-spring-effects), stroke 320ms var(--md-sys-spring-effects)",
  };

  return (
    <svg width={width} height={height} viewBox="-12 -52 1360 216" fill="none" role="img" aria-label="Referenzo" style={svgStyle}>
      {/* r1 — soft rounded stem + floating pill diagonal arm */}
      <g transform="translate(0 0)" className="rfz-warm-part rfz-warm-char" style={{ "--ci": 0 } as CSSProperties}>
        <rect x="6" y="0" width="38" height="150" rx="19" fill={fill} transform="rotate(-7 25 75)" />
        <rect x="46" y="42" width="78" height="36" rx="18" fill={accent} transform="rotate(-44 85 60)" />
      </g>

      {/* e1 — rounded open bowl with soft pill crossbar */}
      <g transform="translate(138 0)" className="rfz-warm-part rfz-warm-char" style={{ "--ci": 1 } as CSSProperties}>
        <path
          d="M128 118 C115 138 96 150 74 150 C34 150 0 118 0 75 C0 32 33 0 75 0 C116 0 149 30 150 72 C150 83 141 92 130 92 H38"
          stroke={fill}
          strokeWidth="34"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <rect x="20" y="58" width="118" height="32" rx="16" fill={fill} />
      </g>

      {/* f — smooth curved arch hook + pill crossbar */}
      <g transform="translate(310 0)" className="rfz-warm-part rfz-warm-char" style={{ "--ci": 2 } as CSSProperties}>
        <path
          d="M36 132 V24 C36 -10 56 -32 88 -32"
          stroke={fill}
          strokeWidth="36"
          strokeLinecap="round"
        />
        <rect x="0" y="18" width="96" height="34" rx="17" fill={fill} />
      </g>

      {/* e2 */}
      <g transform="translate(418 0)" className="rfz-warm-part rfz-warm-char" style={{ "--ci": 3 } as CSSProperties}>
        <path
          d="M128 118 C115 138 96 150 74 150 C34 150 0 118 0 75 C0 32 33 0 75 0 C116 0 149 30 150 72 C150 83 141 92 130 92 H38"
          stroke={fill}
          strokeWidth="34"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <rect x="20" y="58" width="118" height="32" rx="16" fill={fill} />
      </g>

      {/* r2 */}
      <g transform="translate(590 0)" className="rfz-warm-part rfz-warm-char" style={{ "--ci": 4 } as CSSProperties}>
        <rect x="6" y="0" width="38" height="150" rx="19" fill={fill} transform="rotate(-7 25 75)" />
        <rect x="46" y="42" width="78" height="36" rx="18" fill={fill} transform="rotate(-44 85 60)" />
      </g>

      {/* e3 */}
      <g transform="translate(724 0)" className="rfz-warm-part rfz-warm-char" style={{ "--ci": 5 } as CSSProperties}>
        <path
          d="M128 118 C115 138 96 150 74 150 C34 150 0 118 0 75 C0 32 33 0 75 0 C116 0 149 30 150 72 C150 83 141 92 130 92 H38"
          stroke={fill}
          strokeWidth="34"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <rect x="20" y="58" width="118" height="32" rx="16" fill={fill} />
      </g>

      {/* n — pure rounded M3 arch */}
      <g transform="translate(898 0)" className="rfz-warm-part rfz-warm-char" style={{ "--ci": 6 } as CSSProperties}>
        <path
          d="M18 132 V72 C18 36 44 16 74 16 C104 16 130 36 130 72 V132"
          stroke={fill}
          strokeWidth="36"
          strokeLinecap="round"
        />
      </g>

      {/* z — soft rounded-corner geometric zigzag */}
      <g transform="translate(1058 0)" className="rfz-warm-part rfz-warm-char" style={{ "--ci": 7 } as CSSProperties}>
        <path
          d="M18 18 H118 L18 132 H118"
          stroke={fill}
          strokeWidth="36"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </g>

      {/* o — harmonious full ring matching pill stroke weight */}
      <g transform="translate(1208 0)" className="rfz-warm-part rfz-warm-char" style={{ "--ci": 8 } as CSSProperties}>
        <circle cx="68" cy="75" r="54" stroke={fill} strokeWidth="36" />
      </g>
    </svg>
  );
}

/**
 * Variant B — Modular Shapes
 * Sculptural geometric identity combining solid M3 pills, an arch `n`,
 * detached expressive context dots, and a rounded-square squircle `o`.
 */
function ModularShapesSvg({
  width,
  fill,
  accent,
}: {
  width: number;
  fill: string;
  accent: string;
}) {
  const height = Math.round((width * 212) / 1380);
  const svgStyle: CSSProperties = {
    overflow: "visible",
    flexShrink: 0,
    transition: "fill 320ms var(--md-sys-spring-effects)",
  };

  return (
    <svg width={width} height={height} viewBox="-10 -50 1380 212" fill="none" role="img" aria-label="Referenzo" style={svgStyle}>
      {/* r1 — stadium stem + floating accent dot */}
      <g transform="translate(0 0)" className="rfz-warm-part rfz-warm-char" style={{ "--ci": 0 } as CSSProperties}>
        <rect x="0" y="0" width="44" height="150" rx="22" fill={fill} />
        <circle cx="80" cy="28" r="24" fill={accent} />
      </g>

      {/* e1 — solid circle silhouette with clean pill crossbar cut */}
      <g transform="translate(124 0)" className="rfz-warm-part rfz-warm-char" style={{ "--ci": 1 } as CSSProperties}>
        <path
          fillRule="evenodd"
          fill={fill}
          d="M75 0 C116.4 0 150 33.6 150 75 C150 85 142 93 132 93 H42 C47 110 61 119 79 119 C92 119 103 114 111 106 C118 99 129 99 136 106 C143 113 142 124 135 131 C120 144 99 152 75 152 C33.6 152 0 117.4 0 76 C0 34.6 33.6 0 75 0 Z M43 58 H108 C104 42 91 32 75 32 C60 32 47 42 43 58 Z"
        />
      </g>

      {/* f — tall pill stem + rounded cap bar */}
      <g transform="translate(294 0)" className="rfz-warm-part rfz-warm-char" style={{ "--ci": 2 } as CSSProperties}>
        <path
          fill={fill}
          d="M22 150 C9.8 150 0 140.2 0 128 V24 C0 -14 26 -38 66 -38 H84 C96.2 -38 106 -28.2 106 -16 C106 -3.8 96.2 6 84 6 H68 C53 6 44 15 44 30 V128 C44 140.2 34.2 150 22 150 Z"
        />
        <rect x="-8" y="24" width="104" height="36" rx="18" fill={fill} />
      </g>

      {/* e2 */}
      <g transform="translate(410 0)" className="rfz-warm-part rfz-warm-char" style={{ "--ci": 3 } as CSSProperties}>
        <path
          fillRule="evenodd"
          fill={fill}
          d="M75 0 C116.4 0 150 33.6 150 75 C150 85 142 93 132 93 H42 C47 110 61 119 79 119 C92 119 103 114 111 106 C118 99 129 99 136 106 C143 113 142 124 135 131 C120 144 99 152 75 152 C33.6 152 0 117.4 0 76 C0 34.6 33.6 0 75 0 Z M43 58 H108 C104 42 91 32 75 32 C60 32 47 42 43 58 Z"
        />
      </g>

      {/* r2 */}
      <g transform="translate(580 0)" className="rfz-warm-part rfz-warm-char" style={{ "--ci": 4 } as CSSProperties}>
        <rect x="0" y="0" width="44" height="150" rx="22" fill={fill} />
        <circle cx="80" cy="28" r="24" fill={fill} />
      </g>

      {/* e3 */}
      <g transform="translate(702 0)" className="rfz-warm-part rfz-warm-char" style={{ "--ci": 5 } as CSSProperties}>
        <path
          fillRule="evenodd"
          fill={fill}
          d="M75 0 C116.4 0 150 33.6 150 75 C150 85 142 93 132 93 H42 C47 110 61 119 79 119 C92 119 103 114 111 106 C118 99 129 99 136 106 C143 113 142 124 135 131 C120 144 99 152 75 152 C33.6 152 0 117.4 0 76 C0 34.6 33.6 0 75 0 Z M43 58 H108 C104 42 91 32 75 32 C60 32 47 42 43 58 Z"
        />
      </g>

      {/* n — solid M3 cathedral arch block with pill cutout */}
      <g transform="translate(874 0)" className="rfz-warm-part rfz-warm-char" style={{ "--ci": 6 } as CSSProperties}>
        <path
          fillRule="evenodd"
          fill={fill}
          d="M0 128 V75 C0 33.6 33.6 0 75 0 C116.4 0 150 33.6 150 75 V128 C150 140.2 140.2 150 128 150 H126 C113.8 150 104 140.2 104 128 V75 C104 59 91 46 75 46 C59 46 46 59 46 75 V128 C46 140.2 36.2 150 24 150 H22 C9.8 150 0 140.2 0 128 Z"
        />
      </g>

      {/* z — twin rounded pill bars + bold angled connector */}
      <g transform="translate(1046 0)" className="rfz-warm-part rfz-warm-char" style={{ "--ci": 7 } as CSSProperties}>
        <rect x="0" y="0" width="132" height="40" rx="20" fill={fill} />
        <rect x="0" y="110" width="132" height="40" rx="20" fill={fill} />
        <rect x="-4" y="55" width="140" height="40" rx="20" fill={fill} transform="rotate(-40 66 75)" />
      </g>

      {/* o — expressive M3 squircle ring matching the hero shape DNA */}
      <g transform="translate(1204 0)" className="rfz-warm-part rfz-warm-char" style={{ "--ci": 8 } as CSSProperties}>
        <rect x="20" y="20" width="110" height="110" rx="38" stroke={fill} strokeWidth="40" />
      </g>
    </svg>
  );
}

/**
 * Variant C — Pill Ribbon
 * Single uniform heavy rounded stroke skeleton engineered directly from
 * Material 3 Expressive icon & wavy progress rail geometry.
 */
function PillRibbonSvg({
  width,
  fill,
  accent,
}: {
  width: number;
  fill: string;
  accent: string;
}) {
  const height = Math.round((width * 212) / 1380);
  const svgStyle: CSSProperties = {
    overflow: "visible",
    flexShrink: 0,
    transition: "stroke 320ms var(--md-sys-spring-effects), fill 320ms var(--md-sys-spring-effects)",
  };
  const stroke = {
    stroke: fill,
    strokeWidth: 32,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
  };

  return (
    <svg width={width} height={height} viewBox="-12 -50 1380 212" fill="none" role="img" aria-label="Referenzo" style={svgStyle}>
      {/* r1 */}
      <g transform="translate(10 0)" className="rfz-warm-part rfz-warm-char" style={{ "--ci": 0 } as CSSProperties}>
        <path d="M18 134 V48 C18 22 40 16 74 22" {...stroke} />
      </g>

      {/* e1 */}
      <g transform="translate(130 0)" className="rfz-warm-part rfz-warm-char" style={{ "--ci": 1 } as CSSProperties}>
        <path d="M22 76 H134 C134 38 106 16 74 16 C38 16 14 42 14 76 C14 112 40 136 78 136 C99 136 116 128 128 116" {...stroke} />
      </g>

      {/* f */}
      <g transform="translate(306 0)" className="rfz-warm-part rfz-warm-char" style={{ "--ci": 2 } as CSSProperties}>
        <path d="M36 134 V14 C36 -18 58 -32 88 -26 M8 32 H88" {...stroke} />
      </g>

      {/* e2 */}
      <g transform="translate(422 0)" className="rfz-warm-part rfz-warm-char" style={{ "--ci": 3 } as CSSProperties}>
        <path d="M22 76 H134 C134 38 106 16 74 16 C38 16 14 42 14 76 C14 112 40 136 78 136 C99 136 116 128 128 116" {...stroke} />
      </g>

      {/* r2 */}
      <g transform="translate(598 0)" className="rfz-warm-part rfz-warm-char" style={{ "--ci": 4 } as CSSProperties}>
        <path d="M18 134 V48 C18 22 40 16 74 22" {...stroke} />
      </g>

      {/* e3 */}
      <g transform="translate(718 0)" className="rfz-warm-part rfz-warm-char" style={{ "--ci": 5 } as CSSProperties}>
        <path d="M22 76 H134 C134 38 106 16 74 16 C38 16 14 42 14 76 C14 112 40 136 78 136 C99 136 116 128 128 116" {...stroke} />
      </g>

      {/* n */}
      <g transform="translate(896 0)" className="rfz-warm-part rfz-warm-char" style={{ "--ci": 6 } as CSSProperties}>
        <path d="M18 134 V58 C18 28 42 16 74 16 C106 16 130 28 130 58 V134" {...stroke} />
      </g>

      {/* z */}
      <g transform="translate(1062 0)" className="rfz-warm-part rfz-warm-char" style={{ "--ci": 7 } as CSSProperties}>
        <path d="M18 22 H120 L18 132 H120" {...stroke} />
      </g>

      {/* o + accent center dot */}
      <g transform="translate(1214 0)" className="rfz-warm-part rfz-warm-char" style={{ "--ci": 8 } as CSSProperties}>
        <circle cx="66" cy="76" r="52" {...stroke} />
        <circle cx="66" cy="76" r="14" fill={accent} />
      </g>
    </svg>
  );
}
