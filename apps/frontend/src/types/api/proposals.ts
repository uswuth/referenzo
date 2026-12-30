import { z } from "zod";

export const proposalTargetKindSchema = z.enum([
  "node",
  "relationship",
  "directive",
  "verification",
]);
export type ProposalTargetKind = z.infer<typeof proposalTargetKindSchema>;

export const proposalOperationSchema = z.enum([
  "create",
  "update",
  "move",
  "archive",
  "delete",
  "verify",
]);
export type ProposalOperation = z.infer<typeof proposalOperationSchema>;

export const proposalStatusSchema = z.enum([
  "pending",
  "approved",
  "rejected",
  "cancelled",
  "expired",
  "conflict",
]);
export type ProposalStatus = z.infer<typeof proposalStatusSchema>;

export const proposalSchema = z.object({
  id: z.string(),
  workspace_id: z.string(),
  context_space_id: z.string(),
  graph_id: z.string(),
  target_kind: proposalTargetKindSchema,
  target_node_id: z.string().nullable().optional(),
  target_relationship_id: z.string().nullable().optional(),
  target_directive_id: z.string().nullable().optional(),
  operation: proposalOperationSchema,
  base_version: z.number().int().positive().nullable().optional(),
  idempotency_key: z.string(),
  payload: z.record(z.string(), z.unknown()).default({}),
  rationale: z.string().default(""),
  status: proposalStatusSchema,
  proposed_by: z.string(),
  proposed_by_type: z.string(),
  decided_by: z.string().nullable().optional(),
  decided_reason: z.string().default(""),
  applied_entity_id: z.string().nullable().optional(),
  applied_version: z.number().int().positive().nullable().optional(),
  expires_at: z.string(),
  created_at: z.string(),
  decided_at: z.string().nullable().optional(),
  applied_at: z.string().nullable().optional(),
});
export type ProposalDTO = z.infer<typeof proposalSchema>;

export const proposalPageSchema = z.object({
  items: z.array(proposalSchema),
  total: z.number().int().nonnegative(),
  limit: z.number().int().positive(),
  offset: z.number().int().nonnegative(),
});
export type ProposalPageDTO = z.infer<typeof proposalPageSchema>;

export const proposalDecisionInputSchema = z.object({
  reason: z.string().trim().max(1000, "Reason must be 1000 characters or fewer").optional(),
});
export type ProposalDecisionInput = z.infer<typeof proposalDecisionInputSchema>;
