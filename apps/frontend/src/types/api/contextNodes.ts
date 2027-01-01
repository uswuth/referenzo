import { z } from "zod";
import { inheritancePolicySchema } from "@/types/api/directives";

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

export const createNodeInputSchema = z.object({
  node_type: nodeTypeSchema,
  name: z
    .string()
    .trim()
    .min(1, "Node name is required")
    .max(160, "Name must be 160 characters or fewer"),
  slug: z
    .string()
    .trim()
    .refine(
      (v) => v === "" || (v.length >= 2 && v.length <= 100),
      "Slug must be 2 to 100 characters when provided",
    )
    .optional(),
  summary: z.string().trim().max(1000).optional(),
  description: z.string().trim().max(4000).optional(),
  inheritance_policy: inheritancePolicySchema.optional(),
  directive_id: z.string().uuid().optional(),
  position_x: z.number().optional(),
  position_y: z.number().optional(),
});
export type CreateNodeInput = z.infer<typeof createNodeInputSchema>;

export const updateNodeInputSchema = z.object({
  node_type: nodeTypeSchema.optional(),
  name: z
    .string()
    .trim()
    .min(1, "Node name is required")
    .max(160, "Name must be 160 characters or fewer")
    .optional(),
  summary: z.string().trim().max(1000).optional(),
  description: z.string().trim().max(4000).optional(),
  inheritance_policy: inheritancePolicySchema.optional(),
  expected_node_version: z.number().int().positive().optional(),
});
export type UpdateNodeInput = z.infer<typeof updateNodeInputSchema>;

export const createRelationshipInputSchema = z
  .object({
    source_node_id: z.string().uuid("Select a source node"),
    target_node_id: z.string().uuid("Select a target node"),
    relationship_type: relationshipTypeSchema,
    label: z.string().trim().max(160).optional(),
  })
  .refine((v) => v.source_node_id !== v.target_node_id, {
    message: "Source and target nodes must be different",
    path: ["target_node_id"],
  });
export type CreateRelationshipInput = z.infer<
  typeof createRelationshipInputSchema
>;

export const updateRelationshipInputSchema = z.object({
  label: z.string().trim().max(160),
});
export type UpdateRelationshipInput = z.infer<
  typeof updateRelationshipInputSchema
>;
