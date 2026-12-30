import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { ArrowRight, ExternalLink } from "lucide-react";
import { useRef, useState } from "react";
import { MagneticPillButton } from "../shared/m3/M3Primitives";
import { DOC_SECTIONS, REFERENZO_GITHUB_URL } from "../data/productContent";
import { GitHubIcon } from "../shared/GitHubIcon";
import { usePageMotion } from "../shared/useSiteMotion";
import type { SiteSubPage } from "./pageTypes";

interface DocsPageProps {
  onGoPage: (page: SiteSubPage) => void;
}

export function DocsPage({ onGoPage }: DocsPageProps) {
  const pageRef = useRef<HTMLDivElement>(null);
  const [activeId, setActiveId] = useState(DOC_SECTIONS[0].id);
  const current = DOC_SECTIONS.find((s) => s.id === activeId) ?? DOC_SECTIONS[0];

  usePageMotion(pageRef);

  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add("(prefers-reduced-motion: no-preference)", () => {
        gsap.fromTo(
          ".rfz-doc-article",
          { x: 18, opacity: 0 },
          {
            x: 0,
            opacity: 1,
            duration: 0.45,
            ease: "power3.out",
            clearProps: "transform,opacity",
            overwrite: true,
          },
        );
      });
      return () => mm.revert();
    },
    { scope: pageRef, dependencies: [activeId] },
  );

  return (
    <div ref={pageRef} className="rfz-subpage">
      <header className="rfz-subpage__header">
        <h1 className="rfz-subpage__title" style={{ marginTop: 0 }}>Documentation.</h1>
        <p className="rfz-subpage__lede">
          Clear guidance on organizing projects, writing Context Directives, and
          connecting external AI tools safely.
        </p>
      </header>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "minmax(210px, 250px) 1fr",
          gap: "2.5rem",
          alignItems: "start",
        }}
        className="rfz-docs-grid"
      >
        {/* Sidebar Navigation */}
        <nav
          aria-label="Documentation sections"
          style={{
            position: "sticky",
            top: "6.5rem",
            display: "flex",
            flexDirection: "column",
            gap: "0.35rem",
            padding: "0.9rem",
            borderRadius: "var(--md-sys-shape-corner-extra-large)",
            backgroundColor: "var(--md-sys-color-surface-container-low)",
          }}
        >
          {DOC_SECTIONS.map((sec) => (
            <button
              key={sec.id}
              type="button"
              className="rfz-site-link"
              data-active={sec.id === activeId}
              onClick={() => setActiveId(sec.id)}
              style={{ textAlign: "left", width: "100%", padding: "0.65rem 0.95rem" }}
            >
              {sec.label}
            </button>
          ))}
        </nav>

        {/* Active Doc Article */}
        <article
          className="rfz-doc-article"
          style={{
            padding: "clamp(2rem, 4vw, 3rem)",
            borderRadius: "var(--md-sys-shape-corner-extra-extra-large)",
            backgroundColor: "var(--md-sys-color-surface-container-low)",
            display: "flex",
            flexDirection: "column",
            gap: "1.5rem",
          }}
        >
          <div>
            <h2
              style={{
                margin: 0,
                fontFamily: "var(--md-ref-typeface-brand)",
                fontSize: "clamp(1.85rem, 3.2vw, 2.75rem)",
                fontWeight: 780,
                letterSpacing: "-0.03em",
                lineHeight: 1.05,
              }}
            >
              {current.title}
            </h2>
          </div>

          <p style={{ margin: 0, fontSize: "1.08rem", lineHeight: 1.65, color: "var(--md-sys-color-on-surface-variant)" }}>
            {current.intro}
          </p>

          <ul style={{ margin: 0, paddingLeft: "1.3rem", display: "flex", flexDirection: "column", gap: "0.75rem" }}>
            {current.points.map((pt) => (
              <li key={pt} style={{ fontSize: "1rem", lineHeight: 1.55 }}>
                {pt}
              </li>
            ))}
          </ul>

          {current.callout ? (
            <div
              style={{
                padding: "1.25rem 1.5rem",
                borderRadius: "var(--md-sys-shape-corner-large)",
                backgroundColor: "var(--md-sys-color-primary-container)",
                color: "var(--md-sys-color-on-primary-container)",
                fontSize: "0.96rem",
                fontWeight: 500,
                lineHeight: 1.55,
              }}
            >
              {current.callout}
            </div>
          ) : null}

          <div style={{ display: "flex", flexWrap: "wrap", gap: "0.75rem", paddingTop: "0.5rem" }}>
            <MagneticPillButton variant="tonal" onClick={() => onGoPage("features")}>
              <span>Check Feature Status</span>
              <ArrowRight size={15} />
            </MagneticPillButton>
            <a
              href={REFERENZO_GITHUB_URL}
              target="_blank"
              rel="noreferrer"
              className="rfz-site-github-btn"
              style={{ padding: "0.95rem 1.4rem", backgroundColor: "var(--md-sys-color-secondary-container)", color: "var(--md-sys-color-on-secondary-container)" }}
            >
              <GitHubIcon size={15} />
              <span>View Repository</span>
              <ExternalLink size={13} />
            </a>
          </div>
        </article>
      </div>
    </div>
  );
}
