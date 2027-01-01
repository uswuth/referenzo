import { z } from "zod";
import { apiRequest, type RequestOptions } from "@/lib/api";
import { contextNodeSchema } from "@/types/api/contextNodes";
import {
  directiveSchema,
  type CreateDirectiveInput,
  type UpdateDirectiveInput,
  type UpdateMasterNodeInput,
} from "@/types/api/directives";

function directivesBasePath(workspaceId: string, spaceId: string): string {
  return `/workspaces/${encodeURIComponent(workspaceId)}/context-spaces/${encodeURIComponent(spaceId)}/directives`;
}

function nodePath(workspaceId: string, spaceId: string, graphId: string, nodeId: string): string {
  return `/workspaces/${encodeURIComponent(workspaceId)}/context-spaces/${encodeURIComponent(spaceId)}/graphs/${encodeURIComponent(graphId)}/nodes/${encodeURIComponent(nodeId)}`;
}

function compactPayload<T extends Record<string, unknown>>(input: T): Partial<T> {
  const out: Partial<T> = {};
  for (const [key, value] of Object.entries(input)) {
    if (value !== undefined && value !== "") {
      out[key as keyof T] = value as T[keyof T];
    }
  }
  return out;
}

export const directivesApi = {
  list: (
    workspaceId: string,
    spaceId: string,
    params: { includeArchived?: boolean } = {},
    options?: RequestOptions,
  ) => {
    const qs = new URLSearchParams();
    if (params.includeArchived) qs.set("include_archived", "true");
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    return apiRequest(
      "GET",
      `${directivesBasePath(workspaceId, spaceId)}${suffix}`,
      z.array(directiveSchema),
      undefined,
      { cancelKey: `GET:directives:${spaceId}:${params.includeArchived ? "all" : "active"}`, ...options },
    );
  },

  get: (
    workspaceId: string,
    spaceId: string,
    directiveId: string,
    options?: RequestOptions,
  ) =>
    apiRequest(
      "GET",
      `${directivesBasePath(workspaceId, spaceId)}/${encodeURIComponent(directiveId)}`,
      directiveSchema,
      undefined,
      { cancelKey: `GET:directive:${directiveId}`, ...options },
    ),

  create: (
    workspaceId: string,
    spaceId: string,
    input: CreateDirectiveInput,
    options?: RequestOptions,
  ) =>
    apiRequest(
      "POST",
      directivesBasePath(workspaceId, spaceId),
      directiveSchema,
      compactPayload(input),
      options,
    ),

  update: (
    workspaceId: string,
    spaceId: string,
    directiveId: string,
    input: UpdateDirectiveInput,
    options?: RequestOptions,
  ) =>
    apiRequest(
      "PATCH",
      `${directivesBasePath(workspaceId, spaceId)}/${encodeURIComponent(directiveId)}`,
      directiveSchema,
      input,
      options,
    ),

  archive: (
    workspaceId: string,
    spaceId: string,
    directiveId: string,
    options?: RequestOptions,
  ) =>
    apiRequest(
      "DELETE",
      `${directivesBasePath(workspaceId, spaceId)}/${encodeURIComponent(directiveId)}`,
      directiveSchema,
      undefined,
      options,
    ),

  restore: (
    workspaceId: string,
    spaceId: string,
    directiveId: string,
    options?: RequestOptions,
  ) =>
    apiRequest(
      "POST",
      `${directivesBasePath(workspaceId, spaceId)}/${encodeURIComponent(directiveId)}/restore`,
      directiveSchema,
      undefined,
      options,
    ),

  getMasterNode: (
    workspaceId: string,
    spaceId: string,
    graphId: string,
    masterNodeId: string,
    options?: RequestOptions,
  ) =>
    apiRequest(
      "GET",
      nodePath(workspaceId, spaceId, graphId, masterNodeId),
      contextNodeSchema,
      undefined,
      { cancelKey: `GET:master-node:${masterNodeId}`, ...options },
    ),

  updateMasterNode: (
    workspaceId: string,
    spaceId: string,
    graphId: string,
    masterNodeId: string,
    input: UpdateMasterNodeInput,
    options?: RequestOptions,
  ) =>
    apiRequest(
      "PATCH",
      nodePath(workspaceId, spaceId, graphId, masterNodeId),
      contextNodeSchema,
      input,
      options,
    ),
};
