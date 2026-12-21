import { useRef } from "react";
import { ScrollTrigger, gsap, shouldReduceMotion, useGSAP } from "@/lib/motion";
import { StyleGuideSectionsA } from "@/features/style-guide/StyleGuideSectionsA";
import { StyleGuideSectionsB } from "@/features/style-guide/StyleGuideSectionsB";
import { StyleGuideSectionsC } from "@/features/style-guide/StyleGuideSectionsC";
import { StyleGuideToolbar } from "@/features/style-guide/StyleGuideToolbar";

export function StyleGuidePage() {
  const containerRef = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      if (shouldReduceMotion()) {
        return;
      }
      const sections = gsap.utils.toArray<HTMLElement>(".rfz-reveal");
      sections.forEach((section) => {
        gsap.from(section, {
          opacity: 0,
          y: 18,
          duration: 0.35,
          ease: "power2.out",
          clearProps: "transform,opacity",
          scrollTrigger: {
            trigger: section,
            start: "top 88%",
            once: true,
          },
        });
      });

      return () => {
        ScrollTrigger.getAll().forEach((trigger) => trigger.kill());
      };
    },
    { scope: containerRef },
  );

  return (
    <div ref={containerRef} className="mx-auto max-w-6xl pb-20">
      <StyleGuideToolbar />
      <StyleGuideSectionsA />
      <StyleGuideSectionsB />
      <StyleGuideSectionsC />
    </div>
  );
}
