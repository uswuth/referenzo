import { ArrowUpRight } from "./Icons";
import { Link } from "@/lib/router";
import { STATUS_TOPICS, useStatusDialog, type StatusTopicKey } from "./StatusDialog";
import { Wordmark } from "./Wordmark";

type FooterLink =
  | { label: string; to: string }
  | { label: string; topic: StatusTopicKey; note?: string };

const COLUMNS: Array<{ title: string; links: FooterLink[] }> = [
  {
    title: "Product",
    links: [
      { label: "Overview", to: "/product" },
      { label: "Workspace", to: "/product#workspace" },
      { label: "MCP", to: "/product#mcp" },
      { label: "Download", to: "/download" },
    ],
  },
  {
    title: "Resources",
    links: [
      { label: "Documentation", to: "/docs" },
      { label: "Quick start", to: "/docs/quick-start" },
      { label: "MCP setup", to: "/docs/mcp-configuration" },
      { label: "Changelog", topic: "page" },
    ],
  },
  {
    title: "Account",
    links: [
      { label: "Sign in", to: "/login" },
      { label: "Register", topic: "account" },
    ],
  },
  {
    title: "Company",
    links: [
      { label: "About", topic: "page" },
      { label: "Contact", topic: "contact" },
    ],
  },
  {
    title: "Legal",
    links: [
      { label: "Privacy", topic: "page" },
      { label: "Terms", topic: "page" },
      { label: "Licenses", topic: "page" },
    ],
  },
];

export function Footer() {
  const { openStatus } = useStatusDialog();

  return (
    <footer className="site-footer section--ink" aria-labelledby="footer-brand">
      <div className="container site-footer__inner">
        <div className="site-footer__gallery" aria-hidden="true">
          <span className="site-footer__gallery-line site-footer__gallery-line--v" />
          <span className="site-footer__gallery-line site-footer__gallery-line--h" />
          <span className="site-footer__gallery-mark">R / 001</span>
          <span className="site-footer__gallery-mark site-footer__gallery-mark--right">STRUCTURE · CONTEXT · EXECUTION</span>
        </div>

        <div className="site-footer__top">
          <div className="site-footer__brand">
            <Link to="/" className="site-footer__wordmark" aria-label="Referenzo — home">
              <Wordmark className="wordmark--lg" markSize={44} />
            </Link>
            <p id="footer-brand" className="site-footer__statement">
              A visual workspace for ideas, projects, systems and AI.
            </p>
            <p className="site-footer__tagline">Think in structure. Build with context.</p>
            <div className="site-footer__availability">
              <p className="mono-label">Platform availability</p>
              <p className="site-footer__platforms">
                Desktop application — Windows · macOS · Linux <span className="site-footer__planned">(planned)</span>
              </p>
              <p className="mono-label site-footer__status">
                <span className="status-dot" aria-hidden="true" />
                In development · No public build yet
              </p>
            </div>
          </div>

          <nav className="site-footer__columns" aria-label="Footer">
            {COLUMNS.map((column) => (
              <div key={column.title} className="site-footer__column">
                <h2 className="mono-label site-footer__heading">{column.title}</h2>
                <ul className="site-footer__list">
                  {column.links.map((link) => (
                    <li key={link.label}>
                      {"to" in link ? (
                        <Link to={link.to} className="site-footer__link">
                          {link.label}
                        </Link>
                      ) : (
                        <button
                          type="button"
                          className="site-footer__link"
                          onClick={() => openStatus(STATUS_TOPICS[link.topic])}
                        >
                          {link.label}
                          <span className="site-footer__soon">soon</span>
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </nav>
        </div>

        <div className="site-footer__bottom">
          <p className="site-footer__copy">© 2026 Referenzo. All rights reserved.</p>
          <p className="mono-label site-footer__code">R / 001</p>
          <p className="mono-label site-footer__principles">Structure · Context · Execution</p>
          <Link to="/" className="site-footer__top-link">
            Home
            <ArrowUpRight width={15} height={15} />
          </Link>
        </div>
      </div>
    </footer>
  );
}
