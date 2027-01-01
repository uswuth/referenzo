import { ArchiveRestore } from "lucide-react";
import {
  ExpressiveBadge,
  ExpressiveButton,
  SpaceCardActions,
} from "@/components/expressive";
import type { ContextSpace } from "@/types/api/contextSpaces";

export interface ContextSpaceCardProps {
  space: ContextSpace;
  selected?: boolean;
  busy?: boolean;
  onSelect: (space: ContextSpace) => void;
  onOpenCanvas?: (space: ContextSpace) => void;
  onEdit: (space: ContextSpace) => void;
  onArchive: (space: ContextSpace) => void;
  onRestore: (space: ContextSpace) => void;
}

function getSpaceMonogram(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "CS";
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0]}${words[1][0]}`.toUpperCase();
}

/**
 * R6 Context Space Card — intentionally minimal organizational listing card.
 * Displays Cover/image, Name, Description, Open Canvas, and Edit card action.
 */
export function ContextSpaceCard({
  space,
  selected = false,
  busy = false,
  onSelect,
  onOpenCanvas,
  onEdit,
  onRestore,
}: ContextSpaceCardProps) {
  const archived = space.status === "archived";

  return (
    <article
      data-selected={selected || undefined}
      className={`group m3-shape-card-expressive flex h-full flex-col overflow-hidden transition-[background-color,box-shadow,transform] duration-[var(--md-sys-motion-duration-medium)] ease-[var(--md-sys-ease-shape)] hover:-translate-y-0.5 hover:shadow-[var(--md-sys-elevation-level-2)] ${
        selected
          ? "bg-[var(--md-sys-color-surface-container-high)] ring-2 ring-[var(--md-sys-color-primary)]"
          : "bg-[var(--md-sys-color-surface-container-low)] hover:bg-[var(--md-sys-color-surface-container)]"
      }`}
    >
      {/* Cover surface */}
      <button
        type="button"
        onClick={() => onSelect(space)}
        aria-label={`Open ${space.name}`}
        className="m3-shape-card relative m-2 mb-0 flex h-36 cursor-pointer items-center justify-center overflow-hidden bg-[var(--md-sys-color-surface-container-high)] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--md-sys-color-focus-ring)]"
        style={{
          backgroundImage:
            "radial-gradient(var(--rfz-canvas-grid-color) 1.5px, transparent 1.5px)",
          backgroundSize: "18px 18px",
        }}
      >
        <span
          aria-hidden="true"
          className={`flex h-16 w-16 items-center justify-center rounded-[22px] text-xl font-extrabold tracking-tight transition-[transform,border-radius] duration-[var(--md-sys-motion-duration-medium)] ease-[var(--md-sys-ease-shape)] group-hover:scale-105 group-hover:rounded-[var(--md-sys-shape-corner-full)] ${
            archived
              ? "bg-[var(--md-sys-color-surface-container-highest)] text-[var(--md-sys-color-on-surface-variant)]"
              : "bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)] shadow-[var(--md-sys-elevation-level-1)]"
          }`}
        >
          {getSpaceMonogram(space.name)}
        </span>

        {archived ? (
          <span className="absolute right-3 top-3">
            <ExpressiveBadge tone="neutral">Archived</ExpressiveBadge>
          </span>
        ) : null}
      </button>

      {/* Name, Description & Actions */}
      <div className="flex flex-1 flex-col gap-2.5 p-5 pt-4">
        <h3 className="m3-type-title-large truncate text-[var(--md-sys-color-on-surface)]">
          <button
            type="button"
            onClick={() => onSelect(space)}
            className="w-full cursor-pointer truncate rounded-[var(--md-sys-shape-corner-extra-small)] text-left transition-colors hover:text-[var(--md-sys-color-primary)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--md-sys-color-focus-ring)]"
          >
            {space.name}
          </button>
        </h3>

        <p className="m3-type-body-small line-clamp-2 min-h-[2.4rem] text-[var(--md-sys-color-on-surface-variant)]">
          {space.description || "Structured context space ready for your directives and graph."}
        </p>

        <div className="mt-auto pt-1">
          {archived ? (
            <ExpressiveButton
              variant="tonal"
              size="sm"
              shape="pill"
              disabled={busy}
              leadingIcon={<ArchiveRestore className="h-3.5 w-3.5" />}
              onClick={() => onRestore(space)}
            >
              Restore
            </ExpressiveButton>
          ) : (
            <SpaceCardActions
              onOpenCanvas={() => (onOpenCanvas ? onOpenCanvas(space) : onSelect(space))}
              onEdit={() => onEdit(space)}
            />
          )}
        </div>
      </div>
    </article>
  );
}
