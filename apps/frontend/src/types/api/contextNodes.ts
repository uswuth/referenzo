import { z } from "zod";
import {
  nodeTypeSchema,
  relationshipTypeSchema,
} from "@/lib/contextGraphApi";
import { inheritancePolicySchema } from "@/types/api/directives";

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
