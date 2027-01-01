import { z } from "zod";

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
