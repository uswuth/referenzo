import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { ArrowRight } from "lucide-react";
import { useRef } from "react";
import { M3Shape } from "../shared/m3/M3Shapes";
import "./hero-reveal-variants.css";

gsap.registerPlugin(useGSAP);

export type ContextMode = "with" | "before";

const MINI_CARDS = ["Specs", "Rules", "AI Tools"];
const COUNT_SEQUENCE_MAX = 99;

interface HeroRevealContinuityProps {
  mode: ContextMode;
  revealed: boolean;
  onSelectMode: (next: ContextMode) => void;
}

export function HeroRevealContinuity({ mode, revealed, onSelectMode }: HeroRevealContinuityProps) {
  const isBefore = mode === "before";
  const stubRef = useRef<HTMLDivElement>(null);
  const numRef = useRef<HTMLSpanElement>(null);
  const fillRef = useRef<HTMLDivElement>(null);
  const tlRef = useRef<gsap.core.Timeline | null>(null);

  useGSAP(
    () => {
      const numEl = numRef.current;
      const fillEl = fillRef.current;
      if (!numEl || !fillEl) return;

      const reduceMotion =
        typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

      // Cancel any in-flight timeline so rapid hover/scroll never fires stale callbacks
      tlRef.current?.kill();
      tlRef.current = null;
      gsap.killTweensOf([numEl, fillEl]);

      // Before the card is revealed, hold "before" cleanly at 0 so the surge plays on reveal
      if (!revealed) {
        if (isBefore) {
          numEl.textContent = "0";
          gsap.set(fillEl, { width: "0%" });
        } else {
          numEl.textContent = "01";
          gsap.set(fillEl, { width: "14%" });
        }
        gsap.set(numEl, { opacity: 1, filter: "blur(0px)" });
        return;
      }

      if (reduceMotion) {
        numEl.textContent = isBefore ? "∞" : "01";
        gsap.set(fillEl, { width: isBefore ? "96%" : "14%" });
        gsap.set(numEl, { opacity: 1, filter: "blur(0px)" });
        return;
      }

      const tl = gsap.timeline();
      tlRef.current = tl;

      if (isBefore) {
        const counter = { value: 0 };
        const needsFadeFromOther = numEl.textContent !== "0" && numEl.textContent !== "";

        if (needsFadeFromOther) {
          tl.to(numEl, {
            opacity: 0,
            filter: "blur(5px)",
            duration: 0.16,
            ease: "power2.inOut",
            onComplete: () => {
              numEl.textContent = "0";
            },
          });
        } else {
          numEl.textContent = "0";
          gsap.set(numEl, { opacity: 1, filter: "blur(0px)" });
        }

        const startAt = needsFadeFromOther ? 0.16 : 0;

        tl.to(
          numEl,
          {
            opacity: 1,
            filter: "blur(0px)",
            duration: 0.18,
            ease: "power2.out",
          },
          startAt,
        )
          .to(
            fillEl,
            {
              width: "96%",
              duration: 1.3,
              ease: "power2.inOut",
            },
            startAt,
          )
          .to(
            counter,
            {
              value: COUNT_SEQUENCE_MAX,
              duration: 1.12,
              ease: "power2.in",
              onUpdate: () => {
                numEl.textContent = String(Math.round(counter.value));
              },
            },
            startAt,
          )
          .to(
            numEl,
            {
              opacity: 0,
              filter: "blur(5px)",
              duration: 0.16,
              ease: "power2.inOut",
              onComplete: () => {
                numEl.textContent = "∞";
              },
            },
            startAt + 1.1,
          )
          .to(
            numEl,
            {
              opacity: 1,
              filter: "blur(0px)",
              duration: 0.28,
              ease: "power2.out",
            },
            startAt + 1.26,
          );
      } else {
        tl.to(
          fillEl,
          {
            width: "14%",
            duration: 0.65,
            ease: "power3.inOut",
          },
          0,
        )
          .to(
            numEl,
            {
              opacity: 0,
              filter: "blur(5px)",
              duration: 0.2,
              ease: "power2.inOut",
              onComplete: () => {
                numEl.textContent = "01";
              },
            },
            0,
          )
          .to(
            numEl,
            {
              opacity: 1,
              filter: "blur(0px)",
              duration: 0.3,
              ease: "power2.out",
            },
            0.2,
          );
      }
    },
    { scope: stubRef, dependencies: [mode, revealed] },
  );

  return (
    <div className="rfz-rv-root">
      <div className="rfz-rv-ticket">
        {/* Balanced Split stub: 01/∞ + Instant/Manual + labeled Repeat effort gauge + chips */}
        <div ref={stubRef} className="rfz-rv-ticket__stub" data-state={mode}>
          <M3Shape shape="sunburst" morphStyle={false} className="rfz-rv-ticket__burst rfz-rv-spin" />
          <div className="rfz-rv-combo">
            <div className="rfz-rv-combo__row">
              <span
                ref={numRef}
                className="rfz-rv-combo__num"
                aria-label={isBefore ? "Infinite repeat effort" : "One-time setup"}
              />
              <span className="rfz-rv-poster__sub">
                {isBefore ? "Manual" : "Instant"}
              </span>
            </div>
            <div className="rfz-rv-combo__meta">
              <span>Repeat effort</span>
              <span>{isBefore ? "High" : "Zero"}</span>
            </div>
            <div className="rfz-rv-meter__track" aria-hidden="true">
              <div ref={fillRef} className="rfz-rv-meter__fill" />
            </div>
            <div className="rfz-rv-chip-cluster" aria-hidden="true">
              {MINI_CARDS.map((label) => (
                <span key={label} className="rfz-rv-mini-chip">
                  {label}
                </span>
              ))}
            </div>
          </div>
        </div>

        <div className="rfz-rv-ticket__body">
          <h2 className="rfz-rv-title">
            Tools switch.
            <br />
            Structure stays.
          </h2>

          {/* Smooth animated strike (L→R when inactive, R→L unstrike when active) */}
          <div className="rfz-rv-ticket-bars" role="group" aria-label="Compare before and with Referenzo">
            <button
              type="button"
              className="rfz-rv-bar rfz-rv-bar--old rfz-rv-ticket__bar-btn"
              data-selected={isBefore}
              onClick={() => onSelectMode("before")}
              onMouseEnter={() => onSelectMode("before")}
            >
              <span className="rfz-rv-kicker">Before</span>
              <strong className="rfz-rv-strike-text">Re-paste every chat</strong>
            </button>

            <button
              type="button"
              className="rfz-rv-bar rfz-rv-bar--new rfz-rv-ticket__bar-btn"
              data-selected={!isBefore}
              onClick={() => onSelectMode("with")}
              onMouseEnter={() => onSelectMode("with")}
            >
              <span className="rfz-rv-kicker">With Referenzo</span>
              <strong>Connect once. Stay aligned.</strong>
            </button>
          </div>

          <div className="rfz-rv-poster__flow" aria-label="How it works">
            <span className="rfz-rv-flow-pill rfz-rv-flow-pill--1">Organize</span>
            <ArrowRight size={16} className="rfz-rv-flow-arrow" aria-hidden="true" />
            <span className="rfz-rv-flow-pill rfz-rv-flow-pill--2">Connect</span>
            <ArrowRight size={16} className="rfz-rv-flow-arrow" aria-hidden="true" />
            <span className="rfz-rv-flow-pill rfz-rv-flow-pill--3">Approve</span>
          </div>
        </div>
      </div>
    </div>
  );
}
