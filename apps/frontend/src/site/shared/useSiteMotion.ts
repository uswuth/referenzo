import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import type { RefObject } from "react";

gsap.registerPlugin(ScrollTrigger, useGSAP);

/**
 * Shared GSAP + ScrollTrigger entrance choreography for Referenzo marketing pages.
 * Keeps motion language cohesive across every route while honoring
 * `prefers-reduced-motion` and cleaning up cleanly on unmount/navigation.
 */
export function usePageMotion(scopeRef: RefObject<HTMLElement | null>) {
  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add("(prefers-reduced-motion: no-preference)", () => {
        const headerEls = gsap.utils.toArray<HTMLElement>(
          ".rfz-subpage__header > *, .rfz-motion-hero",
        );
        if (headerEls.length > 0) {
          gsap.fromTo(
            headerEls,
            { y: 28, opacity: 0 },
            {
              y: 0,
              opacity: 1,
              duration: 0.72,
              stagger: 0.08,
              ease: "power3.out",
              clearProps: "transform,opacity",
            },
          );
        }

        const revealBlocks = gsap.utils.toArray<HTMLElement>(".rfz-motion-reveal");
        revealBlocks.forEach((el) => {
          gsap.fromTo(
            el,
            { y: 34, opacity: 0 },
            {
              y: 0,
              opacity: 1,
              duration: 0.68,
              ease: "power3.out",
              clearProps: "transform,opacity",
              scrollTrigger: {
                trigger: el,
                start: "top 88%",
                once: true,
              },
            },
          );
        });

        const cards = gsap.utils.toArray<HTMLElement>(
          ".rfz-motion-card, .rfz-tonal-card, .rfz-arch-row",
        );
        if (cards.length > 0) {
          ScrollTrigger.batch(cards, {
            start: "top 90%",
            once: true,
            onEnter: (batch) =>
              gsap.fromTo(
                batch,
                { y: 28, scale: 0.975, opacity: 0 },
                {
                  y: 0,
                  scale: 1,
                  opacity: 1,
                  duration: 0.6,
                  stagger: 0.065,
                  ease: "power3.out",
                  clearProps: "transform,opacity",
                  overwrite: true,
                },
              ),
          });
        }
      });

      return () => mm.revert();
    },
    { scope: scopeRef },
  );
}
