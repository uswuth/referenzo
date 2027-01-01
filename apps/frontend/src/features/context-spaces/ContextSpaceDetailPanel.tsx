import {
  Archive,
  ArchiveRestore,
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
  onClose: () => void;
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
    description: "Interactive @xyflow/react canvas for nodes, hierarchy, and relationships.",
    milestone: "Milestone 2",
    icon: Network,
  },
  {
    id: "directives",
    label: "Directives & Master Nodes",
    description: "First-class directive roots scoped inside this Context Space.",
    milestone: "Milestone 3",
    icon: Layers,
  },
  {
    id: "nodes",
    label: "Nodes & Relationships",
    description: "Containment hierarchy and semantic links scoped to this graph.",
    milestone: "Milestone 4",
    icon: GitPullRequest,
  },
  {
    id: "assets",
    label: "Assets & References",
    description: "Files, previews, and structured references attached to context.",
    milestone: "Milestone 5",
    icon: Paperclip,
  },
  {
    id: "proposals",
    label: "Proposals",
    description: "Human review, approval, and rejection queue for agent changes.",
    milestone: "Milestone 6",
    icon: FileCheck2,
  },
  {
    id: "verification",
    label: "Verification",
    description: "Draft, Needs Review, Verified, and Deprecated lifecycle tracking.",
    milestone: "Milestone 7",
    icon: ShieldCheck,
  },
] as const;

export function ContextSpaceDetailPanel({
  space,
  busy = false,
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
    <Card className="border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-low)]">
      <CardHeader className="gap-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <CardTitle className="truncate text-lg">{space.name}</CardTitle>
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
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label="Close space details"
              onClick={onClose}
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </Button>
          </div>
        </div>

        <p className="text-sm text-[var(--md-sys-color-on-surface-variant)]">
          {space.description || "No description provided for this Context Space."}
        </p>
      </CardHeader>

      <CardContent className="space-y-5">
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="rounded-[var(--md-sys-shape-corner-medium)] border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container)] p-3">
            <p className="text-[11px] font-medium uppercase tracking-wide text-[var(--md-sys-color-on-surface-variant)]">
              Context Graph ID
            </p>
            <p className="mt-1 truncate font-mono text-xs text-[var(--md-sys-color-on-surface)]">
              {space.graph.id}
            </p>
          </div>
          <div className="rounded-[var(--md-sys-shape-corner-medium)] border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container)] p-3">
            <p className="text-[11px] font-medium uppercase tracking-wide text-[var(--md-sys-color-on-surface-variant)]">
              Versions
            </p>
            <p className="mt-1 font-mono text-xs text-[var(--md-sys-color-on-surface)] tabular-nums">
              Space v{space.space_version} · Graph v{space.graph.graph_version}
            </p>
          </div>
          <div className="rounded-[var(--md-sys-shape-corner-medium)] border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container)] p-3">
            <p className="text-[11px] font-medium uppercase tracking-wide text-[var(--md-sys-color-on-surface-variant)]">
              Global Context Root
            </p>
            <p className="mt-1 truncate font-mono text-xs text-[var(--md-sys-color-on-surface)]">
              {space.global_context_node_id ?? "Not assigned"}
            </p>
          </div>
        </div>

        <div className="space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wide text-[var(--md-sys-color-on-surface-variant)]">
            Space Domain Surfaces
          </p>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {UPCOMING_SURFACES.map(({ id, label, description, milestone, icon: Icon }) =>
              id === "graph" ||
              id === "directives" ||
              id === "assets" ||
              id === "proposals" ||
              id === "verification" ? (
                <button
                  key={id}
                  type="button"
                  onClick={() =>
                    id === "graph"
                      ? onOpenGraph(space)
                      : id === "directives"
                        ? onOpenDirectives(space)
                        : id === "assets"
                          ? onOpenAssets(space)
                          : id === "proposals"
                            ? onOpenProposals(space)
                            : onOpenVerification(space)
                  }
                  className="flex flex-col gap-1.5 rounded-[var(--md-sys-shape-corner-medium)] border border-[var(--md-sys-color-primary)] bg-[var(--md-sys-color-surface-container)] p-3 text-left transition-colors hover:bg-[var(--md-sys-color-surface-container-high)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--md-sys-color-focus-ring)]"
                >
                  <div className="flex w-full items-center justify-between gap-2">
                    <span className="flex items-center gap-2 text-xs font-semibold text-[var(--md-sys-color-on-surface)]">
                      <Icon className="h-3.5 w-3.5 text-[var(--md-sys-color-primary)]" aria-hidden="true" />
                      {label}
                    </span>
                    <Badge variant="success" className="text-[10px]">
                      Open
                    </Badge>
                  </div>
                  <p className="text-xs leading-relaxed text-[var(--md-sys-color-on-surface-variant)]">
                    {description}
                  </p>
                </button>
              ) : (
                <div
                  key={id}
                  aria-disabled="true"
                  className="flex flex-col gap-1.5 rounded-[var(--md-sys-shape-corner-medium)] border border-dashed border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface)] p-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2 text-xs font-semibold text-[var(--md-sys-color-on-surface)]">
                      <Icon className="h-3.5 w-3.5 text-[var(--md-sys-color-primary)]" aria-hidden="true" />
                      {label}
                    </span>
                    <Badge variant="default" className="text-[10px]">
                      {milestone}
                    </Badge>
                  </div>
                  <p className="text-xs leading-relaxed text-[var(--md-sys-color-on-surface-variant)]">
                    {description}
                  </p>
                </div>
              ),
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
