import {
  AlertCircle,
  Archive,
  ArchiveRestore,
  Building2,
  FolderPlus,
  Layers,
  LayoutGrid,
  List,
  Network,
  Pencil,
  Search,
} from "lucide-react";
import { useState } from "react";
import {
  ExpressiveBadge,
  ExpressiveButton,
  ExpressiveCard,
  ExpressiveDialog,
  ExpressiveEmptyState,
  ExpressiveIconButton,
} from "@/components/expressive";
import {
  useContextSpaceMutations,
  useContextSpacesListQuery,
} from "@/hooks/context-spaces/useContextSpaces";
import { useWorkspacesQuery } from "@/hooks/workspaces/useWorkspaces";
import { formatApiError } from "@/lib/api";
import { useWorkspaceSelectionStore } from "@/store/useWorkspaceSelectionStore";
import type { ContextSpace, CreateContextSpaceInput } from "@/types/api/contextSpaces";
import { ContextSpaceCard } from "./ContextSpaceCard";
import { ContextSpaceFormDialog } from "./ContextSpaceFormDialog";

function getSpaceMonogram(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "CS";
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0]}${words[1][0]}`.toUpperCase();
}

export interface ContextSpacesPageProps {
  onSelectSpace?: (space: ContextSpace) => void;
  onOpenCanvas: (space: ContextSpace) => void;
  onOpenWorkspaces?: () => void;
  onOpenDirectives?: (space: ContextSpace) => void;
  onOpenAssets?: (space: ContextSpace) => void;
  onOpenProposals?: (space: ContextSpace) => void;
  onOpenVerification?: (space: ContextSpace) => void;
}

export function ContextSpacesPage({
  onSelectSpace,
  onOpenCanvas,
  onOpenWorkspaces,
}: ContextSpacesPageProps) {
  const selectedWorkspaceId = useWorkspaceSelectionStore((s) => s.selectedWorkspaceId);
  const selectedSpaceId = useWorkspaceSelectionStore((s) => s.selectedSpaceId);
  const setSelectedSpaceId = useWorkspaceSelectionStore((s) => s.setSelectedSpaceId);
  const [includeArchived, setIncludeArchived] = useState(false);
  const [viewMode, setViewMode] = useState<"grid" | "list">("grid");
  const [searchQuery, setSearchQuery] = useState("");

  const [formState, setFormState] = useState<{
    open: boolean;
    mode: "create" | "edit";
    target: ContextSpace | null;
  }>({ open: false, mode: "create", target: null });
  const [archiveTarget, setArchiveTarget] = useState<ContextSpace | null>(null);
  const [mutationError, setMutationError] = useState<string | null>(null);

  const workspacesQuery = useWorkspacesQuery();
  const workspaces = workspacesQuery.data ?? [];
  const activeWorkspaceId = selectedWorkspaceId || workspaces[0]?.id || "";
  const activeWorkspace = workspaces.find((ws) => ws.id === activeWorkspaceId) ?? null;

  const spacesQuery = useContextSpacesListQuery(activeWorkspaceId, includeArchived);
  const { createMutation, updateMutation, archiveMutation, restoreMutation } =
    useContextSpaceMutations(activeWorkspaceId);

  const spaces = spacesQuery.data ?? [];
  const normalizedQuery = searchQuery.trim().toLowerCase();
  const filteredSpaces = normalizedQuery
    ? spaces.filter(
        (space) =>
          space.name.toLowerCase().includes(normalizedQuery) ||
          space.slug.toLowerCase().includes(normalizedQuery) ||
          space.description.toLowerCase().includes(normalizedQuery),
      )
    : spaces;

  const anyBusy =
    createMutation.isPending ||
    updateMutation.isPending ||
    archiveMutation.isPending ||
    restoreMutation.isPending;

  const handleSelectSpace = (space: ContextSpace) => {
    setSelectedSpaceId(space.id);
    onSelectSpace?.(space);
  };

  const handleFormSubmit = (values: CreateContextSpaceInput) => {
    setMutationError(null);
    if (formState.mode === "edit" && formState.target) {
      updateMutation.mutate(
        { spaceId: formState.target.id, values },
        {
          onSuccess: () => {
            setMutationError(null);
            setFormState({ open: false, mode: "create", target: null });
          },
          onError: (err) => setMutationError(formatApiError(err)),
        },
      );
    } else {
      createMutation.mutate(values, {
        onSuccess: (created) => {
          setMutationError(null);
          setFormState({ open: false, mode: "create", target: null });
          setSelectedSpaceId(created.id);
        },
        onError: (err) => setMutationError(formatApiError(err)),
      });
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      {/* Expressive Editorial Header */}
      <div className="flex min-w-0 flex-wrap items-end justify-between gap-4 pb-1">
        <div className="min-w-0 space-y-1.5">
          {activeWorkspace ? (
            <ExpressiveBadge tone="primary">{activeWorkspace.name}</ExpressiveBadge>
          ) : null}
          <h1 className="m3-type-display-medium text-[var(--md-sys-color-on-surface)]">
            Context Spaces
          </h1>
        </div>

        <ExpressiveButton
          type="button"
          size="lg"
          shape="pill"
          variant="filled"
          disabled={!activeWorkspaceId}
          leadingIcon={<FolderPlus className="h-4.5 w-4.5" />}
          onClick={() => {
            setMutationError(null);
            setFormState({ open: true, mode: "create", target: null });
          }}
        >
          New Space
        </ExpressiveButton>
      </div>

      {/* M3 Expressive Connected Filter Group + Search Pill + View Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Filter Context Spaces"
          className="inline-flex items-center gap-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={!includeArchived}
            onClick={() => setIncludeArchived(false)}
            className={`h-10 cursor-pointer px-4 text-xs font-bold transition-[background-color,color,border-radius,transform] duration-[var(--md-sys-motion-duration-short)] ease-[var(--md-sys-ease-shape)] active:scale-[0.96] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--md-sys-color-focus-ring)] ${
              !includeArchived
                ? "rounded-[var(--md-sys-shape-corner-full)] bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)]"
                : "rounded-[12px] bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface-variant)] hover:bg-[var(--md-sys-color-surface-container-highest)] hover:text-[var(--md-sys-color-on-surface)]"
            }`}
          >
            Active
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={includeArchived}
            onClick={() => setIncludeArchived(true)}
            className={`h-10 cursor-pointer px-4 text-xs font-bold transition-[background-color,color,border-radius,transform] duration-[var(--md-sys-motion-duration-short)] ease-[var(--md-sys-ease-shape)] active:scale-[0.96] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--md-sys-color-focus-ring)] ${
              includeArchived
                ? "rounded-[var(--md-sys-shape-corner-full)] bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)]"
                : "rounded-[12px] bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface-variant)] hover:bg-[var(--md-sys-color-surface-container-highest)] hover:text-[var(--md-sys-color-on-surface)]"
            }`}
          >
            All (incl. archived)
          </button>
        </div>

        <div className="flex min-w-0 flex-1 flex-wrap items-center justify-end gap-2 sm:flex-none">
          <div className="relative min-w-0 flex-1 sm:w-48 sm:flex-none xl:w-64">
            <Search
              className="pointer-events-none absolute top-1/2 left-4 h-4 w-4 -translate-y-1/2 text-[var(--md-sys-color-on-surface-variant)]"
              aria-hidden="true"
            />
            <input
              id="context-spaces-search"
              name="context_spaces_search"
              type="search"
              autoComplete="off"
              aria-label="Search context spaces"
              placeholder="Search spaces…"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="flex h-10 w-full rounded-[var(--md-sys-shape-corner-full)] bg-[var(--md-sys-color-surface-container-low)] pr-4 pl-10 text-xs font-medium text-[var(--md-sys-color-on-surface)] placeholder:text-[var(--md-sys-color-on-surface-variant)] ring-1 ring-[var(--md-sys-color-outline-variant)] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--md-sys-color-focus-ring)]"
            />
          </div>

          <div
            role="group"
            aria-label="View layout"
            className="inline-flex items-center gap-1"
          >
            <button
              type="button"
              aria-label="Grid view"
              aria-pressed={viewMode === "grid"}
              onClick={() => setViewMode("grid")}
              className={`flex h-10 w-10 cursor-pointer items-center justify-center transition-[background-color,color,border-radius,transform] duration-[var(--md-sys-motion-duration-short)] ease-[var(--md-sys-ease-shape)] active:scale-[0.95] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--md-sys-color-focus-ring)] ${
                viewMode === "grid"
                  ? "rounded-[var(--md-sys-shape-corner-full)] bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)]"
                  : "rounded-[12px] bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface-variant)] hover:bg-[var(--md-sys-color-surface-container-highest)] hover:text-[var(--md-sys-color-on-surface)]"
              }`}
            >
              <LayoutGrid className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              aria-label="List view"
              aria-pressed={viewMode === "list"}
              onClick={() => setViewMode("list")}
              className={`flex h-10 w-10 cursor-pointer items-center justify-center transition-[background-color,color,border-radius,transform] duration-[var(--md-sys-motion-duration-short)] ease-[var(--md-sys-ease-shape)] active:scale-[0.95] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--md-sys-color-focus-ring)] ${
                viewMode === "list"
                  ? "rounded-[var(--md-sys-shape-corner-full)] bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)]"
                  : "rounded-[12px] bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface-variant)] hover:bg-[var(--md-sys-color-surface-container-highest)] hover:text-[var(--md-sys-color-on-surface)]"
              }`}
            >
              <List className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>

      {/* Workspace / Query States */}
      {workspacesQuery.isLoading ? (
        <ExpressiveCard surface="low" radius="expressive" className="py-12 text-center text-sm text-[var(--md-sys-color-on-surface-variant)]">
          Loading workspaces…
        </ExpressiveCard>
      ) : workspacesQuery.isError ? (
        <div
          role="alert"
          className="m3-shape-card flex items-center gap-3 bg-[var(--md-sys-color-error-container)] px-5 py-4 text-sm text-[var(--md-sys-color-on-error-container)]"
        >
          <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{formatApiError(workspacesQuery.error)}</span>
        </div>
      ) : workspaces.length === 0 ? (
        <ExpressiveEmptyState
          variant="spaces"
          icon={<Building2 className="h-7 w-7" />}
          title="No workspaces found"
          description="Context Spaces belong to a workspace. Create a workspace first to organize isolated Context Graphs."
          action={
            onOpenWorkspaces ? (
              <ExpressiveButton
                type="button"
                size="lg"
                shape="pill"
                leadingIcon={<Building2 className="h-4 w-4" />}
                onClick={onOpenWorkspaces}
              >
                Manage Workspaces
              </ExpressiveButton>
            ) : undefined
          }
        />
      ) : spacesQuery.isLoading ? (
        <ExpressiveCard surface="low" radius="expressive" className="py-12 text-center text-sm text-[var(--md-sys-color-on-surface-variant)]">
          Loading Context Spaces…
        </ExpressiveCard>
      ) : spacesQuery.isError ? (
        <div
          role="alert"
          className="m3-shape-card flex flex-wrap items-center justify-between gap-3 bg-[var(--md-sys-color-error-container)] px-5 py-4 text-sm text-[var(--md-sys-color-on-error-container)]"
        >
          <span className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            {formatApiError(spacesQuery.error)}
          </span>
          <ExpressiveButton
            variant="tonal"
            size="sm"
            onClick={() => void spacesQuery.refetch()}
          >
            Retry
          </ExpressiveButton>
        </div>
      ) : filteredSpaces.length === 0 ? (
        <ExpressiveEmptyState
          variant="spaces"
          icon={<Layers className="h-7 w-7" />}
          title={
            searchQuery.trim()
              ? "No Context Spaces match your search"
              : "No Context Spaces yet"
          }
          description={
            searchQuery.trim()
              ? "Try clearing your search filter or enabling archived spaces."
              : "Create your first Context Space to organize directives, nodes, and agent context."
          }
          action={
            searchQuery.trim() ? (
              <ExpressiveButton
                type="button"
                variant="tonal"
                size="md"
                shape="pill"
                onClick={() => setSearchQuery("")}
              >
                Clear search
              </ExpressiveButton>
            ) : (
              <ExpressiveButton
                type="button"
                size="lg"
                shape="pill"
                leadingIcon={<FolderPlus className="h-4 w-4" />}
                onClick={() => {
                  setMutationError(null);
                  setFormState({ open: true, mode: "create", target: null });
                }}
              >
                Create First Space
              </ExpressiveButton>
            )
          }
        />
      ) : viewMode === "grid" ? (
        <div
          className="grid gap-4"
          style={{ gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))" }}
        >
          {filteredSpaces.map((space) => (
            <ContextSpaceCard
              key={space.id}
              space={space}
              selected={space.id === selectedSpaceId}
              busy={anyBusy}
              onSelect={handleSelectSpace}
              onOpenCanvas={(target) => onOpenCanvas(target)}
              onEdit={(target) => {
                setMutationError(null);
                setFormState({ open: true, mode: "edit", target });
              }}
              onArchive={(target) => {
                setMutationError(null);
                setArchiveTarget(target);
              }}
              onRestore={(target) => {
                setMutationError(null);
                restoreMutation.mutate(target.id, {
                  onSuccess: () => setMutationError(null),
                  onError: (err) => setMutationError(formatApiError(err)),
                });
              }}
            />
          ))}
        </div>
      ) : (
        /* Borderless table-row layout with clean spacing & subtle hover tint */
        <div className="min-w-0 space-y-1.5">
          <div className="hidden grid-cols-[minmax(0,1fr)_96px_176px] items-center gap-4 px-4 py-2 text-[11px] font-semibold uppercase tracking-wider text-[var(--md-sys-color-on-surface-variant)] sm:grid">
            <span>Space</span>
            <span>Status</span>
            <span className="text-right">Actions</span>
          </div>

          {filteredSpaces.map((space) => {
            const archived = space.status === "archived";
            const isSelected = space.id === selectedSpaceId;
            return (
              <div
                key={space.id}
                className={`group grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-4 rounded-[24px] px-4 py-4 transition-[background-color,transform] duration-[var(--md-sys-motion-duration-short)] ease-[var(--md-sys-spring-effects)] sm:grid-cols-[minmax(0,1fr)_96px_176px] ${
                  isSelected
                    ? "bg-[var(--md-sys-color-surface-container-high)]"
                    : "bg-[var(--md-sys-color-surface-container-low)] hover:bg-[var(--md-sys-color-surface-container)]"
                }`}
              >
                <button
                  type="button"
                  onClick={() => handleSelectSpace(space)}
                  className="flex min-w-0 cursor-pointer items-center gap-3 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--md-sys-color-focus-ring)]"
                >
                  <span
                    aria-hidden="true"
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-[var(--md-sys-shape-corner-medium)] text-xs font-bold ${
                      archived
                        ? "bg-[var(--md-sys-color-surface-container-highest)] text-[var(--md-sys-color-on-surface-variant)]"
                        : "bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)]"
                    }`}
                  >
                    {getSpaceMonogram(space.name)}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold text-[var(--md-sys-color-on-surface)] group-hover:text-[var(--md-sys-color-primary)]">
                      {space.name}
                    </span>
                    <span className="block truncate text-xs text-[var(--md-sys-color-on-surface-variant)]">
                      {space.description || "Structured context space."}
                    </span>
                  </span>
                </button>

                <div className="hidden sm:block">
                  <ExpressiveBadge tone={archived ? "neutral" : "success"}>
                    {archived ? "Archived" : "Active"}
                  </ExpressiveBadge>
                </div>

                <div className="flex shrink-0 items-center justify-end gap-1.5">
                  <ExpressiveButton
                    type="button"
                    variant="tonal"
                    size="sm"
                    shape="pill"
                    leadingIcon={<Network className="h-3.5 w-3.5" />}
                    onClick={() => onOpenCanvas(space)}
                  >
                    Canvas
                  </ExpressiveButton>
                  {!archived ? (
                    <>
                      <ExpressiveIconButton
                        variant="standard"
                        size="sm"
                        disabled={anyBusy}
                        label={`Edit ${space.name}`}
                        onClick={() => {
                          setMutationError(null);
                          setFormState({ open: true, mode: "edit", target: space });
                        }}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </ExpressiveIconButton>
                      <ExpressiveIconButton
                        variant="standard"
                        size="sm"
                        disabled={anyBusy}
                        label={`Archive ${space.name}`}
                        onClick={() => {
                          setMutationError(null);
                          setArchiveTarget(space);
                        }}
                      >
                        <Archive className="h-3.5 w-3.5" />
                      </ExpressiveIconButton>
                    </>
                  ) : (
                    <ExpressiveIconButton
                      variant="standard"
                      size="sm"
                      disabled={anyBusy}
                      label={`Restore ${space.name}`}
                      onClick={() => {
                        setMutationError(null);
                        restoreMutation.mutate(space.id, {
                          onSuccess: () => setMutationError(null),
                          onError: (err) => setMutationError(formatApiError(err)),
                        });
                      }}
                    >
                      <ArchiveRestore className="h-3.5 w-3.5" />
                    </ExpressiveIconButton>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create / Edit Dialog */}
      <ContextSpaceFormDialog
        open={formState.open}
        mode={formState.mode}
        initialSpace={formState.target}
        pending={createMutation.isPending || updateMutation.isPending}
        errorMessage={mutationError}
        onOpenChange={(open) => {
          if (!open) {
            setMutationError(null);
            setFormState({ open: false, mode: "create", target: null });
          }
        }}
        onSubmit={handleFormSubmit}
      />

      {/* Archive Confirmation Dialog */}
      <ExpressiveDialog
        open={Boolean(archiveTarget)}
        onOpenChange={(open) => {
          if (!open) {
            setMutationError(null);
            setArchiveTarget(null);
          }
        }}
        size="md"
        title="Archive Context Space?"
        description={
          archiveTarget
            ? `"${archiveTarget.name}" and its Context Graph will be hidden from active lists. You can restore it anytime by selecting "All (incl. archived)".`
            : undefined
        }
      >
        <div className="space-y-4">
          {mutationError ? (
            <div
              role="alert"
              className="m3-shape-card bg-[var(--md-sys-color-error-container)] px-3.5 py-2.5 text-xs text-[var(--md-sys-color-on-error-container)]"
            >
              {mutationError}
            </div>
          ) : null}
          <div className="flex items-center justify-end gap-2">
            <ExpressiveButton
              type="button"
              variant="text"
              size="md"
              disabled={archiveMutation.isPending}
              onClick={() => setArchiveTarget(null)}
            >
              Cancel
            </ExpressiveButton>
            <ExpressiveButton
              type="button"
              variant="danger"
              size="md"
              shape="pill"
              loading={archiveMutation.isPending}
              onClick={() => {
                if (archiveTarget) {
                  archiveMutation.mutate(archiveTarget.id, {
                    onSuccess: (archived) => {
                      setMutationError(null);
                      setArchiveTarget(null);
                      if (!includeArchived && selectedSpaceId === archived.id) {
                        setSelectedSpaceId("");
                      }
                    },
                    onError: (err) => setMutationError(formatApiError(err)),
                  });
                }
              }}
            >
              Archive Space
            </ExpressiveButton>
          </div>
        </div>
      </ExpressiveDialog>
    </div>
  );
}
