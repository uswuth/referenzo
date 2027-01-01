import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { contextGraphKeys } from "@/hooks/context-graph/queryKeys";
import { contextGraphApi } from "@/services/api/contextGraph.api";
import { verificationApi } from "@/services/api/verification.api";
import type {
  DecideVerificationInput,
  ProposeVerificationInput,
} from "@/types/api/verification";
import { verificationKeys } from "../utils/queryKeys";

export function useVerificationQueue(
  workspaceId: string,
  spaceId: string,
  nodeType: string,
) {
  return useQuery({
    queryKey: verificationKeys.queue(workspaceId, spaceId, nodeType),
    queryFn: ({ signal }) =>
      verificationApi.queue(
        workspaceId,
        spaceId,
        { nodeType, limit: 100, offset: 0 },
        { signal },
      ),
    enabled: Boolean(workspaceId && spaceId),
  });
}

export function useVerificationAllNodes(
  workspaceId: string,
  spaceId: string,
  graphId: string,
  enabled: boolean,
) {
  return useQuery({
    queryKey: contextGraphKeys.nodeVerification(workspaceId, spaceId, graphId),
    queryFn: ({ signal }) =>
      contextGraphApi.listNodes(
        workspaceId,
        spaceId,
        graphId,
        { includeArchived: false, limit: 500, offset: 0 },
        { signal },
      ),
    enabled: Boolean(workspaceId && spaceId && graphId && enabled),
  });
}

export function useVerificationHistory(
  workspaceId: string,
  spaceId: string,
  graphId: string,
  nodeId: string,
) {
  return useQuery({
    queryKey: verificationKeys.history(workspaceId, spaceId, graphId, nodeId),
    queryFn: ({ signal }) =>
      verificationApi.history(workspaceId, spaceId, graphId, nodeId, { signal }),
    enabled: Boolean(workspaceId && spaceId && graphId && nodeId),
  });
}

function useInvalidateVerification(
  workspaceId: string,
  spaceId: string,
  graphId: string,
) {
  const queryClient = useQueryClient();
  return async (nodeId: string) => {
    await Promise.all([
      queryClient.invalidateQueries({
        queryKey: verificationKeys.queues(workspaceId, spaceId),
      }),
      queryClient.invalidateQueries({
        queryKey: verificationKeys.history(workspaceId, spaceId, graphId, nodeId),
      }),
      queryClient.invalidateQueries({
        queryKey: contextGraphKeys.nodes(workspaceId, spaceId, graphId),
      }),
    ]);
  };
}

export function useProposeVerification(
  workspaceId: string,
  spaceId: string,
  graphId: string,
) {
  const invalidate = useInvalidateVerification(workspaceId, spaceId, graphId);
  return useMutation({
    mutationFn: ({
      nodeId,
      input,
    }: {
      nodeId: string;
      input: ProposeVerificationInput;
    }) => verificationApi.propose(workspaceId, spaceId, graphId, nodeId, input),
    onSuccess: async (_data, variables) => {
      await invalidate(variables.nodeId);
    },
  });
}

export function useDecideVerification(
  workspaceId: string,
  spaceId: string,
  graphId: string,
) {
  const invalidate = useInvalidateVerification(workspaceId, spaceId, graphId);
  return useMutation({
    mutationFn: ({
      nodeId,
      input,
    }: {
      nodeId: string;
      input: DecideVerificationInput;
    }) => verificationApi.decide(workspaceId, spaceId, graphId, nodeId, input),
    onSuccess: async (_data, variables) => {
      await invalidate(variables.nodeId);
    },
  });
}
