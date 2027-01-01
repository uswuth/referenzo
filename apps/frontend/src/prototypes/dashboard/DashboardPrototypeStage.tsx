/* ==========================================================================
   Dashboard prototype stage — the variant surface + floating picker.
   Reusable in two places:
     - the real dashboard tab (/app) with live data and the production
       dashboard mounted as the "Original" picker option;
     - the isolated /prototypes/dashboard harness with mock data.
   ========================================================================== */

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ComponentType,
  type ReactNode,
} from "react";
import { VariantBloom } from "./VariantBloom";
import { VariantLedger } from "./VariantLedger";
import { VariantOrbit } from "./VariantOrbit";
import type { PrototypeVariantProps } from "./mockData";
import "./prototypeDashboard.css";

export interface StageExtraVariant {
  name: string;
  render: () => ReactNode;
}

export interface DashboardPrototypeStageProps {
  variantProps: PrototypeVariantProps;
  /** Extra picker entries mounted before the design variants (e.g. "Original"). */
  extraVariants?: StageExtraVariant[];
}

const DESIGN_VARIANTS: { name: string; Component: ComponentType<PrototypeVariantProps> }[] = [
  { name: "Bloom", Component: VariantBloom },
  { name: "Orbit", Component: VariantOrbit },
  { name: "Ledger", Component: VariantLedger },
];

function readInitialVariant(total: number): number {
  if (typeof window === "undefined") return 0;
  const requested = Number.parseInt(
    new URLSearchParams(window.location.search).get("v") ?? "",
    10,
  );
  return Number.isInteger(requested) && requested >= 1 && requested <= total
    ? requested - 1
    : 0;
}

export function DashboardPrototypeStage({
  variantProps,
  extraVariants = [],
}: DashboardPrototypeStageProps) {
  const [current, setCurrent] = useState(() =>
    readInitialVariant(extraVariants.length + DESIGN_VARIANTS.length),
  );
  const [replayKey, setReplayKey] = useState(0);
  const [ready, setReady] = useState(false);
  const itemRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const highlightRef = useRef<HTMLSpanElement>(null);

  const variants: { name: string; node: ReactNode }[] = [
    ...extraVariants.map((variant) => ({ name: variant.name, node: variant.render() })),
    ...DESIGN_VARIANTS.map(({ name, Component }) => ({
      name,
      node: <Component {...variantProps} />,
    })),
  ];
  const total = variants.length;

  const setActive = useCallback((index: number) => {
    setCurrent((prev) => {
      if (prev === index) return prev;
      if (typeof window !== "undefined") {
        const url = new URL(window.location.href);
        url.searchParams.set("v", String(index + 1));
        window.history.replaceState(null, "", url);
      }
      return index;
    });
  }, []);

  const replay = useCallback(() => {
    setReplayKey((key) => key + 1);
  }, []);

  const moveHighlight = useCallback(() => {
    const item = itemRefs.current[current];
    const highlight = highlightRef.current;
    if (!item || !highlight) return;
    highlight.style.width = `${item.offsetWidth}px`;
    highlight.style.transform = `translateX(${item.offsetLeft}px)`;
  }, [current]);

  useLayoutEffect(() => {
    moveHighlight();
  }, [moveHighlight, ready]);

  useEffect(() => {
    window.addEventListener("resize", moveHighlight);
    return () => window.removeEventListener("resize", moveHighlight);
  }, [moveHighlight]);

  useEffect(() => {
    // Enable the highlight slide only after first paint, so load doesn't animate.
    let raf2 = 0;
    const raf1 = window.requestAnimationFrame(() => {
      raf2 = window.requestAnimationFrame(() => setReady(true));
    });
    return () => {
      window.cancelAnimationFrame(raf1);
      window.cancelAnimationFrame(raf2);
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (/^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName) || target.isContentEditable)
      ) {
        return;
      }
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const num = Number.parseInt(event.key, 10);
      if (num >= 1 && num <= total) {
        setActive(num - 1);
      } else if (event.key === "ArrowRight") {
        setActive((current + 1) % total);
      } else if (event.key === "ArrowLeft") {
        setActive((current - 1 + total) % total);
      } else if (event.key === "r" || event.key === "R") {
        replay();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [current, replay, setActive, total]);

  return (
    <>
      {/* Instant swap; the key re-mounts the variant so entrance animations re-run. */}
      <div key={`${current}-${replayKey}`}>{variants[current].node}</div>

      {/* Floating prototype picker — harness chrome, spec-exact */}
      <nav
        className="proto-picker"
        data-position="top"
        data-ready={ready ? "" : undefined}
        aria-label="Dashboard variants"
      >
        <span className="proto-picker-highlight" ref={highlightRef} aria-hidden="true" />
        {variants.map((variant, index) => (
          <button
            key={variant.name}
            ref={(node) => {
              itemRefs.current[index] = node;
            }}
            type="button"
            className="proto-picker-item"
            data-active={index === current ? "" : undefined}
            aria-current={index === current ? "true" : undefined}
            onClick={() => setActive(index)}
          >
            {variant.name}
          </button>
        ))}
        <span className="proto-picker-divider" aria-hidden="true" />
        <button
          type="button"
          className="proto-picker-item proto-picker-replay"
          aria-label="Replay animation (R)"
          onClick={replay}
        >
          ↻
        </button>
      </nav>
    </>
  );
}
