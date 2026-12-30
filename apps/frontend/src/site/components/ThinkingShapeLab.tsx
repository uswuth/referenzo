import gsap from "gsap";
import { Pause, Play, SlidersHorizontal, X } from "lucide-react";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { ConnectedButtonGroup } from "../shared/m3/M3Primitives";
import {
  MORPH_SEQUENCE,
  MORPH_SHAPE_POINTS,
  interpolateMorphPath,
  pointsToSmoothPath,
  type MorphPoint,
} from "./morphPaths";
import "./thinking-shape-lab.css";

export type ThinkingVariant = "morph" | "pulse" | "orbit";

const INITIAL_CLOVER_PATH = pointsToSmoothPath(MORPH_SHAPE_POINTS[MORPH_SEQUENCE[0]]);

interface ThinkingShapeProps {
  variant: ThinkingVariant;
  speed: number;
  paused: boolean;
}

export function ThinkingShape({ variant, speed, paused }: ThinkingShapeProps) {
  const morphPathRef = useRef<SVGPathElement>(null);

  useEffect(() => {
    if (variant !== "morph") return;
    const pathEl = morphPathRef.current;
    if (!pathEl) return;

    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (mq.matches) {
      pathEl.setAttribute("d", INITIAL_CLOVER_PATH);
      return;
    }

    const buffer: MorphPoint[] = new Array(MORPH_SHAPE_POINTS.clover.length);
    const tl = gsap.timeline({ repeat: -1 });
    const holdDur = 1.6 / speed;
    const morphDur = 1.55 / speed;

    for (let i = 0; i < MORPH_SEQUENCE.length; i++) {
      const fromPts = MORPH_SHAPE_POINTS[MORPH_SEQUENCE[i]];
      const toPts = MORPH_SHAPE_POINTS[MORPH_SEQUENCE[(i + 1) % MORPH_SEQUENCE.length]];
      const proxy = { t: 0 };

      tl.to({}, { duration: holdDur });
      tl.to(proxy, {
        t: 1,
        duration: morphDur,
        ease: "sine.inOut",
        onUpdate: () => {
          pathEl.setAttribute("d", interpolateMorphPath(fromPts, toPts, proxy.t, buffer));
        },
      });
    }

    if (paused) tl.pause();

    return () => {
      tl.kill();
    };
  }, [variant, speed, paused]);

  const cssVars = { "--ts-speed": speed } as CSSProperties;

  if (variant === "morph") {
    return (
      <div className="rfz-ts" data-paused={paused} style={cssVars}>
        <svg viewBox="0 0 100 100" className="rfz-ts-morph" aria-hidden="true">
          <path ref={morphPathRef} d={INITIAL_CLOVER_PATH} />
        </svg>
      </div>
    );
  }

  if (variant === "orbit") {
    return (
      <div className="rfz-ts" data-paused={paused} style={cssVars}>
        <div className="rfz-ts-orbit" aria-hidden="true">
          <svg viewBox="0 0 60 60" width="42" height="42">
            <g className="rfz-ts-orbit__ring">
              <circle cx="30" cy="30" r="19" fill="none" stroke="currentColor" strokeWidth="2" opacity="0.28" />
              <circle cx="30" cy="11" r="4.2" fill="currentColor" />
              <circle cx="30" cy="49" r="3.2" fill="currentColor" opacity="0.72" />
            </g>
            <circle className="rfz-ts-orbit__core" cx="30" cy="30" r="5.5" fill="currentColor" />
          </svg>
        </div>
      </div>
    );
  }

  // Default: "pulse" (clean stadium pill + staggered nodes + traveling spark)
  return (
    <div className="rfz-ts" data-paused={paused} style={cssVars}>
      <div className="rfz-ts-pulse" aria-hidden="true">
        <svg viewBox="0 0 88 40" width="70" height="32" style={{ overflow: "visible" }}>
          <line
            x1="16"
            y1="20"
            x2="72"
            y2="20"
            stroke="currentColor"
            strokeWidth="2.4"
            strokeLinecap="round"
            opacity="0.34"
          />
          <circle className="rfz-ts-pulse__spark" cx="16" cy="20" r="3" fill="currentColor" />
          <circle className="rfz-ts-pulse__dot rfz-ts-pulse__dot--1" cx="16" cy="20" r="5.5" fill="currentColor" />
          <circle className="rfz-ts-pulse__dot rfz-ts-pulse__dot--2" cx="44" cy="20" r="7.5" fill="currentColor" />
          <circle className="rfz-ts-pulse__dot rfz-ts-pulse__dot--3" cx="72" cy="20" r="5.5" fill="currentColor" />
        </svg>
      </div>
    </div>
  );
}

interface ThinkingDebugDockProps {
  variant: ThinkingVariant;
  onChangeVariant: (v: ThinkingVariant) => void;
  speed: number;
  onCycleSpeed: () => void;
  paused: boolean;
  onTogglePause: () => void;
}

export function ThinkingDebugDock({
  variant,
  onChangeVariant,
  speed,
  onCycleSpeed,
  paused,
  onTogglePause,
}: ThinkingDebugDockProps) {
  const [open, setOpen] = useState(true);

  if (!open) {
    return (
      <button
        type="button"
        className="rfz-debug-dock__toggle"
        onClick={() => setOpen(true)}
        aria-label="Open thinking shape debug panel"
      >
        <SlidersHorizontal size={13} />
        <span>Shapes</span>
      </button>
    );
  }

  return (
    <div className="rfz-debug-dock" role="region" aria-label="Thinking shape debug panel">
      <ConnectedButtonGroup<ThinkingVariant>
        ariaLabel="Thinking shape prototype"
        value={variant}
        onChange={onChangeVariant}
        options={[
          { value: "morph", label: "01 Morph" },
          { value: "pulse", label: "02 Pulse" },
          { value: "orbit", label: "03 Orbit" },
        ]}
      />
      <button
        type="button"
        className="rfz-debug-dock__btn"
        onClick={onCycleSpeed}
        title="Cycle animation speed"
      >
        {speed}x
      </button>
      <button
        type="button"
        className="rfz-debug-dock__btn rfz-debug-dock__icon"
        onClick={onTogglePause}
        aria-label={paused ? "Play animation" : "Pause animation"}
        title={paused ? "Play" : "Pause"}
      >
        {paused ? <Play size={14} /> : <Pause size={14} />}
      </button>
      <button
        type="button"
        className="rfz-debug-dock__btn rfz-debug-dock__icon"
        onClick={() => setOpen(false)}
        aria-label="Collapse debug panel"
        title="Collapse"
      >
        <X size={14} />
      </button>
    </div>
  );
}
