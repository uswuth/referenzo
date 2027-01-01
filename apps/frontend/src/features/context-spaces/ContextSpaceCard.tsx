import { Archive, ArchiveRestore, FolderKanban, Pencil } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { ContextSpace } from "@/types/api/contextSpaces";

export interface ContextSpaceCardProps {
  space: ContextSpace;
  selected?: boolean;
  busy?: boolean;
  onSelect: (space: ContextSpace) => void;
  onEdit: (space: ContextSpace) => void;
  onArchive: (space: ContextSpace) => void;
  onRestore: (space: ContextSpace) => void;
}

export function ContextSpaceCard({
  space,
  selected = false,
  busy = false,
  onSelect,
  onEdit,
  onArchive,
  onRestore,
}: ContextSpaceCardProps) {
  const archived = space.status === "archived";

  return (
    <Card
      data-selected={selected || undefined}
      className={`flex h-full flex-col transition-[border-color,background-color] duration-[var(--md-sys-motion-duration-short)] ease-[var(--md-sys-spring-effects)] ${
        selected
          ? "border-[var(--md-sys-color-primary)] bg-[var(--md-sys-color-surface-container)] ring-1 ring-[var(--md-sys-color-primary)]"
          : "hover:border-[var(--md-sys-color-outline)]"
      }`}
    >
      <CardHeader className="gap-2 pb-3">
        <div className="flex items-start justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2.5">
            <span
              aria-hidden="true"
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-[var(--md-sys-shape-corner-medium)] ${
                archived
                  ? "bg-[var(--md-sys-color-surface-container-highest)] text-[var(--md-sys-color-on-surface-variant)]"
                  : "bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)]"
              }`}
            >
              <FolderKanban className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <CardTitle className="truncate text-base">
                <button
                  type="button"
                  onClick={() => onSelect(space)}
                  className="w-full truncate rounded-[var(--md-sys-shape-corner-small)] text-left hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--md-sys-color-focus-ring)]"
                >
                  {space.name}
                </button>
              </CardTitle>
              <p className="truncate font-mono text-xs text-[var(--md-sys-color-on-surface-variant)]">
                /{space.slug}
              </p>
            </div>
          </div>

          <Badge variant={archived ? "default" : "success"}>
            {archived ? "Archived" : "Active"}
          </Badge>
        </div>

        <CardDescription className="line-clamp-2 min-h-[2.5rem] text-xs leading-relaxed">
          {space.description || "No description provided yet."}
        </CardDescription>
      </CardHeader>

      <CardContent className="mt-auto space-y-3 pt-0">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-[var(--md-sys-color-outline-variant)] pt-3 font-mono text-[11px] text-[var(--md-sys-color-on-surface-variant)] tabular-nums">
          <span>Space v{space.space_version}</span>
          <span>Graph v{space.graph.graph_version}</span>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <Button
            type="button"
            variant={selected ? "tonal" : "secondary"}
            size="sm"
            onClick={() => onSelect(space)}
          >
            {selected ? "Selected" : "Open"}
          </Button>

          <div className="flex items-center gap-1">
            {!archived ? (
              <>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  disabled={busy}
                  aria-label={`Edit ${space.name}`}
                  onClick={() => onEdit(space)}
                >
                  <Pencil className="h-4 w-4" aria-hidden="true" />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  disabled={busy}
                  aria-label={`Archive ${space.name}`}
                  onClick={() => onArchive(space)}
                >
                  <Archive className="h-4 w-4" aria-hidden="true" />
                </Button>
              </>
            ) : (
              <Button
                type="button"
                variant="tonal"
                size="sm"
                disabled={busy}
                onClick={() => onRestore(space)}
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
