export const proposalsKeys = {
  all: ["proposals"] as const,
  lists: (workspaceId: string, spaceId: string) =>
    [...proposalsKeys.all, "list", workspaceId, spaceId] as const,
  list: (workspaceId: string, spaceId: string, status: string) =>
    [...proposalsKeys.lists(workspaceId, spaceId), status] as const,
  detail: (workspaceId: string, spaceId: string, proposalId: string) =>
    [...proposalsKeys.all, "detail", workspaceId, spaceId, proposalId] as const,
};
