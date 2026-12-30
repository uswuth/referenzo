import { z } from "zod";
import { apiRequest, type RequestOptions } from "@/lib/api";

export const nodeTypeSchema = z.enum([
  "requirement",
  "documentation",
  "design",
  "rule",
  "reference",
  "feature",
]);
export type ContextNodeType = z.infer<typeof nodeTypeSchema>;

export const nodeStatusSchema = z.enum(["active", "archived"]);

export const contextNodeSchema = z.object({
  id: z.string(),
  graph_id: z.string(),
  context_space_id: z.string(),
  directive_id: z.string().nullable().optional(),
  is_master_node: z.boolean().default(false),
  parent_id: z.string().nullable().optional(),
  node_type: nodeTypeSchema,
  name: z.string(),
  slug: z.string(),
  description: z.string().default(""),
  summary: z.string().default(""),
  content_schema_version: z.number().int().default(1),
  content_hash: z.string().default(""),
  node_version: z.number().int().positive().default(1),
  inheritance_policy: z.string().default("contextual"),
  is_entry_point: z.boolean().default(false),
  entry_point_slug: z.string().nullable().optional(),
  verification_state: z.string().default("draft"),
  verified_version: z.number().int().nullable().optional(),
  position_x: z.number().default(0),
  position_y: z.number().default(0),
  width: z.number().nullable().optional(),
  height: z.number().nullable().optional(),
  sort_order: z.number().int().default(0),
  depth: z.number().int().default(0),
  path: z.string().default(""),
  status: nodeStatusSchema.default("active"),
  created_by: z.string(),
  created_by_type: z.string(),
  created_at: z.string(),
  updated_at: z.string(),
  archived_at: z.string().nullable().optional(),
});
export type ContextNodeDTO = z.infer<typeof contextNodeSchema>;

export const contextNodePageSchema = z.object({
  items: z.array(contextNodeSchema),
  total: z.number().int().nonnegative(),
  limit: z.number().int().positive(),
  offset: z.number().int().nonnegative(),
});
export type ContextNodePageDTO = z.infer<typeof contextNodePageSchema>;

export const relationshipTypeSchema = z.enum([
  "depends_on",
  "blocks",
  "implements",
  "references",
  "related_to",
]);
export type RelationshipType = z.infer<typeof relationshipTypeSchema>;

export const contextRelationshipSchema = z.object({
  id: z.string(),
  context_space_id: z.string(),
  graph_id: z.string(),
  source_node_id: z.string(),
  target_node_id: z.string(),
  relationship_type: relationshipTypeSchema,
  label: z.string().default(""),
  relationship_version: z.number().int().positive().default(1),
  created_by: z.string(),
  created_by_type: z.string(),
  created_at: z.string(),
  updated_at: z.string(),
});
export type ContextRelationshipDTO = z.infer<typeof contextRelationshipSchema>;

export const contextDirectiveSchema = z.object({
  id: z.string(),
  context_space_id: z.string(),
  graph_id: z.string(),
  master_node_id: z.string(),
  name: z.string(),
  slug: z.string(),
  description: z.string().default(""),
  icon: z.string().default(""),
  color: z.string().default(""),
  default_retrieval_scope: z.string().default("branch"),
  inherit_global_rules: z.boolean().default(true),
  sort_order: z.number().int().default(0),
  directive_version: z.number().int().positive().default(1),
  status: nodeStatusSchema.default("active"),
  created_by: z.string(),
  created_by_type: z.string(),
  created_at: z.string(),
  updated_at: z.string(),
  archived_at: z.string().nullable().optional(),
});
export type ContextDirectiveDTO = z.infer<typeof contextDirectiveSchema>;

export const bulkPositionsResultSchema = z.object({
  updated_count: z.number().int().nonnegative(),
  skipped_count: z.number().int().nonnegative(),
});

export interface NodePositionUpdate {
  id: string;
  position_x: number;
  position_y: number;
  width?: number;
  height?: number;
}

function graphBasePath(workspaceId: string, spaceId: string, graphId: string): string {
  return `/workspaces/${encodeURIComponent(workspaceId)}/context-spaces/${encodeURIComponent(spaceId)}/graphs/${encodeURIComponent(graphId)}`;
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
      z.array(contextRelationshipSchema),
      undefined,
      { cancelKey: `GET:graph-relationships:${graphId}`, ...options },
    ),

  listDirectives: (workspaceId: string, spaceId: string, options?: RequestOptions) =>
    apiRequest(
      "GET",
      `/workspaces/${encodeURIComponent(workspaceId)}/context-spaces/${encodeURIComponent(spaceId)}/directives`,
      z.array(contextDirectiveSchema),
      undefined,
      { cancelKey: `GET:directives:${spaceId}`, ...options },
    ),
};
