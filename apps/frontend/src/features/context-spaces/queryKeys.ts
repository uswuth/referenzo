export const contextSpacesKeys = {
  all: ["context-spaces"] as const,
  lists: (workspaceId: string) => [...contextSpacesKeys.all, "list", workspaceId] as const,
  list: (workspaceId: string, includeArchived: boolean) =>
    [...contextSpacesKeys.lists(workspaceId), { includeArchived }] as const,
  detail: (workspaceId: string, spaceId: string) =>
    [...contextSpacesKeys.all, "detail", workspaceId, spaceId] as const,
};
