import {
  Archive,
  ArchiveRestore,
  ArrowLeft,
  FileCheck2,
  GitPullRequest,
  Layers,
  Network,
  Paperclip,
  Pencil,
  ShieldCheck,
  X,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { ContextSpace } from "@/types/api/contextSpaces";

export interface ContextSpaceDetailPanelProps {
  space: ContextSpace;
  busy?: boolean;
  onBack?: () => void;
  onClose?: () => void;
  onOpenGraph: (space: ContextSpace) => void;
  onOpenDirectives: (space: ContextSpace) => void;
  onOpenAssets: (space: ContextSpace) => void;
  onOpenProposals: (space: ContextSpace) => void;
  onOpenVerification: (space: ContextSpace) => void;
  onEdit: (space: ContextSpace) => void;
  onArchive: (space: ContextSpace) => void;
  onRestore: (space: ContextSpace) => void;
}

const UPCOMING_SURFACES = [
  {
    id: "graph",
    label: "Context Graph Canvas",
    description: "Interactive graph canvas for nodes, hierarchy, and relationships.",
    icon: Network,
  },
  {
    id: "directives",
    label: "Directives & Master Nodes",
    description: "First-class directive roots scoped inside this Context Space.",
    icon: Layers,
  },
  {
    id: "nodes",
    label: "Nodes & Relationships",
    description: "Containment hierarchy and semantic links managed in the graph canvas.",
    icon: GitPullRequest,
  },
  {
    id: "assets",
    label: "Assets & References",
    description: "Files, previews, and structured references attached to context.",
    icon: Paperclip,
  },
  {
    id: "proposals",
    label: "Proposals",
    description: "Human review, approval, and rejection queue for agent changes.",
    icon: FileCheck2,
  },
  {
    id: "verification",
    label: "Verification",
    description: "Draft, Needs Review, Verified, and Deprecated lifecycle tracking.",
    icon: ShieldCheck,
  },
] as const;

export function ContextSpaceDetailPanel({
  space,
  busy = false,
  onBack,
  onClose,
  onOpenGraph,
  onOpenDirectives,
  onOpenAssets,
  onOpenProposals,
  onOpenVerification,
  onEdit,
  onArchive,
  onRestore,
}: ContextSpaceDetailPanelProps) {
  const archived = space.status === "archived";

  return (
    <div className={onBack ? "mx-auto max-w-6xl space-y-5" : undefined}>
      {onBack ? (
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 rounded-[var(--md-sys-shape-corner-full)] px-2.5 py-1 text-xs font-medium text-[var(--md-sys-color-on-surface-variant)] transition-colors hover:bg-[var(--md-sys-color-surface-container-high)] hover:text-[var(--md-sys-color-on-surface)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--md-sys-color-focus-ring)]"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Back to Context Spaces
        </button>
      ) : null}

      <Card className="bg-[var(--md-sys-color-surface-container-low)]">
      <CardHeader className="gap-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2.5">
              <CardTitle className="truncate text-2xl font-extrabold tracking-tight sm:text-3xl">
                {space.name}
              </CardTitle>
              <Badge variant={archived ? "default" : "success"}>
                {archived ? "Archived" : "Active"}
              </Badge>
            </div>
            <CardDescription className="font-mono text-xs">
              /{space.slug} · Space ID {space.id.slice(0, 8)}…
            </CardDescription>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!archived ? (
              <>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={busy}
                  onClick={() => onEdit(space)}
                >
                  <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                  Edit
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={busy}
                  onClick={() => onArchive(space)}
                >
                  <Archive className="h-3.5 w-3.5" aria-hidden="true" />
                  Archive
                </Button>
              </>
            ) : (
              <Button
                type="button"
                variant="tonal"
                size="sm"
                disabled={busy}
                onClick={() => onRestore(space)}
              >
                <ArchiveRestore className="h-3.5 w-3.5" aria-hidden="true" />
                Restore
              </Button>
            )}
            {onClose ? (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label="Close space details"
                onClick={onClose}
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </Button>
            ) : null}
          </div>
        </div>

        <p className="text-sm text-[var(--md-sys-color-on-surface-variant)]">
          {space.description || "No description provided for this Context Space."}
        </p>
      </CardHeader>

      <CardContent className="space-y-5">
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="rounded-[22px] bg-[var(--md-sys-color-surface-container-high)] p-4">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--md-sys-color-on-surface-variant)]">
              Context Graph ID
            </p>
            <p className="mt-1 truncate font-mono text-xs text-[var(--md-sys-color-on-surface)]">
              {space.graph.id}
            </p>
          </div>
          <div className="rounded-[22px] bg-[var(--md-sys-color-surface-container-high)] p-4">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--md-sys-color-on-surface-variant)]">
              Versions
            </p>
            <p className="mt-1 font-mono text-xs text-[var(--md-sys-color-on-surface)] tabular-nums">
              Space v{space.space_version} · Graph v{space.graph.graph_version}
            </p>
          </div>
          <div className="rounded-[22px] bg-[var(--md-sys-color-surface-container-high)] p-4">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--md-sys-color-on-surface-variant)]">
              Global Context Root
            </p>
            <p className="mt-1 truncate font-mono text-xs text-[var(--md-sys-color-on-surface)]">
              {space.global_context_node_id ?? "Not assigned"}
            </p>
          </div>
        </div>

        <div className="space-y-3">
          <p className="text-xs font-bold uppercase tracking-wider text-[var(--md-sys-color-on-surface-variant)]">
            Space Domain Surfaces
          </p>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {UPCOMING_SURFACES.map(({ id, label, description, icon: Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() =>
                  id === "graph" || id === "nodes"
                    ? onOpenGraph(space)
                    : id === "directives"
                      ? onOpenDirectives(space)
                      : id === "assets"
                        ? onOpenAssets(space)
                        : id === "proposals"
                          ? onOpenProposals(space)
                          : onOpenVerification(space)
                }
                className="group flex cursor-pointer flex-col gap-2.5 rounded-[24px] bg-[var(--md-sys-color-surface-container)] p-4 text-left transition-[background-color,box-shadow,transform] duration-[var(--md-sys-motion-duration-short)] ease-[var(--md-sys-ease-shape)] hover:-translate-y-0.5 hover:bg-[var(--md-sys-color-surface-container-high)] hover:shadow-[var(--md-sys-elevation-level-2)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--md-sys-color-focus-ring)]"
              >
                <div className="flex w-full items-center justify-between gap-2">
                  <span className="flex items-center gap-2.5 text-sm font-bold text-[var(--md-sys-color-on-surface)]">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[14px] bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)] transition-[border-radius,transform] duration-[var(--md-sys-motion-duration-short)] ease-[var(--md-sys-ease-shape)] group-hover:scale-105 group-hover:rounded-[var(--md-sys-shape-corner-full)]">
                      <Icon className="h-4 w-4" aria-hidden="true" />
                    </span>
                    {label}
                  </span>
                </div>
                <p className="text-xs leading-relaxed text-[var(--md-sys-color-on-surface-variant)]">
                  {description}
                </p>
              </button>
            ))}
          </div>
        </div>
      </CardContent>
    </Card>
    </div>
  );
}
