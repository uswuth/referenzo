import { GridBackdrop } from "@/components/GridBackdrop";
import { HeroGraph } from "@/components/HeroGraph";
import { ArrowDown, ArrowRight } from "@/components/Icons";
import { Link } from "@/lib/router";

const INDEX_ITEMS = [
  { index: "01", label: "Visual structure" },
  { index: "02", label: "Persistent context" },
  { index: "03", label: "AI connectivity" },
  { index: "04", label: "Controlled changes" },
];

export function Hero() {
  return (
    <section id="top" className="hero section--paper" aria-labelledby="hero-title">
      <GridBackdrop className="hero__backdrop" label="Context graph / live workspace" />
      <div className="container hero__inner">
        <div className="meta-row hero__meta">
          <span className="meta-row__left">
            <span className="meta-row__index">R / 001</span>
            <span aria-hidden="true">—</span>
            <span>A different way to work</span>
          </span>
          <span className="hero__meta-right">
            Structure · Context · Execution
          </span>
        </div>

        <div className="hero__grid">
          <div className="hero__copy">
            <h1 id="hero-title" className="hero__title display-xl" data-hero>
              <span className="line-mask">
                <span className="line">Your work is</span>
              </span>
              <span className="line-mask">
                <span className="line">
                  <em>connected.</em>
                </span>
              </span>
              <span className="line-mask">
                <span className="line">Your tools</span>
              </span>
              <span className="line-mask">
                <span className="line">should be too.</span>
              </span>
            </h1>

            <div className="hero__bottom">
              <p className="hero__lead lead" data-hero-fade>
                A visual workspace that brings your projects, knowledge and AI
                tools together through structure and context.
              </p>

              <div className="hero__actions" data-hero-fade>
                <Link to="/product" className="btn btn--ink">
                  Explore Referenzo
                  <span className="btn__icon btn__icon--right">
                    <ArrowRight width={17} height={17} />
                  </span>
                </Link>
                <a href="#showcase" className="text-link hero__secondary">
                  See how it works
                  <ArrowDown width={17} height={17} />
                </a>
              </div>

              <ul className="hero__status" data-hero-fade>
                <li>
                  <span className="status-dot status-dot--dark" aria-hidden="true" />
                  Desktop app — in development
                </li>
                <li>MCP connectivity</li>
                <li>Markdown-based context</li>
              </ul>
            </div>
          </div>

          <div className="hero__visual" data-hero-stage>
            <div className="hero__visual-frame">
              <div className="hero__visual-top mono-label">
                <span>01 / Graph view</span>
                <span>Interactive preview</span>
              </div>
              <HeroGraph />
              <div className="hero__visual-foot mono-label">
                <span>Nodes 07</span>
                <span>Edges / live</span>
                <span>Mode / structure</span>
              </div>
            </div>
          </div>
        </div>

        <nav className="hero-index" aria-label="Inside the workspace" data-reveal-group>
          <p className="mono-label hero-index__title" data-reveal="fade">
            Inside the workspace
          </p>
          {INDEX_ITEMS.map((item) => (
            <a
              key={item.index}
              href="#workspace"
              className="hero-index__item"
              data-reveal="up"
            >
              <span className="mono-label hero-index__num">{item.index}</span>
              <span className="hero-index__label">{item.label}</span>
            </a>
          ))}
        </nav>

        <div className="edition-strip" aria-hidden="true">
          <div className="edition-strip__track">
            <span>Editorial system</span>
            <span>Swiss grid</span>
            <span>Brutal typography</span>
            <span>Connected context</span>
            <span>R / 001</span>
            <span>Structure before noise</span>
          </div>
        </div>
      </div>
    </section>
  );
}
