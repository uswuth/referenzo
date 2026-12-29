import type { ReactNode } from "react";
import { Wordmark } from "../Wordmark";

export type SidebarKey =
  | "overview"
  | "requirements"
  | "architecture"
  | "decisions"
  | "rules"
  | "proposals";

const SIDEBAR_ITEMS: Array<{ key: SidebarKey; label: string }> = [
  { key: "overview", label: "Overview" },
  { key: "requirements", label: "Requirements" },
  { key: "architecture", label: "Architecture" },
  { key: "decisions", label: "Decisions" },
  { key: "rules", label: "Rules" },
  { key: "proposals", label: "Proposals" },
];

function SideGlyph({ kind }: { kind: SidebarKey }) {
  if (kind === "overview") {
    return (
      <svg viewBox="0 0 12 12" width="11" height="11" aria-hidden="true">
        <rect x="1.2" y="1.2" width="3.6" height="3.6" rx="1" />
        <rect x="7.2" y="1.2" width="3.6" height="3.6" rx="1" />
        <rect x="1.2" y="7.2" width="3.6" height="3.6" rx="1" />
        <rect x="7.2" y="7.2" width="3.6" height="3.6" rx="1" />
      </svg>
    );
  }
  if (kind === "requirements") {
    return (
      <svg viewBox="0 0 12 12" width="11" height="11" aria-hidden="true">
        <rect x="1.4" y="1.2" width="9.2" height="9.6" rx="1.6" fill="none" stroke="currentColor" strokeWidth="1.2" />
        <path d="M3.6 4.2h4.8M3.6 6.2h4.8M3.6 8.2h2.8" stroke="currentColor" strokeWidth="1.1" strokeLinecap="round" fill="none" />
      </svg>
    );
  }
  if (kind === "architecture") {
    return (
      <svg viewBox="0 0 12 12" width="11" height="11" aria-hidden="true">
        <circle cx="2.4" cy="6" r="1.4" />
        <circle cx="9.4" cy="2.6" r="1.4" />
        <circle cx="9.4" cy="9.4" r="1.4" />
        <path d="M3.6 5.4 8.1 3.2M3.6 6.6l4.5 2.2" stroke="currentColor" strokeWidth="1" fill="none" />
      </svg>
    );
  }
  if (kind === "decisions") {
    return (
      <svg viewBox="0 0 12 12" width="11" height="11" aria-hidden="true">
        <path d="M6 1.4 10.6 6 6 10.6 1.4 6Z" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round" />
        <circle cx="6" cy="6" r="1.2" />
      </svg>
    );
  }
  if (kind === "rules") {
    return (
      <svg viewBox="0 0 12 12" width="11" height="11" aria-hidden="true">
        <path d="M2 3.4h8M2 6h8M2 8.6h5" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" fill="none" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 12 12" width="11" height="11" aria-hidden="true">
      <path d="M2 2.2h5.2L10 4.8v5H2Z" fill="none" stroke="currentColor" strokeWidth="1.1" strokeLinejoin="round" />
      <path d="M4 7.4 5.4 8.8 8 5.9" stroke="currentColor" strokeWidth="1.1" strokeLinecap="round" strokeLinejoin="round" fill="none" />
    </svg>
  );
}

export function MockSidebar({ active }: { active?: SidebarKey }) {
  return (
    <aside className="mock-sidebar" aria-hidden="true">
      <div className="mock-workspace">
        <span className="mock-workspace__tile">A</span>
        <span>
          <span className="mock-workspace__name">Atlas Platform</span>
          <span className="mock-workspace__sub">Context space</span>
        </span>
      </div>

      <p className="mk-side-label">Workspace</p>
      <ul className="mock-nav">
        {SIDEBAR_ITEMS.map((item) => (
          <li
            key={item.key}
            className={`mock-nav__item${active === item.key ? " is-active" : ""}`}
          >
            <SideGlyph kind={item.key} />
            <span>{item.label}</span>
            {item.key === "proposals" ? (
              <span className="mock-nav__badge">
                {active === "proposals" ? "3" : "1"}
              </span>
            ) : null}
          </li>
        ))}
      </ul>

      <div className="mock-sidebar__foot">
        <p className="mk-side-label">Connectivity</p>
        <div className="mock-status-chip">
          <span className="mk-dot mk-dot--sage" />
          MCP · 2 clients
        </div>
      </div>
    </aside>
  );
}

type MockFrameProps = {
  crumb: string;
  ariaLabel: string;
  children: ReactNode;
  className?: string;
};

export function MockFrame({
  crumb,
  ariaLabel,
  children,
  className = "",
}: MockFrameProps) {
  return (
    <div className={`mock ${className}`.trim()} role="group" aria-label={ariaLabel}>
      <div className="mock__bar" aria-hidden="true">
        <div className="mock__brand">
          <Wordmark markSize={16} showType={false} />
          <span>Referenzo</span>
        </div>
        <span className="mock__bar-sep" />
        <span className="mock__crumb">{crumb}</span>
        <div className="mock__bar-right">
          <span className="mock__search">
            <span>Search</span>
            <kbd>⌘K</kbd>
          </span>
          <span className="mock__avatar">A</span>
        </div>
      </div>
      <div className="mock__body">{children}</div>
    </div>
  );
}
