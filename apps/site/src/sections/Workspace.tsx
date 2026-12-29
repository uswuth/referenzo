import { ArrowDown, ArrowUpRight } from "@/components/Icons";
import { CAPABILITIES } from "@/content/capabilities";

type WorkspaceProps = {
  onSelectCapability: (index: number) => void;
};

export function Workspace({ onSelectCapability }: WorkspaceProps) {
  return (
    <section
      id="workspace"
      className="section section--paper workspace"
      aria-labelledby="workspace-title"
    >
      <div className="container">
        <div className="meta-row">
          <span className="meta-row__left">
            <span className="meta-row__index">04</span>
            <span aria-hidden="true">/</span>
            <span>The product</span>
          </span>
          <span>Four capabilities</span>
        </div>

        <div className="workspace__grid">
          <div className="workspace__intro">
            <h2
              id="workspace-title"
              className="display-lg workspace__title"
              data-reveal="up"
            >
              Meet the <em>workspace.</em>
            </h2>
            <p className="lead workspace__lead" data-reveal="up">
              Bring project knowledge, structure and AI into one environment.
              Four capabilities make up the way Referenzo works.
            </p>
            <p className="workspace__hint" data-reveal="fade">
              <span className="mono-label">Select a capability to preview it</span>
              <a href="#showcase" className="text-link workspace__link">
                Explore each part
                <ArrowDown width={16} height={16} />
              </a>
            </p>
          </div>

          <div className="workspace__rows" data-reveal-group>
            {CAPABILITIES.map((capability, index) => (
              <a
                key={capability.id}
                href="#showcase"
                className="cap-row"
                data-reveal="up"
                onClick={() => onSelectCapability(index)}
              >
                <span className="cap-row__index">{capability.index}</span>
                <span className="cap-row__body">
                  <span className="cap-row__head">
                    <span className="cap-row__title">{capability.title}</span>
                    <span className="cap-row__arrow" aria-hidden="true">
                      <ArrowUpRight width={20} height={20} />
                    </span>
                  </span>
                  <span className="cap-row__desc">{capability.description}</span>
                </span>
                <span className="cap-row__preview mono-label" aria-hidden="true">
                  Preview
                </span>
              </a>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
