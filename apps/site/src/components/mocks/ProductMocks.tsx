import { useState } from "react";
import { LockIcon } from "../Icons";
import { MockFrame, MockSidebar } from "./MockFrame";

/* ------------------------------------------------------------------ */
/* 01 — Visual structure                                               */
/* ------------------------------------------------------------------ */

export function MockStructure() {
  return (
    <MockFrame
      crumb="Atlas Platform / Architecture"
      ariaLabel="Interface preview: a visual graph of project nodes in the Referenzo workspace"
      className="mock--structure"
    >
      <MockSidebar active="architecture" />

      <div className="mock-canvas">
        <div className="mock-canvas__bar" aria-hidden="true">
          <div className="mock-tabs">
            <span className="mock-tab is-active">Graph</span>
            <span className="mock-tab">List</span>
          </div>
          <span className="mk-chip">Auto-layout</span>
        </div>

        <div className="mock-canvas__stage" data-no-swipe>
          <svg
            viewBox="0 0 560 400"
            className="mock-graph-svg"
            role="img"
            aria-label="Graph with a Checkout API service connected to requirements, a decision, a design node, order events, a data store and a PCI scope rule"
          >
            <defs>
              <pattern id="mkDots" width="20" height="20" patternUnits="userSpaceOnUse">
                <circle cx="1.5" cy="1.5" r="1" fill="#F1EFE9" opacity="0.13" />
              </pattern>
            </defs>
            <rect width="560" height="400" fill="url(#mkDots)" />

            {/* Edges */}
            <g fill="none" strokeLinecap="round">
              <path d="M174 92 C 196 104, 198 152, 212 174" stroke="#B6C5A5" strokeWidth="1.4" opacity="0.85" />
              <path d="M170 292 C 192 268, 194 228, 212 202" stroke="#B6C5A5" strokeWidth="1.4" opacity="0.85" />
              <path d="M348 178 C 380 162, 386 110, 410 96" stroke="#B6C5A5" strokeWidth="1.4" opacity="0.85" />
              <path d="M348 192 C 378 194, 392 198, 418 198" stroke="#F1EFE9" strokeWidth="1.1" opacity="0.32" />
              <path d="M348 206 C 380 242, 380 288, 408 300" stroke="#B9A8D8" strokeWidth="1.2" strokeDasharray="4 5" opacity="0.85" />
              <path d="M289 98 C 288 122, 282 138, 280 158" stroke="#F1EFE9" strokeWidth="1.1" opacity="0.32" />
              <path d="M458 112 C 462 134, 466 154, 470 176" stroke="#F1EFE9" strokeWidth="1.1" opacity="0.28" />
            </g>

            {/* Edge labels */}
            <g className="mk-edge-label">
              <text x="132" y="144">implements</text>
              <text x="352" y="132">publishes</text>
              <text x="342" y="272" className="mk-edge-label--lilac">constrains</text>
              <text x="388" y="232">reads</text>
            </g>

            {/* Nodes */}
            <g className="mk-node">
              <rect x="36" y="66" width="138" height="52" rx="10" fill="#171B1E" stroke="#F1EFE9" strokeOpacity="0.16" />
              <text x="50" y="84" className="mk-node-tag">REQUIREMENT</text>
              <text x="50" y="102" className="mk-node-title">Checkout flow</text>
            </g>

            <g className="mk-node">
              <rect x="212" y="158" width="136" height="54" rx="10" fill="#1C2520" stroke="#B6C5A5" strokeOpacity="0.8" strokeWidth="1.3" />
              <text x="226" y="176" className="mk-node-tag mk-node-tag--sage">SERVICE</text>
              <text x="226" y="194" className="mk-node-title">Checkout API</text>
              <rect x="209" y="155" width="6" height="6" rx="1.5" fill="#B6C5A5" />
              <rect x="345" y="155" width="6" height="6" rx="1.5" fill="#B6C5A5" />
              <rect x="209" y="209" width="6" height="6" rx="1.5" fill="#B6C5A5" />
              <rect x="345" y="209" width="6" height="6" rx="1.5" fill="#B6C5A5" />
            </g>

            <g className="mk-node">
              <rect x="410" y="66" width="122" height="52" rx="10" fill="#171B1E" stroke="#F1EFE9" strokeOpacity="0.16" />
              <text x="424" y="84" className="mk-node-tag">SERVICE</text>
              <text x="424" y="102" className="mk-node-title">Order events</text>
            </g>

            <g className="mk-node">
              <rect x="36" y="282" width="134" height="52" rx="10" fill="#171B1E" stroke="#F1EFE9" strokeOpacity="0.16" />
              <text x="50" y="300" className="mk-node-tag">DESIGN</text>
              <text x="50" y="318" className="mk-node-title">Payment sheet</text>
            </g>

            <g className="mk-node">
              <rect x="408" y="286" width="120" height="50" rx="10" fill="#1E1A26" stroke="#B9A8D8" strokeOpacity="0.65" strokeDasharray="4 4" />
              <text x="422" y="304" className="mk-node-tag mk-node-tag--lilac">RULE</text>
              <text x="422" y="322" className="mk-node-title">PCI scope</text>
            </g>

            <g className="mk-node">
              <rect x="214" y="52" width="150" height="46" rx="10" fill="#171B1E" stroke="#F1EFE9" strokeOpacity="0.16" />
              <text x="228" y="70" className="mk-node-tag">DECISION</text>
              <text x="228" y="87" className="mk-node-title">Event-driven orders</text>
            </g>

            <g className="mk-node">
              <rect x="418" y="176" width="112" height="44" rx="10" fill="#171B1E" stroke="#F1EFE9" strokeOpacity="0.16" />
              <text x="432" y="194" className="mk-node-tag">DATA</text>
              <text x="432" y="210" className="mk-node-title">Orders store</text>
            </g>
          </svg>
        </div>

        <div className="mock-canvas__foot" aria-hidden="true">
          <div className="mock-zoom">
            <span>−</span>
            <span>100%</span>
            <span>+</span>
          </div>
          <span className="mock-canvas__count">7 nodes · 7 links</span>
        </div>
      </div>

      <aside className="mock-inspector" aria-hidden="true">
        <div className="mock-inspector__head">
          <span className="mk-badge mk-badge--sage">Service</span>
          <span className="mock-inspector__dots">···</span>
        </div>
        <p className="mock-inspector__title">Checkout API</p>
        <p className="mock-inspector__path">Architecture / Services</p>

        <div className="mock-section">
          <p className="mk-side-label">Description</p>
          <p className="mock-body-text">
            Owns basket validation, payment intent creation and order
            confirmation.
          </p>
        </div>

        <div className="mock-section">
          <p className="mk-side-label">Constraints</p>
          <div className="mock-rule-row">
            <span className="mk-pill mk-pill--sage">DO</span>
            <span>Idempotent payment intents</span>
          </div>
          <div className="mock-rule-row">
            <span className="mk-pill mk-pill--stone">DON&rsquo;T</span>
            <span>Store raw card data</span>
          </div>
        </div>

        <div className="mock-section">
          <p className="mk-side-label">Relationships</p>
          <ul className="mock-rel-list">
            <li>
              <span className="mk-dot mk-dot--sage" />
              <span className="mock-rel-verb">implements</span>
              <span>Checkout flow</span>
            </li>
            <li>
              <span className="mk-dot" />
              <span className="mock-rel-verb">publishes</span>
              <span>Order placed</span>
            </li>
            <li>
              <span className="mk-dot mk-dot--lilac" />
              <span className="mock-rel-verb">constrained by</span>
              <span>PCI scope</span>
            </li>
          </ul>
        </div>

        <p className="mock-inspector__foot">Markdown · updated 2m ago</p>
      </aside>
    </MockFrame>
  );
}

/* ------------------------------------------------------------------ */
/* 02 — Persistent context                                             */
/* ------------------------------------------------------------------ */

export function MockContext() {
  return (
    <MockFrame
      crumb="Atlas Platform / Requirements"
      ariaLabel="Interface preview: a structured requirement node with constraints, relationships and attached source files"
      className="mock--context"
    >
      <MockSidebar active="requirements" />

      <div className="mock-doc">
        <div className="mock-doc__inner">
          <div className="mock-doc__crumbs" aria-hidden="true">
            <span>Requirements</span>
            <span>/</span>
            <span>Checkout flow</span>
          </div>
          <div className="mock-doc__chips" aria-hidden="true">
            <span className="mk-badge mk-badge--sage">Requirement</span>
            <span className="mk-badge">Structured</span>
          </div>
          <p className="mock-doc__title">Checkout flow</p>
          <p className="mock-doc__meta" aria-hidden="true">
            Source: checkout-flow.md · Updated 2m ago
          </p>

          <div className="mock-doc__section">
            <p className="mk-side-label">Intent</p>
            <p className="mock-body-text">
              Customers can review their basket, choose a payment method and
              confirm an order without leaving the checkout sheet.
            </p>
          </div>

          <div className="mock-doc__section">
            <p className="mk-side-label">Constraints</p>
            <div className="mock-constraint">
              <span className="mk-pill mk-pill--sage">DO</span>
              <span>Validate the basket before payment capture.</span>
            </div>
            <div className="mock-constraint">
              <span className="mk-pill mk-pill--stone">DON&rsquo;T</span>
              <span>Store raw card data in project context.</span>
            </div>
          </div>

          <div className="mock-doc__section">
            <p className="mk-side-label">Relationships</p>
            <ul className="mock-rel-list mock-rel-list--wide">
              <li>
                <span className="mk-dot mk-dot--sage" />
                <span className="mock-rel-verb">implements</span>
                <span className="mock-rel-arrow">→</span>
                <span>Service · Checkout API</span>
              </li>
              <li>
                <span className="mk-dot mk-dot--lilac" />
                <span className="mock-rel-verb">constrained by</span>
                <span className="mock-rel-arrow">→</span>
                <span>Rule · PCI scope</span>
              </li>
              <li>
                <span className="mk-dot" />
                <span className="mock-rel-verb">designed in</span>
                <span className="mock-rel-arrow">→</span>
                <span>Design · Payment sheet</span>
              </li>
              <li>
                <span className="mk-dot" />
                <span className="mock-rel-verb">decided by</span>
                <span className="mock-rel-arrow">→</span>
                <span>Decision · Event-driven orders</span>
              </li>
            </ul>
          </div>
        </div>
      </div>

      <aside className="mock-outline" aria-hidden="true">
        <p className="mk-side-label">On this node</p>
        <ul className="mock-outline__list">
          <li className="is-active">Intent</li>
          <li>Constraints</li>
          <li>Relationships</li>
        </ul>

        <div className="mock-outline__block">
          <p className="mk-side-label">Attached context</p>
          <ul className="mock-files">
            <li>
              <span className="mock-file-glyph" />
              checkout-flow.md
            </li>
            <li>
              <span className="mock-file-glyph mock-file-glyph--lilac" />
              pci-scope.md
            </li>
            <li>
              <span className="mock-file-glyph mock-file-glyph--sage" />
              payment-sheet.fig
            </li>
          </ul>
        </div>

        <div className="mock-outline__block">
          <p className="mk-side-label">Available through</p>
          <div className="mock-status-chip">
            <span className="mk-dot mk-dot--sage" />
            MCP · context read
          </div>
          <p className="mock-outline__note">
            External AI clients receive this node as structured context.
          </p>
        </div>
      </aside>
    </MockFrame>
  );
}

/* ------------------------------------------------------------------ */
/* 03 — AI connectivity (MCP)                                          */
/* ------------------------------------------------------------------ */

function McpGlyph({ label, tone }: { label: string; tone: "sage" | "lilac" }) {
  return <span className={`mcp-glyph mcp-glyph--${tone}`}>{label}</span>;
}

export function MockMcp() {
  return (
    <MockFrame
      crumb="Atlas Platform / MCP"
      ariaLabel="Interface preview: MCP connections showing external AI clients, exposed project context and a proposal-based write policy"
      className="mock--mcp"
    >
      <MockSidebar active="overview" />

      <div className="mock-mcp">
        <div className="mock-mcp__main">
          <div className="mock-mcp__head">
            <div>
              <p className="mock-mcp__title">MCP connections</p>
              <p className="mock-mcp__sub" aria-hidden="true">
                External AI clients connected to this project
              </p>
            </div>
            <span className="mk-badge mk-badge--sage">
              <span className="mk-dot mk-dot--sage" />
              Server ready
            </span>
          </div>

          <div className="mock-endpoint" aria-hidden="true">
            <div>
              <p className="mk-side-label">Endpoint</p>
              <code>POST /mcp</code>
            </div>
            <div className="mock-endpoint__right">
              <span className="mk-chip">Streamable HTTP</span>
              <span className="mock-copy">Copy</span>
            </div>
          </div>

          <div className="mock-mcp__section" aria-hidden="true">
            <p className="mk-side-label">Connected clients</p>
            <ul className="mock-clients">
              <li className="mock-client">
                <McpGlyph label="CD" tone="sage" />
                <span className="mock-client__info">
                  <span className="mock-client__name">Claude Desktop</span>
                  <span className="mock-client__meta">
                    Read context · Propose changes
                  </span>
                </span>
                <span className="mock-client__status">
                  <span className="mk-dot mk-dot--sage" />
                  Connected
                </span>
              </li>
              <li className="mock-client">
                <McpGlyph label="CU" tone="lilac" />
                <span className="mock-client__info">
                  <span className="mock-client__name">Cursor</span>
                  <span className="mock-client__meta">Read context</span>
                </span>
                <span className="mock-client__status">
                  <span className="mk-dot mk-dot--sage" />
                  Connected
                </span>
              </li>
              <li className="mock-client mock-client--add">
                <span className="mock-client__plus">+</span>
                <span className="mock-client__info">
                  <span className="mock-client__name">Connect another client</span>
                  <span className="mock-client__meta">
                    Any MCP-compatible AI client
                  </span>
                </span>
              </li>
            </ul>
          </div>

          <div className="mock-mcp__section" aria-hidden="true">
            <p className="mk-side-label">Recent activity</p>
            <ul className="mock-activity">
              <li>
                <span className="mk-dot mk-dot--sage" />
                <span>Proposed change · Update checkout requirements</span>
                <span className="mk-chip mk-chip--lilac">Pending review</span>
              </li>
              <li>
                <span className="mk-dot" />
                <span>Requested project context · Cursor</span>
                <span className="mock-activity__time">2m ago</span>
              </li>
            </ul>
          </div>
        </div>

        <div className="mock-mcp__side" aria-hidden="true">
          <div className="mock-card">
            <p className="mk-side-label">Exposed context</p>
            <ul className="mock-check-list">
              <li>
                <span className="mock-check">✓</span>
                Requirements
                <span className="mock-check-list__meta">12 nodes</span>
              </li>
              <li>
                <span className="mock-check">✓</span>
                Architecture
                <span className="mock-check-list__meta">8 nodes</span>
              </li>
              <li>
                <span className="mock-check">✓</span>
                Decisions
                <span className="mock-check-list__meta">6 nodes</span>
              </li>
              <li>
                <span className="mock-check">✓</span>
                Rules
                <span className="mock-check-list__meta">5 nodes</span>
              </li>
            </ul>
          </div>

          <div className="mock-card">
            <p className="mk-side-label">Write policy</p>
            <div className="mock-policy-row">
              <span className="mock-toggle" />
              <span>Proposals need approval</span>
            </div>
            <p className="mock-outline__note">
              Write requests arrive as proposals. Nothing is applied until you
              approve it.
            </p>
            <div className="mock-policy-lock">
              <LockIcon width={12} height={12} />
              Scoped to this project
            </div>
          </div>
        </div>
      </div>
    </MockFrame>
  );
}

/* ------------------------------------------------------------------ */
/* 04 — Controlled writes                                              */
/* ------------------------------------------------------------------ */

type Decision = "pending" | "approved" | "declined";

export function MockProposal() {
  const [decision, setDecision] = useState<Decision>("pending");

  const statusLabel =
    decision === "approved"
      ? "Approved"
      : decision === "declined"
        ? "Declined"
        : "Awaiting review";

  return (
    <MockFrame
      crumb="Atlas Platform / Proposals"
      ariaLabel="Interface preview: a proposal from an AI client with three proposed changes awaiting approval or decline"
      className="mock--proposal"
    >
      <MockSidebar active="proposals" />

      <div className="mock-proposal">
        <div className="mock-proposal__main">
          <div className="mock-proposal__crumbs" aria-hidden="true">
            <span>Proposals</span>
            <span>/</span>
            <span>#12</span>
          </div>
          <div className="mock-proposal__head">
            <div>
              <p className="mock-proposal__title">Update checkout requirements</p>
              <p className="mock-proposal__sub" aria-hidden="true">
                Proposed by Claude Desktop via MCP · 2m ago
              </p>
            </div>
            <span
              className={`mk-badge${
                decision === "approved"
                  ? " mk-badge--sage"
                  : decision === "declined"
                    ? " mk-badge--stone"
                    : " mk-badge--lilac"
              }`}
              aria-live="polite"
            >
              {statusLabel}
            </span>
          </div>

          <ul className="mock-changes" aria-hidden={decision !== "pending"}>
            <li className="mock-change">
              <div className="mock-change__head">
                <span className="mk-chip">Edit node</span>
                <span className="mock-change__target">Requirement · Checkout flow</span>
              </div>
              <div className="mock-diff">
                <p className="mock-diff__line mock-diff__line--removed">
                  <span>−</span>
                  <span>Checkout confirms the order on the same page.</span>
                </p>
                <p className="mock-diff__line mock-diff__line--added">
                  <span>+</span>
                  <span>Checkout confirms the order from the review sheet.</span>
                </p>
              </div>
            </li>

            <li className="mock-change">
              <div className="mock-change__head">
                <span className="mk-chip">Add constraint</span>
                <span className="mock-change__target">Rule · PCI scope</span>
              </div>
              <div className="mock-diff">
                <p className="mock-diff__line mock-diff__line--added">
                  <span>+</span>
                  <span>DO · Tokenise card details before capture.</span>
                </p>
              </div>
            </li>

            <li className="mock-change">
              <div className="mock-change__head">
                <span className="mk-chip">Add relationship</span>
                <span className="mock-change__target">Checkout flow → PCI scope</span>
              </div>
              <div className="mock-diff">
                <p className="mock-diff__line mock-diff__line--added">
                  <span>+</span>
                  <span>
                    New edge <span className="mk-chip mk-chip--lilac">constrains</span>
                  </span>
                </p>
              </div>
            </li>
          </ul>
        </div>

        <aside className="mock-review" aria-label="Review decision">
          <p className="mk-side-label">Review</p>
          <p className="mock-review__count">3 proposed changes</p>
          <p className="mock-body-text">
            Changes stay proposed until you approve them. Declining leaves the
            project untouched.
          </p>

          <div className="mock-review__actions">
            <button
              type="button"
              className="mk-btn mk-btn--approve"
              disabled={decision !== "pending"}
              onClick={() => setDecision("approved")}
            >
              Approve change
            </button>
            <button
              type="button"
              className="mk-btn mk-btn--decline"
              disabled={decision !== "pending"}
              onClick={() => setDecision("declined")}
            >
              Decline
            </button>
          </div>

          <div className="mock-review__status" aria-live="polite">
            {decision === "pending" ? (
              <p className="mock-review__note">
                <LockIcon width={12} height={12} />
                Nothing is applied without approval.
              </p>
            ) : (
              <>
                <p
                  className={`mock-review__result mock-review__result--${decision}`}
                >
                  {decision === "approved"
                    ? "Approved — changes applied to the project"
                    : "Declined — project left unchanged"}
                </p>
                <button
                  type="button"
                  className="mock-review__reset"
                  onClick={() => setDecision("pending")}
                >
                  Reset preview
                </button>
              </>
            )}
          </div>
        </aside>
      </div>
    </MockFrame>
  );
}
