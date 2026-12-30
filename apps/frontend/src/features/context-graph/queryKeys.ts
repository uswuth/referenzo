export const contextGraphKeys = {
  all: ["context-graph"] as const,
  nodes: (workspaceId: string, spaceId: string, graphId: string) =>
    [...contextGraphKeys.all, "nodes", workspaceId, spaceId, graphId] as const,
  relationships: (workspaceId: string, spaceId: string, graphId: string) =>
    [...contextGraphKeys.all, "relationships", workspaceId, spaceId, graphId] as const,
  directives: (workspaceId: string, spaceId: string) =>
    [...contextGraphKeys.all, "directives", workspaceId, spaceId] as const,
};
