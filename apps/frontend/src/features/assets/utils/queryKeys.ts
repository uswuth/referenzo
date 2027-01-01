export const assetsKeys = {
  all: ["assets"] as const,
  lists: (workspaceId: string, spaceId: string) =>
    [...assetsKeys.all, "list", workspaceId, spaceId] as const,
  list: (workspaceId: string, spaceId: string, includeArchived: boolean) =>
    [...assetsKeys.lists(workspaceId, spaceId), includeArchived] as const,
  detail: (workspaceId: string, spaceId: string, assetId: string) =>
    [...assetsKeys.all, "detail", workspaceId, spaceId, assetId] as const,
};
