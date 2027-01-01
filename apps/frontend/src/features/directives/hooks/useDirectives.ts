import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { contextGraphKeys } from "@/hooks/context-graph/queryKeys";
import { directivesApi } from "@/services/api/directives.api";
import type {
  CreateDirectiveInput,
  UpdateDirectiveInput,
  UpdateMasterNodeInput,
} from "@/types/api/directives";
import { directivesKeys } from "../utils/queryKeys";

export function useDirectivesListQuery(
  workspaceId: string,
  spaceId: string,
  includeArchived: boolean,
) {
  return useQuery({
    queryKey: directivesKeys.list(workspaceId, spaceId, includeArchived),
    queryFn: ({ signal }) =>
      directivesApi.list(workspaceId, spaceId, { includeArchived }, { signal }),
    enabled: Boolean(workspaceId && spaceId),
  });
}

export function useMasterNodeQuery(
  workspaceId: string,
  spaceId: string,
  graphId: string,
  masterNodeId: string,
) {
  return useQuery({
    queryKey: directivesKeys.masterNode(workspaceId, spaceId, graphId, masterNodeId),
    queryFn: ({ signal }) =>
      directivesApi.getMasterNode(workspaceId, spaceId, graphId, masterNodeId, { signal }),
    enabled: Boolean(workspaceId && spaceId && graphId && masterNodeId),
  });
}

export function useDirectiveMutations(
  workspaceId: string,
  spaceId: string,
  graphId: string,
) {
  const queryClient = useQueryClient();

  const invalidateSpaceGraph = async () => {
    await Promise.all([
      queryClient.invalidateQueries({
        queryKey: directivesKeys.lists(workspaceId, spaceId),
      }),
      queryClient.invalidateQueries({
        queryKey: contextGraphKeys.directives(workspaceId, spaceId),
      }),
      queryClient.invalidateQueries({
        queryKey: contextGraphKeys.nodes(workspaceId, spaceId, graphId),
      }),
    ]);
  };

  const createMutation = useMutation({
    mutationFn: (input: CreateDirectiveInput) =>
      directivesApi.create(workspaceId, spaceId, input),
    onSuccess: async () => {
      await invalidateSpaceGraph();
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({
      directiveId,
      input,
    }: {
      directiveId: string;
      input: UpdateDirectiveInput;
    }) => directivesApi.update(workspaceId, spaceId, directiveId, input),
    onSuccess: async () => {
      await invalidateSpaceGraph();
    },
  });

  const archiveMutation = useMutation({
    mutationFn: (directiveId: string) =>
      directivesApi.archive(workspaceId, spaceId, directiveId),
    onSuccess: async () => {
      await invalidateSpaceGraph();
    },
  });

  const restoreMutation = useMutation({
    mutationFn: (directiveId: string) =>
      directivesApi.restore(workspaceId, spaceId, directiveId),
    onSuccess: async () => {
      await invalidateSpaceGraph();
    },
  });

  const updateMasterNodeMutation = useMutation({
    mutationFn: ({
      masterNodeId,
      input,
    }: {
      masterNodeId: string;
      input: UpdateMasterNodeInput;
    }) =>
      directivesApi.updateMasterNode(
        workspaceId,
        spaceId,
        graphId,
        masterNodeId,
        input,
      ),
    onSuccess: async (_updated, variables) => {
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: directivesKeys.masterNode(
            workspaceId,
            spaceId,
            graphId,
            variables.masterNodeId,
          ),
        }),
        queryClient.invalidateQueries({
          queryKey: contextGraphKeys.nodes(workspaceId, spaceId, graphId),
        }),
      ]);
    },
  });

  return {
    createMutation,
    updateMutation,
    archiveMutation,
    restoreMutation,
    updateMasterNodeMutation,
  };
}
