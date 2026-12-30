import { z } from "zod";
import { apiRequest, type RequestOptions } from "@/lib/api";

export const contextSpaceStatusSchema = z.enum(["active", "archived"]);
export type ContextSpaceStatus = z.infer<typeof contextSpaceStatusSchema>;

export const contextGraphSchema = z.object({
  id: z.string(),
  context_space_id: z.string(),
  workspace_id: z.string(),
  graph_version: z.number().int().nonnegative(),
  created_at: z.string(),
  updated_at: z.string(),
});
export type ContextGraph = z.infer<typeof contextGraphSchema>;

export const contextSpaceSchema = z.object({
  id: z.string(),
  workspace_id: z.string(),
  global_context_node_id: z.string().nullable().optional(),
  space_version: z.number().int().positive(),
  name: z.string(),
  slug: z.string(),
  description: z.string(),
  icon: z.string(),
  color: z.string(),
  sort_order: z.number().int(),
  status: contextSpaceStatusSchema,
  created_by: z.string(),
  created_by_type: z.string(),
  graph: contextGraphSchema,
  created_at: z.string(),
  updated_at: z.string(),
  archived_at: z.string().nullable().optional(),
});
export type ContextSpace = z.infer<typeof contextSpaceSchema>;

export const createContextSpaceInputSchema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters").max(100),
  slug: z
    .string()
    .trim()
    .refine((v) => v === "" || (v.length >= 2 && v.length <= 80), {
      message: "Slug must be 2–80 characters",
    })
    .optional(),
  description: z.string().max(1000).optional(),
  icon: z.string().max(64).optional(),
  color: z.string().max(64).optional(),
  sort_order: z.number().int().min(0).max(100000).optional(),
});
export type CreateContextSpaceInput = z.infer<typeof createContextSpaceInputSchema>;

export const updateContextSpaceInputSchema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters").max(100).optional(),
  slug: z
    .string()
    .trim()
    .refine((v) => v === "" || (v.length >= 2 && v.length <= 80), {
      message: "Slug must be 2–80 characters",
    })
    .optional(),
  description: z.string().max(1000).optional(),
  icon: z.string().max(64).optional(),
  color: z.string().max(64).optional(),
  sort_order: z.number().int().min(0).max(100000).optional(),
});
export type UpdateContextSpaceInput = z.infer<typeof updateContextSpaceInputSchema>;

export const setGlobalContextInputSchema = z.object({
  global_context_node_id: z.string().uuid().nullable(),
});
export type SetGlobalContextInput = z.infer<typeof setGlobalContextInputSchema>;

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
      z.array(contextSpaceSchema),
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
