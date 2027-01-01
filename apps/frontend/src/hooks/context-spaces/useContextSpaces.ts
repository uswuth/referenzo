import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { contextSpacesApi } from "@/services/api/contextSpaces.api";
import type { CreateContextSpaceInput } from "@/types/api/contextSpaces";
import { contextSpacesKeys } from "./queryKeys";

export function useContextSpacesListQuery(workspaceId: string, includeArchived: boolean) {
  return useQuery({
    queryKey: contextSpacesKeys.list(workspaceId, includeArchived),
    queryFn: ({ signal }) =>
      contextSpacesApi.list(workspaceId, { includeArchived }, { signal }),
    enabled: Boolean(workspaceId),
  });
}

export function useContextSpaceMutations(workspaceId: string) {
  const queryClient = useQueryClient();

  const invalidateSpaces = async () => {
    if (!workspaceId) return;
    await queryClient.invalidateQueries({
      queryKey: contextSpacesKeys.lists(workspaceId),
    });
  };

  const createMutation = useMutation({
    mutationFn: (values: CreateContextSpaceInput) =>
      contextSpacesApi.create(workspaceId, values),
    onSuccess: invalidateSpaces,
  });

  const updateMutation = useMutation({
    mutationFn: ({
      spaceId,
      values,
    }: {
      spaceId: string;
      values: CreateContextSpaceInput;
    }) => contextSpacesApi.update(workspaceId, spaceId, values),
    onSuccess: invalidateSpaces,
  });

  const archiveMutation = useMutation({
    mutationFn: (spaceId: string) => contextSpacesApi.archive(workspaceId, spaceId),
    onSuccess: invalidateSpaces,
  });

  const restoreMutation = useMutation({
    mutationFn: (spaceId: string) => contextSpacesApi.restore(workspaceId, spaceId),
    onSuccess: invalidateSpaces,
  });

  return {
    createMutation,
    updateMutation,
    archiveMutation,
    restoreMutation,
  };
}
