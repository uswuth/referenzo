import { ArrowUpRight } from "@/components/Icons";
import { Link } from "@/lib/router";
import { GridBackdrop } from "@/components/GridBackdrop";
import { MockStructure } from "@/components/mocks/ProductMocks";
import { INSTALL_GUIDANCE, PLATFORMS, RELEASE, SYSTEM_REQUIREMENTS } from "@/content/release";

export function DownloadPage() {
  return (
    <div className="page page--download">
      <section className="page-hero section--paper" aria-labelledby="download-title">
        <GridBackdrop className="page-hero__backdrop" label="Download / release status" />
        <div className="container page-hero__inner">
          <div className="meta-row">
            <span className="meta-row__left"><span className="meta-row__index">DL / 001</span><span aria-hidden="true">â€”</span><span>Download</span></span>
            <span>{RELEASE.version}</span>
          </div>
          <div className="page-hero__grid">
            <div>
              <p className="mono-label page-hero__eyebrow" data-reveal="fade">Desktop application</p>
              <h1 id="download-title" className="display-xl page-hero__title" data-hero>
                <span className="line-mask"><span className="line">Get the</span></span>
                <span className="line-mask"><span className="line">workspace.</span></span>
                <span className="line-mask"><span className="line"><em>When itâ€™s ready.</em></span></span>
              </h1>
              <p className="lead page-hero__lead" data-reveal="up">{RELEASE.summary}</p>
              <div className="page-hero__actions" data-reveal="up">
                <button type="button" className="btn btn--ink" disabled aria-disabled="true">
                  No public build yet
                </button>
                <Link to="/docs/installation" className="text-link">Local source setup <ArrowUpRight width={16} height={16} /></Link>
              </div>
            </div>
            <div className="page-hero__visual" data-reveal="up">
              <div className="download-visual">
                <div className="download-visual__label mono-label"><span>Application preview</span><span>Not a public build</span></div>
                <div className="mock-shell"><MockStructure /></div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="section section--paper" aria-labelledby="platforms-title">
        <div className="container">
          <div className="meta-row"><span className="meta-row__left"><span className="meta-row__index">01</span><span aria-hidden="true">/</span><span>Platforms</span></span><span>Planned targets</span></div>
          <div className="section-head">
            <h2 id="platforms-title" className="display-lg" data-reveal="up">Supported platforms, <em>labeled honestly.</em></h2>
          </div>
          <div className="download-platforms" data-reveal-group>
            {PLATFORMS.map((p) => (
              <article key={p.id} className="download-platform" data-reveal="up">
                <div className="download-platform__top">
                  <h3 className="download-platform__name">{p.name}</h3>
                  <span className={`pricing-status pricing-status--${p.status === "available" ? "available" : "planned"}`}>{p.status === "available" ? "Available" : "Planned"}</span>
                </div>
                <p className="download-platform__arch">{p.arch}</p>
                <p className="download-platform__note">{p.note}</p>
                <button type="button" className="btn btn--outline btn--sm" disabled aria-disabled="true">
                  {p.status === "available" ? "Download" : "Not available yet"}
                </button>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="section section--ink" aria-labelledby="install-title">
        <div className="container pricing-notes__grid">
          <div data-reveal="up">
            <p className="mono-label">02 / Install & verify</p>
            <h2 id="install-title" className="display-lg">Install with <em>confidence.</em></h2>
            <p className="lead" style={{ marginTop: 20 }}>When releases are published, this page will include verified artifacts, checksums, signatures, and release notes.</p>
          </div>
          <div className="pricing-notes__cards" data-reveal-group>
            <article className="pricing-note" data-reveal="up">
              <span className="mono-label">Install guidance</span>
              <ul className="download-list">{INSTALL_GUIDANCE.map((i) => <li key={i}>{i}</li>)}</ul>
            </article>
            <article className="pricing-note" data-reveal="up">
              <span className="mono-label">System requirements</span>
              <ul className="download-list">{SYSTEM_REQUIREMENTS.map((i) => <li key={i}>{i}</li>)}</ul>
            </article>
            <article className="pricing-note" data-reveal="up">
              <span className="mono-label">Verification / troubleshooting</span>
              <p>{RELEASE.checksumNote}</p>
              <p style={{ marginTop: 12, color: "var(--paper-75)" }}>If a build is not listed here, it is not a verified public Referenzo release.</p>
            </article>
          </div>
        </div>
      </section>

      <section className="section section--paper" aria-labelledby="notes-title">
        <div className="container download-notes">
          <div className="meta-row"><span className="meta-row__left"><span className="meta-row__index">03</span><span aria-hidden="true">/</span><span>Release notes</span></span><span>Public log</span></div>
          <div className="download-notes__box" data-reveal="up">
            <h2 id="notes-title" className="display-md">No public release notes yet.</h2>
            <p className="lead">The first verified public release will publish versioned notes, supported platforms, checksums, and known issues here.</p>
          </div>
        </div>
      </section>
    </div>
  );
}


