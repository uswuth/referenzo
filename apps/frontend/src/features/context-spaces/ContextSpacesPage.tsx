import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertCircle, Building2, FolderPlus, Layers, RefreshCw, Search } from "lucide-react";
import { lazy, Suspense, useState } from "react";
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
import { formatApiError } from "@/lib/api";
import {
  contextSpacesApi,
  type ContextSpace,
  type CreateContextSpaceInput,
} from "@/lib/contextSpacesApi";
import { observatoryApi } from "@/lib/observatoryApi";
import { workspacesApi } from "@/services/api/workspaces.api";
import type { CreateWorkspaceInput } from "@/types/api/workspaces";
import { ContextSpaceCard } from "./ContextSpaceCard";
import { ContextSpaceDetailPanel } from "./ContextSpaceDetailPanel";
import { ContextSpaceFormDialog } from "./ContextSpaceFormDialog";
import { contextSpacesKeys } from "./queryKeys";
import { useContextSpacesStore } from "./useContextSpacesStore";
import { WorkspaceFormDialog } from "./WorkspaceFormDialog";

const LazyContextGraphCanvas = lazy(() =>
  import("@/features/context-graph").then((m) => ({ default: m.ContextGraphCanvas })),
);
const LazyDirectivesPage = lazy(() =>
  import("@/features/directives").then((m) => ({ default: m.DirectivesPage })),
);
const LazyAssetsPage = lazy(() =>
  import("@/features/assets").then((m) => ({ default: m.AssetsPage })),
);
const LazyProposalsPage = lazy(() =>
  import("@/features/proposals").then((m) => ({ default: m.ProposalsPage })),
);
const LazyVerificationPage = lazy(() =>
  import("@/features/verification").then((m) => ({ default: m.VerificationPage })),
);

export function ContextSpacesPage() {
  const queryClient = useQueryClient();
  const selectedWorkspaceId = useContextSpacesStore((s) => s.selectedWorkspaceId);
  const selectedSpaceId = useContextSpacesStore((s) => s.selectedSpaceId);
  const includeArchived = useContextSpacesStore((s) => s.includeArchived);
  const searchQuery = useContextSpacesStore((s) => s.searchQuery);
  const setSelectedWorkspaceId = useContextSpacesStore((s) => s.setSelectedWorkspaceId);
  const setSelectedSpaceId = useContextSpacesStore((s) => s.setSelectedSpaceId);
  const setIncludeArchived = useContextSpacesStore((s) => s.setIncludeArchived);
  const setSearchQuery = useContextSpacesStore((s) => s.setSearchQuery);

  const [formState, setFormState] = useState<{
    open: boolean;
    mode: "create" | "edit";
    target: ContextSpace | null;
  }>({ open: false, mode: "create", target: null });
  const [archiveTarget, setArchiveTarget] = useState<ContextSpace | null>(null);
  const [graphSpaceId, setGraphSpaceId] = useState<string>("");
  const [directivesSpaceId, setDirectivesSpaceId] = useState<string>("");
  const [assetsSpaceId, setAssetsSpaceId] = useState<string>("");
  const [proposalsSpaceId, setProposalsSpaceId] = useState<string>("");
  const [verificationSpaceId, setVerificationSpaceId] = useState<string>("");
  const [workspaceDialogOpen, setWorkspaceDialogOpen] = useState(false);
  const [workspaceError, setWorkspaceError] = useState<string | null>(null);
  const [mutationError, setMutationError] = useState<string | null>(null);

  const workspacesQuery = useQuery({
    queryKey: ["workspaces"],
    queryFn: ({ signal }) => observatoryApi.listWorkspaces({ signal }),
    staleTime: 5 * 60 * 1000,
  });

  const workspaces = workspacesQuery.data ?? [];
  const activeWorkspaceId = selectedWorkspaceId || workspaces[0]?.id || "";

  const spacesQuery = useQuery({
    queryKey: contextSpacesKeys.list(activeWorkspaceId, includeArchived),
    queryFn: ({ signal }) =>
      contextSpacesApi.list(activeWorkspaceId, { includeArchived }, { signal }),
    enabled: Boolean(activeWorkspaceId),
  });

  const invalidateSpaces = async () => {
    if (!activeWorkspaceId) return;
    await queryClient.invalidateQueries({
      queryKey: contextSpacesKeys.lists(activeWorkspaceId),
    });
  };

  const createMutation = useMutation({
    mutationFn: (values: CreateContextSpaceInput) =>
      contextSpacesApi.create(activeWorkspaceId, values),
    onSuccess: async (created) => {
      setMutationError(null);
      setFormState({ open: false, mode: "create", target: null });
      setSelectedSpaceId(created.id);
      await invalidateSpaces();
    },
    onError: (err) => setMutationError(formatApiError(err)),
  });

  const updateMutation = useMutation({
    mutationFn: ({ spaceId, values }: { spaceId: string; values: CreateContextSpaceInput }) =>
      contextSpacesApi.update(activeWorkspaceId, spaceId, values),
    onSuccess: async () => {
      setMutationError(null);
      setFormState({ open: false, mode: "create", target: null });
      await invalidateSpaces();
    },
    onError: (err) => setMutationError(formatApiError(err)),
  });

  const archiveMutation = useMutation({
    mutationFn: (spaceId: string) => contextSpacesApi.archive(activeWorkspaceId, spaceId),
    onSuccess: async (archived) => {
      setMutationError(null);
      setArchiveTarget(null);
      if (!includeArchived && selectedSpaceId === archived.id) {
        setSelectedSpaceId("");
      }
      await invalidateSpaces();
    },
    onError: (err) => setMutationError(formatApiError(err)),
  });

  const restoreMutation = useMutation({
    mutationFn: (spaceId: string) => contextSpacesApi.restore(activeWorkspaceId, spaceId),
    onSuccess: async () => {
      setMutationError(null);
      await invalidateSpaces();
    },
    onError: (err) => setMutationError(formatApiError(err)),
  });

  const createWorkspaceMutation = useMutation({
    mutationFn: (values: CreateWorkspaceInput) => workspacesApi.create(values),
    onSuccess: async (created) => {
      setWorkspaceError(null);
      setWorkspaceDialogOpen(false);
      await queryClient.invalidateQueries({ queryKey: ["workspaces"] });
      setSelectedWorkspaceId(created.id);
    },
    onError: (err) => setWorkspaceError(formatApiError(err)),
  });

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
  const graphSpace = spaces.find((s) => s.id === graphSpaceId) ?? null;
  const directivesSpace = spaces.find((s) => s.id === directivesSpaceId) ?? null;
  const assetsSpace = spaces.find((s) => s.id === assetsSpaceId) ?? null;
  const proposalsSpace = spaces.find((s) => s.id === proposalsSpaceId) ?? null;
  const verificationSpace = spaces.find((s) => s.id === verificationSpaceId) ?? null;

  if (graphSpace && activeWorkspaceId) {
    return (
      <div className="mx-auto max-w-[1600px]">
        <Suspense
          fallback={
            <Card>
              <CardContent className="py-12 text-center text-sm text-[var(--md-sys-color-on-surface-variant)]">
                Loading Context Graph canvas…
              </CardContent>
            </Card>
          }
        >
          <LazyContextGraphCanvas
            workspaceId={activeWorkspaceId}
            space={graphSpace}
            onBack={() => setGraphSpaceId("")}
          />
        </Suspense>
      </div>
    );
  }

  if (directivesSpace && activeWorkspaceId) {
    return (
      <div className="mx-auto max-w-6xl">
        <Suspense
          fallback={
            <Card>
              <CardContent className="py-12 text-center text-sm text-[var(--md-sys-color-on-surface-variant)]">
                Loading Directives…
              </CardContent>
            </Card>
          }
        >
          <LazyDirectivesPage
            workspaceId={activeWorkspaceId}
            space={directivesSpace}
            onBack={() => setDirectivesSpaceId("")}
            onOpenGraph={(focusNodeId) => {
              if (focusNodeId) {
                void import("@/features/context-graph").then((m) => {
                  const store = m.useContextGraphStore.getState();
                  store.setSelection([focusNodeId], null);
                  store.setInspectorOpen(true);
                });
              }
              setDirectivesSpaceId("");
              setGraphSpaceId(directivesSpace.id);
            }}
          />
        </Suspense>
      </div>
    );
  }

  if (assetsSpace && activeWorkspaceId) {
    return (
      <div className="mx-auto max-w-6xl">
        <Suspense
          fallback={
            <Card>
              <CardContent className="py-12 text-center text-sm text-[var(--md-sys-color-on-surface-variant)]">
                Loading Assets…
              </CardContent>
            </Card>
          }
        >
          <LazyAssetsPage
            workspaceId={activeWorkspaceId}
            space={assetsSpace}
            onBack={() => setAssetsSpaceId("")}
          />
        </Suspense>
      </div>
    );
  }

  if (proposalsSpace && activeWorkspaceId) {
    return (
      <div className="mx-auto max-w-6xl">
        <Suspense
          fallback={
            <Card>
              <CardContent className="py-12 text-center text-sm text-[var(--md-sys-color-on-surface-variant)]">
                Loading Proposals…
              </CardContent>
            </Card>
          }
        >
          <LazyProposalsPage
            workspaceId={activeWorkspaceId}
            space={proposalsSpace}
            onBack={() => setProposalsSpaceId("")}
          />
        </Suspense>
      </div>
    );
  }

  if (verificationSpace && activeWorkspaceId) {
    return (
      <div className="mx-auto max-w-6xl">
        <Suspense
          fallback={
            <Card>
              <CardContent className="py-12 text-center text-sm text-[var(--md-sys-color-on-surface-variant)]">
                Loading Verification…
              </CardContent>
            </Card>
          }
        >
          <LazyVerificationPage
            workspaceId={activeWorkspaceId}
            space={verificationSpace}
            onBack={() => setVerificationSpaceId("")}
          />
        </Suspense>
      </div>
    );
  }

  const anyBusy =
    createMutation.isPending ||
    updateMutation.isPending ||
    archiveMutation.isPending ||
    restoreMutation.isPending;

  const handleFormSubmit = (values: CreateContextSpaceInput) => {
    setMutationError(null);
    if (formState.mode === "edit" && formState.target) {
      updateMutation.mutate({ spaceId: formState.target.id, values });
    } else {
      createMutation.mutate(values);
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
                restoreMutation.mutate(target.id);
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
          onOpenGraph={(target) => setGraphSpaceId(target.id)}
          onOpenDirectives={(target) => setDirectivesSpaceId(target.id)}
          onOpenAssets={(target) => setAssetsSpaceId(target.id)}
          onOpenProposals={(target) => setProposalsSpaceId(target.id)}
          onOpenVerification={(target) => setVerificationSpaceId(target.id)}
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
            restoreMutation.mutate(target.id);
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
          createWorkspaceMutation.mutate(values);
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
                if (archiveTarget) archiveMutation.mutate(archiveTarget.id);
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
