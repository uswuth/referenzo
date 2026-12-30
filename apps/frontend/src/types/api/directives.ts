import { z } from "zod";

export const directiveStatusSchema = z.enum(["active", "archived"]);
export type DirectiveStatus = z.infer<typeof directiveStatusSchema>;

export const retrievalScopeSchema = z.enum([
  "master_only",
  "branch",
  "with_relations",
]);
export type RetrievalScope = z.infer<typeof retrievalScopeSchema>;

export const inheritancePolicySchema = z.enum([
  "always_inherit",
  "contextual",
  "explicit_only",
  "opt_in",
  "excluded",
]);
export type InheritancePolicy = z.infer<typeof inheritancePolicySchema>;

export const directiveSchema = z.object({
  id: z.string(),
  context_space_id: z.string(),
  graph_id: z.string(),
  master_node_id: z.string(),
  name: z.string(),
  slug: z.string(),
  description: z.string().default(""),
  icon: z.string().default(""),
  color: z.string().default(""),
  default_retrieval_scope: retrievalScopeSchema.default("branch"),
  inherit_global_rules: z.boolean().default(true),
  sort_order: z.number().int().default(0),
  directive_version: z.number().int().positive().default(1),
  status: directiveStatusSchema.default("active"),
  created_by: z.string(),
  created_by_type: z.string(),
  created_at: z.string(),
  updated_at: z.string(),
  archived_at: z.string().nullable().optional(),
});
export type DirectiveDTO = z.infer<typeof directiveSchema>;

export const createDirectiveInputSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Name must be at least 2 characters")
    .max(120, "Name must be 120 characters or fewer"),
  slug: z
    .string()
    .trim()
    .refine(
      (value) => value === "" || (value.length >= 2 && value.length <= 80),
      "Slug must be 2 to 80 characters when provided",
    )
    .optional(),
  description: z
    .string()
    .trim()
    .max(1000, "Description must be 1000 characters or fewer")
    .optional(),
  icon: z.string().trim().max(64).optional(),
  color: z.string().trim().max(64).optional(),
  default_retrieval_scope: retrievalScopeSchema.optional(),
  inherit_global_rules: z.boolean().optional(),
  sort_order: z.number().int().min(0).max(100000).optional(),
});
export type CreateDirectiveInput = z.infer<typeof createDirectiveInputSchema>;

export const updateDirectiveInputSchema = createDirectiveInputSchema.partial();
export type UpdateDirectiveInput = z.infer<typeof updateDirectiveInputSchema>;

export const updateMasterNodeInputSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Master Node name is required")
    .max(160, "Name must be 160 characters or fewer")
    .optional(),
  description: z
    .string()
    .trim()
    .max(4000, "Description must be 4000 characters or fewer")
    .optional(),
  summary: z
    .string()
    .trim()
    .max(1000, "Summary must be 1000 characters or fewer")
    .optional(),
  inheritance_policy: inheritancePolicySchema.optional(),
  expected_node_version: z.number().int().positive().optional(),
});
export type UpdateMasterNodeInput = z.infer<typeof updateMasterNodeInputSchema>;
