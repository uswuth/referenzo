import { Bot, Clock, GitPullRequest, User } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { getProposalTargetId } from "@/lib/proposals/proposalPayload";
import type { ProposalDTO } from "@/types/api/proposals";

export interface ProposalCardProps {
  proposal: ProposalDTO;
  selected?: boolean;
  onSelect: (proposal: ProposalDTO) => void;
}

const STATUS_BADGE: Record<
  ProposalDTO["status"],
  { label: string; variant: "default" | "success" | "warning" | "destructive" | "info" }
> = {
  pending: { label: "Pending review", variant: "warning" },
  approved: { label: "Approved", variant: "success" },
  rejected: { label: "Rejected", variant: "destructive" },
  cancelled: { label: "Cancelled", variant: "default" },
  expired: { label: "Expired", variant: "default" },
  conflict: { label: "Conflict", variant: "destructive" },
};

export function ProposalCard({
  proposal,
  selected = false,
  onSelect,
}: ProposalCardProps) {
  const statusMeta = STATUS_BADGE[proposal.status] ?? {
    label: proposal.status,
    variant: "default" as const,
  };
  const targetId = getProposalTargetId(proposal);
  const isAgent = proposal.proposed_by_type === "agent";

  return (
    <Card
      data-selected={selected ? "true" : undefined}
      className={
        selected
          ? "border-[var(--md-sys-color-primary)] bg-[var(--md-sys-color-surface-container)] shadow-[var(--md-sys-elevation-level-1)]"
          : "border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-low)] hover:bg-[var(--md-sys-color-surface-container)]"
      }
    >
      <button
        type="button"
        onClick={() => onSelect(proposal)}
        className="block w-full text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--md-sys-color-focus-ring)]"
      >
        <CardHeader className="gap-2">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <Badge variant="info" className="text-[10px] uppercase">
                  {proposal.operation}
                </Badge>
                <Badge variant="default" className="text-[10px]">
                  {proposal.target_kind}
                </Badge>
              </div>
              <CardTitle className="flex items-center gap-1.5 truncate text-sm text-[var(--md-sys-color-on-surface)]">
                <GitPullRequest
                  className="h-3.5 w-3.5 shrink-0 text-[var(--md-sys-color-primary)]"
                  aria-hidden="true"
                />
                <span className="truncate">
                  {typeof proposal.payload.name === "string"
                    ? proposal.payload.name
                    : `${proposal.operation} ${proposal.target_kind}`}
                </span>
              </CardTitle>
              <CardDescription className="truncate font-mono text-[11px] tabular-nums">
                {targetId ? `Target ${targetId.slice(0, 8)}…` : "New resource"}
                {proposal.base_version ? ` · Base v${proposal.base_version}` : ""}
              </CardDescription>
            </div>
            <Badge variant={statusMeta.variant} className="shrink-0 text-[10px]">
              {statusMeta.label}
            </Badge>
          </div>
        </CardHeader>

        <CardContent className="space-y-2.5 pt-0">
          {proposal.rationale ? (
            <p className="line-clamp-2 text-xs leading-relaxed text-[var(--md-sys-color-on-surface-variant)]">
              {proposal.rationale}
            </p>
          ) : null}

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--md-sys-color-outline-variant)] pt-2.5 font-mono text-[11px] text-[var(--md-sys-color-on-surface-variant)]">
            <span className="flex items-center gap-1">
              {isAgent ? (
                <Bot className="h-3 w-3 text-[var(--md-sys-color-tertiary)]" aria-hidden="true" />
              ) : (
                <User className="h-3 w-3" aria-hidden="true" />
              )}
              {proposal.proposed_by_type} · {proposal.proposed_by.slice(0, 8)}
            </span>
            <span className="flex items-center gap-1 tabular-nums">
              <Clock className="h-3 w-3" aria-hidden="true" />
              {new Date(proposal.created_at).toLocaleDateString()}
            </span>
          </div>
        </CardContent>
      </button>
    </Card>
  );
}
