import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { Check, RotateCcw, X } from "lucide-react";
import { useRef, useState } from "react";
import { M3Shape, type M3ShapeKind } from "../shared/m3/M3Shapes";
import { DIRECTIVE_CATEGORIES, type DirectiveCategory } from "../data/productContent";
import "./directive-review-section.css";

gsap.registerPlugin(ScrollTrigger, useGSAP);

type ReviewState = "pending" | "approved" | "declined";

const SHAPE_BY_KEY: Record<DirectiveCategory["key"], M3ShapeKind> = {
  do: "clover",
  dont: "cookie",
  when: "arch",
  how: "flower",
  ask: "sunburst",
  refer: "pill",
};

const PROPOSAL_COPY: Record<DirectiveCategory["key"], string> = {
  do: "Reuse tokens across every new flow.",
  dont: "Block hardcoded colors in shared UI.",
  when: "Run review before changing space rules.",
  how: "Start from linked specs and decisions.",
  ask: "Ask before retiring any active rule.",
  refer: "Consult design notes and product story.",
};

export function DirectiveReviewSection() {
  const sectionRef = useRef<HTMLElement>(null);
  const deckRef = useRef<HTMLDivElement>(null);
  const centerInnerRef = useRef<HTMLDivElement>(null);
  const shapeWrapRef = useRef<HTMLDivElement>(null);
  const proposalRef = useRef<HTMLDivElement>(null);
  const railFillRef = useRef<HTMLSpanElement>(null);
  const indexRef = useRef(0);

  const [activeIndex, setActiveIndex] = useState(0);
  const [reviewState, setReviewState] = useState<ReviewState>("pending");

  const current = DIRECTIVE_CATEGORIES[activeIndex];
  const proposalAfter = PROPOSAL_COPY[current.key];
  const shape = SHAPE_BY_KEY[current.key];

  const statusLabel =
    reviewState === "approved"
      ? "Approved"
      : reviewState === "declined"
        ? "Declined"
        : "Needs review";

  const statusShape: M3ShapeKind =
    reviewState === "approved"
      ? "clover"
      : reviewState === "declined"
        ? "cookie"
        : "sunburst";

  // Smooth pinned ScrollTrigger choreography stepping through all 6 rule types
  useGSAP(
    () => {
      const section = sectionRef.current;
      const deck = deckRef.current;
      const railFill = railFillRef.current;
      if (!section || !deck) return;

      const mm = gsap.matchMedia();
      mm.add(
        {
          isDesktop: "(min-width: 961px)",
          reduceMotion: "(prefers-reduced-motion: reduce)",
        },
        (ctx) => {
          const { isDesktop, reduceMotion } = ctx.conditions ?? {};
          if (!isDesktop || reduceMotion) return;

          ScrollTrigger.create({
            trigger: deck,
            start: "center center",
            end: "+=210%",
            pin: section,
            scrub: 0.45,
            invalidateOnRefresh: true,
            onUpdate: (self) => {
              if (railFill) {
                railFill.style.transform = `scaleY(${Math.max(0.08, self.progress).toFixed(3)})`;
              }
              const nextIdx = Math.min(
                DIRECTIVE_CATEGORIES.length - 1,
                Math.floor(self.progress * DIRECTIVE_CATEGORIES.length),
              );
              if (indexRef.current !== nextIdx) {
                indexRef.current = nextIdx;
                setActiveIndex(nextIdx);
                setReviewState("pending");
              }
            },
          });
        },
      );

      return () => mm.revert();
    },
    { scope: sectionRef },
  );

  // Tactile GSAP transition each time the active rule changes (scroll or click)
  useGSAP(
    () => {
      const reduceMotion =
        typeof window !== "undefined" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (reduceMotion) return;

      if (centerInnerRef.current) {
        gsap.fromTo(
          centerInnerRef.current,
          { y: 14, opacity: 0.25 },
          { y: 0, opacity: 1, duration: 0.42, ease: "power3.out", overwrite: "auto" },
        );
      }

      if (shapeWrapRef.current) {
        gsap.fromTo(
          shapeWrapRef.current,
          { rotation: -18, scale: 0.86, opacity: 0.4 },
          { rotation: 0, scale: 1, opacity: 1, duration: 0.56, ease: "power3.out", overwrite: "auto" },
        );
      }

      if (proposalRef.current) {
        gsap.fromTo(
          proposalRef.current,
          { x: 10, opacity: 0.3 },
          { x: 0, opacity: 1, duration: 0.38, ease: "power2.out", overwrite: "auto" },
        );
      }
    },
    { scope: sectionRef, dependencies: [activeIndex] },
  );

  const handleSelectRule = (idx: number) => {
    indexRef.current = idx;
    setActiveIndex(idx);
    setReviewState("pending");
    if (railFillRef.current) {
      const frac = (idx + 1) / DIRECTIVE_CATEGORIES.length;
      railFillRef.current.style.transform = `scaleY(${frac.toFixed(3)})`;
    }
  };

  return (
    <section
      ref={sectionRef}
      className="rfz-dr"
      aria-label="Context directives and review workflow"
    >
      <div className="rfz-dr__head">
        <h2 className="rfz-dr__heading">Rules every AI tool follows.</h2>
      </div>

      <div ref={deckRef} className="rfz-dr-deck">
        {/* Left rule selector with subtle vertical scroll progress rail */}
        <div className="rfz-dr-deck__nav-wrap">
          <span className="rfz-dr-rail" aria-hidden="true">
            <span ref={railFillRef} className="rfz-dr-rail__fill" />
          </span>

          <div className="rfz-dr-deck__nav" role="tablist" aria-label="Directive categories">
            {DIRECTIVE_CATEGORIES.map((item, idx) => {
              const active = idx === activeIndex;
              return (
                <button
                  key={item.key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  className="rfz-dr-deck__item"
                  data-active={active}
                  onClick={() => handleSelectRule(idx)}
                >
                  <span className="rfz-dr-deck__dot" aria-hidden="true" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Center live rule spotlight */}
        <div className="rfz-dr-deck__center" role="tabpanel">
          <div ref={shapeWrapRef} className="rfz-dr-shape-wrap" aria-hidden="true">
            <M3Shape shape={shape} morphStyle={false} className="rfz-dr-preview__shape" />
          </div>

          <div ref={centerInnerRef} className="rfz-dr-deck__inner">
            <span className="rfz-dr-chip">{current.label} rule</span>
            <h3 className="rfz-dr-deck__title">{current.purpose}</h3>
            <p className="rfz-dr-deck__quote">“{current.example}”</p>
          </div>
        </div>

        {/* Right Review Queue card synced to active directive */}
        <div className="rfz-dr-deck__review" data-state={reviewState}>
          <span className="rfz-dr-status" data-state={reviewState}>
            <M3Shape shape={statusShape} morphStyle={false} className="rfz-dr-status__shape" />
            {statusLabel}
          </span>

          <div ref={proposalRef} className="rfz-dr-deck__proposal">
            <span className="rfz-dr-deck__tag">Proposed edit · {current.label}</span>
            <strong>{proposalAfter}</strong>
          </div>

          <div className="rfz-dr-actions">
            {reviewState === "pending" ? (
              <>
                <button
                  type="button"
                  className="rfz-dr-btn rfz-dr-btn--approve"
                  onClick={() => setReviewState("approved")}
                >
                  <Check size={16} aria-hidden="true" />
                  <span>Approve</span>
                </button>
                <button
                  type="button"
                  className="rfz-dr-btn rfz-dr-btn--decline"
                  onClick={() => setReviewState("declined")}
                >
                  <X size={16} aria-hidden="true" />
                  <span>Decline</span>
                </button>
              </>
            ) : (
              <button
                type="button"
                className="rfz-dr-btn rfz-dr-btn--decline"
                onClick={() => setReviewState("pending")}
              >
                <RotateCcw size={15} aria-hidden="true" />
                <span>Reset</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
