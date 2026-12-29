import { useLayoutEffect, useRef, type KeyboardEvent, type PointerEvent } from "react";
import { gsap } from "gsap";
import { ChevronLeft, ChevronRight } from "@/components/Icons";
import {
  MockContext,
  MockMcp,
  MockProposal,
  MockStructure,
} from "@/components/mocks/ProductMocks";
import { CAPABILITIES } from "@/content/capabilities";

type ShowcaseProps = {
  activeIndex: number;
  onIndexChange: (index: number) => void;
};

function SlideMock({ id }: { id: string }) {
  switch (id) {
    case "structure":
      return <MockStructure />;
    case "context":
      return <MockContext />;
    case "mcp":
      return <MockMcp />;
    case "control":
      return <MockProposal />;
    default:
      return null;
  }
}

export function Showcase({ activeIndex, onIndexChange }: ShowcaseProps) {
  const active = CAPABILITIES[activeIndex] ?? CAPABILITIES[0];
  const stageRef = useRef<HTMLDivElement>(null);
  const mockRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const previousIndex = useRef(activeIndex);
  const swipeStart = useRef<{ x: number; y: number } | null>(null);

  const goTo = (index: number) => {
    const next = (index + CAPABILITIES.length) % CAPABILITIES.length;
    onIndexChange(next);
  };

  useLayoutEffect(() => {
    const previous = previousIndex.current;
    if (previous === activeIndex) return;
    previousIndex.current = activeIndex;

    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const direction = activeIndex > previous ? 1 : -1;
    const targets = [mockRef.current, panelRef.current].filter(
      (el): el is HTMLDivElement => Boolean(el),
    );
    if (!targets.length) return;

    const tween = gsap.fromTo(
      targets,
      { opacity: 0, x: direction * 26 },
      {
        opacity: 1,
        x: 0,
        duration: 0.6,
        ease: "power3.out",
        stagger: 0.06,
        clearProps: "transform",
      },
    );
    return () => {
      tween.kill();
    };
  }, [activeIndex]);

  const handleTabKeyDown = (
    event: KeyboardEvent<HTMLButtonElement>,
    index: number,
  ) => {
    let next = index;
    if (event.key === "ArrowRight") next = (index + 1) % CAPABILITIES.length;
    else if (event.key === "ArrowLeft")
      next = (index - 1 + CAPABILITIES.length) % CAPABILITIES.length;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = CAPABILITIES.length - 1;
    else return;

    event.preventDefault();
    goTo(next);
    tabRefs.current[next]?.focus();
  };

  const handlePointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerType === "mouse") return;
    if ((event.target as HTMLElement).closest("button, a, [data-no-swipe]")) return;
    swipeStart.current = { x: event.clientX, y: event.clientY };
  };

  const handlePointerUp = (event: PointerEvent<HTMLDivElement>) => {
    const start = swipeStart.current;
    swipeStart.current = null;
    if (!start) return;
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    if (Math.abs(dx) < 48 || Math.abs(dy) > 64) return;
    goTo(dx < 0 ? activeIndex + 1 : activeIndex - 1);
  };

  return (
    <section
      id="showcase"
      className="section section--ink showcase"
      aria-labelledby="showcase-title"
    >
      <div className="container">
        <div className="meta-row">
          <span className="meta-row__left">
            <span className="meta-row__index">05</span>
            <span aria-hidden="true">/</span>
            <span>Explore</span>
          </span>
          <span>Interactive product showcase</span>
        </div>

        <div className="showcase__head">
          <h2
            id="showcase-title"
            className="display-lg showcase__title"
            data-reveal="up"
          >
            Explore each part of the <em>Referenzo experience.</em>
          </h2>

          <div className="showcase__controls" data-reveal="fade">
            <p className="mono-label showcase__counter" aria-live="polite">
              <span>0{activeIndex + 1}</span> / 0{CAPABILITIES.length}
            </p>
            <div className="showcase__arrows">
              <button
                type="button"
                className="round-btn"
                aria-label="Previous capability"
                onClick={() => goTo(activeIndex - 1)}
              >
                <ChevronLeft />
              </button>
              <button
                type="button"
                className="round-btn"
                aria-label="Next capability"
                onClick={() => goTo(activeIndex + 1)}
              >
                <ChevronRight />
              </button>
            </div>
          </div>
        </div>

        <div
          id="showcase-panel"
          role="tabpanel"
          aria-labelledby={`showcase-tab-${active.id}`}
          className="showcase__stage"
          ref={stageRef}
          tabIndex={0}
          onPointerDown={handlePointerDown}
          onPointerUp={handlePointerUp}
        >
          <div className="showcase__mock" ref={mockRef}>
            <div className="mock-shell">
              <SlideMock id={active.id} />
            </div>
            <p className="mono-label showcase__caption">
              Interface preview · illustrative workspace
            </p>
          </div>

          <div className="showcase__panel" ref={panelRef}>
            <p className="mono-label showcase__kicker">
              Capability / 0{CAPABILITIES.length} · {active.slideKicker}
            </p>
            <h3 className="showcase__slide-title">
              {active.slideTitle} <em>{active.slideTitleAccent}</em>
            </h3>
            <p className="showcase__slide-desc">{active.slideDescription}</p>

            <ul className="showcase__points">
              {active.points.map((point) => (
                <li key={point}>
                  <span className="showcase__point-mark" aria-hidden="true" />
                  {point}
                </li>
              ))}
            </ul>

            <p className="showcase__hint mono-label">
              Use the tabs, arrow keys, or swipe to move between capabilities.
            </p>
          </div>
        </div>

        <div
          className="showcase__tabs"
          role="tablist"
          aria-label="Product capabilities"
        >
          {CAPABILITIES.map((capability, index) => {
            const isActive = index === activeIndex;
            return (
              <button
                key={capability.id}
                ref={(node) => {
                  tabRefs.current[index] = node;
                }}
                type="button"
                role="tab"
                id={`showcase-tab-${capability.id}`}
                aria-selected={isActive}
                aria-controls="showcase-panel"
                tabIndex={isActive ? 0 : -1}
                className={`showcase-tab${isActive ? " is-active" : ""}`}
                onClick={() => goTo(index)}
                onKeyDown={(event) => handleTabKeyDown(event, index)}
              >
                <span className="showcase-tab__num">0{index + 1}</span>
                <span className="showcase-tab__name">{capability.title}</span>
                <span className="showcase-tab__track" aria-hidden="true">
                  <span className="showcase-tab__fill" />
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
