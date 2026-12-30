import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { ArrowRight } from "lucide-react";
import { useRef, useState } from "react";
import { MagneticPillButton } from "../shared/m3/M3Primitives";
import { M3Shape } from "../shared/m3/M3Shapes";
import type { SiteSubPage } from "../pages/pageTypes";
import { HeroBackgroundArt } from "./HeroBackgroundArt";
import { HeroNoteCard } from "./HeroNoteCard";
import { HeroRevealContinuity, type ContextMode } from "./HeroRevealVariants";
import { ThinkingShape } from "./ThinkingShapeLab";
import "../../styles/site/hero.css";

gsap.registerPlugin(ScrollTrigger, useGSAP);

interface HeroSectionProps {
  onGoPage: (page: SiteSubPage) => void;
}

export function HeroSection({ onGoPage }: HeroSectionProps) {
  const [contextMode, setContextMode] = useState<ContextMode>("before");
  const [cardRevealed, setCardRevealed] = useState(false);
  const modeRef = useRef<ContextMode>("before");
  const revealedRef = useRef(false);
  const userOverrideRef = useRef(false);
  const heroRef = useRef<HTMLElement>(null);
  const floodFadeRef = useRef<HTMLDivElement>(null);
  const shapeSlotRef = useRef<HTMLSpanElement>(null);
  const shapeWrapRef = useRef<HTMLDivElement>(null);
  const leftWordRef = useRef<HTMLSpanElement>(null);
  const rightWordRef = useRef<HTMLSpanElement>(null);
  const line2Ref = useRef<HTMLSpanElement>(null);
  const footerRef = useRef<HTMLDivElement>(null);
  const revealRef = useRef<HTMLDivElement>(null);
  const blobARef = useRef<SVGSVGElement>(null);
  const blobBRef = useRef<SVGSVGElement>(null);
  const stackRef = useRef<HTMLDivElement>(null);
  const bgArtRef = useRef<HTMLDivElement>(null);
  const noteCardRef = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      const hero = heroRef.current;
      const floodFade = floodFadeRef.current;
      const shapeSlot = shapeSlotRef.current;
      const shapeWrap = shapeWrapRef.current;
      const leftWord = leftWordRef.current;
      const rightWord = rightWordRef.current;
      const line2 = line2Ref.current;
      const footer = footerRef.current;
      const reveal = revealRef.current;

      if (!hero || !floodFade || !shapeSlot || !shapeWrap || !leftWord || !rightWord || !line2 || !footer || !reveal) {
        return;
      }

      const mm = gsap.matchMedia();

      mm.add(
        {
          isDesktop: "(min-width: 821px)",
          reduceMotion: "(prefers-reduced-motion: reduce)",
        },
        (context) => {
          const { isDesktop, reduceMotion } = context.conditions ?? {};
          if (reduceMotion) {
            revealedRef.current = true;
            setCardRevealed(true);
            return;
          }

          // ── One-shot mount entrance choreography ─────────────────────────────
          // Targets ONLY inner wrappers / child elements so it never collides
          // with the ScrollTrigger scrub transforms on outer refs.
          const introTl = gsap.timeline({ defaults: { ease: "power4.out" } });

          introTl
            .fromTo(
              ".rfz-word-inner",
              { yPercent: 108, opacity: 0 },
              {
                yPercent: 0,
                opacity: 1,
                duration: 0.85,
                stagger: 0.08,
                clearProps: "transform,opacity",
              },
              0.08,
            )
            .fromTo(
              ".rfz-morph-enter",
              { scale: 0.3, rotation: -30, opacity: 0 },
              {
                scale: 1,
                rotation: 0,
                opacity: 1,
                duration: 0.92,
                ease: "back.out(1.65)",
                clearProps: "transform,opacity",
              },
              0.16,
            )
            .fromTo(
              ".rfz-morph-hero__actions > *",
              { y: 18, scale: 0.94, opacity: 0 },
              {
                y: 0,
                scale: 1,
                opacity: 1,
                duration: 0.62,
                stagger: 0.08,
                ease: "back.out(1.35)",
                clearProps: "transform,opacity",
              },
              0.44,
            );

          // Cache resting slot dimensions cleanly (updated on refresh/resize)
          let baseW = 84;
          let baseH = 82;
          let maxScale = 28;

          const measure = () => {
            const rect = shapeSlot.getBoundingClientRect();
            baseW = Math.max(1, rect.width || 84);
            baseH = Math.max(1, rect.height || 82);
            const minDim = Math.min(baseW, baseH);
            const maxViewport = Math.hypot(window.innerWidth, window.innerHeight);
            maxScale = Math.max(24, (maxViewport * 1.5) / minDim);
          };
          measure();

          const bgArt = bgArtRef.current;
          const noteCard = noteCardRef.current;

          const applyCoupledFrame = (p: number) => {
            // Stage 0..0.52 drives shape scale smoothly from 1 -> maxScale
            // Stage 0.52..0.72 reveals the card in "Before" state
            // Stage 0.72..1.00 waits on this section and auto-flips to "With Referenzo"
            const sp = Math.min(1, Math.max(0, p / 0.52));
            const scale = 1 + Math.pow(sp, 1.85) * (maxScale - 1);

            const dx = (scale - 1) * (baseW / 2) * 0.88;
            const dy = (scale - 1) * (baseH / 2) * 0.88;

            const footOp = Math.max(0, Math.min(1, 1 - Math.max(0, (sp - 0.12) / 0.35)));
            const floodOp = Math.max(0, Math.min(1, (p - 0.4) / 0.14));

            shapeWrap.style.transform = `scale(${scale.toFixed(4)})`;
            leftWord.style.transform = `translate3d(${(-dx).toFixed(1)}px, 0, 0)`;
            leftWord.style.opacity = "1";
            rightWord.style.transform = `translate3d(${dx.toFixed(1)}px, 0, 0)`;
            rightWord.style.opacity = "1";
            line2.style.transform = `translate3d(0, ${dy.toFixed(1)}px, 0)`;
            line2.style.opacity = "1";
            footer.style.transform = `translate3d(0, ${(dy * 0.65).toFixed(1)}px, 0)`;
            footer.style.opacity = footOp.toFixed(3);
            floodFade.style.opacity = floodOp.toFixed(3);

            // Trigger the meter 0 → full & counter 0 → ∞ animation once the card is fully visible
            if (p < 0.45 && revealedRef.current) {
              revealedRef.current = false;
              setCardRevealed(false);
            } else if (p >= 0.56 && !revealedRef.current) {
              revealedRef.current = true;
              setCardRevealed(true);
            }

            // Reset manual override when scrolling back above the reveal card
            if (p < 0.45) {
              userOverrideRef.current = false;
            }
            if (!userOverrideRef.current) {
              const nextMode: ContextMode = p >= 0.78 ? "with" : "before";
              if (modeRef.current !== nextMode) {
                modeRef.current = nextMode;
                setContextMode(nextMode);
              }
            }

            // Subtle spatial dive through the art-directed context map on scroll
            if (bgArt) {
              const drift = Math.min(1, p / 0.36);
              bgArt.style.transform = `scale(${(1 + drift * 0.22).toFixed(4)})`;
              bgArt.style.opacity = (1 - drift).toFixed(3);
            }

            // Slide the right-edge context note off-screen cleanly as scroll begins
            if (noteCard) {
              const exit = Math.min(1, p / 0.24);
              noteCard.style.transform = `translate3d(${(exit * 140).toFixed(1)}px, ${(exit * 20).toFixed(1)}px, 0)`;
              noteCard.style.opacity = (1 - exit).toFixed(3);
            }
          };

          const tl = gsap.timeline({
            scrollTrigger: {
              trigger: hero,
              start: "top top",
              end: isDesktop ? "+=195%" : "+=140%",
              pin: true,
              scrub: 0.45,
              invalidateOnRefresh: true,
              onRefreshInit: measure,
              onUpdate: (self) => applyCoupledFrame(self.progress),
              onLeaveBack: () => applyCoupledFrame(0),
            },
          });

          // Drive the reveal screen cleanly once the morph shape fills the viewport
          tl.fromTo(
            reveal,
            { opacity: 0, y: 32, scale: 0.96 },
            {
              opacity: 1,
              y: 0,
              scale: 1,
              duration: 0.16,
              ease: "power2.out",
            },
            0.42,
          );

          if (stackRef.current) {
            tl.fromTo(
              stackRef.current,
              { y: 42, rotation: -2 },
              { y: 0, rotation: 0, duration: 0.26, ease: "power2.out" },
              0.42,
            );
          }

          if (blobARef.current && blobBRef.current) {
            tl.fromTo(
              blobARef.current,
              { rotation: -12, scale: 0.85, opacity: 0 },
              { rotation: 18, scale: 1.08, opacity: 0.2, duration: 0.36, ease: "none" },
              0.38,
            ).fromTo(
              blobBRef.current,
              { rotation: 16, scale: 0.8, opacity: 0 },
              { rotation: -14, scale: 1.12, opacity: 0.22, duration: 0.36, ease: "none" },
              0.38,
            );
          }

          // Keep total timeline duration at 1.0 so the pin holds smoothly past 0.74 -> 1.0
          tl.to({}, { duration: 0.32 }, 0.68);

          if (window.scrollY <= 2) {
            applyCoupledFrame(0);
            tl.progress(0);
          }
        },
      );

      return () => mm.revert();
    },
    { scope: heroRef },
  );

  return (
    <section ref={heroRef} className="rfz-morph-hero" aria-label="Referenzo introduction">
      {/* Art-directed M3 Expressive "Sculpted Ribbon Horizon" background */}
      <HeroBackgroundArt ref={bgArtRef} />

      {/* Off-screen-entering context card tucked into negative space (persisted in localStorage) */}
      <HeroNoteCard ref={noteCardRef} />

      {/* Headline with the SINGLE live animated M3 Expressive shape */}
      <div className="rfz-morph-hero__type">
        <div className="rfz-morph-hero__row">
          <span ref={leftWordRef} className="rfz-morph-hero__word">
            <span className="rfz-word-clip">
              <span className="rfz-word-inner">Think</span>
            </span>
          </span>

          <span ref={shapeSlotRef} className="rfz-inline-pill-slot" data-variant="morph" aria-hidden="true">
            <div ref={shapeWrapRef} className="rfz-inline-pill-mark">
              <div className="rfz-morph-enter">
                <ThinkingShape variant="morph" speed={1} paused={false} />
              </div>
            </div>
          </span>

          <span ref={rightWordRef} className="rfz-morph-hero__word">
            <span className="rfz-word-clip">
              <span className="rfz-word-inner">in structure</span>
            </span>
          </span>
        </div>

        <span ref={line2Ref} className="rfz-morph-hero__word">
          <span className="rfz-word-clip">
            <span className="rfz-word-inner">build with context.</span>
          </span>
        </span>

        <div ref={footerRef} className="rfz-morph-hero__footer">
          <div className="rfz-morph-hero__actions">
            <MagneticPillButton variant="primary" onClick={() => onGoPage("download")}>
              <span>Get Referenzo</span>
              <ArrowRight size={16} />
            </MagneticPillButton>
            <MagneticPillButton variant="tonal" onClick={() => onGoPage("features")}>
              <span>Explore Features</span>
            </MagneticPillButton>
          </div>
        </div>
      </div>

      {/* Seamless solid primary lock-in once the live shape fills the viewport */}
      <div ref={floodFadeRef} className="rfz-flood-fade" aria-hidden="true" />

      {/* Expressive editorial composition revealed once the pill floods the screen */}
      <div ref={revealRef} className="rfz-morph-reveal">
        <M3Shape ref={blobARef} shape="clover" morphStyle={false} className="rfz-reveal-blob rfz-reveal-blob--a" />
        <M3Shape ref={blobBRef} shape="cookie" morphStyle={false} className="rfz-reveal-blob rfz-reveal-blob--b" />

        <div ref={stackRef} className="rfz-morph-reveal__inner">
          <HeroRevealContinuity
            mode={contextMode}
            revealed={cardRevealed}
            onSelectMode={(next) => {
              userOverrideRef.current = true;
              modeRef.current = next;
              setContextMode(next);
            }}
          />
        </div>
      </div>
    </section>
  );
}
