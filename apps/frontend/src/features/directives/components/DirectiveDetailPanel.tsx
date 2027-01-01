import { Archive, ArchiveRestore, Compass, Pencil, X } from "lucide-react";
import {
  ExpressiveBadge,
  ExpressiveButton,
  ExpressiveCard,
  ExpressiveIconButton,
} from "@/components/expressive";
import type { ContextNodeDTO } from "@/types/api/contextNodes";
import type {
  DirectiveDTO,
  UpdateMasterNodeInput,
} from "@/types/api/directives";
import { MasterNodeEditorCard } from "./MasterNodeEditorCard";

export interface DirectiveDetailPanelProps {
  directive: DirectiveDTO;
  masterNode?: ContextNodeDTO | null;
  masterNodeLoading: boolean;
  masterNodeError: unknown;
  masterNodeSaving?: boolean;
  masterNodeSaveError?: string | null;
  spaceArchived?: boolean;
  busy?: boolean;
  onClose: () => void;
  onEdit: (directive: DirectiveDTO) => void;
  onArchive: (directive: DirectiveDTO) => void;
  onRestore: (directive: DirectiveDTO) => void;
  onRetryMasterNode: () => void;
  onSaveMasterNode: (input: UpdateMasterNodeInput) => void;
  onFocusMasterNodeOnGraph: (directive: DirectiveDTO) => void;
}

const SCOPE_LABELS: Record<DirectiveDTO["default_retrieval_scope"], string> = {
  master_only: "Master node only",
  branch: "Branch",
  with_relations: "Branch with relations",
};

export function DirectiveDetailPanel({
  directive,
  masterNode,
  masterNodeLoading,
  masterNodeError,
  masterNodeSaving = false,
  masterNodeSaveError,
  spaceArchived = false,
  busy = false,
  onClose,
  onEdit,
  onArchive,
  onRestore,
  onRetryMasterNode,
  onSaveMasterNode,
  onFocusMasterNodeOnGraph,
}: DirectiveDetailPanelProps) {
  const archived = directive.status === "archived";

  return (
    <ExpressiveCard surface="low" radius="expressive" className="space-y-5 p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex min-w-0 items-start gap-3">
          <span
            aria-hidden="true"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[16px] bg-[var(--md-sys-color-tertiary-container)] text-[var(--md-sys-color-on-tertiary-container)]"
          >
            <Compass className="h-5 w-5" />
          </span>
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="m3-type-title-large truncate text-[var(--md-sys-color-on-surface)]">
                {directive.name}
              </h2>
              <ExpressiveBadge tone={archived ? "warning" : "success"}>
                {archived ? "Archived" : "Active"}
              </ExpressiveBadge>
            </div>
            <p className="m3-type-body-small max-w-2xl text-[var(--md-sys-color-on-surface-variant)]">
              {directive.description || "Structured guidance scoped to this Context Space."}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!archived ? (
            <>
              <ExpressiveButton
                type="button"
                variant="tonal"
                size="sm"
                shape="squircle"
                disabled={busy || spaceArchived}
                leadingIcon={<Pencil className="h-3.5 w-3.5" />}
                onClick={() => onEdit(directive)}
              >
                Edit
              </ExpressiveButton>
              <ExpressiveButton
                type="button"
                variant="text"
                size="sm"
                disabled={busy || spaceArchived}
                leadingIcon={<Archive className="h-3.5 w-3.5" />}
                onClick={() => onArchive(directive)}
              >
                Archive
              </ExpressiveButton>
            </>
          ) : (
            <ExpressiveButton
              type="button"
              variant="tonal"
              size="sm"
              shape="pill"
              disabled={busy || spaceArchived}
              leadingIcon={<ArchiveRestore className="h-3.5 w-3.5" />}
              onClick={() => onRestore(directive)}
            >
              Restore
            </ExpressiveButton>
          )}
          <ExpressiveIconButton
            variant="standard"
            size="sm"
            label="Close directive details"
            onClick={onClose}
          >
            <X className="h-4 w-4" />
          </ExpressiveIconButton>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="m3-shape-card bg-[var(--md-sys-color-surface-container)] p-4">
          <p className="m3-type-label-small uppercase tracking-wider text-[var(--md-sys-color-on-surface-variant)]">
            Retrieval scope
          </p>
          <p className="m3-type-body-medium mt-1 text-[var(--md-sys-color-on-surface)]">
            {SCOPE_LABELS[directive.default_retrieval_scope]}
          </p>
        </div>
        <div className="m3-shape-card bg-[var(--md-sys-color-surface-container)] p-4">
          <p className="m3-type-label-small uppercase tracking-wider text-[var(--md-sys-color-on-surface-variant)]">
            Global space rules
          </p>
          <p className="m3-type-body-medium mt-1 text-[var(--md-sys-color-on-surface)]">
            {directive.inherit_global_rules ? "Inherited" : "Not inherited"}
          </p>
        </div>
      </div>

      <MasterNodeEditorCard
        masterNodeId={directive.master_node_id}
        node={masterNode}
        isLoading={masterNodeLoading}
        error={masterNodeError}
        readOnly={archived || spaceArchived}
        saving={masterNodeSaving}
        saveError={masterNodeSaveError}
        onRetry={onRetryMasterNode}
        onSave={onSaveMasterNode}
        onFocusOnGraph={() => onFocusMasterNodeOnGraph(directive)}
      />
    </ExpressiveCard>
  );
}
