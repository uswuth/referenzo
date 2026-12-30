import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { ArrowLeft, ArrowUpRight, Home, Unlink } from "lucide-react";
import { useRef } from "react";
import { Button } from "@/components/ui/button";
import { useAppearanceStore } from "@/store/useAppearanceStore";

export interface NotFoundPageProps {
  pathname: string;
  onNavigate: (path: string) => void;
}

const SCALLOP_PATH =
  "M60 6C69.2 6 75.8 14.2 84.5 17.8C93.2 21.4 103.5 20 109.8 26.3C116.1 32.6 114.7 42.9 114.7 52.3C114.7 61.7 119.5 68.4 115.9 77.1C112.3 85.8 103.1 90.4 96.8 96.7C90.5 103 85.8 112.2 77.1 115.8C68.4 119.4 58.1 114.6 48.7 114.6C39.3 114.6 29 116 22.7 109.7C16.4 103.4 17.8 93.1 14.2 84.4C10.6 75.7 2.4 69.1 2.4 59.9C2.4 50.7 10.6 44.1 14.2 35.4C17.8 26.7 16.4 16.4 22.7 10.1C29 3.8 39.3 5.2 48.7 5.2C52.5 5.2 56.3 6 60 6Z";

function goBackOrHome(onNavigate: (path: string) => void) {
  if (typeof window !== "undefined" && window.history.length > 1) {
    window.history.back();
    return;
  }
  onNavigate("/");
}

function isMotionAllowed(reducedMotionPref: boolean): boolean {
  if (reducedMotionPref) return false;
  if (typeof window === "undefined") return false;
  return !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function NotFoundPage({ pathname, onNavigate }: NotFoundPageProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const glowPrimaryRef = useRef<HTMLDivElement>(null);
  const glowTrailRef = useRef<HTMLDivElement>(null);
  const glyphWrapRef = useRef<HTMLDivElement>(null);
  const leftFourRef = useRef<HTMLSpanElement>(null);
  const rightFourRef = useRef<HTMLSpanElement>(null);
  const scallopBtnRef = useRef<HTMLButtonElement>(null);
  const scallopSvgRef = useRef<SVGSVGElement>(null);
  const scallopIconRef = useRef<HTMLSpanElement>(null);
  const pulseRingRef = useRef<HTMLSpanElement>(null);
  const spinCountRef = useRef(0);

  const reducedMotion = useAppearanceStore((state) => state.reducedMotion);

  const quickRefs = useRef<{
    glowX?: gsap.QuickToFunc;
    glowY?: gsap.QuickToFunc;
    trailX?: gsap.QuickToFunc;
    trailY?: gsap.QuickToFunc;
    scallopX?: gsap.QuickToFunc;
    scallopY?: gsap.QuickToFunc;
    iconX?: gsap.QuickToFunc;
    iconY?: gsap.QuickToFunc;
    leftX?: gsap.QuickToFunc;
    leftY?: gsap.QuickToFunc;
    rightX?: gsap.QuickToFunc;
    rightY?: gsap.QuickToFunc;
  }>({});

  useGSAP(
    () => {
      if (reducedMotion) return;
      const mm = gsap.matchMedia();

      mm.add("(prefers-reduced-motion: no-preference)", () => {
        // Choreographed M3 Expressive entrance timeline
        const tl = gsap.timeline({ defaults: { ease: "power3.out" } });

        tl.fromTo(
          ".nf-chrome",
          { y: -14, opacity: 0 },
          {
            y: 0,
            opacity: 1,
            duration: 0.55,
            stagger: 0.06,
            clearProps: "transform,opacity",
          },
          0,
        )
          .fromTo(
            [leftFourRef.current, rightFourRef.current],
            { y: 56, scale: 0.86, opacity: 0 },
            {
              y: 0,
              scale: 1,
              opacity: 1,
              duration: 0.85,
              stagger: 0.08,
              ease: "back.out(1.45)",
              clearProps: "opacity",
            },
            0.05,
          )
          .fromTo(
            scallopBtnRef.current,
            { scale: 0.35, rotation: -38, opacity: 0 },
            {
              scale: 1,
              rotation: 0,
              opacity: 1,
              duration: 0.95,
              ease: "elastic.out(1, 0.58)",
              clearProps: "opacity",
            },
            0.12,
          )
          .fromTo(
            scallopIconRef.current,
            { scale: 0.4, rotation: 40, opacity: 0 },
            {
              scale: 1,
              rotation: 0,
              opacity: 1,
              duration: 0.72,
              ease: "back.out(2)",
              clearProps: "opacity",
            },
            0.28,
          )
          .fromTo(
            ".nf-footer-item",
            { y: 20, opacity: 0 },
            {
              y: 0,
              opacity: 1,
              duration: 0.6,
              stagger: 0.07,
              clearProps: "transform,opacity",
            },
            0.32,
          );

        // Gentle continuous ambient rotation on the scallop shell
        if (scallopSvgRef.current) {
          gsap.to(scallopSvgRef.current, {
            rotation: 360,
            duration: 42,
            ease: "none",
            repeat: -1,
            transformOrigin: "50% 50%",
          });
        }

        // Subtle idle glow drift before pointer enters
        const centerX = window.innerWidth / 2;
        const centerY = window.innerHeight / 2;
        if (glowPrimaryRef.current) {
          gsap.set(glowPrimaryRef.current, { x: centerX, y: centerY });
        }
        if (glowTrailRef.current) {
          gsap.set(glowTrailRef.current, { x: centerX, y: centerY });
        }

        // Compositor-only quickTo functions for smooth magnetic pointer tracking
        quickRefs.current = {
          glowX: glowPrimaryRef.current
            ? gsap.quickTo(glowPrimaryRef.current, "x", { duration: 0.75, ease: "power3.out" })
            : undefined,
          glowY: glowPrimaryRef.current
            ? gsap.quickTo(glowPrimaryRef.current, "y", { duration: 0.75, ease: "power3.out" })
            : undefined,
          trailX: glowTrailRef.current
            ? gsap.quickTo(glowTrailRef.current, "x", { duration: 1.35, ease: "power2.out" })
            : undefined,
          trailY: glowTrailRef.current
            ? gsap.quickTo(glowTrailRef.current, "y", { duration: 1.35, ease: "power2.out" })
            : undefined,
          scallopX: scallopBtnRef.current
            ? gsap.quickTo(scallopBtnRef.current, "x", { duration: 0.5, ease: "power3.out" })
            : undefined,
          scallopY: scallopBtnRef.current
            ? gsap.quickTo(scallopBtnRef.current, "y", { duration: 0.5, ease: "power3.out" })
            : undefined,
          iconX: scallopIconRef.current
            ? gsap.quickTo(scallopIconRef.current, "x", { duration: 0.38, ease: "power3.out" })
            : undefined,
          iconY: scallopIconRef.current
            ? gsap.quickTo(scallopIconRef.current, "y", { duration: 0.38, ease: "power3.out" })
            : undefined,
          leftX: leftFourRef.current
            ? gsap.quickTo(leftFourRef.current, "x", { duration: 0.65, ease: "power3.out" })
            : undefined,
          leftY: leftFourRef.current
            ? gsap.quickTo(leftFourRef.current, "y", { duration: 0.65, ease: "power3.out" })
            : undefined,
          rightX: rightFourRef.current
            ? gsap.quickTo(rightFourRef.current, "x", { duration: 0.65, ease: "power3.out" })
            : undefined,
          rightY: rightFourRef.current
            ? gsap.quickTo(rightFourRef.current, "y", { duration: 0.65, ease: "power3.out" })
            : undefined,
        };
      });

      return () => {
        quickRefs.current = {};
        mm.revert();
      };
    },
    { scope: rootRef, dependencies: [reducedMotion] },
  );

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isMotionAllowed(reducedMotion)) return;
    const q = quickRefs.current;
    q.glowX?.(e.clientX);
    q.glowY?.(e.clientY);
    q.trailX?.(e.clientX);
    q.trailY?.(e.clientY);

    const w = window.innerWidth || 1;
    const h = window.innerHeight || 1;
    const nx = (e.clientX / w - 0.5) * 2;
    const ny = (e.clientY / h - 0.5) * 2;

    // Subtle parallax depth across numerals
    q.leftX?.(nx * -12);
    q.leftY?.(ny * -8);
    q.rightX?.(nx * -12);
    q.rightY?.(ny * -8);

    // Stronger magnetic pull when pointer nears the Scallop centerpiece
    if (scallopBtnRef.current) {
      const rect = scallopBtnRef.current.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const dx = e.clientX - cx;
      const dy = e.clientY - cy;
      const dist = Math.hypot(dx, dy);
      const radius = Math.max(rect.width * 1.45, 220);

      if (dist < radius) {
        const pull = (1 - dist / radius) * 0.34;
        q.scallopX?.(dx * pull);
        q.scallopY?.(dy * pull);
        q.iconX?.(dx * pull * 0.55);
        q.iconY?.(dy * pull * 0.55);
      } else {
        q.scallopX?.(nx * 10);
        q.scallopY?.(ny * 8);
        q.iconX?.(nx * 5);
        q.iconY?.(ny * 4);
      }
    }
  };

  const handlePointerLeave = () => {
    if (!isMotionAllowed(reducedMotion)) return;
    const q = quickRefs.current;
    q.scallopX?.(0);
    q.scallopY?.(0);
    q.iconX?.(0);
    q.iconY?.(0);
    q.leftX?.(0);
    q.leftY?.(0);
    q.rightX?.(0);
    q.rightY?.(0);
  };

  const handleScallopPress = () => {
    if (!isMotionAllowed(reducedMotion) || !scallopBtnRef.current) return;
    spinCountRef.current += 1;
    const targetRot = spinCountRef.current * 45;

    gsap
      .timeline()
      .to(scallopBtnRef.current, {
        scale: 0.88,
        duration: 0.1,
        ease: "power2.out",
      })
      .to(scallopBtnRef.current, {
        scale: 1,
        rotation: targetRot,
        duration: 0.9,
        ease: "elastic.out(1, 0.45)",
      });

    if (scallopIconRef.current) {
      gsap
        .timeline()
        .to(scallopIconRef.current, {
          scale: 0.8,
          rotation: -targetRot - 18,
          duration: 0.12,
          ease: "power2.out",
        })
        .to(scallopIconRef.current, {
          scale: 1,
          rotation: -targetRot,
          duration: 0.75,
          ease: "back.out(2.2)",
        });
    }

    if (pulseRingRef.current) {
      gsap.fromTo(
        pulseRingRef.current,
        { scale: 0.92, opacity: 0.55 },
        {
          scale: 1.55,
          opacity: 0,
          duration: 0.75,
          ease: "power3.out",
        },
      );
    }
  };

  const handleMagneticBtnMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!isMotionAllowed(reducedMotion)) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const dx = e.clientX - (rect.left + rect.width / 2);
    const dy = e.clientY - (rect.top + rect.height / 2);
    gsap.to(e.currentTarget, {
      x: dx * 0.2,
      y: dy * 0.22,
      duration: 0.3,
      ease: "power3.out",
      overwrite: "auto",
    });
  };

  const handleMagneticBtnLeave = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!isMotionAllowed(reducedMotion)) return;
    gsap.to(e.currentTarget, {
      x: 0,
      y: 0,
      duration: 0.55,
      ease: "elastic.out(1, 0.5)",
      overwrite: "auto",
    });
  };

  return (
    <div
      ref={rootRef}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      className="relative flex min-h-screen flex-col overflow-hidden bg-[var(--md-sys-color-surface)] text-[var(--md-sys-color-on-surface)]"
    >
      {/* Cursor-following magnetic tonal glows */}
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
        <div
          ref={glowTrailRef}
          className="absolute top-0 left-0 h-[34rem] w-[34rem] -translate-x-1/2 -translate-y-1/2 rounded-[var(--md-sys-shape-corner-full)] bg-[var(--md-sys-color-tertiary-container)] opacity-25 blur-[110px]"
          style={{ willChange: "transform" }}
        />
        <div
          ref={glowPrimaryRef}
          className="absolute top-0 left-0 h-[26rem] w-[26rem] -translate-x-1/2 -translate-y-1/2 rounded-[var(--md-sys-shape-corner-full)] bg-[var(--md-sys-color-primary-container)] opacity-45 blur-[88px]"
          style={{ willChange: "transform" }}
        />
      </div>

      {/* Minimal top brand mark */}
      <header className="nf-chrome relative z-20 flex items-center justify-between px-5 py-4 sm:px-8">
        <button
          type="button"
          onClick={() => onNavigate("/")}
          className="inline-flex items-center gap-2.5 rounded-[var(--md-sys-shape-corner-full)] pr-3 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--md-sys-color-focus-ring)]"
        >
          <span
            aria-hidden="true"
            className="flex h-8 w-8 items-center justify-center rounded-[var(--md-sys-shape-corner-medium)] bg-[var(--md-sys-color-primary)] text-sm font-bold text-[var(--md-sys-color-on-primary)]"
          >
            R
          </span>
          <span className="text-sm font-semibold tracking-tight text-[var(--md-sys-color-on-surface)]">
            Referenzo
          </span>
        </button>

        <Button
          type="button"
          variant="ghost"
          size="sm"
          onPointerMove={handleMagneticBtnMove}
          onPointerLeave={handleMagneticBtnLeave}
          onClick={() => onNavigate("/app")}
        >
          Open App
          <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Button>
      </header>

      {/* Pure negative-space interactive Scallop centerpiece */}
      <main className="relative z-10 flex flex-1 items-center justify-center px-5 pb-24 sm:px-8 sm:pb-16">
        <div
          ref={glyphWrapRef}
          aria-label="Error 404"
          className="flex items-center justify-center gap-4 select-none sm:gap-8"
        >
          <span
            ref={leftFourRef}
            className="text-[clamp(6.5rem,24vw,15rem)] leading-none font-bold tracking-tighter text-[var(--md-sys-color-on-surface)]"
            style={{ willChange: "transform" }}
          >
            4
          </span>

          <div className="relative flex items-center justify-center">
            <span
              ref={pulseRingRef}
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 rounded-[var(--md-sys-shape-corner-full)] border-2 border-[var(--md-sys-color-primary)] opacity-0"
              style={{ willChange: "transform, opacity" }}
            />
            <button
              ref={scallopBtnRef}
              type="button"
              onClick={handleScallopPress}
              aria-label="Interactive 404 emblem — click to pulse"
              title="Click to spin"
              className="group relative flex h-[clamp(6.5rem,22vw,14rem)] w-[clamp(6.5rem,22vw,14rem)] cursor-pointer items-center justify-center rounded-[var(--md-sys-shape-corner-full)] focus-visible:outline-2 focus-visible:outline-offset-8 focus-visible:outline-[var(--md-sys-color-focus-ring)]"
              style={{ willChange: "transform" }}
            >
              <svg
                ref={scallopSvgRef}
                viewBox="0 0 120 120"
                className="h-full w-full text-[var(--md-sys-color-primary-container)] drop-shadow-[var(--md-sys-elevation-level2)] transition-colors duration-300 group-hover:text-[var(--md-sys-color-primary)]/90 motion-reduce:transition-none"
                fill="currentColor"
                style={{ willChange: "transform" }}
              >
                <path d={SCALLOP_PATH} />
              </svg>
              <span
                ref={scallopIconRef}
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 flex items-center justify-center text-[var(--md-sys-color-on-primary-container)] transition-colors duration-300 group-hover:text-[var(--md-sys-color-on-primary)] motion-reduce:transition-none"
                style={{ willChange: "transform" }}
              >
                <Unlink className="h-[34%] w-[34%]" strokeWidth={2.2} />
              </span>
            </button>
          </div>

          <span
            ref={rightFourRef}
            className="text-[clamp(6.5rem,24vw,15rem)] leading-none font-bold tracking-tighter text-[var(--md-sys-color-on-surface)]"
            style={{ willChange: "transform" }}
          >
            4
          </span>
        </div>
      </main>

      {/* Corner-anchored copy & magnetic actions */}
      <footer className="relative z-20 flex flex-col gap-3 px-5 pb-6 sm:flex-row sm:items-end sm:justify-between sm:px-8 sm:pb-8">
        <div className="nf-footer-item max-w-xs space-y-1">
          <h1 className="text-base font-semibold tracking-tight text-[var(--md-sys-color-on-surface)]">
            Page not found
          </h1>
          <p className="truncate font-mono text-xs text-[var(--md-sys-color-on-surface-variant)]">
            {pathname}
          </p>
        </div>

        <div className="nf-footer-item flex flex-wrap items-center gap-2 sm:justify-end">
          <Button
            type="button"
            size="sm"
            onPointerMove={handleMagneticBtnMove}
            onPointerLeave={handleMagneticBtnLeave}
            onClick={() => onNavigate("/")}
          >
            <Home className="h-3.5 w-3.5" aria-hidden="true" />
            Home
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onPointerMove={handleMagneticBtnMove}
            onPointerLeave={handleMagneticBtnLeave}
            onClick={() => goBackOrHome(onNavigate)}
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Back
          </Button>
        </div>
      </footer>
    </div>
  );
}
