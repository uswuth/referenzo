import { Crown, GitCommitHorizontal } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import type { VerificationState } from "@/types/api/verification";
import { VerificationStateBadge } from "./VerificationStateBadge";

export interface VerificationNodeItem {
  nodeId: string;
  graphId: string;
  name: string;
  slug: string;
  nodeType: string;
  summary: string;
  directiveName?: string | null;
  isMasterNode: boolean;
  nodeVersion: number;
  verifiedVersion?: number | null;
  contentHash: string;
  verificationState: VerificationState;
  subtitleDate?: string;
}

export interface VerificationNodeCardProps {
  item: VerificationNodeItem;
  selected: boolean;
  onSelect: (item: VerificationNodeItem) => void;
}

export function VerificationNodeCard({
  item,
  selected,
  onSelect,
}: VerificationNodeCardProps) {
  return (
    <button
      type="button"
      onClick={() => onSelect(item)}
      aria-pressed={selected}
      className={cn(
        "flex w-full flex-col gap-2 rounded-[var(--md-sys-shape-corner-medium)] border p-3.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--md-sys-color-focus-ring)]",
        selected
          ? "border-[var(--md-sys-color-primary)] bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)]"
          : "border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-low)] text-[var(--md-sys-color-on-surface)] hover:bg-[var(--md-sys-color-surface-container)]",
      )}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 flex-1 space-y-0.5">
          <div className="flex flex-wrap items-center gap-1.5">
            {item.isMasterNode ? (
              <Crown
                className="h-3.5 w-3.5 shrink-0 text-[var(--md-sys-color-primary)]"
                aria-label="Master Node"
              />
            ) : null}
            <p className="truncate text-sm font-semibold">{item.name}</p>
          </div>
          <p className="truncate font-mono text-[11px] text-[var(--md-sys-color-on-surface-variant)]">
            /{item.slug} · {item.nodeType}
            {item.directiveName ? ` · ${item.directiveName}` : ""}
          </p>
        </div>

        <Badge variant="default" className="shrink-0 font-mono text-[10px] tabular-nums">
          <GitCommitHorizontal className="h-3 w-3" aria-hidden="true" />v{item.nodeVersion}
        </Badge>
      </div>

      {item.summary ? (
        <p className="line-clamp-2 text-xs leading-relaxed text-[var(--md-sys-color-on-surface-variant)]">
          {item.summary}
        </p>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
        <VerificationStateBadge
          state={item.verificationState}
          nodeVersion={item.nodeVersion}
          verifiedVersion={item.verifiedVersion}
        />
        {item.subtitleDate ? (
          <span className="text-[11px] text-[var(--md-sys-color-on-surface-variant)]">
            {item.subtitleDate}
          </span>
        ) : null}
      </div>
    </button>
  );
}
