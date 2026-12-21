import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { Flip } from "gsap/Flip";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useAppearanceStore } from "@/store/useAppearanceStore";

gsap.registerPlugin(useGSAP, Flip, ScrollTrigger);

export function shouldReduceMotion(): boolean {
  if (useAppearanceStore.getState().reducedMotion) {
    return true;
  }
  if (typeof window !== "undefined" && typeof window.matchMedia === "function") {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  }
  return false;
}

export { Flip, gsap, ScrollTrigger, useGSAP };
