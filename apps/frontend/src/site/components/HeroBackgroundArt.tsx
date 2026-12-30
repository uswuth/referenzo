import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { forwardRef, useRef } from "react";
import { M3_SHAPE_PATHS } from "../shared/m3/M3Shapes";
import "./hero-background-art.css";

gsap.registerPlugin(useGSAP);

/**
 * HeroBackgroundArt — Locked H3: Sculpted Ribbon Horizon
 * Sweeping diagonal organic Bézier ribbons, dashed flow crest, hollow framing
 * rings, and calm kinetic M3 satellites with layered quickTo pointer parallax.
 *
 * Outer ref is reserved for HeroSection's scroll-driven exit scrub so GSAP
 * transform ownership never collides with internal mount / parallax motion.
 */
export const HeroBackgroundArt = forwardRef<HTMLDivElement>(function HeroBackgroundArt(_, outerRef) {
  const innerRef = useRef<HTMLDivElement>(null);
  const deepRef = useRef<HTMLDivElement>(null);
  const midRef = useRef<HTMLDivElement>(null);
  const nodesRef = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      const mm = gsap.matchMedia();

      mm.add(
        {
          isFinePointer: "(hover: hover) and (pointer: fine)",
          reduceMotion: "(prefers-reduced-motion: reduce)",
        },
        (ctx) => {
          const { isFinePointer, reduceMotion } = ctx.conditions ?? {};
          if (reduceMotion) return;

          const tl = gsap.timeline({ defaults: { ease: "power3.out" } });

          tl.fromTo(
            ".rfz-hba-mass",
            { scale: 0.9, opacity: 0 },
            { scale: 1, opacity: 1, duration: 0.95, stagger: 0.1, clearProps: "transform" },
            0,
          )
            .fromTo(
              ".rfz-hba-draw",
              { strokeDasharray: 1, strokeDashoffset: 1, opacity: 0 },
              {
                strokeDashoffset: 0,
                opacity: 1,
                duration: 0.95,
                stagger: 0.08,
                ease: "power2.out",
                clearProps: "strokeDasharray,strokeDashoffset",
              },
              0.08,
            )
            .fromTo(
              ".rfz-hba-pop",
              { scale: 0.25, opacity: 0 },
              {
                scale: 1,
                opacity: 1,
                duration: 0.58,
                stagger: 0.06,
                ease: "back.out(1.65)",
                clearProps: "transform",
              },
              0.26,
            );

          if (!isFinePointer) return;
          const deep = deepRef.current;
          const mid = midRef.current;
          const nodes = nodesRef.current;
          if (!deep || !mid || !nodes) return;

          const qDeepX = gsap.quickTo(deep, "x", { duration: 1.05, ease: "power3.out" });
          const qDeepY = gsap.quickTo(deep, "y", { duration: 1.05, ease: "power3.out" });
          const qMidX = gsap.quickTo(mid, "x", { duration: 0.85, ease: "power3.out" });
          const qMidY = gsap.quickTo(mid, "y", { duration: 0.85, ease: "power3.out" });
          const qNodesX = gsap.quickTo(nodes, "x", { duration: 0.65, ease: "power3.out" });
          const qNodesY = gsap.quickTo(nodes, "y", { duration: 0.65, ease: "power3.out" });

          const onMove = (e: PointerEvent) => {
            const nx = (e.clientX / window.innerWidth - 0.5) * 2;
            const ny = (e.clientY / window.innerHeight - 0.5) * 2;
            qDeepX(nx * -12);
            qDeepY(ny * -10);
            qMidX(nx * 18);
            qMidY(ny * 14);
            qNodesX(nx * 26);
            qNodesY(ny * 18);
          };

          const onLeave = () => {
            qDeepX(0);
            qDeepY(0);
            qMidX(0);
            qMidY(0);
            qNodesX(0);
            qNodesY(0);
          };

          window.addEventListener("pointermove", onMove, { passive: true });
          document.addEventListener("pointerleave", onLeave);

          return () => {
            window.removeEventListener("pointermove", onMove);
            document.removeEventListener("pointerleave", onLeave);
          };
        },
      );

      return () => mm.revert();
    },
    { scope: innerRef },
  );

  return (
    <div ref={outerRef} className="rfz-hba" aria-hidden="true">
      <div ref={innerRef} className="rfz-hba__inner">
        {/* Layer 1: Sweeping diagonal full-bleed organic ribbons */}
        <div ref={deepRef} className="rfz-hba__layer">
          <svg viewBox="0 0 1440 900" preserveAspectRatio="xMidYMid slice" className="rfz-hba__svg">
            <path
              d="M -120 -40 C 180 180, 520 60, 860 155 C 1180 245, 1340 85, 1580 -30 L 1580 -140 L -120 -140 Z"
              className="rfz-h3-ribbon rfz-h3-ribbon--top rfz-hba-mass"
            />
            <path
              d="M -120 695 C 210 580, 480 820, 835 725 C 1140 645, 1310 565, 1580 655 L 1580 1020 L -120 1020 Z"
              className="rfz-h3-ribbon rfz-h3-ribbon--bot rfz-hba-mass"
            />
            <path
              d="M -120 790 C 260 680, 620 885, 1020 740 C 1270 650, 1410 700, 1580 760 L 1580 1020 L -120 1020 Z"
              className="rfz-h3-ribbon rfz-h3-ribbon--mid rfz-hba-mass"
            />
          </svg>
        </div>

        {/* Layer 2: Flowing single-line crest curve + hollow geometric rings */}
        <div ref={midRef} className="rfz-hba__layer">
          <svg viewBox="0 0 1440 900" preserveAspectRatio="xMidYMid slice" className="rfz-hba__svg">
            <path
              d="M -60 660 C 240 545, 500 790, 845 695 C 1135 615, 1310 535, 1520 620"
              pathLength={1}
              className="rfz-h3-crest rfz-hba-draw"
            />
            <circle
              cx="225" cy="245" r="108"
              pathLength={1}
              className="rfz-h3-ring rfz-h3-ring--a rfz-hba-draw"
            />
            <circle
              cx="1215" cy="275" r="82"
              pathLength={1}
              className="rfz-h3-ring rfz-h3-ring--b rfz-hba-draw"
            />
          </svg>
        </div>

        {/* Layer 3: Calm floating kinetic satellites
            Outer <g> owns SVG translate/scale permanently; inner <g> owns GSAP pop/opacity
            so clearProps never overwrites SVG placement or blows a satellite up to scale(1). */}
        <div ref={nodesRef} className="rfz-hba__layer">
          <svg viewBox="0 0 1440 900" preserveAspectRatio="xMidYMid slice" className="rfz-hba__svg">
            <g transform="translate(195 215) scale(0.56)">
              <g className="rfz-h3-sat rfz-h3-sat--a rfz-hba-pop">
                <path d={M3_SHAPE_PATHS.flower} />
              </g>
            </g>
            <g transform="translate(1192 252) scale(0.46)">
              <g className="rfz-h3-sat rfz-h3-sat--b rfz-hba-pop">
                <path d={M3_SHAPE_PATHS.sunburst} />
              </g>
            </g>
            <g transform="translate(1070 675) scale(0.42)" className="rfz-hba-tier--tablet">
              <g className="rfz-h3-sat rfz-h3-sat--c rfz-hba-pop">
                <path d={M3_SHAPE_PATHS.clover} />
              </g>
            </g>
            <g transform="translate(270 660) scale(0.36)" className="rfz-hba-tier--desktop">
              <g className="rfz-h3-sat rfz-h3-sat--d rfz-hba-pop">
                <path d={M3_SHAPE_PATHS.pill} />
              </g>
            </g>
          </svg>
        </div>

        <div className="rfz-hba__vignette" />
      </div>
    </div>
  );
});
