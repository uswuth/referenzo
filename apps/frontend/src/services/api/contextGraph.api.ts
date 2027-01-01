import { apiRequest, type RequestOptions } from "@/lib/api";
import {
  bulkPositionsResultSchema,
  contextNodePageSchema,
  contextNodeSchema,
  contextRelationshipSchema,
  type CreateNodeInput,
  type CreateRelationshipInput,
  type NodePositionUpdate,
  type UpdateNodeInput,
  type UpdateRelationshipInput,
} from "@/types/api/contextNodes";

function graphBasePath(
  workspaceId: string,
  spaceId: string,
  graphId: string,
): string {
  return `/workspaces/${encodeURIComponent(workspaceId)}/context-spaces/${encodeURIComponent(spaceId)}/graphs/${encodeURIComponent(graphId)}`;
}

function compact<T extends Record<string, unknown>>(obj: T): Partial<T> {
  const out: Partial<T> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined && v !== "") {
      out[k as keyof T] = v as T[keyof T];
    }
  }
  return out;
}

export const contextGraphApi = {
  listNodes: (
    workspaceId: string,
    spaceId: string,
    graphId: string,
    params: { includeArchived?: boolean; limit?: number; offset?: number } = {},
    options?: RequestOptions,
  ) => {
    const qs = new URLSearchParams();
    if (params.includeArchived) qs.set("include_archived", "true");
    qs.set("limit", String(params.limit ?? 500));
    qs.set("offset", String(params.offset ?? 0));
    return apiRequest(
      "GET",
      `${graphBasePath(workspaceId, spaceId, graphId)}/nodes?${qs.toString()}`,
      contextNodePageSchema,
      undefined,
      { cancelKey: `GET:graph-nodes:${graphId}`, ...options },
    );
  },

  bulkUpdatePositions: (
    workspaceId: string,
    spaceId: string,
    graphId: string,
    nodes: NodePositionUpdate[],
    options?: RequestOptions,
  ) =>
    apiRequest(
      "PATCH",
      `${graphBasePath(workspaceId, spaceId, graphId)}/nodes/positions`,
      bulkPositionsResultSchema,
      { nodes },
      options,
    ),

  listRelationships: (
    workspaceId: string,
    spaceId: string,
    graphId: string,
    options?: RequestOptions,
  ) =>
    apiRequest(
      "GET",
      `${graphBasePath(workspaceId, spaceId, graphId)}/relationships`,
      contextRelationshipSchema.array(),
      undefined,
      { cancelKey: `GET:graph-relationships:${graphId}`, ...options },
    ),

  createRoot: (
    workspaceId: string,
    spaceId: string,
    graphId: string,
    input: CreateNodeInput,
    options?: RequestOptions,
  ) =>
    apiRequest(
      "POST",
      `${graphBasePath(workspaceId, spaceId, graphId)}/nodes`,
      contextNodeSchema,
      compact(input),
      options,
    ),

  createChild: (
    workspaceId: string,
    spaceId: string,
    graphId: string,
    parentId: string,
    input: CreateNodeInput,
    options?: RequestOptions,
  ) =>
    apiRequest(
      "POST",
      `${graphBasePath(workspaceId, spaceId, graphId)}/nodes/${encodeURIComponent(parentId)}/children`,
      contextNodeSchema,
      compact(input),
      options,
    ),

  update: (
    workspaceId: string,
    spaceId: string,
    graphId: string,
    nodeId: string,
    input: UpdateNodeInput,
    options?: RequestOptions,
  ) =>
    apiRequest(
      "PATCH",
      `${graphBasePath(workspaceId, spaceId, graphId)}/nodes/${encodeURIComponent(nodeId)}`,
      contextNodeSchema,
      input,
      options,
    ),

  archive: (
    workspaceId: string,
    spaceId: string,
    graphId: string,
    nodeId: string,
    options?: RequestOptions,
  ) =>
    apiRequest(
      "DELETE",
      `${graphBasePath(workspaceId, spaceId, graphId)}/nodes/${encodeURIComponent(nodeId)}`,
      contextNodeSchema,
      undefined,
      options,
    ),

  createRelationship: (
    workspaceId: string,
    spaceId: string,
    graphId: string,
    input: CreateRelationshipInput,
    options?: RequestOptions,
  ) =>
    apiRequest(
      "POST",
      `${graphBasePath(workspaceId, spaceId, graphId)}/relationships`,
      contextRelationshipSchema,
      compact(input),
      options,
    ),

  updateRelationship: (
    workspaceId: string,
    spaceId: string,
    graphId: string,
    relId: string,
    input: UpdateRelationshipInput,
    options?: RequestOptions,
  ) =>
    apiRequest(
      "PATCH",
      `${graphBasePath(workspaceId, spaceId, graphId)}/relationships/${encodeURIComponent(relId)}`,
      contextRelationshipSchema,
      input,
      options,
    ),

  deleteRelationship: (
    workspaceId: string,
    spaceId: string,
    graphId: string,
    relId: string,
    options?: RequestOptions,
  ) =>
    apiRequest(
      "DELETE",
      `${graphBasePath(workspaceId, spaceId, graphId)}/relationships/${encodeURIComponent(relId)}`,
      contextRelationshipSchema,
      undefined,
      options,
    ),
};
