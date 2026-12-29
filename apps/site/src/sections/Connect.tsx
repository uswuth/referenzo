import { useState } from "react";
import { LockIcon } from "@/components/Icons";
import { Wordmark } from "@/components/Wordmark";

type Client = {
  id: string;
  side: "left" | "right";
  name: string;
  meta: string;
  glyph: string;
  tone: "sage" | "lilac" | "stone";
  mode: "read" | "write";
};

const CLIENTS: Client[] = [
  {
    id: "claude",
    side: "left",
    name: "Claude Desktop",
    meta: "Connected via MCP",
    glyph: "CD",
    tone: "sage",
    mode: "read",
  },
  {
    id: "cursor",
    side: "left",
    name: "Cursor",
    meta: "Connected via MCP",
    glyph: "CU",
    tone: "lilac",
    mode: "read",
  },
  {
    id: "vscode",
    side: "right",
    name: "VS Code",
    meta: "Connected via MCP",
    glyph: "VS",
    tone: "stone",
    mode: "read",
  },
  {
    id: "custom",
    side: "right",
    name: "Custom MCP client",
    meta: "Proposes changes",
    glyph: "MC",
    tone: "sage",
    mode: "write",
  },
];

const POINTS = [
  {
    index: "01",
    title: "Own your structure",
    text: "Your project maintains its own graph — independent of any AI provider.",
  },
  {
    index: "02",
    title: "Connect through MCP",
    text: "External AI clients attach to the project through the Model Context Protocol.",
  },
  {
    index: "03",
    title: "Share structured context",
    text: "Project knowledge is exposed as structured context, not a flat prompt.",
  },
  {
    index: "04",
    title: "Approve changes",
    text: "Write requests can be routed through proposals for human review.",
  },
];

const WIRE_PATH = {
  "left-top": "M0 38 C 56 38, 62 100, 112 108 S 148 110, 170 110",
  "left-bottom": "M0 262 C 56 262, 62 198, 112 192 S 148 190, 170 190",
  "right-top": "M170 38 C 114 38, 108 100, 58 108 S 22 110, 0 110",
  "right-bottom": "M170 262 C 120 262, 118 214, 85 214 S 34 196, 0 196",
} as const;

function ClientChip({
  client,
  active,
  pinned,
  onEnter,
  onLeave,
  onToggle,
}: {
  client: Client;
  active: boolean;
  pinned: boolean;
  onEnter: () => void;
  onLeave: () => void;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      className={`client-chip client-chip--${client.side}${active ? " is-active" : ""}${
        client.mode === "write" ? " client-chip--write" : ""
      }`}
      aria-pressed={pinned}
      onMouseEnter={onEnter}
      onMouseLeave={onLeave}
      onFocus={onEnter}
      onBlur={onLeave}
      onClick={onToggle}
    >
      <span className={`mcp-glyph mcp-glyph--${client.tone}`}>{client.glyph}</span>
      <span className="client-chip__info">
        <span className="client-chip__name">{client.name}</span>
        <span className="client-chip__meta">{client.meta}</span>
      </span>
      <span className="client-chip__dot" aria-hidden="true" />
    </button>
  );
}

export function Connect() {
  const [hovered, setHovered] = useState<string | null>(null);
  const [pinned, setPinned] = useState<string | null>(null);
  const activeId = hovered ?? pinned;
  const activeClient = CLIENTS.find((client) => client.id === activeId) ?? null;

  const wireClass = (id: string) =>
    `connect__wire${activeId ? (activeId === id ? " is-active" : " is-dim") : ""}${
      id === "custom" ? " connect__wire--write" : ""
    }`;

  const renderChip = (client: Client) => (
    <ClientChip
      key={client.id}
      client={client}
      active={activeId === client.id}
      pinned={pinned === client.id}
      onEnter={() => setHovered(client.id)}
      onLeave={() => setHovered(null)}
      onToggle={() => setPinned((current) => (current === client.id ? null : client.id))}
    />
  );

  return (
    <section
      id="connect"
      className="section section--paper connect"
      aria-labelledby="connect-title"
    >
      <div className="container">
        <div className="meta-row">
          <span className="meta-row__left">
            <span className="meta-row__index">06</span>
            <span aria-hidden="true">/</span>
            <span>Differentiation</span>
          </span>
          <span>One project · Multiple tools · Shared context</span>
        </div>

        <div className="connect__head">
          <h2
            id="connect-title"
            className="display-lg connect__title"
            data-reveal="up"
          >
            Your AI tools shouldn&rsquo;t have to{" "}
            <em>start from zero.</em>
          </h2>
          <div className="connect__head-right" data-reveal="up">
            <p className="lead">
              Referenzo keeps the project&rsquo;s own structure. External AI
              clients connect through MCP to receive structured context — and
              write operations can be subject to approval.
            </p>
            <p className="mono-label connect__tagline">
              One project. Multiple tools. Shared context.
            </p>
          </div>
        </div>

        <div
          className="connect__diagram"
          data-reveal="fade"
          data-draw-scope
        >
          <div className="connect__diagram-grid">
            <div className="connect__clients connect__clients--left">
              {CLIENTS.filter((client) => client.side === "left").map(renderChip)}
            </div>

            <div className="connect__wire-wrap connect__wire-wrap--left" aria-hidden="true">
              <svg viewBox="0 0 170 300" preserveAspectRatio="none">
                <path
                  d={WIRE_PATH["left-top"]}
                  className={wireClass("claude")}
                  data-wire="claude"
                  data-draw
                />
                <path
                  d={WIRE_PATH["left-bottom"]}
                  className={wireClass("cursor")}
                  data-wire="cursor"
                  data-draw
                />
              </svg>
            </div>

            <div className="connect__core">
              <div className="connect__core-top">
                <Wordmark markSize={20} />
                <span className="mono-label connect__core-tag">Project context</span>
              </div>
              <div className="connect__core-body">
                <p className="mono-label connect__core-kicker">
                  Atlas Platform / Graph
                </p>
                <h3 className="connect__core-title">
                  Structured
                  <br />
                  <em>project context</em>
                </h3>
                <ul className="connect__core-list">
                  <li>
                    <span className="mk-dot mk-dot--sage" />
                    Requirements
                  </li>
                  <li>
                    <span className="mk-dot mk-dot--lilac" />
                    Architecture
                  </li>
                  <li>
                    <span className="mk-dot" />
                    Decisions
                  </li>
                  <li>
                    <span className="mk-dot mk-dot--sage" />
                    Rules
                  </li>
                </ul>
              </div>
              <div className="connect__core-foot" aria-live="polite">
                <span className="status-dot" aria-hidden="true" />
                <span>
                  {activeClient
                    ? activeClient.mode === "write"
                      ? `${activeClient.name} · proposes changes through approval`
                      : `${activeClient.name} · reads structured context`
                    : "One source of truth · Multiple tools"}
                </span>
              </div>
            </div>

            <div className="connect__wire-wrap connect__wire-wrap--right" aria-hidden="true">
              <svg viewBox="0 0 170 300" preserveAspectRatio="none">
                <path
                  d={WIRE_PATH["right-top"]}
                  className={wireClass("vscode")}
                  data-wire="vscode"
                  data-draw
                />
                <path
                  d={WIRE_PATH["right-bottom"]}
                  className={wireClass("custom")}
                  data-wire="custom"
                  data-draw
                />
              </svg>
              <span className="connect__gate">
                <LockIcon width={12} height={12} />
                Approval
              </span>
            </div>

            <div className="connect__clients connect__clients--right">
              {CLIENTS.filter((client) => client.side === "right").map(renderChip)}
            </div>

            <div className="connect__mobile-link" aria-hidden="true">
              <span className="mono-label">MCP · Structured context</span>
            </div>
          </div>

          <div className="connect__legend">
            <span className="connect__legend-item">
              <span className="legend-line" aria-hidden="true" />
              Reads context via MCP
            </span>
            <span className="connect__legend-item">
              <span className="legend-line legend-line--dashed" aria-hidden="true" />
              Proposes changes · requires approval
            </span>
            <span className="mono-label connect__legend-hint">
              Hover or tap a client to trace its connection
            </span>
          </div>
        </div>

        <div className="connect__points" data-reveal-group>
          {POINTS.map((point) => (
            <article key={point.index} className="connect-point" data-reveal="up">
              <span className="mono-label connect-point__index">{point.index}</span>
              <h3 className="connect-point__title">{point.title}</h3>
              <p className="connect-point__text">{point.text}</p>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
