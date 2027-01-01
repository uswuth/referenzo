import { ArchiveRestore, Compass } from "lucide-react";
import {
  DirectiveCardActions,
  ExpressiveBadge,
  ExpressiveButton,
} from "@/components/expressive";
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

/**
 * R7 Context Directive Card — communicates directive identity and purpose
 * without internal slugs, versions, or UUID prefixes.
 * Archive/Restore stays inside DirectiveDetailPanel.
 */
export function DirectiveCard({
  directive,
  selected = false,
  busy = false,
  spaceArchived = false,
  onSelect,
  onEdit,
  onRestore,
  onFocusMasterNode,
}: DirectiveCardProps) {
  const archived = directive.status === "archived";

  return (
    <article
      data-selected={selected ? "true" : undefined}
      className={`group m3-shape-card-expressive flex h-full flex-col gap-4 p-5 transition-[background-color,box-shadow,transform] duration-[var(--md-sys-motion-duration-medium)] ease-[var(--md-sys-ease-shape)] hover:-translate-y-0.5 hover:shadow-[var(--md-sys-elevation-level-2)] ${
        selected
          ? "bg-[var(--md-sys-color-surface-container-high)] ring-2 ring-[var(--md-sys-color-primary)]"
          : "bg-[var(--md-sys-color-surface-container-low)] hover:bg-[var(--md-sys-color-surface-container)]"
      }`}
    >
      {/* Header: distinct directive identity icon + status/scope */}
      <div className="flex items-start justify-between gap-3">
        <button
          type="button"
          onClick={() => onSelect(directive)}
          aria-label={`Inspect ${directive.name}`}
          className={`flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-[16px] transition-[transform,border-radius] duration-[var(--md-sys-motion-duration-medium)] ease-[var(--md-sys-ease-shape)] group-hover:scale-105 group-hover:rounded-[var(--md-sys-shape-corner-full)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--md-sys-color-focus-ring)] ${
            archived
              ? "bg-[var(--md-sys-color-surface-container-highest)] text-[var(--md-sys-color-on-surface-variant)]"
              : "bg-[var(--md-sys-color-tertiary-container)] text-[var(--md-sys-color-on-tertiary-container)]"
          }`}
        >
          <Compass className="h-5 w-5" aria-hidden="true" />
        </button>

        <div className="flex flex-wrap items-center justify-end gap-1.5">
          <ExpressiveBadge tone="neutral">
            {SCOPE_LABELS[directive.default_retrieval_scope]}
          </ExpressiveBadge>
          {archived ? <ExpressiveBadge tone="warning">Archived</ExpressiveBadge> : null}
        </div>
      </div>

      {/* Name & Description */}
      <div className="flex flex-1 flex-col gap-1.5">
        <h3 className="m3-type-title-large truncate text-[var(--md-sys-color-on-surface)]">
          <button
            type="button"
            onClick={() => onSelect(directive)}
            className="w-full cursor-pointer truncate rounded-[var(--md-sys-shape-corner-extra-small)] text-left transition-colors hover:text-[var(--md-sys-color-primary)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--md-sys-color-focus-ring)]"
          >
            {directive.name}
          </button>
        </h3>
        <p className="m3-type-body-small line-clamp-2 min-h-[2.4rem] text-[var(--md-sys-color-on-surface-variant)]">
          {directive.description || "Structured guidance scoped to this Context Space."}
        </p>
      </div>

      {/* Actions: distinct DirectiveCardActions (JumpLink + Edit squircle) */}
      <div className="mt-auto border-t border-[var(--md-sys-color-outline-variant)]/60 pt-3">
        {archived ? (
          <ExpressiveButton
            variant="tonal"
            size="sm"
            shape="pill"
            disabled={busy || spaceArchived}
            leadingIcon={<ArchiveRestore className="h-3.5 w-3.5" />}
            onClick={() => onRestore(directive)}
          >
            Restore
          </ExpressiveButton>
        ) : (
          <DirectiveCardActions
            onOpenCanvas={() => onFocusMasterNode(directive)}
            onEdit={() => onEdit(directive)}
          />
        )}
      </div>
    </article>
  );
}
