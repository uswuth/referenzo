import {
  ArrowLeft,
  Layers,
  Network,
  Plus,
  RefreshCw,
  Search,
} from "lucide-react";
import { useState } from "react";
import {
  ConfirmDialog,
  EmptyState,
  ErrorState,
} from "@/components/feedback";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { formatApiError } from "@/lib/api";
import type { ContextSpace } from "@/types/api/contextSpaces";
import type {
  CreateDirectiveInput,
  DirectiveDTO,
} from "@/types/api/directives";
import { DirectiveCard } from "../components/DirectiveCard";
import { DirectiveDetailPanel } from "../components/DirectiveDetailPanel";
import { DirectiveFormDialog } from "../components/DirectiveFormDialog";
import {
  useDirectiveMutations,
  useDirectivesListQuery,
  useMasterNodeQuery,
} from "../hooks/useDirectives";
import { useDirectivesStore } from "../store/useDirectivesStore";

export interface DirectivesPageProps {
  workspaceId: string;
  space: ContextSpace;
  onBack: () => void;
  onOpenGraph: (focusNodeId?: string) => void;
}

export function DirectivesPage({
  workspaceId,
  space,
  onBack,
  onOpenGraph,
}: DirectivesPageProps) {
  const selectedDirectiveId = useDirectivesStore((s) => s.selectedDirectiveId);
  const includeArchived = useDirectivesStore((s) => s.includeArchived);
  const searchQuery = useDirectivesStore((s) => s.searchQuery);
  const setSelectedDirectiveId = useDirectivesStore(
    (s) => s.setSelectedDirectiveId,
  );
  const setIncludeArchived = useDirectivesStore((s) => s.setIncludeArchived);
  const setSearchQuery = useDirectivesStore((s) => s.setSearchQuery);

  const [formState, setFormState] = useState<{
    open: boolean;
    mode: "create" | "edit";
    target: DirectiveDTO | null;
  }>({ open: false, mode: "create", target: null });
  const [archiveTarget, setArchiveTarget] = useState<DirectiveDTO | null>(null);
  const [mutationError, setMutationError] = useState<string | null>(null);
  const [masterNodeSaveError, setMasterNodeSaveError] = useState<string | null>(
    null,
  );

  const spaceArchived = space.status === "archived";

  const directivesQuery = useDirectivesListQuery(
    workspaceId,
    space.id,
    includeArchived,
  );

  const {
    createMutation,
    updateMutation,
    archiveMutation,
    restoreMutation,
    updateMasterNodeMutation,
  } = useDirectiveMutations(workspaceId, space.id, space.graph.id);

  const directives = directivesQuery.data ?? [];
  const normalizedQuery = searchQuery.trim().toLowerCase();
  const filteredDirectives = normalizedQuery
    ? directives.filter(
        (d) =>
          d.name.toLowerCase().includes(normalizedQuery) ||
          d.slug.toLowerCase().includes(normalizedQuery) ||
          d.description.toLowerCase().includes(normalizedQuery),
      )
    : directives;

  const selectedDirective =
    directives.find((d) => d.id === selectedDirectiveId) ?? null;

  const masterNodeQuery = useMasterNodeQuery(
    workspaceId,
    space.id,
    space.graph.id,
    selectedDirective?.master_node_id ?? "",
  );

  const anyBusy =
    createMutation.isPending ||
    updateMutation.isPending ||
    archiveMutation.isPending ||
    restoreMutation.isPending ||
    updateMasterNodeMutation.isPending;

  const handleFormSubmit = (values: CreateDirectiveInput) => {
    setMutationError(null);
    if (formState.mode === "edit" && formState.target) {
      updateMutation.mutate(
        { directiveId: formState.target.id, input: values },
        {
          onSuccess: () => {
            setFormState({ open: false, mode: "create", target: null });
          },
          onError: (err) => setMutationError(formatApiError(err)),
        },
      );
    } else {
      createMutation.mutate(values, {
        onSuccess: (created) => {
          setSelectedDirectiveId(created.id);
          setFormState({ open: false, mode: "create", target: null });
        },
        onError: (err) => setMutationError(formatApiError(err)),
      });
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={onBack}
              aria-label="Back to Context Spaces"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Spaces
            </Button>
            <span
              aria-hidden="true"
              className="h-4 w-px bg-[var(--md-sys-color-outline-variant)]"
            />
            <span className="truncate font-mono text-xs text-[var(--md-sys-color-on-surface-variant)]">
              {space.name}
            </span>
            {spaceArchived ? (
              <Badge variant="default">Space Archived</Badge>
            ) : null}
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-[var(--md-sys-color-on-surface)]">
            Directives & Master Nodes
          </h1>
          <p className="text-sm text-[var(--md-sys-color-on-surface-variant)]">
            First-class directives scoped to this Context Space. Every directive owns one
            mandatory Master Node in the shared Context Graph.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="tonal"
            size="sm"
            onClick={() => onOpenGraph()}
          >
            <Network className="h-3.5 w-3.5" aria-hidden="true" />
            Open Graph
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={directivesQuery.isFetching}
            onClick={() => void directivesQuery.refetch()}
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Refresh
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={spaceArchived}
            onClick={() => {
              setMutationError(null);
              setFormState({ open: true, mode: "create", target: null });
            }}
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            New Directive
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
            aria-label="Search directives"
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
            aria-label="Show archived directives"
          />
          Show archived
        </label>
      </div>

      {mutationError && !formState.open && !archiveTarget ? (
        <ErrorState message={mutationError} />
      ) : null}

      {/* List States */}
      {directivesQuery.isLoading ? (
        <Card>
          <CardContent className="py-10 text-center text-sm text-[var(--md-sys-color-on-surface-variant)]">
            Loading directives…
          </CardContent>
        </Card>
      ) : directivesQuery.isError ? (
        <ErrorState
          message={formatApiError(directivesQuery.error)}
          onRetry={() => void directivesQuery.refetch()}
        />
      ) : filteredDirectives.length === 0 ? (
        <EmptyState
          icon={Layers}
          title={
            searchQuery.trim()
              ? "No directives match your search"
              : "No directives in this Context Space yet"
          }
          description={
            searchQuery.trim()
              ? "Try clearing your search filter or enabling archived directives."
              : "Create a directive to automatically initialize its mandatory Master Node inside the shared Context Graph."
          }
          action={
            !searchQuery.trim() && !spaceArchived ? (
              <Button
                type="button"
                size="sm"
                onClick={() => {
                  setMutationError(null);
                  setFormState({ open: true, mode: "create", target: null });
                }}
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                Create First Directive
              </Button>
            ) : null
          }
        />
      ) : (
        <div
          className="grid gap-4"
          style={{ gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))" }}
        >
          {filteredDirectives.map((directive) => (
            <DirectiveCard
              key={directive.id}
              directive={directive}
              selected={directive.id === selectedDirective?.id}
              busy={anyBusy}
              spaceArchived={spaceArchived}
              onSelect={(next) => {
                setMasterNodeSaveError(null);
                setSelectedDirectiveId(next.id);
              }}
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
                  onError: (err) => setMutationError(formatApiError(err)),
                });
              }}
              onFocusMasterNode={(target) => onOpenGraph(target.master_node_id)}
            />
          ))}
        </div>
      )}

      {selectedDirective ? (
        <DirectiveDetailPanel
          directive={selectedDirective}
          masterNode={masterNodeQuery.data}
          masterNodeLoading={masterNodeQuery.isLoading}
          masterNodeError={masterNodeQuery.error}
          masterNodeSaving={updateMasterNodeMutation.isPending}
          masterNodeSaveError={masterNodeSaveError}
          spaceArchived={spaceArchived}
          busy={anyBusy}
          onClose={() => setSelectedDirectiveId("")}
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
              onError: (err) => setMutationError(formatApiError(err)),
            });
          }}
          onRetryMasterNode={() => void masterNodeQuery.refetch()}
          onSaveMasterNode={(input) => {
            setMasterNodeSaveError(null);
            updateMasterNodeMutation.mutate(
              { masterNodeId: selectedDirective.master_node_id, input },
              {
                onError: (err) => setMasterNodeSaveError(formatApiError(err)),
              },
            );
          }}
          onFocusMasterNodeOnGraph={(target) =>
            onOpenGraph(target.master_node_id)
          }
        />
      ) : null}

      <DirectiveFormDialog
        open={formState.open}
        mode={formState.mode}
        initialDirective={formState.target}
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

      <ConfirmDialog
        open={Boolean(archiveTarget)}
        title="Archive Directive?"
        description={
          archiveTarget
            ? `"${archiveTarget.name}" will be hidden from active lists. Per Referenzo's effective-archival model, descendant node status rows are preserved and the directive can be restored anytime.`
            : ""
        }
        confirmLabel="Archive Directive"
        pendingLabel="Archiving…"
        destructive
        pending={archiveMutation.isPending}
        errorMessage={mutationError}
        onOpenChange={(open) => {
          if (!open) {
            setMutationError(null);
            setArchiveTarget(null);
          }
        }}
        onConfirm={() => {
          if (!archiveTarget) return;
          archiveMutation.mutate(archiveTarget.id, {
            onSuccess: (archived) => {
              setArchiveTarget(null);
              if (!includeArchived && selectedDirectiveId === archived.id) {
                setSelectedDirectiveId("");
              }
            },
            onError: (err) => setMutationError(formatApiError(err)),
          });
        }}
      />
    </div>
  );
}
