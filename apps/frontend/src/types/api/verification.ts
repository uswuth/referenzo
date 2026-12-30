import { z } from "zod";

/** Persisted backend verification lifecycle states. */
export const verificationStateSchema = z.enum([
  "draft",
  "needs_review",
  "verified",
  "deprecated",
]);
export type VerificationState = z.infer<typeof verificationStateSchema>;

/** States accepted by POST .../verification/decide. */
export const verificationDecisionTargetSchema = z.enum([
  "needs_review",
  "verified",
  "deprecated",
]);
export type VerificationDecisionTarget = z.infer<
  typeof verificationDecisionTargetSchema
>;

/** Persisted action types recorded in context_verification_records. */
export const verificationActionSchema = z.enum([
  "propose",
  "decide",
  "auto_invalidate",
]);
export type VerificationAction = z.infer<typeof verificationActionSchema>;

export const verificationRecordSchema = z.object({
  id: z.string(),
  context_space_id: z.string(),
  node_id: z.string(),
  node_version: z.number().int().nonnegative(),
  content_hash: z.string(),
  from_state: z.string(),
  to_state: z.string(),
  action: z.string(),
  reason: z.string().default(""),
  actor_id: z.string(),
  actor_type: z.string(),
  created_at: z.string(),
});
export type VerificationRecordDTO = z.infer<typeof verificationRecordSchema>;

export const verificationQueueProvenanceSchema = z.object({
  id: z.string(),
  origin_type: z.string(),
  source_node_id: z.string().nullable().optional(),
  source_node_version: z.number().int().nullable().optional(),
  source_uri: z.string().default(""),
  source_ref: z.string().default(""),
  source_hash: z.string().default(""),
  note: z.string().default(""),
  actor_id: z.string(),
  actor_type: z.string(),
  created_at: z.string(),
});
export type VerificationQueueProvenanceDTO = z.infer<
  typeof verificationQueueProvenanceSchema
>;

export const verificationQueueItemSchema = z.object({
  node_id: z.string(),
  graph_id: z.string(),
  context_space_id: z.string(),
  directive_id: z.string().nullable().optional(),
  directive_name: z.string().nullable().optional(),
  is_master_node: z.boolean().default(false),
  node_type: z.string(),
  name: z.string(),
  slug: z.string(),
  summary: z.string().default(""),
  node_version: z.number().int().positive(),
  verified_version: z.number().int().nullable().optional(),
  content_hash: z.string().default(""),
  verification_state: verificationStateSchema,
  pending_since: z.string(),
  latest_verification: verificationRecordSchema.nullable().optional(),
  latest_provenance: verificationQueueProvenanceSchema.nullable().optional(),
});
export type VerificationQueueItemDTO = z.infer<
  typeof verificationQueueItemSchema
>;

export const verificationQueuePageSchema = z.object({
  items: z.array(verificationQueueItemSchema),
  total: z.number().int().nonnegative(),
  limit: z.number().int().positive(),
  offset: z.number().int().nonnegative(),
});
export type VerificationQueuePageDTO = z.infer<
  typeof verificationQueuePageSchema
>;

export const proposeVerificationInputSchema = z.object({
  reason: z.string().trim().max(1000, "Reason must be 1000 characters or fewer").optional(),
});
export type ProposeVerificationInput = z.infer<
  typeof proposeVerificationInputSchema
>;

export const decideVerificationInputSchema = z.object({
  to_state: verificationDecisionTargetSchema,
  reason: z.string().trim().max(1000, "Reason must be 1000 characters or fewer").optional(),
});
export type DecideVerificationInput = z.infer<
  typeof decideVerificationInputSchema
>;
