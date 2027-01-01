import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  Clock,
  Crown,
  History,
  Send,
  ShieldCheck,
  UserCheck,
  X,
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
import { formatApiError } from "@/lib/api";
import {
  formatVerificationAction,
  isVerificationStale,
  normalizeVerificationState,
  VERIFICATION_STATE_META,
} from "@/lib/verification/verificationState";
import type {
  VerificationQueueProvenanceDTO,
  VerificationRecordDTO,
  VerificationState,
} from "@/types/api/verification";
import type { VerificationDialogAction } from "./VerificationDecisionDialog";
import { VerificationStateBadge } from "./VerificationStateBadge";

export interface VerificationDetailNode {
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
  createdBy?: string;
  createdByType?: string;
  pendingSince?: string;
  latestProvenance?: VerificationQueueProvenanceDTO | null;
}

export interface VerificationDetailPanelProps {
  node: VerificationDetailNode;
  history: VerificationRecordDTO[];
  historyLoading: boolean;
  historyError: unknown;
  busy: boolean;
  onRetryHistory: () => void;
  onRequestAction: (action: VerificationDialogAction) => void;
  onClose: () => void;
}

function formatTimestamp(iso: string | undefined): string {
  if (!iso) return "Unknown time";
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

function shortId(id: string | undefined): string {
  if (!id) return "—";
  return id.length > 12 ? `${id.slice(0, 8)}…` : id;
}

export function VerificationDetailPanel({
  node,
  history,
  historyLoading,
  historyError,
  busy,
  onRetryHistory,
  onRequestAction,
  onClose,
}: VerificationDetailPanelProps) {
  const stale = isVerificationStale(node.nodeVersion, node.verifiedVersion);
  const latestVerifiedRecord = history.find((r) => r.to_state === "verified") ?? null;
  const meta = VERIFICATION_STATE_META[node.verificationState];

  return (
    <Card className="border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-low)]">
      <CardHeader className="gap-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              {node.isMasterNode ? (
                <Crown
                  className="h-4 w-4 shrink-0 text-[var(--md-sys-color-primary)]"
                  aria-label="Master Node"
                />
              ) : null}
              <CardTitle className="truncate text-base">{node.name}</CardTitle>
              <Badge variant="default" className="font-mono text-[10px] tabular-nums">
                v{node.nodeVersion}
              </Badge>
            </div>
            <CardDescription className="font-mono text-xs">
              /{node.slug} · {node.nodeType}
              {node.directiveName ? ` · Directive: ${node.directiveName}` : ""}
            </CardDescription>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="Close verification details"
            onClick={onClose}
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </Button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <VerificationStateBadge
            state={node.verificationState}
            nodeVersion={node.nodeVersion}
            verifiedVersion={node.verifiedVersion}
          />
          <span className="text-xs text-[var(--md-sys-color-on-surface-variant)]">
            {meta.description}
          </span>
        </div>

        {stale ? (
          <div
            role="status"
            className="flex items-start gap-2.5 rounded-[var(--md-sys-shape-corner-medium)] border border-[var(--md-sys-color-outline)] bg-[var(--md-sys-color-surface-container-high)] p-3 text-xs text-[var(--md-sys-color-on-surface)]"
          >
            <AlertTriangle
              className="mt-0.5 h-4 w-4 shrink-0 text-[var(--md-sys-color-primary)]"
              aria-hidden="true"
            />
            <div className="space-y-0.5">
              <p className="font-semibold">Content changed since last verification</p>
              <p className="text-[var(--md-sys-color-on-surface-variant)]">
                This node was previously verified at{" "}
                <span className="font-mono">v{node.verifiedVersion}</span> and is now at{" "}
                <span className="font-mono">v{node.nodeVersion}</span>. The backend
                auto-invalidated verification on semantic edit so stale content is not
                presented as verified.
              </p>
            </div>
          </div>
        ) : null}
      </CardHeader>

      <CardContent className="space-y-5">
        {node.summary ? (
          <p className="text-sm leading-relaxed text-[var(--md-sys-color-on-surface-variant)]">
            {node.summary}
          </p>
        ) : null}

        {/* Authorship vs Verifier vs Content Hash */}
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-[var(--md-sys-shape-corner-medium)] border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container)] p-3">
            <p className="text-[11px] font-medium uppercase tracking-wide text-[var(--md-sys-color-on-surface-variant)]">
              Authored by
            </p>
            {node.createdBy ? (
              <p className="mt-1 font-mono text-xs text-[var(--md-sys-color-on-surface)]">
                {node.createdByType ?? "actor"} · {shortId(node.createdBy)}
              </p>
            ) : node.latestProvenance ? (
              <p className="mt-1 font-mono text-xs text-[var(--md-sys-color-on-surface)]">
                {node.latestProvenance.actor_type} · {shortId(node.latestProvenance.actor_id)}
                <span className="ml-1 font-sans text-[11px] text-[var(--md-sys-color-on-surface-variant)]">
                  (latest revision provenance)
                </span>
              </p>
            ) : (
              <p className="mt-1 text-xs text-[var(--md-sys-color-on-surface-variant)]">
                Not included in queue payload
              </p>
            )}
          </div>

          <div className="rounded-[var(--md-sys-shape-corner-medium)] border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container)] p-3">
            <p className="flex items-center gap-1 text-[11px] font-medium uppercase tracking-wide text-[var(--md-sys-color-on-surface-variant)]">
              <UserCheck className="h-3 w-3" aria-hidden="true" />
              Last Verified By
            </p>
            {latestVerifiedRecord ? (
              <div className="mt-1 space-y-0.5 text-xs">
                <p className="font-mono text-[var(--md-sys-color-on-surface)]">
                  {latestVerifiedRecord.actor_type} ·{" "}
                  {shortId(latestVerifiedRecord.actor_id)} · v
                  {latestVerifiedRecord.node_version}
                </p>
                <p className="text-[11px] text-[var(--md-sys-color-on-surface-variant)]">
                  {formatTimestamp(latestVerifiedRecord.created_at)}
                </p>
              </div>
            ) : (
              <p className="mt-1 text-xs text-[var(--md-sys-color-on-surface-variant)]">
                No verified record yet
              </p>
            )}
          </div>

          <div className="rounded-[var(--md-sys-shape-corner-medium)] border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container)] p-3">
            <p className="text-[11px] font-medium uppercase tracking-wide text-[var(--md-sys-color-on-surface-variant)]">
              Verified Version vs Current
            </p>
            <p className="mt-1 font-mono text-xs tabular-nums text-[var(--md-sys-color-on-surface)]">
              {node.verifiedVersion != null ? `v${node.verifiedVersion}` : "Never"} → v
              {node.nodeVersion}
            </p>
          </div>

          <div className="rounded-[var(--md-sys-shape-corner-medium)] border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container)] p-3">
            <p className="text-[11px] font-medium uppercase tracking-wide text-[var(--md-sys-color-on-surface-variant)]">
              Content Hash
            </p>
            <p className="mt-1 truncate font-mono text-xs text-[var(--md-sys-color-on-surface)]">
              {node.contentHash || "—"}
            </p>
          </div>
        </div>

        {/* Latest Provenance (when returned by queue endpoint) */}
        {node.latestProvenance ? (
          <div className="rounded-[var(--md-sys-shape-corner-medium)] border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container)] p-3 text-xs">
            <p className="text-[11px] font-medium uppercase tracking-wide text-[var(--md-sys-color-on-surface-variant)]">
              Latest Revision Provenance
            </p>
            <div className="mt-1.5 space-y-1 text-[var(--md-sys-color-on-surface)]">
              <p>
                Origin:{" "}
                <span className="font-mono font-medium">
                  {node.latestProvenance.origin_type}
                </span>
              </p>
              {node.latestProvenance.source_uri ? (
                <p className="truncate text-[var(--md-sys-color-on-surface-variant)]">
                  Source URI:{" "}
                  <span className="font-mono">{node.latestProvenance.source_uri}</span>
                </p>
              ) : null}
              {node.latestProvenance.source_ref ? (
                <p className="text-[var(--md-sys-color-on-surface-variant)]">
                  Ref: <span className="font-mono">{node.latestProvenance.source_ref}</span>
                </p>
              ) : null}
              {node.latestProvenance.note ? (
                <p className="text-[var(--md-sys-color-on-surface-variant)]">
                  {node.latestProvenance.note}
                </p>
              ) : null}
            </div>
          </div>
        ) : null}

        {/* Actions */}
        <div className="space-y-2 border-t border-[var(--md-sys-color-outline-variant)] pt-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-[var(--md-sys-color-on-surface-variant)]">
            Lifecycle Transitions
          </p>
          <div className="flex flex-wrap gap-2">
            {node.verificationState === "draft" ? (
              <Button
                type="button"
                variant="tonal"
                size="sm"
                disabled={busy}
                onClick={() => onRequestAction("propose")}
              >
                <Send className="h-3.5 w-3.5" aria-hidden="true" />
                Submit for Review
              </Button>
            ) : null}

            <Button
              type="button"
              size="sm"
              disabled={busy || (node.verificationState === "verified" && !stale)}
              onClick={() => onRequestAction("verified")}
            >
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
              Verify v{node.nodeVersion}
            </Button>

            {node.verificationState !== "needs_review" ? (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={busy}
                onClick={() => onRequestAction("needs_review")}
              >
                <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                Mark Needs Review
              </Button>
            ) : null}

            {node.verificationState !== "deprecated" ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={busy}
                onClick={() => onRequestAction("deprecated")}
              >
                <Ban className="h-3.5 w-3.5" aria-hidden="true" />
                Deprecate
              </Button>
            ) : null}
          </div>
          <p className="flex items-center gap-1.5 text-[11px] text-[var(--md-sys-color-on-surface-variant)]">
            <ShieldCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            Verification is independent of proposal approval and authorization.
          </p>
        </div>

        {/* Verification Audit History */}
        <div className="space-y-2.5 border-t border-[var(--md-sys-color-outline-variant)] pt-4">
          <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-[var(--md-sys-color-on-surface-variant)]">
            <History className="h-3.5 w-3.5" aria-hidden="true" />
            Verification History
          </p>

          {historyLoading ? (
            <p className="text-xs text-[var(--md-sys-color-on-surface-variant)]">
              Loading verification records…
            </p>
          ) : historyError ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--md-sys-shape-corner-small)] border border-[var(--md-sys-color-error)] bg-[var(--md-sys-color-error-container)] px-3 py-2 text-xs text-[var(--md-sys-color-on-error-container)]">
              <span>{formatApiError(historyError)}</span>
              <Button type="button" variant="secondary" size="sm" onClick={onRetryHistory}>
                Retry
              </Button>
            </div>
          ) : history.length === 0 ? (
            <p className="text-xs text-[var(--md-sys-color-on-surface-variant)]">
              No verification transitions recorded for this node yet.
            </p>
          ) : (
            <ol className="space-y-2">
              {history.map((record) => {
                const hashChanged =
                  Boolean(node.contentHash) &&
                  Boolean(record.content_hash) &&
                  record.content_hash !== node.contentHash;
                return (
                  <li
                    key={record.id}
                    className="space-y-1.5 rounded-[var(--md-sys-shape-corner-small)] border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container)] p-3 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-medium text-[var(--md-sys-color-on-surface)]">
                        {formatVerificationAction(record.action)}
                      </span>
                      <span className="font-mono text-[11px] tabular-nums text-[var(--md-sys-color-on-surface-variant)]">
                        v{record.node_version} · {formatTimestamp(record.created_at)}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-[11px] text-[var(--md-sys-color-on-surface-variant)]">
                      <VerificationStateBadge
                        state={normalizeVerificationState(record.from_state)}
                        showStaleIndicator={false}
                      />
                      <span aria-hidden="true">→</span>
                      <VerificationStateBadge
                        state={normalizeVerificationState(record.to_state)}
                        showStaleIndicator={false}
                      />
                      <span className="font-mono">
                        by {record.actor_type} ({shortId(record.actor_id)})
                      </span>
                      {hashChanged ? (
                        <Badge variant="default" className="text-[10px]">
                          Prior content hash
                        </Badge>
                      ) : null}
                    </div>

                    {record.reason ? (
                      <p className="text-[var(--md-sys-color-on-surface-variant)]">
                        {record.reason}
                      </p>
                    ) : null}
                  </li>
                );
              })}
            </ol>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
