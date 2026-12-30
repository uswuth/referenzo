export const directivesKeys = {
  all: ["directives"] as const,
  lists: (workspaceId: string, spaceId: string) =>
    [...directivesKeys.all, "list", workspaceId, spaceId] as const,
  list: (workspaceId: string, spaceId: string, includeArchived: boolean) =>
    [...directivesKeys.lists(workspaceId, spaceId), includeArchived] as const,
  detail: (workspaceId: string, spaceId: string, directiveId: string) =>
    [...directivesKeys.all, "detail", workspaceId, spaceId, directiveId] as const,
  masterNode: (workspaceId: string, spaceId: string, graphId: string, masterNodeId: string) =>
    [...directivesKeys.all, "master-node", workspaceId, spaceId, graphId, masterNodeId] as const,
};
