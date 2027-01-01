import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { contextGraphKeys } from "@/hooks/context-graph/queryKeys";
import { contextSpacesKeys } from "@/hooks/context-spaces/queryKeys";
import { proposalsApi } from "@/services/api/proposals.api";
import type { ProposalDecisionInput } from "@/types/api/proposals";
import { proposalsKeys } from "../utils/queryKeys";

export function useProposalsListQuery(
  workspaceId: string,
  spaceId: string,
  statusFilter: string,
) {
  return useQuery({
    queryKey: proposalsKeys.list(workspaceId, spaceId, statusFilter),
    queryFn: ({ signal }) =>
      proposalsApi.list(
        workspaceId,
        spaceId,
        { status: statusFilter },
        { signal },
      ),
    enabled: Boolean(workspaceId && spaceId),
  });
}

export function useProposalMutations(
  workspaceId: string,
  spaceId: string,
  graphId: string,
) {
  const queryClient = useQueryClient();

  const invalidateAfterApproval = async () => {
    await Promise.all([
      queryClient.invalidateQueries({
        queryKey: proposalsKeys.lists(workspaceId, spaceId),
      }),
      queryClient.invalidateQueries({
        queryKey: contextGraphKeys.nodes(workspaceId, spaceId, graphId),
      }),
      queryClient.invalidateQueries({
        queryKey: contextGraphKeys.relationships(workspaceId, spaceId, graphId),
      }),
      queryClient.invalidateQueries({
        queryKey: contextSpacesKeys.lists(workspaceId),
      }),
    ]);
  };

  const invalidateListsOnly = async () => {
    await queryClient.invalidateQueries({
      queryKey: proposalsKeys.lists(workspaceId, spaceId),
    });
  };

  const approveMutation = useMutation({
    mutationFn: ({
      proposalId,
      input,
    }: {
      proposalId: string;
      input?: ProposalDecisionInput;
    }) => proposalsApi.approve(workspaceId, spaceId, proposalId, input),
    onSuccess: invalidateAfterApproval,
  });

  const rejectMutation = useMutation({
    mutationFn: ({
      proposalId,
      input,
    }: {
      proposalId: string;
      input?: ProposalDecisionInput;
    }) => proposalsApi.reject(workspaceId, spaceId, proposalId, input),
    onSuccess: invalidateListsOnly,
  });

  const cancelMutation = useMutation({
    mutationFn: ({
      proposalId,
      input,
    }: {
      proposalId: string;
      input?: ProposalDecisionInput;
    }) => proposalsApi.cancel(workspaceId, spaceId, proposalId, input),
    onSuccess: invalidateListsOnly,
  });

  return {
    approveMutation,
    rejectMutation,
    cancelMutation,
  };
}
