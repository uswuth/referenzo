import { AlertCircle, Building2, FolderPlus, Layers, RefreshCw, Search } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import {
  useContextSpaceMutations,
  useContextSpacesListQuery,
} from "@/hooks/context-spaces/useContextSpaces";
import {
  useCreateWorkspaceMutation,
  useWorkspacesQuery,
} from "@/hooks/workspaces/useWorkspaces";
import { formatApiError } from "@/lib/api";
import type { ContextSpace, CreateContextSpaceInput } from "@/types/api/contextSpaces";
import { useWorkspaceSelectionStore } from "@/store/useWorkspaceSelectionStore";
import { ContextSpaceCard } from "./ContextSpaceCard";
import { ContextSpaceDetailPanel } from "./ContextSpaceDetailPanel";
import { ContextSpaceFormDialog } from "./ContextSpaceFormDialog";
import { WorkspaceFormDialog } from "./WorkspaceFormDialog";

export interface ContextSpacesPageProps {
  onOpenCanvas: (space: ContextSpace) => void;
  onOpenDirectives: (space: ContextSpace) => void;
  onOpenAssets: (space: ContextSpace) => void;
  onOpenProposals: (space: ContextSpace) => void;
  onOpenVerification: (space: ContextSpace) => void;
}

export function ContextSpacesPage({
  onOpenCanvas,
  onOpenDirectives,
  onOpenAssets,
  onOpenProposals,
  onOpenVerification,
}: ContextSpacesPageProps) {
  const selectedWorkspaceId = useWorkspaceSelectionStore((s) => s.selectedWorkspaceId);
  const selectedSpaceId = useWorkspaceSelectionStore((s) => s.selectedSpaceId);
  const setSelectedWorkspaceId = useWorkspaceSelectionStore((s) => s.setSelectedWorkspaceId);
  const setSelectedSpaceId = useWorkspaceSelectionStore((s) => s.setSelectedSpaceId);
  const [includeArchived, setIncludeArchived] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  const [formState, setFormState] = useState<{
    open: boolean;
    mode: "create" | "edit";
    target: ContextSpace | null;
  }>({ open: false, mode: "create", target: null });
  const [archiveTarget, setArchiveTarget] = useState<ContextSpace | null>(null);
  const [workspaceDialogOpen, setWorkspaceDialogOpen] = useState(false);
  const [workspaceError, setWorkspaceError] = useState<string | null>(null);
  const [mutationError, setMutationError] = useState<string | null>(null);

  const workspacesQuery = useWorkspacesQuery();

  const workspaces = workspacesQuery.data ?? [];
  const activeWorkspaceId = selectedWorkspaceId || workspaces[0]?.id || "";

  const spacesQuery = useContextSpacesListQuery(activeWorkspaceId, includeArchived);
  const { createMutation, updateMutation, archiveMutation, restoreMutation } =
    useContextSpaceMutations(activeWorkspaceId);

  const createWorkspaceMutation = useCreateWorkspaceMutation();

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

  const selectedSpace = spaces.find((s) => s.id === selectedSpaceId) ?? null;

  const anyBusy =
    createMutation.isPending ||
    updateMutation.isPending ||
    archiveMutation.isPending ||
    restoreMutation.isPending;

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
    <div className="mx-auto max-w-6xl space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[var(--md-sys-color-on-surface)]">
            Context Spaces
          </h1>
          <p className="mt-1 text-sm text-[var(--md-sys-color-on-surface-variant)]">
            Isolated knowledge domains inside your workspace. Each space owns one Context Graph.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {workspaces.length > 0 ? (
            <select
              aria-label="Select workspace"
              value={activeWorkspaceId}
              onChange={(e) => setSelectedWorkspaceId(e.target.value)}
              className="h-9 rounded-[var(--md-sys-shape-corner-small)] border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-low)] px-3 text-xs text-[var(--md-sys-color-on-surface)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--md-sys-color-focus-ring)]"
            >
              {workspaces.map((ws) => (
                <option key={ws.id} value={ws.id}>
                  {ws.name}
                </option>
              ))}
            </select>
          ) : null}

          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => {
              setWorkspaceError(null);
              setWorkspaceDialogOpen(true);
            }}
          >
            <Building2 className="h-3.5 w-3.5" aria-hidden="true" />
            New Workspace
          </Button>

          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={!activeWorkspaceId || spacesQuery.isFetching}
            onClick={() => void spacesQuery.refetch()}
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Refresh
          </Button>

          <Button
            type="button"
            size="sm"
            disabled={!activeWorkspaceId}
            onClick={() => {
              setMutationError(null);
              setFormState({ open: true, mode: "create", target: null });
            }}
          >
            <FolderPlus className="h-4 w-4" aria-hidden="true" />
            New Space
          </Button>
        </div>
      </div>

      {/* Filters Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative w-full max-w-sm">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[var(--md-sys-color-on-surface-variant)]"
            aria-hidden="true"
          />
          <Input
            type="search"
            aria-label="Search context spaces"
            placeholder="Search by name, slug, or description…"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-9"
          />
        </div>

        <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-[var(--md-sys-color-on-surface-variant)]">
          <Switch
            checked={includeArchived}
            onCheckedChange={setIncludeArchived}
            aria-label="Show archived context spaces"
          />
          Show archived
        </label>
      </div>

      {/* Workspace / Query States */}
      {workspacesQuery.isLoading ? (
        <Card>
          <CardContent className="py-10 text-center text-sm text-[var(--md-sys-color-on-surface-variant)]">
            Loading workspaces…
          </CardContent>
        </Card>
      ) : workspacesQuery.isError ? (
        <Card role="alert" className="border-[var(--md-sys-color-error)]">
          <CardContent className="flex items-center gap-3 py-6 text-sm text-[var(--md-sys-color-error)]">
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{formatApiError(workspacesQuery.error)}</span>
          </CardContent>
        </Card>
      ) : workspaces.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-2 py-12 text-center">
            <Layers className="h-8 w-8 text-[var(--md-sys-color-on-surface-variant)]" aria-hidden="true" />
            <p className="text-sm font-medium text-[var(--md-sys-color-on-surface)]">
              No workspaces found
            </p>
            <p className="max-w-md text-xs text-[var(--md-sys-color-on-surface-variant)]">
              Context Spaces belong to a workspace. Create a workspace first to organize
              isolated Context Graphs.
            </p>
            <Button
              type="button"
              size="sm"
              className="mt-2"
              onClick={() => {
                setWorkspaceError(null);
                setWorkspaceDialogOpen(true);
              }}
            >
              <Building2 className="h-4 w-4" aria-hidden="true" />
              Create Workspace
            </Button>
          </CardContent>
        </Card>
      ) : spacesQuery.isLoading ? (
        <Card>
          <CardContent className="py-10 text-center text-sm text-[var(--md-sys-color-on-surface-variant)]">
            Loading Context Spaces…
          </CardContent>
        </Card>
      ) : spacesQuery.isError ? (
        <Card role="alert" className="border-[var(--md-sys-color-error)]">
          <CardContent className="flex flex-wrap items-center justify-between gap-3 py-6 text-sm text-[var(--md-sys-color-error)]">
            <span className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
              {formatApiError(spacesQuery.error)}
            </span>
            <Button variant="secondary" size="sm" onClick={() => void spacesQuery.refetch()}>
              Retry
            </Button>
          </CardContent>
        </Card>
      ) : filteredSpaces.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-3 py-12 text-center">
            <Layers className="h-8 w-8 text-[var(--md-sys-color-on-surface-variant)]" aria-hidden="true" />
            <div className="space-y-1">
              <p className="text-sm font-medium text-[var(--md-sys-color-on-surface)]">
                {searchQuery.trim()
                  ? "No Context Spaces match your search"
                  : "No Context Spaces yet"}
              </p>
              <p className="max-w-md text-xs text-[var(--md-sys-color-on-surface-variant)]">
                {searchQuery.trim()
                  ? "Try clearing your search filter or enabling archived spaces."
                  : "Create your first Context Space to initialize an isolated Context Graph for directives, nodes, and agent proposals."}
              </p>
            </div>
            {!searchQuery.trim() ? (
              <Button
                type="button"
                size="sm"
                onClick={() => {
                  setMutationError(null);
                  setFormState({ open: true, mode: "create", target: null });
                }}
              >
                <FolderPlus className="h-4 w-4" aria-hidden="true" />
                Create First Space
              </Button>
            ) : null}
          </CardContent>
        </Card>
      ) : (
        <div
          className="grid gap-4"
          style={{ gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))" }}
        >
          {filteredSpaces.map((space) => (
            <ContextSpaceCard
              key={space.id}
              space={space}
              selected={space.id === selectedSpace?.id}
              busy={anyBusy}
              onSelect={(next) => setSelectedSpaceId(next.id)}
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
      )}

      {selectedSpace ? (
        <ContextSpaceDetailPanel
          space={selectedSpace}
          busy={anyBusy}
          onClose={() => setSelectedSpaceId("")}
          onOpenGraph={(target) => onOpenCanvas(target)}
          onOpenDirectives={(target) => onOpenDirectives(target)}
          onOpenAssets={(target) => onOpenAssets(target)}
          onOpenProposals={(target) => onOpenProposals(target)}
          onOpenVerification={(target) => onOpenVerification(target)}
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
      ) : null}

      {/* Create Workspace Dialog */}
      <WorkspaceFormDialog
        open={workspaceDialogOpen}
        pending={createWorkspaceMutation.isPending}
        errorMessage={workspaceError}
        onOpenChange={(open) => {
          if (!open) {
            setWorkspaceError(null);
            setWorkspaceDialogOpen(false);
          }
        }}
        onSubmit={(values) => {
          setWorkspaceError(null);
          createWorkspaceMutation.mutate(values, {
            onSuccess: (created) => {
              setWorkspaceError(null);
              setWorkspaceDialogOpen(false);
              setSelectedWorkspaceId(created.id);
            },
            onError: (err) => setWorkspaceError(formatApiError(err)),
          });
        }}
      />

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
      <Dialog
        open={Boolean(archiveTarget)}
        onOpenChange={(open) => {
          if (!open) {
            setMutationError(null);
            setArchiveTarget(null);
          }
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Archive Context Space?</DialogTitle>
            <DialogDescription>
              {archiveTarget
                ? `"${archiveTarget.name}" and its Context Graph will be hidden from active lists. You can restore it anytime by enabling "Show archived".`
                : ""}
            </DialogDescription>
          </DialogHeader>
          {mutationError ? (
            <div
              role="alert"
              className="rounded-[var(--md-sys-shape-corner-small)] border border-[var(--md-sys-color-error)] bg-[var(--md-sys-color-error-container)] px-3 py-2 text-xs text-[var(--md-sys-color-on-error-container)]"
            >
              {mutationError}
            </div>
          ) : null}
          <DialogFooter>
            <Button
              type="button"
              variant="ghost"
              disabled={archiveMutation.isPending}
              onClick={() => setArchiveTarget(null)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={archiveMutation.isPending}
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
              {archiveMutation.isPending ? "Archiving…" : "Archive Space"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
