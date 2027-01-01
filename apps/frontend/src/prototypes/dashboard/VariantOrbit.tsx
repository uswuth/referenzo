/* ==========================================================================
   Dashboard prototype — Variant 2: "Orbit"
   Axis: spatial energy. The workspace is a gravitational core and Context
   Spaces orbit it as springy nodes. Selecting a node re-targets the glass
   detail panel; a live trace feed keeps the surface feeling awake.
   ========================================================================== */

import {
  Activity,
  Braces,
  FolderKanban,
  Palette,
  Rocket,
  ShieldCheck,
  Users,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import {
  ExpressiveBadge,
  ExpressiveButton,
  ExpressiveCard,
  ExpressiveJumpLink,
} from "@/components/expressive";
import { animateEntranceStagger, gsap, M3_EASE, shouldReduceMotion, useGSAP } from "@/lib/motion";
import { cn } from "@/lib/utils";
import type { MockSpace, PrototypeVariantProps } from "./mockData";

const ORBIT_ICONS = [FolderKanban, Palette, ShieldCheck, Braces, Rocket, Users];

function nodePosition(index: number, total: number): { left: string; top: string } {
  const angle = -Math.PI / 2 + (index * 2 * Math.PI) / total;
  const left = 50 + 40 * Math.cos(angle);
  const top = 50 + 38 * Math.sin(angle);
  return { left: `${left}%`, top: `${top}%` };
}

export function VariantOrbit({ workspace, spaces, traces, metrics }: PrototypeVariantProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const detailRef = useRef<HTMLDivElement>(null);
  const [selectedId, setSelectedId] = useState(spaces[0]?.id ?? null);
  const [notice, setNotice] = useState<string | null>(null);

  const selected: MockSpace | null = spaces.find((s) => s.id === selectedId) ?? null;

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), 2800);
    return () => window.clearTimeout(timer);
  }, [notice]);

  useGSAP(
    () => {
      const root = rootRef.current;
      if (!root) return;
      const reveals = root.querySelectorAll("[data-reveal]");
      if (reveals.length > 0) animateEntranceStagger(reveals, { y: 16, stagger: 0.05 });

      const nodes = root.querySelectorAll("[data-orbit-node]");
      if (nodes.length > 0 && !shouldReduceMotion()) {
        gsap.fromTo(
          nodes,
          { scale: 0, opacity: 0 },
          {
            scale: 1,
            opacity: 1,
            duration: 0.55,
            delay: 0.15,
            stagger: 0.07,
            ease: "back.out(2.4)",
            clearProps: "transform",
          },
        );
      }
    },
    { scope: rootRef },
  );

  // Detail panel re-targets when the selection changes.
  useGSAP(
    () => {
      const panel = detailRef.current;
      if (!panel || !selectedId) return;
      if (shouldReduceMotion()) return;
      gsap.fromTo(
        panel,
        { opacity: 0, y: 10 },
        { opacity: 1, y: 0, duration: 0.3, ease: M3_EASE.effects, clearProps: "transform" },
      );
    },
    { scope: rootRef, dependencies: [selectedId] },
  );

  const handleSelectNode = (event: React.MouseEvent<HTMLButtonElement>, id: string) => {
    setSelectedId(id);
    if (!shouldReduceMotion()) {
      gsap.fromTo(
        event.currentTarget,
        { scale: 0.82 },
        { scale: 1, duration: 0.45, ease: "back.out(3)", clearProps: "transform" },
      );
    }
  };

  return (
    <div ref={rootRef} className="mx-auto max-w-6xl space-y-6">
      {/* Header */}
      <div data-reveal className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <h1 className="m3-type-headline-medium font-bold text-[var(--md-sys-color-on-surface)]">
            Your workspace in orbit
          </h1>
          <p className="m3-type-body-small text-[var(--md-sys-color-on-surface-variant)]">
            {workspace ? workspace.name : "No workspace"} · {metrics.activeAgents} agents connected
            · {metrics.tracesToday} traces today
          </p>
        </div>
        <ExpressiveBadge tone="success">
          <span
            className="pd-dot-pulse inline-block h-1.5 w-1.5 rounded-full bg-[var(--md-sys-color-success)]"
            aria-hidden="true"
          />
          Live
        </ExpressiveBadge>
      </div>

      {/* Split: orbital stage + glass detail column */}
      <div data-reveal className="m3-comp-split items-stretch">
        {/* Orbital stage */}
        <ExpressiveCard
          surface="low"
          radius="expressive"
          className="relative min-h-105 overflow-hidden p-0 sm:min-h-110"
        >
          <div className="pd-orbit-ring" />
          <div className="pd-orbit-ring pd-orbit-ring--inner" />
          <div className="pd-orbit-pulse" aria-hidden="true" />

          {/* Workspace core */}
          <div className="absolute left-1/2 top-1/2 z-10" style={{ translate: "-50% -50%" }}>
            <div
              data-orbit-node
              className="m3-shape-card-expressive bg-[var(--md-sys-color-primary-container)] px-5 py-4 text-center text-[var(--md-sys-color-on-primary-container)] shadow-[var(--md-sys-elevation-level-2)]"
            >
              <span className="m3-type-label-small uppercase tracking-wider opacity-80">
                Workspace
              </span>
              <div className="m3-type-headline-small font-bold">
                {workspace?.name ?? "—"}
              </div>
            </div>
          </div>

          {/* Orbiting space nodes */}
          {spaces.map((space, idx) => {
            const Icon = ORBIT_ICONS[idx % ORBIT_ICONS.length];
            const pos = nodePosition(idx, spaces.length);
            const active = space.id === selectedId;
            return (
              <button
                key={space.id}
                type="button"
                data-orbit-node
                aria-pressed={active}
                aria-label={`Focus ${space.name}`}
                onClick={(event) => handleSelectNode(event, space.id)}
                className={cn(
                  "m3-interactive m3-shape-nav-item absolute z-10 inline-flex h-10 cursor-pointer items-center gap-2 px-3.5 text-xs font-semibold",
                  active
                    ? "bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)]"
                    : "bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface)]",
                )}
                style={{ left: pos.left, top: pos.top, translate: "-50% -50%" }}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="whitespace-nowrap">{space.short}</span>
              </button>
            );
          })}
        </ExpressiveCard>

        {/* Glass detail column */}
        <div className="flex flex-col gap-4">
          <ExpressiveCard
            surface="high"
            radius="panel"
            className="m3-surface-glass m3-surface-glass--high flex flex-1 flex-col justify-between gap-5 border p-6"
          >
            <div ref={detailRef} className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="m3-type-label-small uppercase tracking-wider text-[var(--md-sys-color-on-surface-variant)]">
                  Selected orbit
                </span>
                <ExpressiveBadge tone="primary">{selected?.updatedLabel ?? "—"}</ExpressiveBadge>
              </div>
              <h2 className="m3-type-title-large font-bold text-[var(--md-sys-color-on-surface)]">
                {selected?.name ?? "Select a space"}
              </h2>
              <p className="m3-type-body-small text-[var(--md-sys-color-on-surface-variant)]">
                {selected?.description ?? "Tap any node orbiting the workspace core."}
              </p>
              <div className="flex flex-wrap gap-1.5 pt-1">
                <ExpressiveBadge tone="neutral" className="m3-type-numeric">
                  {selected?.directives ?? 0} directives
                </ExpressiveBadge>
                {(selected?.agents ?? []).map((agent) => (
                  <ExpressiveBadge key={agent} tone="secondary">
                    {agent}
                  </ExpressiveBadge>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <ExpressiveButton
                size="sm"
                leadingIcon={<FolderKanban className="h-3.5 w-3.5" />}
                onClick={() => setNotice("Graph Canvas opens in the full app — this is a design prototype.")}
              >
                Open in Canvas
              </ExpressiveButton>
              <ExpressiveJumpLink affordance="sunburst" tone="primary">
                All spaces
              </ExpressiveJumpLink>
            </div>
          </ExpressiveCard>

          {/* Live traces feed */}
          <ExpressiveCard surface="container" radius="panel" className="space-y-2 p-5">
            <div className="flex items-center justify-between gap-2">
              <span className="m3-type-title-small flex items-center gap-2 font-semibold text-[var(--md-sys-color-on-surface)]">
                <Activity className="h-3.5 w-3.5 text-[var(--md-sys-color-primary)]" aria-hidden="true" />
                Latest traces
              </span>
              <span className="pd-dot-pulse m3-type-label-small inline-block h-1.5 w-1.5 rounded-full bg-[var(--md-sys-color-primary)]" aria-hidden="true" />
            </div>
            <ul className="space-y-1.5">
              {traces.map((trace) => (
                <li
                  key={trace.id}
                  className="flex items-center justify-between gap-3 rounded-[var(--md-sys-shape-role-field)] bg-[var(--md-sys-color-surface-container-low)] px-3 py-2"
                >
                  <span className="m3-type-label-medium min-w-0 truncate font-mono text-[var(--md-sys-color-on-surface)]">
                    {trace.method}
                  </span>
                  <span className="m3-type-label-medium hidden shrink-0 text-[var(--md-sys-color-on-surface-variant)] sm:block">
                    {trace.agent}
                  </span>
                  <ExpressiveBadge tone={trace.ok ? "success" : "warning"} className="m3-type-numeric shrink-0">
                    {trace.outcome} · {trace.durationMs}ms
                  </ExpressiveBadge>
                </li>
              ))}
            </ul>
          </ExpressiveCard>
        </div>

      </div>

      {/* Transient prototype notice chip */}
      {notice ? (
        <div
          role="status"
          className="pd-notice pd-fade-in m3-surface-glass m3-surface-glass--high m3-shape-badge border px-4 py-2 text-xs font-medium text-[var(--md-sys-color-on-surface)] shadow-[var(--md-sys-elevation-floating)]"
        >
          {notice}
        </div>
      ) : null}
    </div>
  );
}
