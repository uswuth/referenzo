import { useMemo, useState } from "react";
import { ArrowRight, ArrowUpRight } from "@/components/Icons";
import { Link } from "@/lib/router";
import { DOC_CATEGORIES, DOC_PAGES, docHref, getDocBySlug, getDocNeighbors, type DocBlock } from "@/content/docs";

function statusLabel(status: string) {
  switch (status) {
    case "implemented":
      return "Implemented";
    case "preview":
      return "Preview";
    case "design-contract":
      return "Design contract";
    case "not-available":
      return "Not available";
    default:
      return status;
  }
}

function CodeBlock({ block }: { block: Extract<DocBlock, { type: "code" }> }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="doc-code">
      <div className="doc-code__bar">
        <span className="mono-label">{block.label}</span>
        <button
          type="button"
          className="doc-code__copy"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(block.code);
              setCopied(true);
              window.setTimeout(() => setCopied(false), 1200);
            } catch {
              setCopied(false);
            }
          }}
        >
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
      <pre className="doc-code__pre"><code className={`language-${block.language}`}>{block.code}</code></pre>
    </div>
  );
}

function Block({ block }: { block: DocBlock }) {
  switch (block.type) {
    case "p":
      return <p className="doc-p">{block.text}</p>;
    case "h2":
      return <h2 id={block.id} className="doc-h2"><a className="doc-anchor" href={`#${block.id}`}>{block.text}</a></h2>;
    case "h3":
      return <h3 id={block.id} className="doc-h3"><a className="doc-anchor" href={`#${block.id}`}>{block.text}</a></h3>;
    case "ul":
      return <ul className="doc-list">{block.items.map((item) => <li key={item}>{item}</li>)}</ul>;
    case "ol":
      return <ol className="doc-list doc-list--ol">{block.items.map((item) => <li key={item}>{item}</li>)}</ol>;
    case "code":
      return <CodeBlock block={block} />;
    case "note":
      return (
        <aside className={`doc-note doc-note--${block.status ?? "preview"}`}>
          <p className="mono-label doc-note__eyebrow">{statusLabel(block.status ?? "preview")}</p>
          <p className="doc-note__title">{block.title}</p>
          <p className="doc-note__text">{block.text}</p>
        </aside>
      );
    case "table":
      return (
        <div className="doc-table-wrap">
          <table className="doc-table">
            <thead><tr>{block.columns.map((c) => <th key={c}>{c}</th>)}</tr></thead>
            <tbody>
              {block.rows.map((row, i) => (
                <tr key={i}>{row.map((cell, j) => <td key={j}>{cell}</td>)}</tr>
              ))}
            </tbody>
          </table>
        </div>
      );
  }
}

export function DocsPage({ slug }: { slug: string }) {
  const [query, setQuery] = useState("");
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const page = getDocBySlug(slug) ?? getDocBySlug("introduction");
  const activeSlug = getDocBySlug(slug) ? slug : "introduction";
  const notFound = !getDocBySlug(slug) && slug !== "introduction";
  const neighbors = getDocNeighbors(activeSlug);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return null;
    return DOC_PAGES.filter((p) => {
      const hay = [p.title, p.category, p.summary, ...p.blocks.flatMap((b) => {
        if (b.type === "p" || b.type === "h2" || b.type === "h3") return [b.text];
        if (b.type === "ul" || b.type === "ol") return b.items;
        if (b.type === "code") return [b.label, b.code];
        if (b.type === "note") return [b.title, b.text];
        if (b.type === "table") return [...b.columns, ...b.rows.flat()];
        return [];
      })].join(" ").toLowerCase();
      return hay.includes(q);
    }).slice(0, 8);
  }, [query]);

  const toc = (page?.blocks ?? []).filter((b): b is Extract<DocBlock, { type: "h2" }> => b.type === "h2");

  return (
    <div className="page page--docs section--paper">
      <div className="container docs-shell">
        <div className="docs-top">
          <div className="docs-top__meta">
            <p className="mono-label">Documentation / R / 001</p>
            <h1 className="docs-top__title">Build with <em>verified</em> context.</h1>
            <p className="docs-top__lead">Public documentation for Referenzo’s implemented contracts and clearly labeled design direction. No invented APIs, no fake SDKs.</p>
          </div>
          <div className="docs-search">
            <label className="mono-label docs-search__label" htmlFor="docs-search">Search docs</label>
            <input
              id="docs-search"
              className="docs-search__input"
              type="search"
              placeholder="Search pages, endpoints, concepts..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            {filtered ? (
              <div className="docs-search__results" aria-label="Search results">
                {filtered.length === 0 ? <p className="docs-search__empty">No results.</p> : filtered.map((p) => (
                  <Link key={p.slug} to={docHref(p.slug)} className="docs-search__result" onClick={() => setQuery("")}>
                    <span className="mono-label">{p.category}</span>
                    <span className="docs-search__result-title">{p.title}</span>
                  </Link>
                ))}
              </div>
            ) : null}
          </div>
        </div>

        <div className="docs-layout">
          <aside className={`docs-sidebar${mobileNavOpen ? " is-open" : ""}`} aria-label="Documentation navigation">
            <div className="docs-sidebar__mobile-bar">
              <p className="mono-label">Navigation</p>
              <button type="button" className="docs-sidebar__toggle" onClick={() => setMobileNavOpen((v) => !v)} aria-expanded={mobileNavOpen}>
                {mobileNavOpen ? "Close" : "Browse"}
              </button>
            </div>
            <div className="docs-sidebar__inner">
              {DOC_CATEGORIES.map((cat) => (
                <div key={cat.title} className="docs-nav-group">
                  <p className="mono-label docs-nav-group__title">{cat.title}</p>
                  <ul className="docs-nav-group__list">
                    {cat.slugs.map((s) => {
                      const p = getDocBySlug(s);
                      if (!p) return null;
                      const active = s === activeSlug;
                      return (
                        <li key={s}>
                          <Link to={docHref(s)} className={`docs-nav-link${active ? " is-active" : ""}`} aria-current={active ? "page" : undefined} onClick={() => setMobileNavOpen(false)}>
                            <span>{p.title}</span>
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))}
            </div>
          </aside>

          <article className="docs-main" aria-labelledby="doc-title">
            <div className="docs-breadcrumbs mono-label" aria-label="Breadcrumb">
              <Link to="/docs">Docs</Link>
              <span aria-hidden="true">/</span>
              <span>{page?.category}</span>
              <span aria-hidden="true">/</span>
              <span>{page?.title}</span>
            </div>

            {notFound ? (
              <div className="doc-note doc-note--not-available">
                <p className="mono-label doc-note__eyebrow">Not found</p>
                <p className="doc-note__title">This documentation page does not exist.</p>
                <p className="doc-note__text">The requested slug was not found. Use the documentation navigation to browse available pages.</p>
              </div>
            ) : null}

            {page ? (
              <>
                <header className="doc-header">
                  <p className="mono-label doc-header__meta">
                    <span>{page.category}</span>
                    <span aria-hidden="true">·</span>
                    <span className={`doc-status doc-status--${page.status}`}>{statusLabel(page.status)}</span>
                    <span aria-hidden="true">·</span>
                    <span>Updated {page.updated}</span>
                  </p>
                  <h1 id="doc-title" className="doc-title">{page.title}</h1>
                  <p className="doc-summary">{page.summary}</p>
                </header>

                <div className="doc-body">
                  {page.blocks.map((block, i) => <Block key={i} block={block} />)}
                </div>

                <nav className="doc-prevnext" aria-label="Previous and next page">
                  {neighbors.prev ? (
                    <Link to={docHref(neighbors.prev.slug)} className="doc-prevnext__link">
                      <span className="mono-label">Previous</span>
                      <span className="doc-prevnext__title">{neighbors.prev.title}</span>
                    </Link>
                  ) : <span />}
                  {neighbors.next ? (
                    <Link to={docHref(neighbors.next.slug)} className="doc-prevnext__link doc-prevnext__link--next">
                      <span className="mono-label">Next</span>
                      <span className="doc-prevnext__title">{neighbors.next.title} <ArrowRight width={16} height={16} /></span>
                    </Link>
                  ) : null}
                </nav>
              </>
            ) : null}
          </article>

          <aside className="docs-toc" aria-label="On this page">
            <p className="mono-label docs-toc__title">On this page</p>
            <ul className="docs-toc__list">
              {toc.map((h) => (
                <li key={h.id}><a className="docs-toc__link" href={`#${h.id}`}>{h.text}</a></li>
              ))}
            </ul>
            <div className="docs-toc__note">
              <p className="mono-label">Need the product view?</p>
              <Link to="/product" className="text-link">Product overview <ArrowUpRight width={15} height={15} /></Link>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
