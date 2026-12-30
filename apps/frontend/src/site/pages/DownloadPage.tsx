import { ArrowRight, ExternalLink, Globe, Laptop, Monitor, Terminal } from "lucide-react";
import { useRef } from "react";
import { MagneticPillButton } from "../shared/m3/M3Primitives";
import {
  DOWNLOAD_PLATFORMS,
  REFERENZO_GITHUB_URL,
  type DownloadPlatform,
} from "../data/productContent";
import { GitHubIcon } from "../shared/GitHubIcon";
import { usePageMotion } from "../shared/useSiteMotion";
import type { SiteSubPage } from "./pageTypes";

interface DownloadPageProps {
  onGoPage: (page: SiteSubPage) => void;
  onOpenApp: () => void;
}

function platformIcon(id: DownloadPlatform["id"]) {
  if (id === "windows") return <Monitor size={22} />;
  if (id === "macos") return <Laptop size={22} />;
  if (id === "linux") return <Terminal size={22} />;
  if (id === "web") return <Globe size={22} />;
  return <GitHubIcon size={22} />;
}

function statusClass(availability: DownloadPlatform["availability"]) {
  if (availability === "Preview Web") return "rfz-pill-badge rfz-pill-badge--live";
  if (availability === "Build from Source") return "rfz-pill-badge";
  return "rfz-pill-badge rfz-pill-badge--soon";
}

export function DownloadPage({ onGoPage, onOpenApp }: DownloadPageProps) {
  const pageRef = useRef<HTMLDivElement>(null);
  usePageMotion(pageRef);

  return (
    <div ref={pageRef} className="rfz-subpage">
      <header className="rfz-subpage__header">
        <h1 className="rfz-subpage__title" style={{ marginTop: 0 }}>Get Referenzo.</h1>
        <p className="rfz-subpage__lede">
          Choose your platform below. Signed desktop installers are on the way —
          today you can preview the web workspace or build directly from GitHub.
        </p>
      </header>

      <div className="rfz-card-grid">
        {DOWNLOAD_PLATFORMS.map((platform) => (
          <article
            key={platform.id}
            className="rfz-tonal-card"
            style={
              platform.id === "windows"
                ? {
                    backgroundColor: "var(--md-sys-color-primary-container)",
                    color: "var(--md-sys-color-on-primary-container)",
                  }
                : undefined
            }
          >
            <div>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "0.75rem" }}>
                <span style={{ display: "inline-flex", alignItems: "center", gap: "0.5rem" }}>
                  {platformIcon(platform.id)}
                  <strong style={{ fontFamily: "var(--md-ref-typeface-brand)", fontSize: "1.35rem" }}>
                    {platform.name}
                  </strong>
                </span>
                <span className={statusClass(platform.availability)}>
                  {platform.availability}
                </span>
              </div>
              <p style={{ margin: "0.85rem 0 0", fontSize: "0.96rem", lineHeight: 1.5, opacity: 0.9 }}>
                {platform.subtitle}
              </p>
              <p className="rfz-tonal-card__meta" style={{ margin: "0.85rem 0 0", color: "inherit" }}>
                {platform.requirements}
              </p>
              <p style={{ margin: "0.85rem 0 0", fontSize: "0.88rem", lineHeight: 1.5, opacity: 0.82 }}>
                {platform.steps}
              </p>
            </div>

            <div>
              {platform.external ? (
                <a
                  href={platform.href}
                  target="_blank"
                  rel="noreferrer"
                  className="rfz-site-github-btn"
                  style={{ padding: "0.8rem 1.25rem", width: "fit-content" }}
                >
                  <span>{platform.actionLabel}</span>
                  <ExternalLink size={14} />
                </a>
              ) : (
                <MagneticPillButton variant="primary" onClick={onOpenApp}>
                  <span>{platform.actionLabel}</span>
                  <ArrowRight size={15} />
                </MagneticPillButton>
              )}
            </div>
          </article>
        ))}
      </div>

      <section
        style={{
          marginTop: "3rem",
          padding: "2rem",
          borderRadius: "var(--md-sys-shape-corner-extra-large)",
          backgroundColor: "var(--md-sys-color-surface-container-low)",
          display: "flex",
          flexWrap: "wrap",
          justifyContent: "space-between",
          alignItems: "center",
          gap: "1.5rem",
        }}
      >
        <div>
          <h2 className="rfz-tonal-card__title" style={{ marginTop: 0 }}>
            Need help getting started?
          </h2>
          <p className="rfz-tonal-card__body">
            Read the product guide for Context Spaces, Directives, and connecting external AI tools.
          </p>
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: "0.75rem" }}>
          <MagneticPillButton variant="tonal" onClick={() => onGoPage("docs")}>
            <span>Open Documentation</span>
            <ArrowRight size={15} />
          </MagneticPillButton>
          <a
            href={REFERENZO_GITHUB_URL}
            target="_blank"
            rel="noreferrer"
            className="rfz-site-github-btn"
            style={{ padding: "0.95rem 1.4rem" }}
          >
            <GitHubIcon size={15} />
            <span>GitHub</span>
          </a>
        </div>
      </section>
    </div>
  );
}
