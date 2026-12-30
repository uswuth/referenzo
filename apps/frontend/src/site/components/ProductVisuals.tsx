import { useState } from "react";
import { Check, GitPullRequest, ShieldCheck, X } from "lucide-react";
import { DIRECTIVE_CATEGORIES } from "../data/productContent";
import { ConnectedButtonGroup } from "../shared/m3/M3Primitives";
import { RadialGraphCard, type GraphEdgeMode } from "./RadialGraphCard";

/* --------------------------------------------------------------------------
   1. Fragmented Knowledge -> Connected Radial Context Graph
   -------------------------------------------------------------------------- */
export function FragmentedToConnectedVisual({
  connected,
  onConnectedChange,
  edgeMode,
  onEdgeModeChange,
  selectedNodeId,
  onSelectNodeId,
}: {
  connected: boolean;
  onConnectedChange?: (next: boolean) => void;
  edgeMode?: GraphEdgeMode;
  onEdgeModeChange?: (next: GraphEdgeMode) => void;
  selectedNodeId?: string;
  onSelectNodeId?: (id: string) => void;
}) {
  return (
    <RadialGraphCard
      connected={connected}
      onConnectedChange={onConnectedChange}
      edgeMode={edgeMode}
      onEdgeModeChange={onEdgeModeChange}
      selectedNodeId={selectedNodeId}
      onSelectNodeId={onSelectNodeId}
    />
  );
}

/* --------------------------------------------------------------------------
   2. Interactive Context Directive Explorer
   -------------------------------------------------------------------------- */
export function ContextDirectiveVisual() {
  const [selected, setSelected] = useState<(typeof DIRECTIVE_CATEGORIES)[number]["key"]>("do");
  const current = DIRECTIVE_CATEGORIES.find((d) => d.key === selected)!;

  return (
    <div
      style={{
        borderRadius: "var(--md-sys-shape-corner-extra-extra-large)",
        backgroundColor: "var(--md-sys-color-surface-container-high)",
        padding: "clamp(1.5rem, 3.5vw, 2.5rem)",
        display: "flex",
        flexDirection: "column",
        gap: "1.5rem",
      }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "0.75rem" }}>
        <strong style={{ fontFamily: "var(--md-ref-typeface-brand)", fontSize: "1.15rem", fontWeight: 780 }}>
          Context Directive Model
        </strong>
        <span className="rfz-tonal-card__meta">Not just a text prompt</span>
      </div>

      <div style={{ overflowX: "auto", paddingBottom: "0.25rem" }}>
        <ConnectedButtonGroup
          ariaLabel="Directive category"
          value={selected}
          onChange={setSelected}
          options={DIRECTIVE_CATEGORIES.map((d) => ({ value: d.key, label: d.label }))}
        />
      </div>

      <div
        style={{
          borderRadius: "var(--md-sys-shape-corner-extra-large)",
          backgroundColor: "var(--md-sys-color-primary-container)",
          color: "var(--md-sys-color-on-primary-container)",
          padding: "1.75rem",
          transition: "background-color 280ms var(--md-sys-spring-effects)",
        }}
      >
        <h3 style={{ margin: 0, fontFamily: "var(--md-ref-typeface-brand)", fontSize: "1.55rem", fontWeight: 780 }}>
          {current.label} — {current.purpose}
        </h3>
        <p style={{ margin: "0.85rem 0 0", fontSize: "1rem", lineHeight: 1.55, opacity: 0.9 }}>
          “{current.example}”
        </p>
      </div>
    </div>
  );
}

/* --------------------------------------------------------------------------
   3. Controlled Change Approval Sequence
   -------------------------------------------------------------------------- */
export function ControlledChangeVisual() {
  const [state, setState] = useState<"pending" | "approved" | "declined">("pending");

  return (
    <div
      style={{
        borderRadius: "var(--md-sys-shape-corner-extra-extra-large)",
        backgroundColor: "var(--md-sys-color-surface-container-low)",
        padding: "clamp(1.5rem, 3vw, 2.25rem)",
        display: "flex",
        flexDirection: "column",
        gap: "1.25rem",
      }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "1rem", flexWrap: "wrap" }}>
        <strong style={{ display: "inline-flex", alignItems: "center", gap: "0.45rem", fontFamily: "var(--md-ref-typeface-brand)", fontSize: "1.15rem", fontWeight: 780 }}>
          <GitPullRequest size={16} />
          AI Change Proposal
        </strong>
        <span
          className={`rfz-pill-badge ${state === "approved" ? "rfz-pill-badge--live" : state === "declined" ? "rfz-pill-badge--soon" : ""}`}
        >
          {state === "pending" ? "Awaiting Review" : state === "approved" ? "Approved into Context" : "Declined"}
        </span>
      </div>

      <p className="rfz-tonal-card__body" style={{ fontSize: "1rem", color: "var(--md-sys-color-on-surface)" }}>
        External AI client proposed updating the <strong>Design Tokens</strong> directive with a new spacing guideline.
      </p>

      <div style={{ display: "flex", flexWrap: "wrap", gap: "0.65rem" }}>
        <button
          type="button"
          className="m3-magnetic-btn m3-magnetic-btn--primary"
          style={{ padding: "0.65rem 1.25rem" }}
          onClick={() => setState("approved")}
        >
          <Check size={15} />
          <span>Approve</span>
        </button>
        <button
          type="button"
          className="m3-magnetic-btn m3-magnetic-btn--outlined"
          style={{ padding: "0.65rem 1.25rem" }}
          onClick={() => setState("declined")}
        >
          <X size={15} />
          <span>Decline</span>
        </button>
        {state !== "pending" ? (
          <button
            type="button"
            className="rfz-site-link"
            onClick={() => setState("pending")}
          >
            Reset demo
          </button>
        ) : null}
      </div>

      <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }} className="rfz-tonal-card__meta">
        <ShieldCheck size={14} />
        <span>AI modifications never overwrite trusted project context automatically.</span>
      </div>
    </div>
  );
}
