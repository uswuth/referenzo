import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { ArrowRight, ChevronDown, Filter } from "lucide-react";
import { useRef, useState } from "react";
import {
  ConnectedButtonGroup,
  MagneticPillButton,
} from "../shared/m3/M3Primitives";
import {
  PRODUCT_FEATURES,
  type FeatureCategory,
  type FeatureStatus,
} from "../data/productContent";
import { usePageMotion } from "../shared/useSiteMotion";
import type { SiteSubPage } from "./pageTypes";

interface FeaturesPageProps {
  onGoPage: (page: SiteSubPage) => void;
}

const STATUS_OPTIONS: Array<{ value: "All" | FeatureStatus; label: string }> = [
  { value: "All", label: "All" },
  { value: "Available", label: "Available" },
  { value: "In Progress", label: "In Progress" },
  { value: "Coming Soon", label: "Coming Soon" },
];

const CATEGORIES: Array<"All" | FeatureCategory> = [
  "All",
  "Workspace",
  "Context",
  "AI Connectivity",
  "Trust",
  "Assets",
];

function badgeClass(status: FeatureStatus) {
  if (status === "Available") return "rfz-pill-badge rfz-pill-badge--live";
  if (status === "In Progress") return "rfz-pill-badge";
  return "rfz-pill-badge rfz-pill-badge--soon";
}

export function FeaturesPage({ onGoPage }: FeaturesPageProps) {
  const pageRef = useRef<HTMLDivElement>(null);
  const [statusFilter, setStatusFilter] = useState<"All" | FeatureStatus>("All");
  const [categoryFilter, setCategoryFilter] = useState<"All" | FeatureCategory>("All");
  const [expandedId, setExpandedId] = useState<string | null>("context-directives");

  usePageMotion(pageRef);

  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add("(prefers-reduced-motion: no-preference)", () => {
        gsap.fromTo(
          ".rfz-feature-row",
          { y: 18, opacity: 0 },
          {
            y: 0,
            opacity: 1,
            duration: 0.42,
            stagger: 0.04,
            ease: "power2.out",
            clearProps: "transform,opacity",
            overwrite: true,
          },
        );
      });
      return () => mm.revert();
    },
    { scope: pageRef, dependencies: [statusFilter, categoryFilter] },
  );

  const filtered = PRODUCT_FEATURES.filter((feat) => {
    const matchStatus = statusFilter === "All" || feat.status === statusFilter;
    const matchCat = categoryFilter === "All" || feat.category === categoryFilter;
    return matchStatus && matchCat;
  });

  return (
    <div ref={pageRef} className="rfz-subpage">
      <header className="rfz-subpage__header">
        <h1 className="rfz-subpage__title" style={{ marginTop: 0 }}>Features &amp; Status.</h1>
        <p className="rfz-subpage__lede">
          Filter by delivery status or capability area, then open any row to
          explore its outcomes and current availability.
        </p>
      </header>

      {/* Filter Bar */}
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          gap: "1rem",
          padding: "1.25rem",
          borderRadius: "var(--md-sys-shape-corner-extra-large)",
          backgroundColor: "var(--md-sys-color-surface-container-low)",
          marginBottom: "2rem",
        }}
      >
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: "1rem" }}>
          <div style={{ overflowX: "auto" }}>
            <ConnectedButtonGroup
              ariaLabel="Filter features by status"
              value={statusFilter}
              onChange={setStatusFilter}
              options={STATUS_OPTIONS}
            />
          </div>
          <span className="rfz-tonal-card__meta" style={{ display: "inline-flex", alignItems: "center", gap: "0.4rem" }}>
            <Filter size={13} />
            Showing {filtered.length} of {PRODUCT_FEATURES.length}
          </span>
        </div>

        <div style={{ display: "flex", flexWrap: "wrap", gap: "0.45rem" }}>
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              className="rfz-site-link"
              data-active={categoryFilter === cat}
              onClick={() => setCategoryFilter(cat)}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {/* Progressive Disclosure Feature List */}
      <div style={{ display: "flex", flexDirection: "column", gap: "0.9rem" }}>
        {filtered.map((feat) => {
          const open = expandedId === feat.id;
          return (
            <article
              key={feat.id}
              className="rfz-feature-row"
              style={{
                borderRadius: open
                  ? "var(--md-sys-shape-corner-extra-large)"
                  : "var(--md-sys-shape-corner-large)",
                backgroundColor: open
                  ? "var(--md-sys-color-surface-container-high)"
                  : "var(--md-sys-color-surface-container-low)",
                overflow: "hidden",
              }}
            >
              <button
                type="button"
                aria-expanded={open}
                onClick={() => setExpandedId(open ? null : feat.id)}
                style={{
                  width: "100%",
                  border: "none",
                  background: "transparent",
                  color: "inherit",
                  padding: "1.5rem 1.75rem",
                  display: "flex",
                  flexWrap: "wrap",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: "1rem",
                  textAlign: "left",
                  cursor: "pointer",
                }}
              >
                <div style={{ display: "flex", flexDirection: "column", gap: "0.35rem" }}>
                  <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "0.5rem" }}>
                    <span className={badgeClass(feat.status)}>{feat.status}</span>
                    <span className="rfz-tonal-card__meta">{feat.category}</span>
                  </div>
                  <h2 style={{ margin: "0.25rem 0 0", fontFamily: "var(--md-ref-typeface-brand)", fontSize: "clamp(1.25rem, 2.2vw, 1.6rem)", fontWeight: 760, letterSpacing: "-0.02em" }}>
                    {feat.title}
                  </h2>
                  <p style={{ margin: 0, fontSize: "0.95rem", color: "var(--md-sys-color-on-surface-variant)" }}>
                    {feat.headline}
                  </p>
                </div>

                <ChevronDown
                  size={20}
                  style={{
                    transform: open ? "rotate(180deg)" : "rotate(0deg)",
                    transition: "transform 480ms cubic-bezier(0.22, 1, 0.36, 1)",
                    flexShrink: 0,
                  }}
                />
              </button>

              <div
                className="rfz-feature-collapse"
                data-open={open}
                aria-hidden={!open}
              >
                <div className="rfz-feature-collapse__inner">
                  <div className="rfz-feature-collapse__body">
                    <p className="rfz-tonal-card__body" style={{ fontSize: "1rem" }}>
                      {feat.summary}
                    </p>
                    <ul style={{ margin: 0, paddingLeft: "1.2rem", display: "flex", flexDirection: "column", gap: "0.4rem", color: "var(--md-sys-color-on-surface)" }}>
                      {feat.outcomes.map((o) => (
                        <li key={o} style={{ fontSize: "0.95rem", lineHeight: 1.5 }}>{o}</li>
                      ))}
                    </ul>
                    <span className="rfz-tonal-card__meta">{feat.disclosureNote}</span>
                  </div>
                </div>
              </div>
            </article>
          );
        })}

        {filtered.length === 0 ? (
          <div className="rfz-tonal-card" style={{ alignItems: "center", textAlign: "center" }}>
            <p className="rfz-tonal-card__body">No features match the selected filters.</p>
            <button
              type="button"
              className="rfz-site-link"
              data-active="true"
              onClick={() => {
                setStatusFilter("All");
                setCategoryFilter("All");
              }}
            >
              Reset filters
            </button>
          </div>
        ) : null}
      </div>

      <div style={{ display: "flex", flexWrap: "wrap", gap: "0.75rem", marginTop: "3rem" }}>
        <MagneticPillButton variant="primary" onClick={() => onGoPage("download")}>
          <span>Go to Downloads</span>
          <ArrowRight size={16} />
        </MagneticPillButton>
        <MagneticPillButton variant="tonal" onClick={() => onGoPage("docs")}>
          <span>Read Documentation</span>
        </MagneticPillButton>
      </div>
    </div>
  );
}
