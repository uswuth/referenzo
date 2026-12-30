import { Archive, ArchiveRestore, Crown, Network, Pencil } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type { DirectiveDTO } from "@/types/api/directives";

export interface DirectiveCardProps {
  directive: DirectiveDTO;
  selected?: boolean;
  busy?: boolean;
  spaceArchived?: boolean;
  onSelect: (directive: DirectiveDTO) => void;
  onEdit: (directive: DirectiveDTO) => void;
  onArchive: (directive: DirectiveDTO) => void;
  onRestore: (directive: DirectiveDTO) => void;
  onFocusMasterNode: (directive: DirectiveDTO) => void;
}

const SCOPE_LABELS: Record<DirectiveDTO["default_retrieval_scope"], string> = {
  master_only: "Master only",
  branch: "Branch",
  with_relations: "With relations",
};

export function DirectiveCard({
  directive,
  selected = false,
  busy = false,
  spaceArchived = false,
  onSelect,
  onEdit,
  onArchive,
  onRestore,
  onFocusMasterNode,
}: DirectiveCardProps) {
  const archived = directive.status === "archived";

  return (
    <Card
      data-selected={selected ? "true" : undefined}
      className={
        selected
          ? "border-[var(--md-sys-color-primary)] bg-[var(--md-sys-color-surface-container)] shadow-[var(--md-sys-elevation-level-1)]"
          : "border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-low)] hover:bg-[var(--md-sys-color-surface-container)]"
      }
    >
      <CardHeader className="gap-2">
        <div className="flex items-start justify-between gap-2">
          <button
            type="button"
            onClick={() => onSelect(directive)}
            className="min-w-0 flex-1 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--md-sys-color-focus-ring)]"
          >
            <CardTitle className="truncate text-base text-[var(--md-sys-color-on-surface)]">
              {directive.name}
            </CardTitle>
            <CardDescription className="mt-0.5 truncate font-mono text-[11px]">
              /{directive.slug} · v{directive.directive_version}
            </CardDescription>
          </button>

          <Badge variant={archived ? "default" : "success"} className="shrink-0">
            {archived ? "Archived" : "Active"}
          </Badge>
        </div>

        <p className="line-clamp-2 text-xs leading-relaxed text-[var(--md-sys-color-on-surface-variant)]">
          {directive.description || "No description provided for this directive."}
        </p>
      </CardHeader>

      <CardContent className="space-y-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <Badge variant="info" className="gap-1 text-[10px]">
            <Crown className="h-3 w-3" aria-hidden="true" />
            Master Node {directive.master_node_id.slice(0, 8)}
          </Badge>
          <Badge variant="default" className="text-[10px]">
            {SCOPE_LABELS[directive.default_retrieval_scope]}
          </Badge>
          {directive.inherit_global_rules ? (
            <Badge variant="default" className="text-[10px]">
              Inherits global
            </Badge>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--md-sys-color-outline-variant)] pt-3">
          <Button
            type="button"
            variant="tonal"
            size="sm"
            onClick={() => onFocusMasterNode(directive)}
          >
            <Network className="h-3.5 w-3.5" aria-hidden="true" />
            Graph
          </Button>

          <div className="flex items-center gap-1">
            {!archived ? (
              <>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={busy || spaceArchived}
                  onClick={() => onEdit(directive)}
                >
                  <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                  Edit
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
                variant="secondary"
                size="sm"
                disabled={busy || spaceArchived}
                onClick={() => onRestore(directive)}
              >
                <ArchiveRestore className="h-3.5 w-3.5" aria-hidden="true" />
                Restore
              </Button>
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
