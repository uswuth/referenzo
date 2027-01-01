import {
  Activity,
  Building2,
  FolderKanban,
  Plus,
} from "lucide-react";
import { useRef } from "react";
import {
  DashboardHeroActions,
  ExpressiveBadge,
  ExpressiveCard,
  ExpressiveJumpLink,
  ExpressiveShape,
} from "@/components/expressive";
import { useContextSpacesListQuery } from "@/hooks/context-spaces/useContextSpaces";
import { animateEntranceStagger, useGSAP } from "@/lib/motion";
import type { ContextSpace } from "@/types/api/contextSpaces";
import type { WorkspaceSummary } from "@/types/api/workspaces";

export interface DashboardPageProps {
  displayName: string;
  workspaces: WorkspaceSummary[];
  activeWorkspace: WorkspaceSummary | null;
  recentFiles?: ContextSpace[];
  backendOnline: boolean;
  dbOnline: boolean;
  onCreateWorkspace: () => void;
  onManageWorkspaces: () => void;
  onOpenContextSpaces: () => void;
  onOpenDirectives: () => void;
  onOpenObservatory: () => void;
  onOpenCanvas: (space: ContextSpace) => void;
}

function formatRelativeDate(iso?: string): string {
  if (!iso) return "Modified recently";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "Modified recently";
  const diffMs = Date.now() - date.getTime();
  const minutes = Math.floor(diffMs / 60_000);
  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return date.toLocaleDateString();
}

export function DashboardPage({
  displayName,
  workspaces,
  activeWorkspace,
  recentFiles = [],
  backendOnline,
  dbOnline,
  onCreateWorkspace,
  onManageWorkspaces,
  onOpenContextSpaces,
  onOpenDirectives,
  onOpenObservatory,
  onOpenCanvas,
}: DashboardPageProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const spacesQuery = useContextSpacesListQuery(activeWorkspace?.id ?? "", false);
  const spaces = spacesQuery.data ?? [];

  const firstName = displayName.trim().split(/\s+/)[0] || displayName;

  useGSAP(
    () => {
      if (!containerRef.current) return;
      const items = containerRef.current.querySelectorAll("[data-dash-reveal]");
      if (items.length > 0) {
        animateEntranceStagger(items, { y: 18, stagger: 0.05 });
      }
    },
    { scope: containerRef },
  );

  return (
    <div ref={containerRef} className="mx-auto max-w-6xl space-y-8">
      {/* Editorial Hero: 7fr / 4fr intentional asymmetric split */}
      <section data-dash-reveal className="m3-comp-editorial-hero">
        <ExpressiveCard
          surface="expressive"
          radius="expressive"
          className="relative flex min-h-68 flex-col justify-between gap-7 overflow-hidden p-7 sm:p-9"
        >
          <div className="relative z-10 space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <ExpressiveBadge tone="secondary">
                <Building2 className="h-3 w-3" aria-hidden="true" />
                {activeWorkspace ? activeWorkspace.name : "No workspace selected"}
              </ExpressiveBadge>
              <ExpressiveBadge tone={backendOnline && dbOnline ? "success" : "warning"}>
                {backendOnline && dbOnline ? "Ready" : "Check Connection"}
              </ExpressiveBadge>
            </div>

            <h1 className="m3-type-display-medium text-[var(--md-sys-color-on-primary-container)]">
              Build with context, {firstName}.
            </h1>
            <p className="m3-type-body-large max-w-xl text-[var(--md-sys-color-on-primary-container)]/85">
              Organize your knowledge, directives, and agent context in one structured workspace.
            </p>
          </div>

          <div className="relative z-10">
            <DashboardHeroActions
              primaryLabel={activeWorkspace ? "Explore Context Spaces" : "Create Workspace"}
              primaryIcon={
                activeWorkspace ? (
                  <FolderKanban className="h-5 w-5" />
                ) : (
                  <Plus className="h-5 w-5" />
                )
              }
              secondaryLabel="Manage workspaces"
              onPrimary={activeWorkspace ? onOpenContextSpaces : onCreateWorkspace}
              onSecondary={onManageWorkspaces}
            />
          </div>
        </ExpressiveCard>

        {/* Supporting Anchor with cropped organic arch */}
        <ExpressiveCard
          surface="high"
          radius="expressive"
          className="relative flex min-h-68 flex-col justify-between overflow-hidden p-7"
        >
          <ExpressiveShape
            shape="arch"
            tone="tertiary-container"
            className="pointer-events-none absolute -bottom-10 -right-8 h-48 w-48 opacity-80"
          />
          <div className="relative z-10 space-y-1">
            <span className="m3-type-label-small uppercase tracking-wider text-[var(--md-sys-color-on-surface-variant)]">
              Context Spaces
            </span>
            <div className="m3-type-display-large m3-type-numeric text-[var(--md-sys-color-on-surface)]">
              {String(spaces.length).padStart(2, "0")}
            </div>
          </div>

          <div className="relative z-10 space-y-2">
            <p className="m3-type-body-small max-w-[24ch] text-[var(--md-sys-color-on-surface-variant)]">
              {activeWorkspace
                ? `Scoped to ${activeWorkspace.name} · ${workspaces.length} ${workspaces.length === 1 ? "workspace" : "workspaces"} total.`
                : "Create a workspace to organize your knowledge."}
            </p>
            <ExpressiveJumpLink affordance="circle-to-squircle" tone="primary" onClick={onOpenDirectives}>
              Browse Directives
            </ExpressiveJumpLink>
          </div>
        </ExpressiveCard>
      </section>

      {/* Conditional Recent Files: Rendered ONLY when real recent-file history exists */}
      {recentFiles.length > 0 ? (
        <section data-dash-reveal className="space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="m3-type-headline-small text-[var(--md-sys-color-on-surface)]">
                Recent files
              </h2>
              <p className="m3-type-body-small text-[var(--md-sys-color-on-surface-variant)]">
                Continue working in files you recently opened.
              </p>
            </div>
            <ExpressiveJumpLink affordance="pill" tone="surface" onClick={onOpenContextSpaces}>
              View all
            </ExpressiveJumpLink>
          </div>

          <div className="m3-comp-collection">
            {recentFiles.map((space, idx) => (
              <ExpressiveCard
                key={space.id}
                surface={idx === 0 ? "low" : "container"}
                radius="expressive"
                interactive
                className={`flex min-h-44 flex-col justify-between gap-4 p-6 ${
                  idx === 0 ? "m3-comp-collection__lead" : "m3-comp-collection__item"
                }`}
                onClick={() => onOpenCanvas(space)}
              >
                <div className="flex items-start justify-between gap-3">
                  <ExpressiveBadge tone={idx === 0 ? "primary" : "neutral"}>
                    {activeWorkspace?.name ?? "Context Space"}
                  </ExpressiveBadge>
                  <span className="m3-type-label-small text-[var(--md-sys-color-on-surface-variant)]">
                    {formatRelativeDate(space.updated_at || space.created_at)}
                  </span>
                </div>

                <div className="space-y-1">
                  <h3 className="m3-type-title-large truncate text-[var(--md-sys-color-on-surface)]">
                    {space.name}
                  </h3>
                  <p className="m3-type-body-small line-clamp-2 text-[var(--md-sys-color-on-surface-variant)]">
                    {space.description || "Open this Context Space in the Graph Canvas."}
                  </p>
                </div>

                <div>
                  <span className="m3-type-label-medium text-[var(--md-sys-color-primary)]">
                    Open Canvas →
                  </span>
                </div>
              </ExpressiveCard>
            ))}
          </div>
        </section>
      ) : null}

      {/* Asymmetric Bento: Secondary Workspace & MCP Activity */}
      <section data-dash-reveal className="m3-comp-bento">
        <ExpressiveCard
          surface="low"
          radius="expressive"
          className="m3-comp-bento__wide flex flex-col justify-between gap-5 p-6"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1">
              <h2 className="m3-type-title-large text-[var(--md-sys-color-on-surface)]">
                Workspace structure
              </h2>
              <p className="m3-type-body-small text-[var(--md-sys-color-on-surface-variant)]">
                Every workspace isolates its own Context Spaces, Directives, and MCP delivery.
              </p>
            </div>
            <ExpressiveBadge tone="primary" className="m3-type-numeric">
              {workspaces.length} {workspaces.length === 1 ? "Workspace" : "Workspaces"}
            </ExpressiveBadge>
          </div>

          <div className="flex flex-wrap items-center gap-6">
            <ExpressiveJumpLink affordance="circle-to-squircle" tone="surface" onClick={onManageWorkspaces}>
              Switch or manage
            </ExpressiveJumpLink>
          </div>
        </ExpressiveCard>

        <ExpressiveCard
          surface="container"
          radius="expressive"
          className="m3-comp-bento__supporting flex flex-col justify-between gap-5 p-6"
        >
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="m3-shape-card flex h-10 w-10 items-center justify-center bg-[var(--md-sys-color-tertiary-container)] text-[var(--md-sys-color-on-tertiary-container)]">
                <Activity className="h-5 w-5" aria-hidden="true" />
              </div>
              <ExpressiveBadge tone={backendOnline && dbOnline ? "success" : "warning"}>
                {backendOnline && dbOnline ? "Healthy" : "Degraded"}
              </ExpressiveBadge>
            </div>
            <h2 className="m3-type-title-large text-[var(--md-sys-color-on-surface)]">
              MCP Observatory
            </h2>
            <p className="m3-type-body-small text-[var(--md-sys-color-on-surface-variant)]">
              {backendOnline ? "API online" : "API offline"} · {dbOnline ? "DB connected" : "DB down"}
            </p>
          </div>

          <ExpressiveJumpLink affordance="circle-to-squircle" tone="primary" onClick={onOpenObservatory}>
            View activity
          </ExpressiveJumpLink>
        </ExpressiveCard>
      </section>
    </div>
  );
}
