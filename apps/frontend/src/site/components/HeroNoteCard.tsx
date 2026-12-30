import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { forwardRef, useRef, useState } from "react";
import { M3Shape } from "../shared/m3/M3Shapes";
import "./hero-note-card.css";

gsap.registerPlugin(useGSAP);

const NOTE_COPY =
  "Organize what your project knows, define how AI works with it, and share that context across external AI tools.";

/**
 * HeroNoteCard — Locked N3: Collapsible Right-Edge Docked Tab
 * Enters from off-screen right via GSAP, zero magnetic cursor field.
 * Click the left vertical thumb bar to collapse flush to the right edge or re-open.
 */
export const HeroNoteCard = forwardRef<HTMLDivElement>(function HeroNoteCard(_, outerRef) {
  const [open, setOpen] = useState(true);
  const cardRef = useRef<HTMLElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const handleRef = useRef<HTMLButtonElement>(null);

  // One-shot off-screen entrance on mount
  useGSAP(
    () => {
      const card = cardRef.current;
      if (!card) return;
      const mm = gsap.matchMedia();

      mm.add("(prefers-reduced-motion: no-preference)", () => {
        gsap.fromTo(
          card,
          { xPercent: 115, opacity: 0 },
          {
            xPercent: 0,
            opacity: 1,
            duration: 0.85,
            ease: "power4.out",
            delay: 0.42,
            clearProps: "transform,opacity",
          },
        );
      });

      return () => mm.revert();
    },
    { scope: cardRef },
  );

  const toggleOpen = () => {
    const nextOpen = !open;
    setOpen(nextOpen);

    const card = cardRef.current;
    const body = bodyRef.current;
    const handle = handleRef.current;
    if (!card || !body || !handle) return;

    const cardW = card.getBoundingClientRect().width;
    const handleW = handle.getBoundingClientRect().width;
    // Tuck cleanly to the right viewport edge, keeping the full thumb bar exposed & clickable
    const collapsedOffset = Math.max(0, cardW - handleW - 18);

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) {
      gsap.set(card, { x: nextOpen ? 0 : collapsedOffset });
      gsap.set(body, { opacity: nextOpen ? 1 : 0 });
      return;
    }

    gsap.killTweensOf([card, body]);

    gsap.to(card, {
      x: nextOpen ? 0 : collapsedOffset,
      xPercent: 0,
      duration: 0.48,
      ease: nextOpen ? "power3.out" : "power3.inOut",
    });

    gsap.to(body, {
      opacity: nextOpen ? 1 : 0,
      duration: nextOpen ? 0.34 : 0.2,
      delay: nextOpen ? 0.08 : 0,
      ease: "power2.out",
    });
  };

  return (
    <div ref={outerRef} className="rfz-hn-anchor">
      <aside
        ref={cardRef}
        className="rfz-hn rfz-hn--n3"
        data-open={open}
        aria-label="About Referenzo"
      >
        <div className="rfz-hn__dock">
          <button
            ref={handleRef}
            type="button"
            className="rfz-hn__handle"
            data-open={open}
            onClick={toggleOpen}
            aria-expanded={open}
            aria-label={open ? "Collapse context note" : "Expand context note"}
            title={open ? "Collapse" : "Expand"}
          >
            <span className="rfz-hn__bar" aria-hidden="true" />
          </button>

          <div ref={bodyRef} className="rfz-hn__dock-copy">
            <div className="rfz-hn__head">
              <span className="rfz-hn__icon" aria-hidden="true">
                <M3Shape shape="cookie" morphStyle={false} />
              </span>
              <span className="rfz-hn__eyebrow">Shared context</span>
            </div>
            <p className="rfz-hn__body">{NOTE_COPY}</p>
          </div>
        </div>
      </aside>
    </div>
  );
});
