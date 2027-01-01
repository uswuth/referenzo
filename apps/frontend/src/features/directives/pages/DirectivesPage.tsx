import {
  AlertCircle,
  ArrowLeft,
  Compass,
  Network,
  Plus,
  Search,
} from "lucide-react";
import { useState } from "react";
import { ConfirmDialog } from "@/components/feedback";
import {
  ExpressiveBadge,
  ExpressiveButton,
  ExpressiveCard,
  ExpressiveEmptyState,
} from "@/components/expressive";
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
  /** Optional back handler; omitted when rendered inside the top-level Directives nav tab. */
  onBack?: () => void;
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
    <div className="mx-auto max-w-6xl space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            {onBack ? (
              <ExpressiveButton
                type="button"
                variant="text"
                size="sm"
                onClick={onBack}
                leadingIcon={<ArrowLeft className="h-4 w-4" />}
              >
                Spaces
              </ExpressiveButton>
            ) : null}
            <ExpressiveBadge tone="primary">{space.name}</ExpressiveBadge>
            {spaceArchived ? (
              <ExpressiveBadge tone="warning">Space Archived</ExpressiveBadge>
            ) : null}
          </div>
          <h1 className="m3-type-display-medium text-[var(--md-sys-color-on-surface)]">
            Context Directives
          </h1>
          <p className="m3-type-body-medium max-w-2xl text-[var(--md-sys-color-on-surface-variant)]">
            Structured guidance scoped to {space.name}. Open any directive in Canvas to edit its
            Master Node and graph relationships.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <ExpressiveButton
            type="button"
            variant="tonal"
            size="md"
            shape="squircle"
            leadingIcon={<Network className="h-4 w-4" />}
            onClick={() => onOpenGraph()}
          >
            Open Canvas
          </ExpressiveButton>
          <ExpressiveButton
            type="button"
            variant="filled"
            size="md"
            shape="pill"
            disabled={spaceArchived}
            leadingIcon={<Plus className="h-4 w-4" />}
            onClick={() => {
              setMutationError(null);
              setFormState({ open: true, mode: "create", target: null });
            }}
          >
            New Directive
          </ExpressiveButton>
        </div>
      </div>

      {/* Filters Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative w-full max-w-sm">
          <Search
            className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[var(--md-sys-color-on-surface-variant)]"
            aria-hidden="true"
          />
          <input
            id="directives-search"
            name="directives_search"
            type="search"
            autoComplete="off"
            aria-label="Search directives"
            placeholder="Search directives…"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="m3-shape-field flex h-11 w-full bg-[var(--md-sys-color-surface-container-low)] pr-4 pl-10 text-sm text-[var(--md-sys-color-on-surface)] placeholder:text-[var(--md-sys-color-on-surface-variant)] ring-1 ring-[var(--md-sys-color-outline-variant)] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--md-sys-color-focus-ring)]"
          />
        </div>

        <label className="m3-shape-nav-item flex cursor-pointer items-center gap-2.5 bg-[var(--md-sys-color-surface-container-low)] px-3.5 py-2 text-xs font-semibold text-[var(--md-sys-color-on-surface-variant)]">
          <input
            id="directives-show-archived"
            name="directives_show_archived"
            type="checkbox"
            checked={includeArchived}
            onChange={(e) => setIncludeArchived(e.target.checked)}
            className="h-4 w-4 rounded accent-[var(--md-sys-color-primary)]"
          />
          Show archived
        </label>
      </div>

      {mutationError && !formState.open && !archiveTarget ? (
        <div
          role="alert"
          className="m3-shape-card flex items-center gap-2 bg-[var(--md-sys-color-error-container)] px-4 py-3 text-sm text-[var(--md-sys-color-on-error-container)]"
        >
          <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{mutationError}</span>
        </div>
      ) : null}

      {/* List States */}
      {directivesQuery.isLoading || directivesQuery.isFetching && directives.length === 0 ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-busy="true">
          {[0, 1, 2].map((i) => (
            <ExpressiveCard
              key={i}
              surface="low"
              radius="expressive"
              className="flex h-48 flex-col justify-between p-5 animate-pulse"
            >
              <div className="flex items-start justify-between">
                <div className="h-11 w-11 rounded-[16px] bg-[var(--md-sys-color-surface-container-highest)]" />
                <div className="h-5 w-16 rounded-full bg-[var(--md-sys-color-surface-container-highest)]" />
              </div>
              <div className="space-y-2">
                <div className="h-5 w-2/3 rounded bg-[var(--md-sys-color-surface-container-highest)]" />
                <div className="h-3.5 w-full rounded bg-[var(--md-sys-color-surface-container-highest)]" />
              </div>
              <div className="h-8 w-1/2 rounded-full bg-[var(--md-sys-color-surface-container-highest)]" />
            </ExpressiveCard>
          ))}
        </div>
      ) : directivesQuery.isError ? (
        <div
          role="alert"
          className="m3-shape-card flex flex-wrap items-center justify-between gap-3 bg-[var(--md-sys-color-error-container)] px-5 py-4 text-sm text-[var(--md-sys-color-on-error-container)]"
        >
          <span className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            {formatApiError(directivesQuery.error)}
          </span>
          <ExpressiveButton
            type="button"
            variant="tonal"
            size="sm"
            onClick={() => void directivesQuery.refetch()}
          >
            Retry
          </ExpressiveButton>
        </div>
      ) : filteredDirectives.length === 0 ? (
        <ExpressiveEmptyState
          variant="directives"
          icon={<Compass className="h-7 w-7" />}
          title={
            searchQuery.trim()
              ? "No matching directives"
              : "No directives in this space yet"
          }
          description={
            searchQuery.trim()
              ? "Try adjusting your search or showing archived directives."
              : `Create a directive in ${space.name} to organize knowledge and initialize its Master Node in Canvas.`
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
            ) : !spaceArchived ? (
              <ExpressiveButton
                type="button"
                size="lg"
                shape="pill"
                leadingIcon={<Plus className="h-4 w-4" />}
                onClick={() => {
                  setMutationError(null);
                  setFormState({ open: true, mode: "create", target: null });
                }}
              >
                Create First Directive
              </ExpressiveButton>
            ) : undefined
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
            ? `"${archiveTarget.name}" will be hidden from active lists. Its nodes are preserved and the directive can be restored anytime.`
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
