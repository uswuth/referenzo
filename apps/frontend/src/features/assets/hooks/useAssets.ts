import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { assetsApi } from "@/services/api/assets.api";
import type { CreateAssetInput } from "@/types/api/assets";
import { assetsKeys } from "../utils/queryKeys";

export function useAssetsListQuery(
  workspaceId: string,
  spaceId: string,
  includeArchived: boolean,
) {
  return useQuery({
    queryKey: assetsKeys.list(workspaceId, spaceId, includeArchived),
    queryFn: ({ signal }) =>
      assetsApi.list(workspaceId, spaceId, { includeArchived }, { signal }),
    enabled: Boolean(workspaceId && spaceId),
  });
}

export function useAssetMutations(workspaceId: string, spaceId: string) {
  const queryClient = useQueryClient();

  const invalidateAssets = async () => {
    await queryClient.invalidateQueries({
      queryKey: assetsKeys.lists(workspaceId, spaceId),
    });
  };

  const createMutation = useMutation({
    mutationFn: (input: CreateAssetInput) =>
      assetsApi.create(workspaceId, spaceId, input),
    onSuccess: invalidateAssets,
  });

  const archiveMutation = useMutation({
    mutationFn: (assetId: string) =>
      assetsApi.archive(workspaceId, spaceId, assetId),
    onSuccess: invalidateAssets,
  });

  const restoreMutation = useMutation({
    mutationFn: (assetId: string) =>
      assetsApi.restore(workspaceId, spaceId, assetId),
    onSuccess: invalidateAssets,
  });

  return {
    createMutation,
    archiveMutation,
    restoreMutation,
  };
}
