import { ArrowRight, ArrowUpRight } from "@/components/Icons";
import { Link } from "@/lib/router";
import { Wordmark } from "@/components/Wordmark";

function ConnectionSeal() {
  return (
    <svg
      viewBox="0 0 360 360"
      className="closing__seal"
      role="img"
      aria-label="A geometric orbit of connected nodes gathering around the Referenzo mark."
    >
      <g fill="none">
        <circle cx="180" cy="180" r="152" stroke="#111315" strokeOpacity="0.22" />
        <circle
          cx="180"
          cy="180"
          r="118"
          stroke="#111315"
          strokeOpacity="0.26"
          strokeDasharray="2 7"
        />
        <circle cx="180" cy="180" r="66" stroke="#111315" strokeOpacity="0.2" />
        <ellipse
          cx="180"
          cy="180"
          rx="158"
          ry="66"
          stroke="#111315"
          strokeOpacity="0.16"
          transform="rotate(-26 180 180)"
        />
      </g>

      <g fill="none" stroke="#111315" strokeOpacity="0.32" strokeWidth="1.1" strokeLinecap="round">
        <path d="M180 180 L 322 128" />
        <path d="M180 180 L 256 316" />
        <path d="M180 180 L 74 294" />
        <path d="M180 180 L 36 172" />
        <path d="M180 180 L 106 50" />
        <path d="M180 180 L 274 62" />
        <path d="M322 128 C 322 220, 298 286, 256 316" strokeDasharray="2.5 6" strokeOpacity="0.42" />
        <path d="M106 50 C 60 80, 36 122, 36 172" strokeDasharray="2.5 6" strokeOpacity="0.42" />
        <path d="M274 62 C 310 72, 324 96, 322 128" strokeOpacity="0.2" />
      </g>

      {/* Nodes */}
      <g>
        <circle cx="322" cy="128" r="15" fill="#111315" />
        <circle cx="322" cy="128" r="4.5" fill="#F1EFE9" />

        <circle cx="256" cy="316" r="12" fill="#B9A8D8" />
        <circle cx="256" cy="316" r="17" fill="none" stroke="#111315" strokeOpacity="0.2" />

        <circle cx="74" cy="294" r="10" fill="#F1EFE9" stroke="#111315" strokeWidth="1.5" />
        <circle cx="74" cy="294" r="3" fill="#111315" />

        <circle cx="36" cy="172" r="8" fill="#111315" />

        <circle cx="106" cy="50" r="12" fill="#F1EFE9" stroke="#111315" strokeWidth="1.4" />
        <circle cx="106" cy="50" r="3.6" fill="#111315" />

        <circle cx="274" cy="62" r="9" fill="none" stroke="#111315" strokeWidth="1.5" />
        <circle cx="274" cy="62" r="2.8" fill="#111315" />
      </g>

      <g
        fill="#111315"
        fillOpacity="0.58"
        fontFamily="'Geist Mono Variable', ui-monospace, monospace"
        fontSize="7.5"
        letterSpacing="1.4"
        textAnchor="middle"
        style={{ textTransform: "uppercase" }}
      >
        <text x="180" y="22">
          Context graph · R / 001
        </text>
        <text x="180" y="350">
          Structure · Context · Execution
        </text>
      </g>
    </svg>
  );
}

export function Closing() {
  return (
    <section id="closing" className="section section--sage closing" aria-labelledby="closing-title">
      <div className="container">
        <div className="meta-row">
          <span className="meta-row__left">
            <span className="meta-row__index">09</span>
            <span aria-hidden="true">/</span>
            <span>Begin</span>
          </span>
          <span>Referenzo · R / 001</span>
        </div>

        <div className="closing__grid">
          <div className="closing__copy">
            <h2 id="closing-title" className="closing__title" data-motion-lines>
              <span className="line-mask">
                <span className="line">Give your work</span>
              </span>
              <span className="line-mask">
                <span className="line">a place to</span>
              </span>
              <span className="line-mask">
                <span className="line">
                  <em>connect.</em>
                </span>
              </span>
            </h2>

            <p className="closing__lead" data-reveal="up">
              Referenzo brings structure, persistent context and AI connectivity into one
              environment — so your projects and your tools share the same understanding.
            </p>

            <div className="closing__actions" data-reveal="up">
              <Link to="/download" className="btn btn--ink">
                Get Referenzo
                <span className="btn__icon btn__icon--up">
                  <ArrowUpRight width={16} height={16} />
                </span>
              </Link>
              <Link to="/docs" className="btn btn--outline">
                Read the documentation
                <span className="btn__icon btn__icon--right">
                  <ArrowRight width={16} height={16} />
                </span>
              </Link>
            </div>

            <ul className="closing__note" data-reveal="fade">
              <li>
                <span className="status-dot status-dot--dark" aria-hidden="true" />
                Desktop application — in development
              </li>
              <li>Windows · macOS · Linux (planned)</li>
            </ul>
          </div>

          <div className="closing__visual" data-reveal="scale">
            <div className="closing__seal-wrap">
              <ConnectionSeal />
              <div className="closing__seal-core">
                <Wordmark markSize={50} showType={false} />
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
