import { Archive, ArchiveRestore, Pencil, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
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
    <Card className="border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-low)]">
      <CardHeader className="gap-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <CardTitle className="truncate text-lg">{directive.name}</CardTitle>
              <Badge variant={archived ? "default" : "success"}>
                {archived ? "Archived" : "Active"}
              </Badge>
            </div>
            <CardDescription className="font-mono text-xs tabular-nums">
              /{directive.slug} · Directive v{directive.directive_version} · ID{" "}
              {directive.id.slice(0, 8)}…
            </CardDescription>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!archived ? (
              <>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={busy || spaceArchived}
                  onClick={() => onEdit(directive)}
                >
                  <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                  Edit Directive
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={busy || spaceArchived}
                  onClick={() => onArchive(directive)}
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
                disabled={busy || spaceArchived}
                onClick={() => onRestore(directive)}
              >
                <ArchiveRestore className="h-3.5 w-3.5" aria-hidden="true" />
                Restore
              </Button>
            )}
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label="Close directive details"
              onClick={onClose}
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </Button>
          </div>
        </div>

        <p className="text-sm text-[var(--md-sys-color-on-surface-variant)]">
          {directive.description || "No description provided for this directive."}
        </p>
      </CardHeader>

      <CardContent className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="rounded-[var(--md-sys-shape-corner-medium)] border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container)] p-3">
            <p className="text-[11px] font-medium uppercase tracking-wide text-[var(--md-sys-color-on-surface-variant)]">
              Retrieval Scope
            </p>
            <p className="mt-1 text-xs font-medium text-[var(--md-sys-color-on-surface)]">
              {directive.default_retrieval_scope.replaceAll("_", " ")}
            </p>
          </div>
          <div className="rounded-[var(--md-sys-shape-corner-medium)] border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container)] p-3">
            <p className="text-[11px] font-medium uppercase tracking-wide text-[var(--md-sys-color-on-surface-variant)]">
              Global Rules
            </p>
            <p className="mt-1 text-xs font-medium text-[var(--md-sys-color-on-surface)]">
              {directive.inherit_global_rules ? "Inherited" : "Disabled"}
            </p>
          </div>
          <div className="rounded-[var(--md-sys-shape-corner-medium)] border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container)] p-3">
            <p className="text-[11px] font-medium uppercase tracking-wide text-[var(--md-sys-color-on-surface-variant)]">
              Shared Graph ID
            </p>
            <p className="mt-1 truncate font-mono text-xs text-[var(--md-sys-color-on-surface)]">
              {directive.graph_id}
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
      </CardContent>
    </Card>
  );
}
