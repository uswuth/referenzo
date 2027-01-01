/* ==========================================================================
   Dashboard prototype — Variant 3: "Ledger"
   Axis: operator calm. A dense, data-first console: tabular numerals, quiet
   tonal surfaces, hairline structure, restrained effects-ease motion only.
   Filter chips narrow the ledger; rows expand inline; a system health rail
   refreshes latency telemetry.
   ========================================================================== */

import { ChevronDown, Database, RefreshCw, Server } from "lucide-react";
import { useRef, useState } from "react";
import {
  ExpressiveBadge,
  ExpressiveButton,
  ExpressiveCard,
  ExpressiveIconButton,
  ExpressiveJumpLink,
} from "@/components/expressive";
import {
  animateEntranceStagger,
  gsap,
  M3_DURATION,
  M3_EASE,
  shouldReduceMotion,
  useGSAP,
} from "@/lib/motion";
import { cn } from "@/lib/utils";
import type { MockSpace, PrototypeVariantProps } from "./mockData";

type LedgerFilter = "all" | "today" | "week";

const FILTERS: { id: LedgerFilter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "today", label: "Active today" },
  { id: "week", label: "This week" },
];

const SPARK_HEIGHTS = [34, 52, 41, 68, 47, 83, 59, 44, 76, 62, 38, 71];

function matchesFilter(space: MockSpace, filter: LedgerFilter): boolean {
  if (filter === "all") return true;
  if (filter === "today") return space.activeWindow === "today";
  return space.activeWindow === "today" || space.activeWindow === "week";
}

export function VariantLedger({ workspace, spaces, metrics }: PrototypeVariantProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const latencyRef = useRef<HTMLDivElement>(null);
  const [filter, setFilter] = useState<LedgerFilter>("all");
  const [openId, setOpenId] = useState<string | null>(null);
  const [latency, setLatency] = useState({ p50: metrics.latencyP50, p95: metrics.latencyP95 });

  const visibleSpaces = spaces.filter((space) => matchesFilter(space, filter));

  useGSAP(
    () => {
      const root = rootRef.current;
      if (!root) return;
      const rows = root.querySelectorAll("[data-ledger-row]");
      if (rows.length > 0) {
        // Restrained: no overshoot, short distance, quick settle.
        animateEntranceStagger(rows, {
          y: 12,
          stagger: 0.03,
          duration: M3_DURATION.short + 0.08,
          ease: M3_EASE.effects,
        });
      }
    },
    { scope: rootRef, dependencies: [filter] },
  );

  const refreshLatency = () => {
    const next = {
      p50: 60 + Math.round(Math.random() * 60),
      p95: 150 + Math.round(Math.random() * 140),
    };
    setLatency(next);
    if (!shouldReduceMotion() && latencyRef.current) {
      gsap.fromTo(
        latencyRef.current,
        { opacity: 0.25 },
        { opacity: 1, duration: 0.24, ease: M3_EASE.effects },
      );
    }
  };

  return (
    <div ref={rootRef} className="mx-auto max-w-6xl space-y-5">
      {/* Compact operations header */}
      <div data-ledger-row className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-0.5">
          <h1 className="m3-type-title-large font-bold text-[var(--md-sys-color-on-surface)]">
            Operations ledger
          </h1>
          <p className="m3-type-body-small text-[var(--md-sys-color-on-surface-variant)]">
            {workspace ? workspace.name : "No workspace"} · scoped view
          </p>
        </div>
        <p className="m3-type-label-medium m3-type-numeric text-[var(--md-sys-color-on-surface-variant)]">
          {metrics.spaces} spaces · {metrics.directives} directives · {metrics.uptime} uptime
        </p>
      </div>

      {/* Filter toolbar — connected M3 button group (neighbor push) */}
      <div data-ledger-row className="flex flex-wrap items-center justify-between gap-3">
        <div className="m3-btn-group" role="group" aria-label="Filter spaces">
          {FILTERS.map((option) => (
            <button
              key={option.id}
              type="button"
              className="m3-btn-group__item"
              data-active={filter === option.id ? "true" : undefined}
              aria-pressed={filter === option.id}
              onClick={() => {
                setFilter(option.id);
                setOpenId(null);
              }}
            >
              {option.label}
            </button>
          ))}
        </div>
        <ExpressiveButton size="sm" variant="text" trailingIcon={<ChevronDown className="h-3.5 w-3.5" />}>
          Export CSV
        </ExpressiveButton>
      </div>

      {/* Ledger + health rail */}
      <div className="m3-comp-split items-start">
        <ExpressiveCard surface="low" radius="default" className="space-y-1 p-3 sm:p-4">
          <div className="pd-ledger-head m3-type-label-small uppercase tracking-wider">
            <span>Space</span>
            <span>Agents</span>
            <span className="text-right">Directives</span>
            <span>Workspace</span>
            <span>Updated</span>
            <span>Status</span>
          </div>

          {visibleSpaces.length === 0 ? (
            <p className="px-5 py-10 text-center m3-type-body-small text-[var(--md-sys-color-on-surface-variant)]">
              No spaces match this filter.
            </p>
          ) : null}

          {visibleSpaces.map((space) => {
            const open = openId === space.id;
            return (
              <div key={space.id} data-ledger-row>
                <button
                  type="button"
                  className="pd-ledger-row m3-focus-ring cursor-pointer text-[var(--md-sys-color-on-surface)]"
                  data-open={open ? "true" : undefined}
                  aria-expanded={open}
                  onClick={() => setOpenId(open ? null : space.id)}
                >
                  <span className="m3-type-label-large flex min-w-0 items-center gap-2 font-semibold">
                    <ChevronDown
                      className={cn(
                        "h-3.5 w-3.5 shrink-0 text-[var(--md-sys-color-on-surface-variant)] transition-transform duration-[var(--md-sys-motion-duration-short)] ease-[var(--md-sys-ease-shape)]",
                        open && "rotate-180",
                      )}
                      aria-hidden="true"
                    />
                    <span className="truncate">{space.name}</span>
                  </span>
                  <span className="flex min-w-0 flex-wrap items-center gap-1">
                    {space.agents.length > 0 ? (
                      space.agents.map((agent) => (
                        <ExpressiveBadge key={agent} tone="secondary">
                          {agent}
                        </ExpressiveBadge>
                      ))
                    ) : (
                      <ExpressiveBadge tone="neutral">No agents</ExpressiveBadge>
                    )}
                  </span>
                  <span className="m3-type-label-large m3-type-numeric text-right font-semibold">
                    {String(space.directives).padStart(2, "0")}
                  </span>
                  <span className="m3-type-label-medium truncate text-[var(--md-sys-color-on-surface-variant)] max-lg:hidden">
                    {workspace?.name ?? "—"}
                  </span>
                  <span className="m3-type-label-medium text-[var(--md-sys-color-on-surface-variant)]">
                    {space.updatedLabel}
                  </span>
                  <ExpressiveBadge tone={space.activeWindow === "today" ? "success" : "neutral"}>
                    {space.activeWindow === "today" ? "Active" : "Idle"}
                  </ExpressiveBadge>
                </button>

                {open ? (
                  <div className="pd-fade-in mx-2 mb-2 space-y-3 rounded-[var(--md-sys-shape-role-field)] bg-[var(--md-sys-color-surface-container)] px-4 py-3 lg:mx-5">
                    <p className="m3-type-body-small text-[var(--md-sys-color-on-surface-variant)]">
                      {space.description}
                    </p>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="m3-type-label-medium m3-type-numeric text-[var(--md-sys-color-on-surface-variant)]">
                        {space.directives} directives · {space.agents.length} connected agents
                      </span>
                      <ExpressiveJumpLink affordance="pill" tone="primary" underline={false}>
                        Inspect in Canvas
                      </ExpressiveJumpLink>
                    </div>
                  </div>
                ) : null}
              </div>
            );
          })}
        </ExpressiveCard>

        {/* System health rail */}
        <ExpressiveCard surface="container" radius="default" className="space-y-4 p-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="m3-type-title-small font-bold text-[var(--md-sys-color-on-surface)]">
              System health
            </h2>
            <ExpressiveIconButton
              size="sm"
              variant="tonal"
              label="Refresh telemetry"
              onClick={refreshLatency}
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            </ExpressiveIconButton>
          </div>

          <ul className="space-y-2">
            <li className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 m3-type-label-medium text-[var(--md-sys-color-on-surface-variant)]">
                <Server className="h-3.5 w-3.5" aria-hidden="true" />
                Backend
              </span>
              <ExpressiveBadge tone="success">OK</ExpressiveBadge>
            </li>
            <li className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 m3-type-label-medium text-[var(--md-sys-color-on-surface-variant)]">
                <Database className="h-3.5 w-3.5" aria-hidden="true" />
                Database
              </span>
              <ExpressiveBadge tone="success">Connected</ExpressiveBadge>
            </li>
          </ul>

          <div ref={latencyRef} className="space-y-2 rounded-[var(--md-sys-shape-role-field)] bg-[var(--md-sys-color-surface-container-low)] p-3">
            <div className="flex items-center justify-between gap-2">
              <span className="m3-type-label-medium text-[var(--md-sys-color-on-surface-variant)]">
                MCP latency (p50)
              </span>
              <span className="m3-type-label-large m3-type-numeric font-semibold text-[var(--md-sys-color-on-surface)]">
                {latency.p50}ms
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="m3-type-label-medium text-[var(--md-sys-color-on-surface-variant)]">
                MCP latency (p95)
              </span>
              <span className="m3-type-label-large m3-type-numeric font-semibold text-[var(--md-sys-color-on-surface)]">
                {latency.p95}ms
              </span>
            </div>
            <div className="pd-spark pt-1" aria-hidden="true">
              {SPARK_HEIGHTS.map((height, idx) => (
                <span
                  key={idx}
                  className="pd-spark__bar"
                  data-peak={height >= 80 ? "true" : undefined}
                  style={{ height: `${height}%` }}
                />
              ))}
            </div>
            <p className="m3-type-label-small text-[var(--md-sys-color-on-surface-variant)]">
              Requests per hour · last 12h · uptime {metrics.uptime}
            </p>
          </div>
        </ExpressiveCard>

      </div>
    </div>
  );
}
