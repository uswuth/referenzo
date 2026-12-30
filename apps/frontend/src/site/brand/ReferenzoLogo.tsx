import type { CSSProperties } from "react";
import "./referenzo-logo.css";

export type LogoVariant = "horizontal" | "stacked" | "symbol" | "wordmark";
export type LogoTone = "color" | "mono" | "light" | "dark";
export type LogoAnimate = "none" | "micro" | "reveal" | "loading" | "outro";

interface TonePalette {
  primary: string;
  secondary: string;
  accent: string;
  ink: string;
}

function getTonePalette(tone: LogoTone): TonePalette {
  if (tone === "mono") {
    return { primary: "currentColor", secondary: "currentColor", accent: "currentColor", ink: "currentColor" };
  }
  if (tone === "light") {
    return { primary: "#FFFFFF", secondary: "#FFFFFF", accent: "#FFFFFF", ink: "#FFFFFF" };
  }
  if (tone === "dark") {
    return { primary: "#1D1B20", secondary: "#1D1B20", accent: "#1D1B20", ink: "#1D1B20" };
  }
  return {
    primary: "var(--md-sys-color-primary, #6750A4)",
    secondary: "var(--md-sys-color-on-surface, #1D1B20)",
    accent: "var(--md-sys-color-tertiary, #7D5260)",
    ink: "var(--md-sys-color-on-surface, #1D1B20)",
  };
}

/**
 * Canonical Referenzo Geometric Symbol (Direction A — Modular Geometry)
 * 4 interlocking primitives representing connected context blocks forming an abstract "R".
 * Clean silhouette at 16px, 24px, 32px, 64px, 128px+ in full-color or monochrome.
 */
export function ReferenzoSymbol({
  size = 32,
  tone = "color",
  className = "",
}: {
  size?: number;
  tone?: LogoTone;
  className?: string;
}) {
  const pal = getTonePalette(tone);
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      className={`rfz-logo__symbol ${className}`}
      role="img"
      aria-label="Referenzo symbol"
    >
      {/* 1. Anchor Stem — sharp top-left / rounded bottom-left modular pillar */}
      <path
        className="rfz-sym-part rfz-sym-stem"
        d="M8 10 C8 7.79 9.79 6 12 6 H22 V50 C22 54.42 18.42 58 14 58 H12 C9.79 58 8 56.21 8 54 V10 Z"
        fill={pal.secondary}
      />
      {/* 2. Modular Upper Loop — expressive arch wrapping the context counter */}
      <path
        className="rfz-sym-part rfz-sym-loop"
        d="M27 6 H41 C50.39 6 58 13.61 58 23 C58 32.39 50.39 40 41 40 H27 V27 H39.5 C42.54 27 45 24.54 45 21.5 C45 18.46 42.54 16 39.5 16 H27 V6 Z"
        fill={pal.primary}
      />
      {/* 3. Diagonal Context Bridge — interlocking leg linking structure to action */}
      <path
        className="rfz-sym-part rfz-sym-bridge"
        d="M27 43 H39.5 L57 58 H41.5 C39.9 58 38.4 57.3 37.3 56.1 L27 44.5 V43 Z"
        fill={pal.secondary}
      />
      {/* 4. Satellite Context Node — intentional negative-space beacon */}
      <circle
        className="rfz-sym-part rfz-sym-node"
        cx="52"
        cy="42"
        r="5.5"
        fill={pal.accent}
      />
    </svg>
  );
}

/**
 * Custom Vector Wordmark — "Referenzo"
 * 100% custom SVG paths sharing exact stroke weight & sharp-meets-pill DNA with ReferenzoSymbol.
 * Zero font dependencies. Guaranteed geometric consistency across platforms.
 */
export function ReferenzoWordmark({
  height = 24,
  tone = "color",
  className = "",
}: {
  height?: number;
  tone?: LogoTone;
  className?: string;
}) {
  const pal = getTonePalette(tone);
  // Intrinsic aspect ratio 218 x 32
  const width = Math.round((height * 218) / 32);

  return (
    <svg
      width={width}
      height={height}
      viewBox="0 0 218 32"
      fill="none"
      className={`rfz-logo__wordmark ${className}`}
      role="img"
      aria-label="Referenzo"
    >
      {/* R */}
      <path
        className="rfz-wm-letter"
        style={{ "--idx": 0 } as CSSProperties}
        d="M2 5 H13.5 C18.75 5 22 8.2 22 13 C22 16.9 19.6 19.8 15.8 20.6 L22.5 28 H16.1 L10.2 21 H7.4 V28 H2 V5 Z M7.4 9.7 V16.4 H13 C15.3 16.4 16.7 15.1 16.7 13.05 C16.7 11 15.3 9.7 13 9.7 H7.4 Z"
        fill={pal.ink}
      />
      {/* e */}
      <path
        className="rfz-wm-letter"
        style={{ "--idx": 1 } as CSSProperties}
        d="M35.5 28.5 C29.4 28.5 25.5 24.7 25.5 19.1 C25.5 13.4 29.4 9.6 35.3 9.6 C41.1 9.6 44.8 13.2 44.8 18.7 V20.7 H30.9 C31.3 23.1 33 24.3 35.7 24.3 C37.8 24.3 39.2 23.5 40 22.3 H44.6 C43.4 26.2 40 28.5 35.5 28.5 Z M31 17 H39.4 C39.1 14.8 37.5 13.6 35.3 13.6 C33 13.6 31.4 14.9 31 17 Z"
        fill={pal.ink}
      />
      {/* f */}
      <path
        className="rfz-wm-letter"
        style={{ "--idx": 2 } as CSSProperties}
        d="M50.5 14 H47 V10 H50.5 V8.6 C50.5 4.8 53.1 3 57.1 3 H59.6 V7.3 H57.6 C56.1 7.3 55.6 8 55.6 9.3 V10 H59.6 V14 H55.6 V28 H50.5 V14 Z"
        fill={pal.ink}
      />
      {/* e */}
      <path
        className="rfz-wm-letter"
        style={{ "--idx": 3 } as CSSProperties}
        d="M71.5 28.5 C65.4 28.5 61.5 24.7 61.5 19.1 C61.5 13.4 65.4 9.6 71.3 9.6 C77.1 9.6 80.8 13.2 80.8 18.7 V20.7 H66.9 C67.3 23.1 69 24.3 71.7 24.3 C73.8 24.3 75.2 23.5 76 22.3 H80.6 C79.4 26.2 76 28.5 71.5 28.5 Z M67 17 H75.4 C75.1 14.8 73.5 13.6 71.3 13.6 C69 13.6 67.4 14.9 67 17 Z"
        fill={pal.ink}
      />
      {/* r */}
      <path
        className="rfz-wm-letter"
        style={{ "--idx": 4 } as CSSProperties}
        d="M84.8 10 H89.8 V13 C90.9 10.9 92.8 9.8 95.3 9.8 H96.5 V14.7 H94.8 C91.6 14.7 90 16.4 90 19.6 V28 H84.8 V10 Z"
        fill={pal.ink}
      />
      {/* e */}
      <path
        className="rfz-wm-letter"
        style={{ "--idx": 5 } as CSSProperties}
        d="M108.5 28.5 C102.4 28.5 98.5 24.7 98.5 19.1 C98.5 13.4 102.4 9.6 108.3 9.6 C114.1 9.6 117.8 13.2 117.8 18.7 V20.7 H103.9 C104.3 23.1 106 24.3 108.7 24.3 C110.8 24.3 112.2 23.5 113 22.3 H117.6 C116.4 26.2 113 28.5 108.5 28.5 Z M104 17 H112.4 C112.1 14.8 110.5 13.6 108.3 13.6 C106 13.6 104.4 14.9 104 17 Z"
        fill={pal.ink}
      />
      {/* n */}
      <path
        className="rfz-wm-letter"
        style={{ "--idx": 6 } as CSSProperties}
        d="M122 10 H127 V12.7 C128.3 10.7 130.5 9.6 133.2 9.6 C137.4 9.6 140.2 12.4 140.2 17 V28 H135 V17.9 C135 15.4 133.7 14 131.5 14 C129.1 14 127.2 15.7 127.2 18.4 V28 H122 V10 Z"
        fill={pal.ink}
      />
      {/* z — distinctive angled primary accent cut */}
      <path
        className="rfz-wm-letter"
        style={{ "--idx": 7 } as CSSProperties}
        d="M144.8 10 H163.2 V13.8 L151.6 23.7 H163.5 V28 H144.2 V24.2 L155.8 14.3 H144.8 V10 Z"
        fill={pal.primary}
      />
      {/* o — sculptural modular ring */}
      <path
        className="rfz-wm-letter"
        style={{ "--idx": 8 } as CSSProperties}
        d="M177 28.5 C171.1 28.5 167 24.7 167 19.05 C167 13.4 171.1 9.6 177 9.6 C182.9 9.6 187 13.4 187 19.05 C187 24.7 182.9 28.5 177 28.5 Z M177 24 C179.9 24 181.8 22 181.8 19.05 C181.8 16.1 179.9 14.1 177 14.1 C174.1 14.1 172.2 16.1 172.2 19.05 C172.2 22 174.1 24 177 24 Z"
        fill={pal.ink}
      />
      {/* Brand terminal dot */}
      <circle
        className="rfz-wm-letter"
        style={{ "--idx": 9 } as CSSProperties}
        cx="196.5"
        cy="24.5"
        r="3.8"
        fill={pal.accent}
      />
    </svg>
  );
}

interface ReferenzoLogoProps {
  variant?: LogoVariant;
  tone?: LogoTone;
  size?: number;
  animate?: LogoAnimate;
  className?: string;
}

export function ReferenzoLogo({
  variant = "horizontal",
  tone = "color",
  size = 30,
  animate = "micro",
  className = "",
}: ReferenzoLogoProps) {
  const wmHeight =
    variant === "stacked" ? Math.round(size * 0.42) : Math.round(size * 0.72);

  return (
    <span
      className={`rfz-logo ${variant === "stacked" ? "rfz-logo--stacked" : ""} ${className}`}
      data-animate={animate}
    >
      {variant !== "wordmark" ? <ReferenzoSymbol size={size} tone={tone} /> : null}
      {variant !== "symbol" ? <ReferenzoWordmark height={wmHeight} tone={tone} /> : null}
    </span>
  );
}
