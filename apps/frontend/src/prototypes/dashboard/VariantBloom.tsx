/* ==========================================================================
   Dashboard prototype — Variant 1: "Bloom"
   Axis: editorial warmth. Full-bleed expressive gradient hero, oversized
   floating organic shapes, giant display type, springy staggered reveals,
   odometer-style count-up stats, asymmetric collection of recent spaces.
   ========================================================================== */

import { Activity, Cpu, FolderKanban, Layers, TrendingUp } from "lucide-react";
import { useRef, useState } from "react";
import {
  ExpressiveBadge,
  ExpressiveButton,
  ExpressiveCard,
  ExpressiveJumpLink,
  ExpressiveShape,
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
import type { PrototypeVariantProps } from "./mockData";
import "./prototypeDashboard.css";

export function VariantBloom({
  workspace,
  spaces,
  metrics,
}: PrototypeVariantProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const spacesSectionRef = useRef<HTMLElement>(null);
  const statsRef = useRef<HTMLDivElement>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const recentSpaces = spaces.slice(0, 4);

  useGSAP(
    () => {
      const root = rootRef.current;
      if (!root) return;

      const reveals = root.querySelectorAll("[data-reveal]");
      if (reveals.length > 0) {
        animateEntranceStagger(reveals, { y: 22, stagger: 0.07, duration: 0.5 });
      }

      root.querySelectorAll<HTMLElement>("[data-count]").forEach((el) => {
        const target = Number(el.dataset.target ?? "0");
        if (shouldReduceMotion()) {
          el.textContent = String(target).padStart(2, "0");
          return;
        }
        const state = { v: 0 };
        gsap.to(state, {
          v: target,
          duration: M3_DURATION.long,
          delay: 0.15,
          ease: M3_EASE.effects,
          onUpdate: () => {
            el.textContent = String(Math.round(state.v)).padStart(2, "0");
          },
        });
      });
    },
    { scope: rootRef },
  );

  const scrollTo = (ref: React.RefObject<HTMLElement | null>) => {
    ref.current?.scrollIntoView({
      behavior: shouldReduceMotion() ? "auto" : "smooth",
      block: "start",
    });
  };

  const stats = [
    { id: "spaces", label: "Context Spaces", value: metrics.spaces, icon: FolderKanban, delta: "+2 this week" },
    { id: "directives", label: "Directives", value: metrics.directives, icon: Layers, delta: "+9 this week" },
    { id: "agents", label: "Active Agents", value: metrics.activeAgents, icon: Cpu, delta: "3 connected now" },
    { id: "traces", label: "Traces Today", value: metrics.tracesToday, icon: Activity, delta: "+18% vs yesterday" },
  ];

  return (
    <div ref={rootRef} className="mx-auto max-w-6xl space-y-8">
      {/* Expressive gradient hero with floating organic shapes */}
      <section data-reveal className="m3-shape-hero m3-surface-expressive relative flex min-h-84 flex-col justify-between gap-8 overflow-hidden p-8 sm:p-12">
        <ExpressiveShape
          shape="sunburst"
          tone="primary"
          className="pd-bloom-drift pointer-events-none absolute -left-16 -top-16 h-48 w-48 opacity-15"
        />
        <ExpressiveShape
          shape="cookie"
          tone="tertiary-container"
          className="pd-bloom-float pointer-events-none absolute -right-10 top-4 h-40 w-40 opacity-90 sm:h-56 sm:w-56"
        />
        <ExpressiveShape
          shape="clover"
          tone="primary"
          className="pd-bloom-float pd-bloom-float--b pointer-events-none absolute -bottom-14 left-[6%] h-36 w-36 opacity-20"
        />
        <ExpressiveShape
          shape="arch"
          tone="secondary-container"
          className="pd-bloom-float pd-bloom-float--c pointer-events-none absolute bottom-28 right-[32%] hidden h-24 w-24 opacity-70 lg:block"
        />

        <div className="relative z-10 space-y-4">
          <p className="m3-type-body-large max-w-xl text-[var(--md-sys-color-on-primary-container)]/85">
            Your context, directives and agents are in bloom — everything your
            MCP clients need, organized in one structured workspace.
          </p>
        </div>

        <div className="relative z-10 flex flex-wrap items-center gap-3">
          <ExpressiveButton
            size="lg"
            leadingIcon={<FolderKanban className="h-4.5 w-4.5" />}
            onClick={() => scrollTo(spacesSectionRef)}
          >
            Explore Context Spaces
          </ExpressiveButton>
          <ExpressiveButton
            size="lg"
            variant="tonal"
            leadingIcon={<TrendingUp className="h-4.5 w-4.5" />}
            onClick={() => scrollTo(statsRef)}
          >
            Workspace metrics
          </ExpressiveButton>
        </div>
      </section>

      {/* Count-up stats band */}
      <div ref={statsRef} data-reveal className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {stats.map((stat) => (
          <ExpressiveCard
            key={stat.id}
            surface="low"
            radius="expressive"
            className="flex min-h-36 flex-col justify-between gap-3 p-5"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="m3-type-label-small uppercase tracking-wider text-[var(--md-sys-color-on-surface-variant)]">
                {stat.label}
              </span>
              <stat.icon
                className="h-4 w-4 shrink-0 text-[var(--md-sys-color-primary)]"
                aria-hidden="true"
              />
            </div>
            <div className="m3-type-display-medium m3-type-numeric font-extrabold text-[var(--md-sys-color-on-surface)]">
              <span data-count={String(stat.value)}>00</span>
            </div>
            <ExpressiveBadge tone="success" className="w-fit">
              <TrendingUp className="h-3 w-3" aria-hidden="true" />
              {stat.delta}
            </ExpressiveBadge>
          </ExpressiveCard>
        ))}
      </div>

      {/* Recent Context Spaces — asymmetric collection */}
      <section ref={spacesSectionRef} data-reveal className="space-y-4 scroll-mt-20">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="m3-type-headline-small font-bold text-[var(--md-sys-color-on-surface)]">
              Recent Context Spaces
            </h2>
            <p className="m3-type-body-small text-[var(--md-sys-color-on-surface-variant)]">
              Continue where your agents left off.
            </p>
          </div>
          <ExpressiveJumpLink affordance="pill" tone="primary">
            View all spaces
          </ExpressiveJumpLink>
        </div>

        <div className="m3-comp-collection">
          {recentSpaces.map((space, idx) => {
            const isSelected = selectedId === space.id;
            return (
              <ExpressiveCard
                key={space.id}
                surface={idx === 0 ? "low" : "container"}
                radius="expressive"
                interactive
                aria-pressed={isSelected}
                className={cn(
                  "flex min-h-44 flex-col justify-between gap-4 p-6",
                  idx === 0 ? "m3-comp-collection__lead" : "m3-comp-collection__item",
                  isSelected &&
                    "ring-2 ring-[var(--md-sys-color-primary)] ring-offset-2 ring-offset-[var(--md-sys-color-surface)]",
                )}
                onClick={() => setSelectedId(isSelected ? null : space.id)}
              >
                <div className="flex items-start justify-between gap-3">
                  <ExpressiveBadge tone={isSelected ? "primary" : "neutral"}>
                    {isSelected ? "Selected" : workspace?.name ?? "Space"}
                  </ExpressiveBadge>
                  <span className="m3-type-label-small text-[var(--md-sys-color-on-surface-variant)]">
                    {space.updatedLabel}
                  </span>
                </div>

                <div className="space-y-1">
                  <h3 className="m3-type-title-large truncate font-semibold text-[var(--md-sys-color-on-surface)]">
                    {space.name}
                  </h3>
                  <p className="m3-type-body-small line-clamp-2 text-[var(--md-sys-color-on-surface-variant)]">
                    {space.description}
                  </p>
                </div>

                <div className="flex items-center justify-between gap-3">
                  <ExpressiveJumpLink affordance="circle-to-squircle" tone="primary" underline={false} tabIndex={-1}>
                    Open Canvas
                  </ExpressiveJumpLink>
                  <span className="m3-type-label-medium m3-type-numeric text-[var(--md-sys-color-on-surface-variant)]">
                    {space.directives} directives
                  </span>
                </div>
              </ExpressiveCard>
            );
          })}
        </div>
      </section>

    </div>
  );
}
