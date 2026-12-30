import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useEffect, useRef, useState } from "react";
import { NewsletterSection } from "../components/NewsletterSection";
import { DirectiveReviewSection } from "../components/DirectiveReviewSection";
import { ProductBandVariants } from "../components/ProductBandVariants";
import { ProblemsSection } from "../components/ProblemsSection";
import { HeroSection } from "../components/HeroSection";
import type { SiteSubPage } from "../pages/pageTypes";

gsap.registerPlugin(ScrollTrigger, useGSAP);

interface Site1HomeProps {
  onGoPage: (page: SiteSubPage) => void;
}

export function Site1Home({ onGoPage }: Site1HomeProps) {
  const pageRef = useRef<HTMLElement>(null);
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    const onScroll = () => {
      const max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      const p = Math.min(1, Math.max(0, window.scrollY / max));
      if (p > 0.22) setConnected(true);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add("(prefers-reduced-motion: no-preference)", () => {
        // Staggered ScrollTrigger reveals using explicit fromTo + once:true
        // so returning to Story never leaves sections or cards stuck hidden.
        gsap.utils.toArray<HTMLElement>(".rfz-sr-reveal").forEach((el) => {
          gsap.fromTo(
            el,
            { y: 30, opacity: 0 },
            {
              y: 0,
              opacity: 1,
              duration: 0.68,
              ease: "power3.out",
              clearProps: "transform",
              scrollTrigger: {
                trigger: el,
                start: "top 86%",
                once: true,
              },
            },
          );
        });

        ScrollTrigger.batch(".rfz-sr-card", {
          start: "top 88%",
          once: true,
          onEnter: (batch) =>
            gsap.fromTo(
              batch,
              { y: 24, opacity: 0 },
              {
                y: 0,
                opacity: 1,
                duration: 0.6,
                stagger: 0.07,
                ease: "power3.out",
                clearProps: "transform",
                overwrite: true,
              },
            ),
        });
      });
      return () => mm.revert();
    },
    { scope: pageRef },
  );

  return (
    <main ref={pageRef}>
      {/* Inline M3 Pill that expands smoothly to flood the viewport */}
      <HeroSection onGoPage={onGoPage} />

      {/* Seamless primary-colored continuation band — Offset Frame graph layout */}
      <section className="rfz-seamless-band">
        <ProductBandVariants
          connected={connected}
          onConnectedChange={setConnected}
        />
      </section>

      {/* The 5 Fundamental Problems — balanced 6-tile M3 Expressive Bento */}
      <ProblemsSection onGoPage={onGoPage} />

      {/* Context Directives + Review Queue — 3 M3 Expressive variants (D1–D3 in floating pill) */}
      <DirectiveReviewSection />

      {/* Closing M3 Expressive Newsletter Band (Locked N3: Bento Split) */}
      <NewsletterSection />
    </main>
  );
}
