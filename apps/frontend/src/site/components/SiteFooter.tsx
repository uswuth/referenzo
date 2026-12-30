import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { ArrowUp, ArrowUpRight } from "lucide-react";
import { useRef, useState } from "react";
import { M3Shape, type M3ShapeKind } from "../shared/m3/M3Shapes";
import { OriginalWarmWordmark } from "../brand/WarmWordmark";
import { REFERENZO_GITHUB_URL } from "../data/productContent";
import type { SiteSubPage } from "../pages/pageTypes";
import { GitHubIcon } from "../shared/GitHubIcon";
import "../../styles/site/site-footer.css";

gsap.registerPlugin(ScrollTrigger, useGSAP);

interface SiteFooterProps {
  currentPage: SiteSubPage;
  onGoPage: (page: SiteSubPage) => void;
}

const FOOTER_LINKS: Array<{ id: SiteSubPage; label: string }> = [
  { id: "features", label: "Features" },
  { id: "pricing", label: "Pricing" },
  { id: "download", label: "Download" },
  { id: "docs", label: "Docs" },
];

const MORPH_CYCLE: M3ShapeKind[] = [
  "clover",
  "flower",
  "cookie",
  "sunburst",
  "arch",
];

function scrollToTopSmooth() {
  window.scrollTo({ top: 0, behavior: "smooth" });
}

/**
 * Locked F1 Footer — Classic Bento Trio
 * Wavy M3 cap, original static warm wordmark with dynamic M3 color engine &
 * click-to-pop burst, tap-to-morph corner shape, unique route chips, single
 * GitHub CTA, and tactile Back-to-Top button.
 */
export function SiteFooter({ currentPage, onGoPage }: SiteFooterProps) {
  const rootRef = useRef<HTMLElement>(null);
  const [shapeIdx, setShapeIdx] = useState(0);
  const [spinCount, setSpinCount] = useState(0);
  const activeShape = MORPH_CYCLE[shapeIdx];

  const cycleShape = () => {
    setShapeIdx((prev) => (prev + 1) % MORPH_CYCLE.length);
    setSpinCount((prev) => prev + 1);
  };

  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add("(prefers-reduced-motion: no-preference)", () => {
        const targets = rootRef.current?.querySelectorAll(".rfz-ft-anim");
        if (!targets || targets.length === 0) return;
        gsap.fromTo(
          targets,
          { y: 20, opacity: 0 },
          {
            y: 0,
            opacity: 1,
            duration: 0.58,
            stagger: 0.06,
            ease: "power3.out",
            clearProps: "transform,opacity",
            scrollTrigger: {
              trigger: rootRef.current,
              start: "top 92%",
              once: true,
            },
          },
        );
      });
      return () => mm.revert();
    },
    { scope: rootRef },
  );

  return (
    <footer ref={rootRef} className="rfz-ft-shell" aria-label="Site footer">
      <div className="rfz-bento-wrap">
        <svg
          className="rfz-bento-wave rfz-ft-anim"
          viewBox="0 0 1200 28"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <path
            d="M0,14 Q37.5,2 75,14 T150,14 T225,14 T300,14 T375,14 T450,14 T525,14 T600,14 T675,14 T750,14 T825,14 T900,14 T975,14 T1050,14 T1125,14 T1200,14"
            fill="none"
            stroke="var(--md-sys-color-primary-container)"
            strokeWidth="3"
            strokeLinecap="round"
          />
        </svg>

        <div className="rfz-b1__grid">
          <div className="rfz-b-tile rfz-b-tile--brand rfz-ft-anim">
            <button
              type="button"
              className="rfz-b-brand-btn"
              onClick={() => onGoPage("home")}
              aria-label="Referenzo home"
            >
              <OriginalWarmWordmark width={186} tone="dynamic" interactive={true} />
            </button>

            <p className="rfz-b-motto">Context, not chaos.</p>

            <button
              type="button"
              className="rfz-b1__morph-orb"
              onClick={cycleShape}
              aria-label="Morph decorative shape"
              title="Tap to morph"
            >
              <span
                className="rfz-b1__morph-spin"
                style={{ transform: `rotate(${spinCount * 72}deg)` }}
              >
                <M3Shape
                  shape={activeShape}
                  morphStyle={true}
                  className="rfz-b1__morph-svg"
                />
              </span>
            </button>
          </div>

          <nav
            className="rfz-b-tile rfz-b-tile--surface rfz-ft-anim"
            aria-label="Footer navigation"
          >
            <span className="rfz-b-eyebrow">Explore</span>
            <div className="rfz-b-chips">
              {FOOTER_LINKS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className="rfz-b-chip"
                  data-active={currentPage === item.id}
                  onClick={() => onGoPage(item.id)}
                >
                  <span>{item.label}</span>
                  <ArrowUpRight size={14} className="rfz-b-chip-arrow" />
                </button>
              ))}
            </div>
          </nav>

          <div className="rfz-b-tile rfz-b-tile--tertiary rfz-ft-anim">
            <div className="rfz-b-action-row">
              <a
                href={REFERENZO_GITHUB_URL}
                target="_blank"
                rel="noreferrer"
                className="rfz-b-github"
              >
                <GitHubIcon size={17} />
                <span>GitHub</span>
                <ArrowUpRight size={15} />
              </a>

              <button
                type="button"
                className="rfz-b-top-btn"
                onClick={scrollToTopSmooth}
                aria-label="Back to top"
                title="Back to top"
              >
                <ArrowUp size={20} />
              </button>
            </div>

            <div className="rfz-b-stamp">
              <span>© 2026 Referenzo</span>
              <span className="rfz-b-stamp-dot" aria-hidden="true" />
              <span>Open source</span>
            </div>
          </div>
        </div>
      </div>
    </footer>
  );
}
