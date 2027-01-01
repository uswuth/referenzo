import { apiRequest, type RequestOptions } from "@/lib/api";
import {
  contextSpaceSchema,
  type CreateContextSpaceInput,
  type SetGlobalContextInput,
  type UpdateContextSpaceInput,
} from "@/types/api/contextSpaces";

function spacesBasePath(workspaceId: string): string {
  return `/workspaces/${encodeURIComponent(workspaceId)}/context-spaces`;
}

export const contextSpacesApi = {
  list: (
    workspaceId: string,
    params: { includeArchived?: boolean } = {},
    options?: RequestOptions,
  ) => {
    const query = params.includeArchived ? "?include_archived=true" : "";
    return apiRequest(
      "GET",
      `${spacesBasePath(workspaceId)}${query}`,
      contextSpaceSchema.array(),
      undefined,
      { cancelKey: `GET:context-spaces:${workspaceId}`, ...options },
    );
  },

  get: (workspaceId: string, spaceId: string, options?: RequestOptions) =>
    apiRequest(
      "GET",
      `${spacesBasePath(workspaceId)}/${encodeURIComponent(spaceId)}`,
      contextSpaceSchema,
      undefined,
      options,
    ),

  create: (workspaceId: string, input: CreateContextSpaceInput, options?: RequestOptions) => {
    const payload = {
      name: input.name,
      ...(input.slug ? { slug: input.slug } : {}),
      description: input.description ?? "",
      icon: input.icon ?? "",
      color: input.color ?? "",
      ...(input.sort_order !== undefined ? { sort_order: input.sort_order } : {}),
    };
    return apiRequest("POST", spacesBasePath(workspaceId), contextSpaceSchema, payload, options);
  },

  update: (
    workspaceId: string,
    spaceId: string,
    input: UpdateContextSpaceInput,
    options?: RequestOptions,
  ) => {
    const payload: Record<string, unknown> = {};
    if (input.name !== undefined) payload.name = input.name;
    if (input.slug !== undefined && input.slug !== "") payload.slug = input.slug;
    if (input.description !== undefined) payload.description = input.description;
    if (input.icon !== undefined) payload.icon = input.icon;
    if (input.color !== undefined) payload.color = input.color;
    if (input.sort_order !== undefined) payload.sort_order = input.sort_order;
    return apiRequest(
      "PATCH",
      `${spacesBasePath(workspaceId)}/${encodeURIComponent(spaceId)}`,
      contextSpaceSchema,
      payload,
      options,
    );
  },

  archive: (workspaceId: string, spaceId: string, options?: RequestOptions) =>
    apiRequest(
      "DELETE",
      `${spacesBasePath(workspaceId)}/${encodeURIComponent(spaceId)}`,
      contextSpaceSchema,
      undefined,
      options,
    ),

  restore: (workspaceId: string, spaceId: string, options?: RequestOptions) =>
    apiRequest(
      "POST",
      `${spacesBasePath(workspaceId)}/${encodeURIComponent(spaceId)}/restore`,
      contextSpaceSchema,
      undefined,
      options,
    ),

  setGlobalContext: (
    workspaceId: string,
    spaceId: string,
    input: SetGlobalContextInput,
    options?: RequestOptions,
  ) =>
    apiRequest(
      "PUT",
      `${spacesBasePath(workspaceId)}/${encodeURIComponent(spaceId)}/global-context`,
      contextSpaceSchema,
      input,
      options,
    ),
};
