import { useState } from "react";
import { ArrowLeft, RefreshCw, Search, ShieldCheck } from "lucide-react";
import { EmptyState, ErrorState } from "@/components/feedback";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { formatApiError } from "@/lib/api";
import type { ContextNodeDTO } from "@/types/api/contextNodes";
import type { ContextSpace } from "@/types/api/contextSpaces";
import { normalizeVerificationState } from "@/lib/verification/verificationState";
import type { VerificationQueueItemDTO } from "@/types/api/verification";
import {
  VerificationDecisionDialog,
  type VerificationDialogAction,
} from "../components/VerificationDecisionDialog";
import {
  VerificationDetailPanel,
  type VerificationDetailNode,
} from "../components/VerificationDetailPanel";
import {
  VerificationNodeCard,
  type VerificationNodeItem,
} from "../components/VerificationNodeCard";
import {
  useDecideVerification,
  useProposeVerification,
  useVerificationAllNodes,
  useVerificationHistory,
  useVerificationQueue,
} from "../hooks/useVerification";
import { useVerificationStore } from "../store/useVerificationStore";

export interface VerificationPageProps {
  workspaceId: string;
  space: ContextSpace;
  onBack: () => void;
}

const NODE_TYPE_OPTIONS = [
  "all",
  "requirement",
  "documentation",
  "design",
  "rule",
  "reference",
  "feature",
] as const;

const STATE_FILTER_OPTIONS = [
  { value: "all", label: "All states" },
  { value: "draft", label: "Draft" },
  { value: "needs_review", label: "Needs Review" },
  { value: "verified", label: "Verified" },
  { value: "deprecated", label: "Deprecated" },
] as const;

function formatShortDate(iso: string): string {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleDateString(undefined, { dateStyle: "medium" });
}

function queueItemToCard(item: VerificationQueueItemDTO): VerificationNodeItem {
  return {
    nodeId: item.node_id,
    graphId: item.graph_id,
    name: item.name,
    slug: item.slug,
    nodeType: item.node_type,
    summary: item.summary,
    directiveName: item.directive_name,
    isMasterNode: item.is_master_node,
    nodeVersion: item.node_version,
    verifiedVersion: item.verified_version,
    contentHash: item.content_hash,
    verificationState: item.verification_state,
    subtitleDate: `Pending since ${formatShortDate(item.pending_since)}`,
  };
}

function nodeToCard(node: ContextNodeDTO): VerificationNodeItem {
  const state = normalizeVerificationState(node.verification_state);
  return {
    nodeId: node.id,
    graphId: node.graph_id,
    name: node.name,
    slug: node.slug,
    nodeType: node.node_type,
    summary: node.summary,
    isMasterNode: node.is_master_node,
    nodeVersion: node.node_version,
    verifiedVersion: node.verified_version,
    contentHash: node.content_hash,
    verificationState: state,
    subtitleDate: `Updated ${formatShortDate(node.updated_at)}`,
  };
}

export function VerificationPage({
  workspaceId,
  space,
  onBack,
}: VerificationPageProps) {
  const activeTab = useVerificationStore((s) => s.activeTab);
  const stateFilter = useVerificationStore((s) => s.stateFilter);
  const nodeTypeFilter = useVerificationStore((s) => s.nodeTypeFilter);
  const searchQuery = useVerificationStore((s) => s.searchQuery);
  const selectedNodeId = useVerificationStore((s) => s.selectedNodeId);
  const setActiveTab = useVerificationStore((s) => s.setActiveTab);
  const setStateFilter = useVerificationStore((s) => s.setStateFilter);
  const setNodeTypeFilter = useVerificationStore((s) => s.setNodeTypeFilter);
  const setSearchQuery = useVerificationStore((s) => s.setSearchQuery);
  const setSelectedNodeId = useVerificationStore((s) => s.setSelectedNodeId);

  const [dialogAction, setDialogAction] = useState<VerificationDialogAction | null>(null);
  const [mutationError, setMutationError] = useState<string | null>(null);

  const graphId = space.graph.id;
  const queueQuery = useVerificationQueue(workspaceId, space.id, nodeTypeFilter);
  const allNodesQuery = useVerificationAllNodes(
    workspaceId,
    space.id,
    graphId,
    activeTab === "all",
  );
  const historyQuery = useVerificationHistory(
    workspaceId,
    space.id,
    graphId,
    selectedNodeId,
  );
  const proposeMutation = useProposeVerification(workspaceId, space.id, graphId);
  const decideMutation = useDecideVerification(workspaceId, space.id, graphId);

  const queueItems = queueQuery.data?.items ?? [];
  const allNodes = allNodesQuery.data?.items ?? [];
  const normalizedSearch = searchQuery.trim().toLowerCase();

  const visibleCards: VerificationNodeItem[] =
    activeTab === "queue"
      ? queueItems
          .filter((item) => {
            if (!normalizedSearch) return true;
            return (
              item.name.toLowerCase().includes(normalizedSearch) ||
              item.slug.toLowerCase().includes(normalizedSearch) ||
              item.summary.toLowerCase().includes(normalizedSearch) ||
              (item.directive_name ?? "").toLowerCase().includes(normalizedSearch)
            );
          })
          .map(queueItemToCard)
      : allNodes
          .filter((node) => {
            const state = normalizeVerificationState(node.verification_state);
            if (stateFilter !== "all" && state !== stateFilter) return false;
            if (nodeTypeFilter !== "all" && node.node_type !== nodeTypeFilter) {
              return false;
            }
            if (!normalizedSearch) return true;
            return (
              node.name.toLowerCase().includes(normalizedSearch) ||
              node.slug.toLowerCase().includes(normalizedSearch) ||
              node.summary.toLowerCase().includes(normalizedSearch)
            );
          })
          .map(nodeToCard);

  let selectedDetail: VerificationDetailNode | null = null;
  if (selectedNodeId) {
    if (activeTab === "queue") {
      const match = queueItems.find((i) => i.node_id === selectedNodeId);
      if (match) {
        selectedDetail = {
          nodeId: match.node_id,
          graphId: match.graph_id,
          name: match.name,
          slug: match.slug,
          nodeType: match.node_type,
          summary: match.summary,
          directiveName: match.directive_name,
          isMasterNode: match.is_master_node,
          nodeVersion: match.node_version,
          verifiedVersion: match.verified_version,
          contentHash: match.content_hash,
          verificationState: match.verification_state,
          pendingSince: match.pending_since,
          latestProvenance: match.latest_provenance,
        };
      }
    } else {
      const match = allNodes.find((n) => n.id === selectedNodeId);
      if (match) {
        selectedDetail = {
          nodeId: match.id,
          graphId: match.graph_id,
          name: match.name,
          slug: match.slug,
          nodeType: match.node_type,
          summary: match.summary,
          isMasterNode: match.is_master_node,
          nodeVersion: match.node_version,
          verifiedVersion: match.verified_version,
          contentHash: match.content_hash,
          verificationState: normalizeVerificationState(match.verification_state),
          createdBy: match.created_by,
          createdByType: match.created_by_type,
        };
      }
    }
  }

  const activeQuery = activeTab === "queue" ? queueQuery : allNodesQuery;
  const anyBusy = proposeMutation.isPending || decideMutation.isPending;

  const handleConfirmDecision = (reason: string) => {
    if (!selectedDetail || !dialogAction) return;
    setMutationError(null);
    const onSuccess = () => {
      setDialogAction(null);
      setMutationError(null);
    };
    const onError = (err: unknown) => {
      setMutationError(formatApiError(err));
    };

    if (dialogAction === "propose") {
      proposeMutation.mutate(
        {
          nodeId: selectedDetail.nodeId,
          input: reason ? { reason } : {},
        },
        { onSuccess, onError },
      );
    } else {
      decideMutation.mutate(
        {
          nodeId: selectedDetail.nodeId,
          input: reason
            ? { to_state: dialogAction, reason }
            : { to_state: dialogAction },
        },
        { onSuccess, onError },
      );
    }
  };

  const handleRefresh = () => {
    void queueQuery.refetch();
    if (activeTab === "all") void allNodesQuery.refetch();
    if (selectedNodeId) void historyQuery.refetch();
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" variant="ghost" size="sm" onClick={onBack}>
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              Back to Spaces
            </Button>
            <Badge variant="default" className="font-mono text-[10px]">
              /{space.slug}
            </Badge>
          </div>
          <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight text-[var(--md-sys-color-on-surface)]">
            <ShieldCheck className="h-6 w-6 text-[var(--md-sys-color-primary)]" aria-hidden="true" />
            Verification
          </h1>
          <p className="text-sm text-[var(--md-sys-color-on-surface-variant)]">
            Independent lifecycle tracking for Draft, Needs Review, Verified, and
            Deprecated context nodes. Semantic edits automatically invalidate verified
            nodes back to Needs Review.
          </p>
        </div>

        <Button
          type="button"
          variant="secondary"
          size="sm"
          disabled={activeQuery.isFetching}
          onClick={handleRefresh}
        >
          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
          Refresh
        </Button>
      </div>

      {/* View Switcher & Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Verification views"
          className="inline-flex rounded-[var(--md-sys-shape-corner-full)] border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-low)] p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "queue"}
            onClick={() => setActiveTab("queue")}
            className={
              activeTab === "queue"
                ? "rounded-[var(--md-sys-shape-corner-full)] bg-[var(--md-sys-color-secondary-container)] px-3.5 py-1.5 text-xs font-semibold text-[var(--md-sys-color-on-secondary-container)] transition-colors"
                : "rounded-[var(--md-sys-shape-corner-full)] px-3.5 py-1.5 text-xs font-medium text-[var(--md-sys-color-on-surface-variant)] transition-colors hover:text-[var(--md-sys-color-on-surface)]"
            }
          >
            Review Queue
            {typeof queueQuery.data?.total === "number" ? (
              <span className="ml-1.5 font-mono tabular-nums">
                ({queueQuery.data.total})
              </span>
            ) : null}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "all"}
            onClick={() => setActiveTab("all")}
            className={
              activeTab === "all"
                ? "rounded-[var(--md-sys-shape-corner-full)] bg-[var(--md-sys-color-secondary-container)] px-3.5 py-1.5 text-xs font-semibold text-[var(--md-sys-color-on-secondary-container)] transition-colors"
                : "rounded-[var(--md-sys-shape-corner-full)] px-3.5 py-1.5 text-xs font-medium text-[var(--md-sys-color-on-surface-variant)] transition-colors hover:text-[var(--md-sys-color-on-surface)]"
            }
          >
            All Nodes
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-full min-w-[200px] sm:w-64">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[var(--md-sys-color-on-surface-variant)]"
              aria-hidden="true"
            />
            <Input
              type="search"
              aria-label="Search nodes for verification"
              placeholder="Search name, slug, or summary…"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-9"
            />
          </div>

          <select
            aria-label="Filter by node type"
            value={nodeTypeFilter}
            onChange={(e) => setNodeTypeFilter(e.target.value)}
            className="h-9 rounded-[var(--md-sys-shape-corner-small)] border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-low)] px-3 text-xs text-[var(--md-sys-color-on-surface)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--md-sys-color-focus-ring)]"
          >
            {NODE_TYPE_OPTIONS.map((type) => (
              <option key={type} value={type}>
                {type === "all" ? "All types" : type}
              </option>
            ))}
          </select>

          {activeTab === "all" ? (
            <select
              aria-label="Filter by verification state"
              value={stateFilter}
              onChange={(e) =>
                setStateFilter(e.target.value as typeof stateFilter)
              }
              className="h-9 rounded-[var(--md-sys-shape-corner-small)] border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-low)] px-3 text-xs text-[var(--md-sys-color-on-surface)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--md-sys-color-focus-ring)]"
            >
              {STATE_FILTER_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          ) : null}
        </div>
      </div>

      {/* Main Content */}
      {activeQuery.isLoading ? (
        <Card>
          <CardContent className="py-10 text-center text-sm text-[var(--md-sys-color-on-surface-variant)]">
            {activeTab === "queue"
              ? "Loading Needs Review queue…"
              : "Loading Context Space nodes…"}
          </CardContent>
        </Card>
      ) : activeQuery.isError ? (
        <ErrorState
          message={formatApiError(activeQuery.error)}
          onRetry={handleRefresh}
        />
      ) : visibleCards.length === 0 ? (
        <EmptyState
          icon={ShieldCheck}
          title={
            activeTab === "queue"
              ? "Review queue is clear"
              : "No nodes match your filters"
          }
          description={
            activeTab === "queue"
              ? "No active nodes are currently awaiting human verification. Switch to All Nodes to inspect draft, verified, or deprecated nodes."
              : "Try clearing your search or switching verification state filters."
          }
          action={
            activeTab === "queue" ? (
              <Button
                type="button"
                variant="tonal"
                size="sm"
                onClick={() => setActiveTab("all")}
              >
                Browse All Nodes
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)]">
          <div className="space-y-2.5">
            {visibleCards.map((item) => (
              <VerificationNodeCard
                key={item.nodeId}
                item={item}
                selected={item.nodeId === selectedNodeId}
                onSelect={(next) => {
                  setMutationError(null);
                  setSelectedNodeId(next.nodeId);
                }}
              />
            ))}
          </div>

          <div className="lg:sticky lg:top-4 lg:self-start">
            {selectedDetail ? (
              <VerificationDetailPanel
                node={selectedDetail}
                history={historyQuery.data ?? []}
                historyLoading={historyQuery.isLoading}
                historyError={historyQuery.error}
                busy={anyBusy}
                onRetryHistory={() => void historyQuery.refetch()}
                onRequestAction={(action) => {
                  setMutationError(null);
                  setDialogAction(action);
                }}
                onClose={() => setSelectedNodeId("")}
              />
            ) : (
              <Card className="border-dashed border-[var(--md-sys-color-outline-variant)]">
                <CardContent className="flex flex-col items-center gap-2 py-12 text-center">
                  <ShieldCheck
                    className="h-7 w-7 text-[var(--md-sys-color-on-surface-variant)]"
                    aria-hidden="true"
                  />
                  <p className="text-sm font-medium text-[var(--md-sys-color-on-surface)]">
                    Select a node to inspect verification
                  </p>
                  <p className="max-w-sm text-xs text-[var(--md-sys-color-on-surface-variant)]">
                    Compare authorship, last verified version, content hash, provenance,
                    and full transition history before recording a decision.
                  </p>
                </CardContent>
              </Card>
            )}
          </div>
        </div>
      )}

      <VerificationDecisionDialog
        open={Boolean(dialogAction && selectedDetail)}
        action={dialogAction}
        nodeName={selectedDetail?.name ?? ""}
        nodeVersion={selectedDetail?.nodeVersion ?? 1}
        pending={anyBusy}
        errorMessage={mutationError}
        onOpenChange={(open) => {
          if (!open) {
            setDialogAction(null);
            setMutationError(null);
          }
        }}
        onConfirm={handleConfirmDecision}
      />
    </div>
  );
}
