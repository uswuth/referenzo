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
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: contextGraphKeys.nodes(workspaceId, spaceId, graphId),
      });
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
    createRootMutation,
    createChildMutation,
    updateNodeMutation,
    archiveNodeMutation,
    createRelationshipMutation,
    deleteRelationshipMutation,
  };
}
