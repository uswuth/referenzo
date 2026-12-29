import { ArrowRight, ArrowUpRight } from "@/components/Icons";
import { Link } from "@/lib/router";
import { AsciiFigure } from "@/components/AsciiFigure";
import { GridBackdrop } from "@/components/GridBackdrop";
import { MockContext, MockMcp, MockProposal, MockStructure } from "@/components/mocks/ProductMocks";

const PILLARS = [
  { index: "01", title: "Visual structure", text: "See requirements, decisions, rules, and references as connected nodes instead of scattered files." },
  { index: "02", title: "Persistent context", text: "Keep project knowledge in a workspace graph that can be read and understood as a system." },
  { index: "03", title: "MCP connectivity", text: "Connect AI clients through MCP so tools can receive structured context, not a blank prompt." },
  { index: "04", title: "Controlled change", text: "The product direction keeps humans in control when tools propose changes." },
];

export function ProductPage() {
  return (
    <div className="page page--product">
      <section className="page-hero section--paper" aria-labelledby="product-title">
        <GridBackdrop className="page-hero__backdrop" label="Product / workspace system" />
        <div className="container page-hero__inner">
          <div className="meta-row">
            <span className="meta-row__left"><span className="meta-row__index">P / 001</span><span aria-hidden="true">â€”</span><span>Product</span></span>
            <span>Workspace Â· Graph Â· MCP Â· Control</span>
          </div>
          <div className="page-hero__grid">
            <div>
              <p className="mono-label page-hero__eyebrow" data-reveal="fade">The Referenzo workspace</p>
              <h1 id="product-title" className="display-xl page-hero__title" data-hero>
                <span className="line-mask"><span className="line">Structure</span></span>
                <span className="line-mask"><span className="line">for the work</span></span>
                <span className="line-mask"><span className="line"><em>behind the work.</em></span></span>
              </h1>
            </div>
            <div className="page-hero__aside" data-reveal="up">
              <p className="lead">Referenzo is a visual workspace where project knowledge stays connected. Structure the system, keep context close, and let AI tools work from the same understanding.</p>
              <div className="page-hero__actions">
                <Link to="/download" className="btn btn--ink">Get Referenzo <span className="btn__icon btn__icon--up"><ArrowUpRight width={16} height={16} /></span></Link>
                <Link to="/docs" className="text-link">Read documentation <ArrowRight width={16} height={16} /></Link>
              </div>
            </div>
          </div>

          <div className="edition-strip" aria-hidden="true">
            <div className="edition-strip__track">
              <span>Workspace</span><span>Graph</span><span>Context</span><span>MCP</span><span>Control</span><span>R / 001</span>
            </div>
          </div>

          <div className="product-pillars" data-reveal-group>
            {PILLARS.map((p) => (
              <article key={p.index} className="product-pillar" data-reveal="up">
                <span className="mono-label product-pillar__index">{p.index}</span>
                <h2 className="product-pillar__title">{p.title}</h2>
                <p className="product-pillar__text">{p.text}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section id="workspace" className="section section--ink product-section" aria-labelledby="workspace-overview-title">
        <div className="container">
          <div className="meta-row"><span className="meta-row__left"><span className="meta-row__index">01</span><span aria-hidden="true">/</span><span>Workspace overview</span></span><span>One environment</span></div>
          <div className="product-split">
            <div className="product-split__copy" data-reveal="up">
              <h2 id="workspace-overview-title" className="display-lg">A workspace for <em>connected</em> knowledge.</h2>
              <p className="lead">Organize requirements, architecture, decisions, and rules in one place. The workspace gives the project a visible shape instead of leaving meaning trapped in separate tools.</p>
              <ul className="product-points">
                <li><span className="showcase__point-mark" aria-hidden="true" />Workspace-scoped project structure</li>
                <li><span className="showcase__point-mark" aria-hidden="true" />Context spaces and graph-based organization</li>
                <li><span className="showcase__point-mark" aria-hidden="true" />Readable from a single node to the whole system</li>
              </ul>
            </div>
            <div className="product-split__visual" data-reveal="up">
              <div className="mock-shell"><MockStructure /></div>
              <p className="mono-label showcase__caption">Interface preview Â· illustrative workspace</p>
            </div>
          </div>
        </div>
      </section>

      <section className="section section--paper product-section" aria-labelledby="structure-title">
        <GridBackdrop className="product-section__backdrop" label="Graph / hierarchy / meaning" dense />
        <div className="container">
          <div className="meta-row"><span className="meta-row__left"><span className="meta-row__index">02</span><span aria-hidden="true">/</span><span>Visual project structure</span></span><span>Graph, not folders</span></div>
          <div className="product-diagram-layout">
            <div data-reveal="up">
              <h2 id="structure-title" className="display-lg">See the system, <em>not just the files.</em></h2>
              <p className="lead">Nodes make project knowledge addressable. Hierarchy and layout give it structure. The result is a map you can reason about.</p>
              <div className="product-specs">
                <div className="product-spec"><span className="mono-label">Node types</span><p>Requirement, documentation, design, rule, reference, feature.</p></div>
                <div className="product-spec"><span className="mono-label">Model</span><p>Workspace â†’ context space â†’ 1:1 graph â†’ nodes.</p></div>
                <div className="product-spec"><span className="mono-label">Status</span><p>Backend graph/node contracts implemented; richer relationships are design contracts.</p></div>
              </div>
            </div>
            <div className="product-diagram" data-reveal="up">
              <AsciiFigure label="Context structure / ASCII" variant="graph" className="ascii-figure--large" />
              <div className="product-diagram__note mono-label">
                <span>01 project</span><span>02 context</span><span>03 rules</span><span>04 tools</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="section section--paper product-section" aria-labelledby="context-title">
        <div className="container">
          <div className="meta-row"><span className="meta-row__left"><span className="meta-row__index">03</span><span aria-hidden="true">/</span><span>Context organization</span></span><span>Persistent knowledge</span></div>
          <div className="product-split product-split--reverse">
            <div className="product-split__copy" data-reveal="up">
              <h2 id="context-title" className="display-lg">Context that stays <em>attached.</em></h2>
              <p className="lead">Requirements, decisions, references, and rules should live where the work happens. Referenzo keeps them structured so the next person â€” or tool â€” doesnâ€™t start from zero.</p>
              <div className="product-specs">
                <div className="product-spec"><span className="mono-label">Descriptions</span><p>Human-readable detail on every node.</p></div>
                <div className="product-spec"><span className="mono-label">Metadata</span><p>Machine-readable JSON for stable attributes.</p></div>
              </div>
            </div>
            <div className="product-split__visual" data-reveal="up">
              <div className="mock-shell"><MockContext /></div>
              <p className="mono-label showcase__caption">Interface preview Â· context node</p>
            </div>
          </div>
        </div>
      </section>

      <section id="mcp" className="section section--ink product-section" aria-labelledby="mcp-title">
        <div className="container">
          <div className="meta-row"><span className="meta-row__left"><span className="meta-row__index">04</span><span aria-hidden="true">/</span><span>MCP connectivity</span></span><span>Structured context for tools</span></div>
          <div className="product-split">
            <div className="product-split__copy" data-reveal="up">
              <h2 id="mcp-title" className="display-lg">One project. Multiple tools. <em>Shared context.</em></h2>
              <p className="lead">Referenzo exposes an authenticated MCP Streamable HTTP endpoint. The current server verifies agent identity and scopes with `referenzo_whoami`; broader context tools are planned and documented as such.</p>
              <ul className="product-points">
                <li><span className="showcase__point-mark" aria-hidden="true" />Authenticated `/mcp` endpoint</li>
                <li><span className="showcase__point-mark" aria-hidden="true" />Scoped credentials (`rfz_mcp_*`)</li>
                <li><span className="showcase__point-mark" aria-hidden="true" />Observability for connections and activity</li>
              </ul>
              <Link to="/docs/mcp-overview" className="text-link product-inline-link">MCP documentation <ArrowUpRight width={16} height={16} /></Link>
            </div>
            <div className="product-split__visual" data-reveal="up">
              <div className="mock-shell"><MockMcp /></div>
              <p className="mono-label showcase__caption">Interface preview Â· MCP integration</p>
            </div>
          </div>
        </div>
      </section>

      <section className="section section--paper product-section" aria-labelledby="control-title">
        <div className="container">
          <div className="meta-row"><span className="meta-row__left"><span className="meta-row__index">05</span><span aria-hidden="true">/</span><span>Controlled change management</span></span><span>Human review</span></div>
          <div className="product-split product-split--reverse">
            <div className="product-split__copy" data-reveal="up">
              <h2 id="control-title" className="display-lg">Useful AI. <em>Human control.</em></h2>
              <p className="lead">The direction is clear: tools can assist, but important project changes should be reviewable. The proposal workflow shown here is an interface preview of that control model.</p>
              <div className="doc-note doc-note--design-contract">
                <p className="mono-label doc-note__eyebrow">Design contract</p>
                <p className="doc-note__title">Proposal workflow is not a finished public backend feature.</p>
                <p className="doc-note__text">The UI demonstrates the intended review model. The docs label this honestly until the workflow is implemented end-to-end.</p>
              </div>
            </div>
            <div className="product-split__visual" data-reveal="up">
              <div className="mock-shell"><MockProposal /></div>
              <p className="mono-label showcase__caption">Interface preview Â· proposal review</p>
            </div>
          </div>
        </div>
      </section>

      <section className="section section--sage product-cta" aria-labelledby="product-cta-title">
        <div className="container product-cta__inner">
          <div>
            <p className="mono-label">06 / Final note</p>
            <h2 id="product-cta-title" className="display-lg">Build the project as a <em>system.</em></h2>
          </div>
          <div className="product-cta__actions">
            <p className="lead">Start with the documentation, then follow the public release status.</p>
            <div className="hero__actions">
              <Link to="/docs" className="btn btn--ink">Read docs <span className="btn__icon btn__icon--right"><ArrowRight width={16} height={16} /></span></Link>
              <Link to="/download" className="btn btn--outline">Download status <span className="btn__icon btn__icon--up"><ArrowUpRight width={16} height={16} /></span></Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}


