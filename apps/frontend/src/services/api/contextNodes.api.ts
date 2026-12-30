import { apiRequest, type RequestOptions } from "@/lib/api";
import {
  contextNodeSchema,
  contextRelationshipSchema,
} from "@/lib/contextGraphApi";
import type {
  CreateNodeInput,
  CreateRelationshipInput,
  UpdateNodeInput,
  UpdateRelationshipInput,
} from "@/types/api/contextNodes";

function graphBase(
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

export const contextNodesApi = {
  createRoot: (
    workspaceId: string,
    spaceId: string,
    graphId: string,
    input: CreateNodeInput,
    options?: RequestOptions,
  ) =>
    apiRequest(
      "POST",
      `${graphBase(workspaceId, spaceId, graphId)}/nodes`,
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
      `${graphBase(workspaceId, spaceId, graphId)}/nodes/${encodeURIComponent(parentId)}/children`,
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
      `${graphBase(workspaceId, spaceId, graphId)}/nodes/${encodeURIComponent(nodeId)}`,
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
      `${graphBase(workspaceId, spaceId, graphId)}/nodes/${encodeURIComponent(nodeId)}`,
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
      `${graphBase(workspaceId, spaceId, graphId)}/relationships`,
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
      `${graphBase(workspaceId, spaceId, graphId)}/relationships/${encodeURIComponent(relId)}`,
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
      `${graphBase(workspaceId, spaceId, graphId)}/relationships/${encodeURIComponent(relId)}`,
      contextRelationshipSchema,
      undefined,
      options,
    ),
};
