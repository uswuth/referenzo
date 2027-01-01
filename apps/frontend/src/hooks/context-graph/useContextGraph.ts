import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { contextGraphApi } from "@/services/api/contextGraph.api";
import { directivesApi } from "@/services/api/directives.api";
import type {
  CreateNodeInput,
  CreateRelationshipInput,
  UpdateNodeInput,
} from "@/types/api/contextNodes";
import { contextGraphKeys } from "./queryKeys";

export interface UpdateNodePositionInput {
  id: string;
  position_x: number;
  position_y: number;
}

function roundPosition(value: number): number {
  return Math.round(value * 100) / 100;
}

export function useContextGraphNodesQuery(
  workspaceId: string,
  spaceId: string,
  graphId: string,
) {
  return useQuery({
    queryKey: contextGraphKeys.nodes(workspaceId, spaceId, graphId),
    queryFn: ({ signal }) =>
      contextGraphApi.listNodes(workspaceId, spaceId, graphId, { limit: 500 }, { signal }),
    staleTime: 2 * 60_000,
    refetchOnWindowFocus: false,
  });
}

export function useContextGraphRelationshipsQuery(
  workspaceId: string,
  spaceId: string,
  graphId: string,
) {
  return useQuery({
    queryKey: contextGraphKeys.relationships(workspaceId, spaceId, graphId),
    queryFn: ({ signal }) =>
      contextGraphApi.listRelationships(workspaceId, spaceId, graphId, { signal }),
    staleTime: 2 * 60_000,
    refetchOnWindowFocus: false,
  });
}

export function useContextGraphDirectivesQuery(workspaceId: string, spaceId: string) {
  return useQuery({
    queryKey: contextGraphKeys.directives(workspaceId, spaceId),
    queryFn: ({ signal }) =>
      directivesApi.list(
        workspaceId,
        spaceId,
        {},
        { cancelKey: `GET:directives:${spaceId}`, signal },
      ),
    staleTime: 2 * 60_000,
    refetchOnWindowFocus: false,
  });
}

export function useContextGraphMutations(
  workspaceId: string,
  spaceId: string,
  graphId: string,
) {
  const queryClient = useQueryClient();

  const invalidateGraph = async () => {
    await Promise.all([
      queryClient.invalidateQueries({
        queryKey: contextGraphKeys.nodes(workspaceId, spaceId, graphId),
      }),
      queryClient.invalidateQueries({
        queryKey: contextGraphKeys.relationships(workspaceId, spaceId, graphId),
      }),
    ]);
  };

  const positionMutation = useMutation({
    mutationFn: (input: UpdateNodePositionInput) =>
      contextGraphApi.bulkUpdatePositions(workspaceId, spaceId, graphId, [
        {
          id: input.id,
          position_x: roundPosition(input.position_x),
          position_y: roundPosition(input.position_y),
        },
      ]),
    onMutate: async (input) => {
      const nodesKey = contextGraphKeys.nodes(workspaceId, spaceId, graphId);
      const previous = queryClient.getQueryData(nodesKey);
      const nextX = roundPosition(input.position_x);
      const nextY = roundPosition(input.position_y);
      // Apply the optimistic position synchronously before awaiting cancellation
      // so the dropped node never snaps back to its previous coordinates.
      queryClient.setQueryData(
        nodesKey,
        (old: Awaited<ReturnType<typeof contextGraphApi.listNodes>> | undefined) => {
          if (!old) return old;
          return {
            ...old,
            items: old.items.map((node) =>
              node.id === input.id
                ? { ...node, position_x: nextX, position_y: nextY }
                : node,
            ),
          };
        },
      );
      void queryClient.cancelQueries({ queryKey: nodesKey });
      return { previous, nodesKey };
    },
    onError: (_err, _input, context) => {
      if (context?.previous) {
        queryClient.setQueryData(context.nodesKey, context.previous);
      }
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: contextGraphKeys.nodes(workspaceId, spaceId, graphId),
      });
    },
  });

  const bulkPositionsMutation = useMutation({
    mutationFn: (inputs: UpdateNodePositionInput[]) =>
      contextGraphApi.bulkUpdatePositions(
        workspaceId,
        spaceId,
        graphId,
        inputs.map((item) => ({
          id: item.id,
          position_x: roundPosition(item.position_x),
          position_y: roundPosition(item.position_y),
        })),
      ),
    onMutate: async (inputs) => {
      const nodesKey = contextGraphKeys.nodes(workspaceId, spaceId, graphId);
      const previous = queryClient.getQueryData(nodesKey);
      const byId = new Map(
        inputs.map((item) => [
          item.id,
          { x: roundPosition(item.position_x), y: roundPosition(item.position_y) },
        ]),
      );
      queryClient.setQueryData(
        nodesKey,
        (old: Awaited<ReturnType<typeof contextGraphApi.listNodes>> | undefined) => {
          if (!old) return old;
          return {
            ...old,
            items: old.items.map((node) => {
              const next = byId.get(node.id);
              return next ? { ...node, position_x: next.x, position_y: next.y } : node;
            }),
          };
        },
      );
      void queryClient.cancelQueries({ queryKey: nodesKey });
      return { previous, nodesKey };
    },
    onError: (_err, _inputs, context) => {
      if (context?.previous) {
        queryClient.setQueryData(context.nodesKey, context.previous);
      }
    },
  });

  const createRootMutation = useMutation({
    mutationFn: (input: CreateNodeInput) =>
      contextGraphApi.createRoot(workspaceId, spaceId, graphId, input),
    onSuccess: invalidateGraph,
  });

  const createChildMutation = useMutation({
    mutationFn: ({ parentId, input }: { parentId: string; input: CreateNodeInput }) =>
      contextGraphApi.createChild(workspaceId, spaceId, graphId, parentId, input),
    onSuccess: invalidateGraph,
  });

  const updateNodeMutation = useMutation({
    mutationFn: ({ nodeId, input }: { nodeId: string; input: UpdateNodeInput }) =>
      contextGraphApi.update(workspaceId, spaceId, graphId, nodeId, input),
    onSuccess: invalidateGraph,
  });

  const archiveNodeMutation = useMutation({
    mutationFn: (nodeId: string) =>
      contextGraphApi.archive(workspaceId, spaceId, graphId, nodeId),
    onSuccess: invalidateGraph,
  });

  const createRelationshipMutation = useMutation({
    mutationFn: (input: CreateRelationshipInput) =>
      contextGraphApi.createRelationship(workspaceId, spaceId, graphId, input),
    onSuccess: invalidateGraph,
  });

  const deleteRelationshipMutation = useMutation({
    mutationFn: (relId: string) =>
      contextGraphApi.deleteRelationship(workspaceId, spaceId, graphId, relId),
    onSuccess: invalidateGraph,
  });

  return {
    positionMutation,
    bulkPositionsMutation,
    createRootMutation,
    createChildMutation,
    updateNodeMutation,
    archiveNodeMutation,
    createRelationshipMutation,
    deleteRelationshipMutation,
  };
}
