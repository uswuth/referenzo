function ArchitectureDiagram() {
  return (
    <svg
      viewBox="0 0 600 262"
      className="use-case__svg"
      role="img"
      aria-label="Architecture graph: a gateway connected to an auth service and a billing API; the billing API reads and writes a data store and publishes events; a decision constrains the auth service."
    >
      <defs>
        <pattern id="ucDots" width="20" height="20" patternUnits="userSpaceOnUse">
          <circle cx="1.5" cy="1.5" r="1" fill="#F1EFE9" opacity="0.1" />
        </pattern>
      </defs>
      <rect width="600" height="262" fill="url(#ucDots)" />

      <g fill="none" strokeLinecap="round">
        <path
          d="M144 104 C 186 104, 196 60, 236 56"
          stroke="#F1EFE9"
          strokeOpacity="0.34"
          strokeWidth="1.3"
        />
        <path
          d="M144 128 C 186 128, 194 158, 236 158"
          stroke="#F1EFE9"
          strokeOpacity="0.34"
          strokeWidth="1.3"
        />
        <path
          d="M370 56 C 408 56, 404 100, 438 100"
          stroke="#F1EFE9"
          strokeOpacity="0.34"
          strokeWidth="1.3"
        />
        <path
          d="M370 156 C 410 156, 406 112, 438 108"
          stroke="#F1EFE9"
          strokeOpacity="0.34"
          strokeWidth="1.3"
        />
        <path
          d="M370 170 C 410 176, 404 190, 438 190"
          stroke="#F1EFE9"
          strokeOpacity="0.34"
          strokeWidth="1.3"
        />
        <path
          d="M174 214 C 228 214, 246 198, 303 182"
          stroke="#B9A8D8"
          strokeOpacity="0.85"
          strokeWidth="1.3"
          strokeDasharray="4 5"
        />
      </g>

      <g className="uc-edge-label">
        <text x="172" y="74">routes</text>
        <text x="386" y="76">publishes</text>
        <text x="392" y="204">stores</text>
        <text x="212" y="232" className="uc-edge-label--lilac">
          constrains
        </text>
      </g>

      {/* Gateway */}
      <g>
        <rect
          x="24"
          y="92"
          width="120"
          height="48"
          rx="10"
          fill="#171B1E"
          stroke="#F1EFE9"
          strokeOpacity="0.2"
        />
        <text x="38" y="110" className="uc-tag">
          EDGE
        </text>
        <text x="38" y="126" className="uc-title">
          API gateway
        </text>
      </g>

      {/* Auth service */}
      <g>
        <rect x="236" y="32" width="134" height="48" rx="10" fill="#B6C5A5" />
        <text x="250" y="50" className="uc-tag uc-tag--ink">
          SERVICE
        </text>
        <text x="250" y="66" className="uc-title uc-title--ink">
          Auth service
        </text>
      </g>

      {/* Billing API */}
      <g>
        <rect x="236" y="134" width="134" height="48" rx="10" fill="#B9A8D8" />
        <text x="250" y="152" className="uc-tag uc-tag--ink">
          SERVICE
        </text>
        <text x="250" y="168" className="uc-title uc-title--ink">
          Billing API
        </text>
      </g>

      {/* Event bus */}
      <g>
        <rect
          x="438"
          y="76"
          width="138"
          height="48"
          rx="10"
          fill="#171B1E"
          stroke="#F1EFE9"
          strokeOpacity="0.2"
        />
        <text x="452" y="94" className="uc-tag">
          EVENT
        </text>
        <text x="452" y="110" className="uc-title">
          Order events
        </text>
      </g>

      {/* Data store */}
      <g>
        <rect
          x="438"
          y="166"
          width="138"
          height="48"
          rx="10"
          fill="#171B1E"
          stroke="#F1EFE9"
          strokeOpacity="0.2"
        />
        <text x="452" y="184" className="uc-tag">
          DATA
        </text>
        <text x="452" y="200" className="uc-title">
          Orders store
        </text>
      </g>

      {/* Decision */}
      <g>
        <rect
          x="24"
          y="190"
          width="150"
          height="48"
          rx="10"
          fill="#B9A8D8"
          fillOpacity="0.07"
          stroke="#B9A8D8"
          strokeOpacity="0.6"
          strokeDasharray="4 4"
        />
        <text x="38" y="208" className="uc-tag uc-tag--lilac">
          DECISION
        </text>
        <text x="38" y="224" className="uc-title uc-title--lilac">
          Stateless sessions
        </text>
      </g>
    </svg>
  );
}

function DesignDiagram() {
  return (
    <svg
      viewBox="0 0 420 280"
      className="use-case__svg"
      role="img"
      aria-label="Product design artifacts connected together: a brief, a checkout flow with review, pay and confirm steps, and an interface decision."
    >
      {/* Brief card */}
      <g>
        <rect
          x="20"
          y="24"
          width="196"
          height="142"
          rx="16"
          fill="#F7F5F0"
          stroke="#111315"
          strokeOpacity="0.22"
        />
        <circle cx="36" cy="43" r="2.2" fill="#111315" opacity="0.4" />
        <circle cx="44" cy="43" r="2.2" fill="#111315" opacity="0.25" />
        <circle cx="52" cy="43" r="2.2" fill="#111315" opacity="0.25" />
        <text x="64" y="46.5" className="uc-ink-caption">
          Brief
        </text>
        <rect x="36" y="62" width="124" height="7" rx="3.5" fill="#111315" opacity="0.82" />
        <rect x="36" y="78" width="92" height="6" rx="3" fill="#111315" opacity="0.16" />
        <rect x="36" y="92" width="112" height="6" rx="3" fill="#111315" opacity="0.16" />
        <rect x="36" y="106" width="70" height="6" rx="3" fill="#111315" opacity="0.16" />
        <rect x="36" y="128" width="94" height="22" rx="11" fill="#B6C5A5" />
        <text x="83" y="142.5" textAnchor="middle" className="uc-pill-text">
          User flow
        </text>
      </g>

      {/* Connector */}
      <path
        d="M216 120 C 232 120, 232 142, 248 148"
        fill="none"
        stroke="#111315"
        strokeOpacity="0.4"
        strokeWidth="1.3"
        strokeDasharray="3 5"
      />

      {/* Decision badge */}
      <g>
        <rect x="288" y="26" width="108" height="38" rx="19" fill="#111315" />
        <circle cx="306" cy="45" r="3.5" fill="#B9A8D8" />
        <text x="317" y="49" className="uc-badge-text">
          Decision
        </text>
      </g>
      <path
        d="M328 64 C 326 88, 300 106, 286 124"
        fill="none"
        stroke="#111315"
        strokeOpacity="0.28"
        strokeWidth="1.2"
        strokeDasharray="3 5"
      />

      {/* Flow card (ink) */}
      <g>
        <rect x="150" y="104" width="236" height="158" rx="18" fill="#111315" opacity="0.14" />
        <rect x="142" y="94" width="236" height="158" rx="18" fill="#111315" />
        <text x="160" y="118" className="uc-dark-caption">
          Flow · Checkout
        </text>
        <circle cx="352" cy="114" r="2" fill="#F1EFE9" opacity="0.4" />
        <circle cx="359" cy="114" r="2" fill="#F1EFE9" opacity="0.25" />
        <circle cx="366" cy="114" r="2" fill="#F1EFE9" opacity="0.25" />

        <path
          d="M190 158 H 244 M 280 158 H 327"
          stroke="#F1EFE9"
          strokeOpacity="0.32"
          strokeWidth="1.3"
          fill="none"
        />
        <circle cx="180" cy="158" r="9" fill="#B9A8D8" />
        <circle cx="262" cy="158" r="9" fill="#F1EFE9" />
        <circle cx="344" cy="158" r="9" fill="#B6C5A5" />
        <text x="180" y="186" textAnchor="middle" className="uc-dark-label">
          Review
        </text>
        <text x="262" y="186" textAnchor="middle" className="uc-dark-label">
          Pay
        </text>
        <text x="344" y="186" textAnchor="middle" className="uc-dark-label">
          Confirm
        </text>

        <rect x="160" y="210" width="118" height="26" rx="13" fill="#F1EFE9" />
        <text x="219" y="226.5" textAnchor="middle" className="uc-pill-text">
          Payment sheet
        </text>
        <path
          d="M290 223 H 346 M 340 217 L 346 223 L 340 229"
          stroke="#F1EFE9"
          strokeOpacity="0.5"
          strokeWidth="1.3"
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
      </g>

      {/* Attached chips */}
      <g>
        <rect
          x="20"
          y="196"
          width="100"
          height="28"
          rx="14"
          fill="#F7F5F0"
          stroke="#111315"
          strokeOpacity="0.24"
        />
        <circle cx="36" cy="210" r="3" fill="#111315" />
        <text x="45" y="213.5" className="uc-chip-text">
          Requirement
        </text>
        <rect
          x="20"
          y="232"
          width="104"
          height="28"
          rx="14"
          fill="#B9A8D8"
          fillOpacity="0.55"
          stroke="#111315"
          strokeOpacity="0.16"
        />
        <circle cx="36" cy="246" r="3" fill="#111315" />
        <text x="45" y="249.5" className="uc-chip-text">
          Interface rule
        </text>
      </g>
    </svg>
  );
}

export function UseCases() {
  return (
    <section
      id="use-cases"
      className="section section--paper use-cases"
      aria-labelledby="use-cases-title"
    >
      <div className="container">
        <div className="meta-row">
          <span className="meta-row__left">
            <span className="meta-row__index">07</span>
            <span aria-hidden="true">/</span>
            <span>In practice</span>
          </span>
          <span>Designed around real work</span>
        </div>

        <div className="use-cases__head">
          <h2
            id="use-cases-title"
            className="display-lg use-cases__title"
            data-reveal="up"
          >
            One structure. <em>Many kinds of work.</em>
          </h2>
          <p className="lead use-cases__intro" data-reveal="up">
            Wherever a project has moving parts, decisions and context,
            Referenzo keeps them connected — so the work stays understandable
            to people and tools alike.
          </p>
        </div>

        <div className="use-cases__grid" data-reveal-group>
          {/* 01 — Software architecture */}
          <article
            className="use-case use-case--architecture"
            data-reveal="up"
          >
            <div className="use-case__top">
              <span className="use-case__num">
                01 <span aria-hidden="true">/</span> Software architecture
              </span>
              <span className="mono-label use-case__code">Graph</span>
            </div>

            <h3 className="use-case__title">
              Architecture that stays <em>legible.</em>
            </h3>
            <p className="use-case__text">
              Map services, decisions and constraints in one graph. Give your
              tools the architecture — not a summary of it.
            </p>

            <div className="use-case__visual">
              <div className="use-case__frame">
                <ArchitectureDiagram />
              </div>
              <ul className="use-case__tags" aria-label="What is connected">
                <li>Services</li>
                <li>Relationships</li>
                <li>Decisions</li>
                <li>Constraints</li>
              </ul>
            </div>
          </article>

          {/* 02 — Product design */}
          <article className="use-case use-case--design" data-reveal="up">
            <div className="use-case__top">
              <span className="use-case__num">
                02 <span aria-hidden="true">/</span> Product design
              </span>
              <span className="mono-label use-case__code">Flow</span>
            </div>

            <h3 className="use-case__title">
              Design decisions, tied to the <em>brief.</em>
            </h3>
            <p className="use-case__text">
              Keep flows, requirements and interface rules together from first
              sketch to shipped screen.
            </p>

            <div className="use-case__visual">
              <div className="use-case__frame use-case__frame--light">
                <DesignDiagram />
              </div>
              <ul className="use-case__tags" aria-label="What is connected">
                <li>Briefs</li>
                <li>Flows</li>
                <li>Interface rules</li>
              </ul>
            </div>
          </article>

          {/* 03 — AI workflows */}
          <article className="use-case use-case--ai" data-reveal="up">
            <div className="use-case__ai-copy">
              <div className="use-case__top">
                <span className="use-case__num">
                  03 <span aria-hidden="true">/</span> AI workflows
                </span>
                <span className="mono-label use-case__code">MCP</span>
              </div>

              <h3 className="use-case__title">
                AI that works from your project, not from <em>scratch.</em>
              </h3>
              <p className="use-case__text">
                External AI clients read structured context through MCP.
                Proposed changes come back to you as proposals — reviewed
                before anything is applied.
              </p>
              <ul className="use-case__tags" aria-label="What is connected">
                <li>External clients</li>
                <li>Structured context</li>
                <li>Human approval</li>
              </ul>
            </div>

            <div className="ai-pipeline" role="img" aria-label="Workflow: an external AI client reads structured project context through MCP; proposed writes pass through your review, where you approve or decline them.">
              <div className="ai-step ai-step--paper">
                <span className="ai-step__glyph mcp-glyph mcp-glyph--sage">
                  CD
                </span>
                <span className="ai-step__body">
                  <span className="ai-step__name">External AI client</span>
                  <span className="ai-step__meta">Reads · proposes</span>
                </span>
              </div>

              <div className="ai-link" aria-hidden="true">
                <span className="ai-link__label">MCP</span>
              </div>

              <div className="ai-step ai-step--ink">
                <span className="ai-step__glyph ai-step__glyph--dark">
                  R
                </span>
                <span className="ai-step__body">
                  <span className="ai-step__name">Project context</span>
                  <span className="ai-step__meta">Requirements · Rules</span>
                </span>
              </div>

              <div className="ai-link ai-link--dashed" aria-hidden="true">
                <span className="ai-link__label">Proposal</span>
              </div>

              <div className="ai-step ai-step--dashed">
                <span className="ai-step__glyph ai-step__glyph--paper">
                  ✓
                </span>
                <span className="ai-step__body">
                  <span className="ai-step__name">Your review</span>
                  <span className="ai-step__meta">Approve or decline</span>
                </span>
              </div>
            </div>

            <p className="ai-pipeline__note mono-label">
              <span className="ai-pipeline__legend ai-pipeline__legend--solid" />
              Reads flow directly
              <span className="ai-pipeline__legend ai-pipeline__legend--dashed" />
              Writes wait for approval
            </p>
          </article>
        </div>
      </div>
    </section>
  );
}
