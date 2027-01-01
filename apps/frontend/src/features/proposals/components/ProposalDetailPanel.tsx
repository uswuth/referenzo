import {
  Ban,
  Bot,
  CheckCircle2,
  ShieldAlert,
  User,
  X,
  XCircle,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  getProposalTargetId,
  summarizeProposalPayload,
} from "@/lib/proposals/proposalPayload";
import type { ProposalDTO } from "@/types/api/proposals";

export interface ProposalDetailPanelProps {
  proposal: ProposalDTO;
  busy?: boolean;
  onClose: () => void;
  onApprove: (proposal: ProposalDTO) => void;
  onReject: (proposal: ProposalDTO) => void;
  onCancel: (proposal: ProposalDTO) => void;
}

export function ProposalDetailPanel({
  proposal,
  busy = false,
  onClose,
  onApprove,
  onReject,
  onCancel,
}: ProposalDetailPanelProps) {
  const isPending = proposal.status === "pending";
  const isAgent = proposal.proposed_by_type === "agent";
  const targetId = getProposalTargetId(proposal);
  const fields = summarizeProposalPayload(proposal.payload);

  return (
    <Card className="border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-low)]">
      <CardHeader className="gap-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge variant="info" className="uppercase">
                {proposal.operation}
              </Badge>
              <Badge variant="default">{proposal.target_kind}</Badge>
              <Badge
                variant={
                  proposal.status === "approved"
                    ? "success"
                    : proposal.status === "pending"
                      ? "warning"
                      : proposal.status === "rejected" ||
                          proposal.status === "conflict"
                        ? "destructive"
                        : "default"
                }
              >
                {proposal.status}
              </Badge>
            </div>
            <CardTitle className="truncate text-lg">
              {typeof proposal.payload.name === "string"
                ? proposal.payload.name
                : `${proposal.operation} ${proposal.target_kind}`}
            </CardTitle>
            <CardDescription className="font-mono text-xs tabular-nums">
              Proposal {proposal.id.slice(0, 8)}…
              {targetId ? ` · Target ${targetId.slice(0, 8)}…` : ""}
              {proposal.base_version ? ` · Base v${proposal.base_version}` : ""}
            </CardDescription>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isPending ? (
              <>
                <Button
                  type="button"
                  size="sm"
                  disabled={busy}
                  onClick={() => onApprove(proposal)}
                >
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Approve
                </Button>
                <Button
                  type="button"
                  variant="destructive"
                  size="sm"
                  disabled={busy}
                  onClick={() => onReject(proposal)}
                >
                  <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                  Reject
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={busy}
                  onClick={() => onCancel(proposal)}
                >
                  <Ban className="h-3.5 w-3.5" aria-hidden="true" />
                  Cancel
                </Button>
              </>
            ) : null}
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label="Close proposal details"
              onClick={onClose}
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </Button>
          </div>
        </div>

        {proposal.rationale ? (
          <div className="rounded-[var(--md-sys-shape-corner-medium)] border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container)] p-3">
            <p className="text-[11px] font-medium uppercase tracking-wide text-[var(--md-sys-color-on-surface-variant)]">
              Rationale
            </p>
            <p className="mt-1 text-xs leading-relaxed text-[var(--md-sys-color-on-surface)]">
              {proposal.rationale}
            </p>
          </div>
        ) : null}
      </CardHeader>

      <CardContent className="space-y-4">
        {isPending ? (
          <div className="flex items-start gap-2 rounded-[var(--md-sys-shape-corner-medium)] border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container)] px-3 py-2.5 text-xs text-[var(--md-sys-color-on-surface-variant)]">
            <ShieldAlert
              className="mt-0.5 h-4 w-4 shrink-0 text-[var(--md-sys-color-primary)]"
              aria-hidden="true"
            />
            <span>
              Approving applies this change atomically if the target version
              still matches.{" "}
              <strong className="font-semibold text-[var(--md-sys-color-on-surface)]">
                Approval does not automatically mark affected nodes as verified.
              </strong>
            </span>
          </div>
        ) : null}

        {/* Human-readable Proposed Changes */}
        <div className="space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wide text-[var(--md-sys-color-on-surface-variant)]">
            Proposed Changes
          </p>
          {fields.length > 0 ? (
            <dl className="grid gap-2 sm:grid-cols-2">
              {fields.map((field) => (
                <div
                  key={field.key}
                  className="rounded-[var(--md-sys-shape-corner-small)] border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container)] p-2.5 text-xs"
                >
                  <dt className="text-[11px] font-medium text-[var(--md-sys-color-on-surface-variant)]">
                    {field.label}
                  </dt>
                  <dd className="mt-0.5 break-words text-[var(--md-sys-color-on-surface)]">
                    {field.value}
                  </dd>
                </div>
              ))}
            </dl>
          ) : (
            <p className="text-xs text-[var(--md-sys-color-on-surface-variant)]">
              No additional payload fields attached to this operation.
            </p>
          )}
        </div>

        {/* Provenance & Audit */}
        <div className="space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wide text-[var(--md-sys-color-on-surface-variant)]">
            Provenance & Audit
          </p>
          <dl className="grid gap-2 font-mono text-[11px] sm:grid-cols-3">
            <div className="rounded-[var(--md-sys-shape-corner-small)] border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container)] p-2.5">
              <dt className="text-[var(--md-sys-color-on-surface-variant)]">
                Proposed By
              </dt>
              <dd className="mt-0.5 flex items-center gap-1 truncate text-[var(--md-sys-color-on-surface)]">
                {isAgent ? (
                  <Bot className="h-3 w-3 shrink-0" aria-hidden="true" />
                ) : (
                  <User className="h-3 w-3 shrink-0" aria-hidden="true" />
                )}
                {proposal.proposed_by_type} · {proposal.proposed_by.slice(0, 8)}
              </dd>
            </div>
            <div className="rounded-[var(--md-sys-shape-corner-small)] border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container)] p-2.5">
              <dt className="text-[var(--md-sys-color-on-surface-variant)]">
                Submitted / Expires
              </dt>
              <dd className="mt-0.5 text-[var(--md-sys-color-on-surface)] tabular-nums">
                {new Date(proposal.created_at).toLocaleDateString()} →{" "}
                {new Date(proposal.expires_at).toLocaleDateString()}
              </dd>
            </div>
            <div className="rounded-[var(--md-sys-shape-corner-small)] border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container)] p-2.5">
              <dt className="text-[var(--md-sys-color-on-surface-variant)]">
                Applied Outcome
              </dt>
              <dd className="mt-0.5 truncate text-[var(--md-sys-color-on-surface)] tabular-nums">
                {proposal.applied_version
                  ? `v${proposal.applied_version} (${proposal.applied_entity_id?.slice(0, 8) ?? "ok"})`
                  : "Not applied"}
              </dd>
            </div>
            {proposal.decided_by ? (
              <div className="rounded-[var(--md-sys-shape-corner-small)] border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container)] p-2.5 sm:col-span-3">
                <dt className="text-[var(--md-sys-color-on-surface-variant)]">
                  Decision Audit
                </dt>
                <dd className="mt-0.5 text-[var(--md-sys-color-on-surface)]">
                  Decided by {proposal.decided_by.slice(0, 8)}…
                  {proposal.decided_reason ? ` — "${proposal.decided_reason}"` : ""}
                </dd>
              </div>
            ) : null}
          </dl>
        </div>
      </CardContent>
    </Card>
  );
}
