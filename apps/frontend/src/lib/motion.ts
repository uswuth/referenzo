import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { Flip } from "gsap/Flip";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useAppearanceStore } from "@/store/useAppearanceStore";

gsap.registerPlugin(useGSAP, Flip, ScrollTrigger);

/**
 * Authoritative Material 3 Expressive motion tokens for GSAP sequences.
 * Mirrors CSS variables in src/styles/m3/m3-expressive-tokens.css.
 */
export const M3_DURATION = {
  short: 0.18,
  medium: 0.36,
  long: 0.54,
  spatial: 0.48,
  exit: 0.22,
} as const;

export const M3_EASE = {
  /** Expressive spatial spring with subtle overshoot for position/scale/layout. */
  spatial: "back.out(1.45)",
  /** Faster snappy spatial settle for interactive controls. */
  spatialFast: "back.out(1.25)",
  /** Non-overshooting smooth curve for opacity, color, and border-radius. */
  effects: "power3.out",
  /** Non-overshooting deceleration for shape transitions (never clamps to 0px). */
  shape: "power2.out",
  /** Crisp dismissal curve (faster than entrance). */
  exit: "power2.in",
} as const;

export function shouldReduceMotion(): boolean {
  if (useAppearanceStore.getState().reducedMotion) {
    return true;
  }
  if (typeof window !== "undefined" && typeof window.matchMedia === "function") {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  }
  return false;
}

export interface StaggerEntranceOptions {
  y?: number;
  stagger?: number;
  duration?: number;
  delay?: number;
  ease?: string;
}

/**
 * Coordinates staggered entrance motion for dashboard grids, lists, and cards.
 * Collapses cleanly to an immediate reveal when reduced motion is enabled.
 */
export function animateEntranceStagger(
  targets: gsap.TweenTarget,
  options: StaggerEntranceOptions = {},
): gsap.core.Tween {
  const {
    y = 18,
    stagger = 0.045,
    duration = M3_DURATION.medium,
    delay = 0,
    ease = M3_EASE.spatialFast,
  } = options;

  if (shouldReduceMotion()) {
    return gsap.set(targets, { opacity: 1, y: 0, clearProps: "transform" });
  }

  return gsap.fromTo(
    targets,
    { opacity: 0, y },
    {
      opacity: 1,
      y: 0,
      duration,
      stagger,
      delay,
      ease,
      clearProps: "transform",
    },
  );
}

/**
 * Animates a panel, sheet, or inspector surface entering from its spatial origin.
 */
export function animateSurfaceReveal(
  target: gsap.TweenTarget,
  axis: "x" | "y" = "x",
  distance = 24,
): gsap.core.Tween {
  if (shouldReduceMotion()) {
    return gsap.set(target, { opacity: 1, x: 0, y: 0, clearProps: "transform" });
  }

  const fromVars: gsap.TweenVars = { opacity: 0, [axis]: distance };
  const toVars: gsap.TweenVars = {
    opacity: 1,
    [axis]: 0,
    duration: M3_DURATION.spatial,
    ease: M3_EASE.spatialFast,
    clearProps: "transform",
  };
  return gsap.fromTo(target, fromVars, toVars);
}

/**
 * Lightweight exit transition for dialogs and transient chrome.
 */
export function animateSurfaceExit(
  target: gsap.TweenTarget,
  axis: "x" | "y" = "y",
  distance = 12,
): gsap.core.Tween {
  if (shouldReduceMotion()) {
    return gsap.set(target, { opacity: 0 });
  }
  return gsap.to(target, {
    opacity: 0,
    [axis]: distance,
    duration: M3_DURATION.exit,
    ease: M3_EASE.exit,
  });
}

export { Flip, gsap, ScrollTrigger, useGSAP };
