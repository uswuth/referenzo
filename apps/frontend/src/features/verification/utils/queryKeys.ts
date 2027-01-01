export const verificationKeys = {
  all: ["verification"] as const,
  queues: (workspaceId: string, spaceId: string) =>
    [...verificationKeys.all, "queue", workspaceId, spaceId] as const,
  queue: (workspaceId: string, spaceId: string, nodeType: string) =>
    [...verificationKeys.queues(workspaceId, spaceId), nodeType] as const,
  history: (workspaceId: string, spaceId: string, graphId: string, nodeId: string) =>
    [...verificationKeys.all, "history", workspaceId, spaceId, graphId, nodeId] as const,
};
