import { ArrowLeft, FileCheck2, RefreshCw, Search } from "lucide-react";
import { useState } from "react";
import { EmptyState, ErrorState } from "@/components/feedback";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { formatApiError } from "@/lib/api";
import type { ContextSpace } from "@/types/api/contextSpaces";
import type { ProposalDTO } from "@/types/api/proposals";
import { ProposalCard } from "../components/ProposalCard";
import {
  ProposalDecisionDialog,
  type ProposalDecisionAction,
} from "../components/ProposalDecisionDialog";
import { ProposalDetailPanel } from "../components/ProposalDetailPanel";
import {
  useProposalMutations,
  useProposalsListQuery,
} from "../hooks/useProposals";
import { useProposalsStore } from "../store/useProposalsStore";

export interface ProposalsPageProps {
  workspaceId: string;
  space: ContextSpace;
  onBack: () => void;
}

const STATUS_FILTERS = [
  { id: "pending", label: "Pending" },
  { id: "approved", label: "Approved" },
  { id: "rejected", label: "Rejected" },
  { id: "cancelled", label: "Cancelled" },
  { id: "all", label: "All" },
] as const;

export function ProposalsPage({
  workspaceId,
  space,
  onBack,
}: ProposalsPageProps) {
  const selectedProposalId = useProposalsStore((s) => s.selectedProposalId);
  const statusFilter = useProposalsStore((s) => s.statusFilter);
  const searchQuery = useProposalsStore((s) => s.searchQuery);
  const setSelectedProposalId = useProposalsStore(
    (s) => s.setSelectedProposalId,
  );
  const setStatusFilter = useProposalsStore((s) => s.setStatusFilter);
  const setSearchQuery = useProposalsStore((s) => s.setSearchQuery);

  const [decisionState, setDecisionState] = useState<{
    open: boolean;
    action: ProposalDecisionAction;
    target: ProposalDTO | null;
  }>({ open: false, action: "approve", target: null });
  const [decisionError, setDecisionError] = useState<string | null>(null);

  const proposalsQuery = useProposalsListQuery(
    workspaceId,
    space.id,
    statusFilter,
  );
  const { approveMutation, rejectMutation, cancelMutation } =
    useProposalMutations(workspaceId, space.id, space.graph.id);

  const items = proposalsQuery.data?.items ?? [];
  const normalizedQuery = searchQuery.trim().toLowerCase();
  const filteredItems = normalizedQuery
    ? items.filter(
        (p) =>
          p.rationale.toLowerCase().includes(normalizedQuery) ||
          p.operation.toLowerCase().includes(normalizedQuery) ||
          p.target_kind.toLowerCase().includes(normalizedQuery) ||
          (typeof p.payload.name === "string" ? p.payload.name : "")
            .toLowerCase()
            .includes(normalizedQuery),
      )
    : items;

  const selectedProposal =
    items.find((p) => p.id === selectedProposalId) ?? null;

  const anyBusy =
    approveMutation.isPending ||
    rejectMutation.isPending ||
    cancelMutation.isPending;

  const openDecision = (
    action: ProposalDecisionAction,
    target: ProposalDTO,
  ) => {
    setDecisionError(null);
    setDecisionState({ open: true, action, target });
  };

  const handleConfirmDecision = (reason: string) => {
    if (!decisionState.target) return;
    setDecisionError(null);
    const args = {
      proposalId: decisionState.target.id,
      input: reason ? { reason } : {},
    };
    const callbacks = {
      onSuccess: () => {
        setDecisionState({ open: false, action: "approve", target: null });
      },
      onError: (err: unknown) => setDecisionError(formatApiError(err)),
    };

    if (decisionState.action === "approve") {
      approveMutation.mutate(args, callbacks);
    } else if (decisionState.action === "reject") {
      rejectMutation.mutate(args, callbacks);
    } else {
      cancelMutation.mutate(args, callbacks);
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={onBack}
              aria-label="Back to Context Spaces"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Spaces
            </Button>
            <span
              aria-hidden="true"
              className="h-4 w-px bg-[var(--md-sys-color-outline-variant)]"
            />
            <span className="truncate font-mono text-xs text-[var(--md-sys-color-on-surface-variant)]">
              {space.name}
            </span>
            {space.status === "archived" ? (
              <Badge variant="default">Space Archived</Badge>
            ) : null}
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-[var(--md-sys-color-on-surface)]">
            Proposals & Human Review
          </h1>
          <p className="text-sm text-[var(--md-sys-color-on-surface-variant)]">
            Review agent-submitted context changes. Canonical graph data remains
            unchanged until an authorized human approves.
          </p>
        </div>

        <Button
          type="button"
          variant="secondary"
          size="sm"
          disabled={proposalsQuery.isFetching}
          onClick={() => void proposalsQuery.refetch()}
        >
          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
          Refresh
        </Button>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Filter proposals by status"
          className="flex flex-wrap items-center gap-1.5"
        >
          {STATUS_FILTERS.map((filter) => (
            <Button
              key={filter.id}
              type="button"
              role="tab"
              aria-selected={statusFilter === filter.id}
              size="sm"
              variant={statusFilter === filter.id ? "tonal" : "ghost"}
              onClick={() => setStatusFilter(filter.id)}
            >
              {filter.label}
            </Button>
          ))}
        </div>

        <div className="relative w-full max-w-xs">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[var(--md-sys-color-on-surface-variant)]"
            aria-hidden="true"
          />
          <Input
            type="search"
            aria-label="Search proposals"
            placeholder="Search rationale, operation…"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-9"
          />
        </div>
      </div>

      {proposalsQuery.isLoading ? (
        <Card>
          <CardContent className="py-10 text-center text-sm text-[var(--md-sys-color-on-surface-variant)]">
            Loading proposals…
          </CardContent>
        </Card>
      ) : proposalsQuery.isError ? (
        <ErrorState
          message={formatApiError(proposalsQuery.error)}
          onRetry={() => void proposalsQuery.refetch()}
        />
      ) : filteredItems.length === 0 ? (
        <EmptyState
          icon={FileCheck2}
          title={
            statusFilter === "pending"
              ? "No pending proposals"
              : "No proposals match this filter"
          }
          description="Proposals submitted by MCP agents and collaborators appear here for human review before changing canonical context."
        />
      ) : (
        <div
          className="grid gap-4"
          style={{ gridTemplateColumns: "repeat(auto-fill, minmax(290px, 1fr))" }}
        >
          {filteredItems.map((proposal) => (
            <ProposalCard
              key={proposal.id}
              proposal={proposal}
              selected={proposal.id === selectedProposal?.id}
              onSelect={(next) => setSelectedProposalId(next.id)}
            />
          ))}
        </div>
      )}

      {selectedProposal ? (
        <ProposalDetailPanel
          proposal={selectedProposal}
          busy={anyBusy}
          onClose={() => setSelectedProposalId("")}
          onApprove={(target) => openDecision("approve", target)}
          onReject={(target) => openDecision("reject", target)}
          onCancel={(target) => openDecision("cancel", target)}
        />
      ) : null}

      <ProposalDecisionDialog
        open={decisionState.open}
        action={decisionState.action}
        proposal={decisionState.target}
        pending={anyBusy}
        errorMessage={decisionError}
        onOpenChange={(open) => {
          if (!open) {
            setDecisionError(null);
            setDecisionState({ open: false, action: "approve", target: null });
          }
        }}
        onConfirm={handleConfirmDecision}
      />
    </div>
  );
}
