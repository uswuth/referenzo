import { AlertCircle, ChevronDown, FolderKanban, Layers } from "lucide-react";
import { useEffect } from "react";
import {
  ExpressiveBadge,
  ExpressiveButton,
  ExpressiveCard,
  ExpressiveEmptyState,
} from "@/components/expressive";
import { DirectivesPage } from "@/features/directives";
import { useDirectivesStore } from "@/features/directives/store/useDirectivesStore";
import { useContextSpacesListQuery } from "@/hooks/context-spaces/useContextSpaces";
import { useWorkspacesQuery } from "@/hooks/workspaces/useWorkspaces";
import { formatApiError } from "@/lib/api";
import { useWorkspaceSelectionStore } from "@/store/useWorkspaceSelectionStore";
import type { ContextSpace } from "@/types/api/contextSpaces";

export interface ContextDirectivesNavPageProps {
  onOpenCanvas: (space: ContextSpace, focusNodeId?: string) => void;
  onOpenContextSpaces: () => void;
}

export function ContextDirectivesNavPage({
  onOpenCanvas,
  onOpenContextSpaces,
}: ContextDirectivesNavPageProps) {
  const selectedWorkspaceId = useWorkspaceSelectionStore((s) => s.selectedWorkspaceId);
  const selectedSpaceId = useWorkspaceSelectionStore((s) => s.selectedSpaceId);
  const setSelectedSpaceId = useWorkspaceSelectionStore((s) => s.setSelectedSpaceId);
  const resetDirectivesUi = useDirectivesStore((s) => s.reset);

  const workspacesQuery = useWorkspacesQuery();
  const workspaces = workspacesQuery.data ?? [];
  const activeWorkspace =
    workspaces.find((ws) => ws.id === selectedWorkspaceId) ?? workspaces[0] ?? null;
  const activeWorkspaceId = activeWorkspace?.id ?? "";

  const spacesQuery = useContextSpacesListQuery(activeWorkspaceId, false);
  const loadedSpaces = spacesQuery.data;
  const spaces = loadedSpaces ?? [];
  const activeSpace = spaces.find((s) => s.id === selectedSpaceId) ?? spaces[0] ?? null;

  // Authoritative reconciliation: clear deleted/inaccessible selectedSpaceId.
  useEffect(() => {
    if (!loadedSpaces) return;
    if (selectedSpaceId && !loadedSpaces.some((s) => s.id === selectedSpaceId)) {
      setSelectedSpaceId(loadedSpaces[0]?.id ?? "");
      resetDirectivesUi();
    }
  }, [loadedSpaces, selectedSpaceId, setSelectedSpaceId, resetDirectivesUi]);

  const handleSpaceChange = (nextSpaceId: string) => {
    if (nextSpaceId === activeSpace?.id) return;
    resetDirectivesUi();
    setSelectedSpaceId(nextSpaceId);
  };

  if (workspacesQuery.isLoading || spacesQuery.isLoading) {
    return (
      <div className="mx-auto max-w-6xl space-y-6" aria-busy="true">
        <div className="space-y-2 animate-pulse">
          <div className="h-6 w-28 rounded-full bg-[var(--md-sys-color-surface-container-highest)]" />
          <div className="h-10 w-64 rounded-[12px] bg-[var(--md-sys-color-surface-container-highest)]" />
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <ExpressiveCard
              key={i}
              surface="low"
              radius="expressive"
              className="h-48 animate-pulse p-5"
            >
              <div className="h-full rounded-[12px] bg-[var(--md-sys-color-surface-container)]" />
            </ExpressiveCard>
          ))}
        </div>
      </div>
    );
  }

  if (workspacesQuery.isError || spacesQuery.isError) {
    const error = workspacesQuery.isError ? workspacesQuery.error : spacesQuery.error;
    return (
      <div className="mx-auto max-w-4xl space-y-5">
        <div className="space-y-1.5">
          <ExpressiveBadge tone="primary">Directives</ExpressiveBadge>
          <h1 className="m3-type-display-medium text-[var(--md-sys-color-on-surface)]">
            Context Directives
          </h1>
        </div>
        <div
          role="alert"
          className="m3-shape-card flex flex-wrap items-center justify-between gap-3 bg-[var(--md-sys-color-error-container)] px-5 py-4 text-sm text-[var(--md-sys-color-on-error-container)]"
        >
          <span className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            {formatApiError(error)}
          </span>
          <ExpressiveButton
            type="button"
            variant="tonal"
            size="sm"
            onClick={() => {
              if (workspacesQuery.isError) {
                void workspacesQuery.refetch();
              } else {
                void spacesQuery.refetch();
              }
            }}
          >
            Retry
          </ExpressiveButton>
        </div>
      </div>
    );
  }

  if (!activeSpace) {
    return (
      <div className="mx-auto max-w-4xl space-y-6">
        <div className="space-y-1.5">
          <ExpressiveBadge tone="primary">Directives</ExpressiveBadge>
          <h1 className="m3-type-display-medium text-[var(--md-sys-color-on-surface)]">
            Context Directives
          </h1>
        </div>
        <ExpressiveEmptyState
          variant="spaces"
          icon={<Layers className="h-7 w-7" />}
          title="No Context Space yet"
          description="Context Directives belong to a Context Space. Create a Context Space first to organize directives and Master Nodes."
          action={
            <ExpressiveButton
              type="button"
              size="lg"
              shape="pill"
              leadingIcon={<FolderKanban className="h-4 w-4" />}
              onClick={onOpenContextSpaces}
            >
              Go to Context Spaces
            </ExpressiveButton>
          }
        />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      {spaces.length > 1 ? (
        <div className="m3-shape-card-expressive flex flex-wrap items-center justify-between gap-3 bg-[var(--md-sys-color-surface-container-low)] px-5 py-3.5">
          <div className="flex min-w-0 items-center gap-2.5">
            <FolderKanban
              className="h-4 w-4 shrink-0 text-[var(--md-sys-color-primary)]"
              aria-hidden="true"
            />
            <span className="m3-type-label-small uppercase tracking-wider text-[var(--md-sys-color-on-surface-variant)]">
              Context Space
            </span>
          </div>

          <div className="relative w-full max-w-xs">
            <select
              id="directives-space-select"
              name="directives_space_select"
              aria-label="Select Context Space for directives"
              value={activeSpace.id}
              onChange={(e) => handleSpaceChange(e.target.value)}
              className="m3-shape-field h-10 w-full cursor-pointer appearance-none bg-[var(--md-sys-color-surface-container-high)] pr-9 pl-3.5 text-sm font-semibold text-[var(--md-sys-color-on-surface)] ring-1 ring-[var(--md-sys-color-outline-variant)] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--md-sys-color-focus-ring)]"
            >
              {spaces.map((space) => (
                <option key={space.id} value={space.id}>
                  {space.name}
                </option>
              ))}
            </select>
            <ChevronDown
              className="pointer-events-none absolute top-1/2 right-3 h-4 w-4 -translate-y-1/2 text-[var(--md-sys-color-on-surface-variant)]"
              aria-hidden="true"
            />
          </div>
        </div>
      ) : null}

      <DirectivesPage
        key={`${activeSpace.workspace_id}:${activeSpace.id}`}
        workspaceId={activeSpace.workspace_id}
        space={activeSpace}
        onOpenGraph={(focusNodeId) => onOpenCanvas(activeSpace, focusNodeId)}
      />
    </div>
  );
}
