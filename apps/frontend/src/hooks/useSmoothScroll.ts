import Lenis from "lenis";
import { useEffect } from "react";
import { gsap, ScrollTrigger } from "@/lib/motion";
import { useAppearanceStore } from "@/store/useAppearanceStore";

let activeLenis: Lenis | null = null;

/**
 * Resets both native scroll and active Lenis smooth-scroll momentum to top (0)
 * immediately on SPA route changes so pinned ScrollTriggers never mount mid-scroll.
 */
export function scrollToTopInstant(): void {
  if (typeof window === "undefined") return;
  if (activeLenis) {
    activeLenis.scrollTo(0, { immediate: true, force: true });
  }
  window.scrollTo({ top: 0, left: 0, behavior: "instant" as ScrollBehavior });
  ScrollTrigger.update();
}

export function useSmoothScroll(enabled = true): void {
  const reducedMotion = useAppearanceStore((state) => state.reducedMotion);

  useEffect(() => {
    if (!enabled) {
      return;
    }

    const prefersReduced =
      reducedMotion ||
      (typeof window !== "undefined" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches);

    if (prefersReduced) {
      return;
    }

    const lenis = new Lenis({
      lerp: 0.09,
      smoothWheel: true,
      wheelMultiplier: 0.95,
      anchors: true,
    });
    activeLenis = lenis;

    lenis.on("scroll", () => {
      ScrollTrigger.update();
    });

    const onTick = (time: number) => {
      lenis.raf(time * 1000);
    };

    gsap.ticker.add(onTick);
    gsap.ticker.lagSmoothing(0);

    return () => {
      activeLenis = null;
      gsap.ticker.remove(onTick);
      gsap.ticker.lagSmoothing(500, 33);
      lenis.destroy();
    };
  }, [enabled, reducedMotion]);
}
