import { z } from "zod";

export const apiErrorPayloadSchema = z.object({
  code: z.string(),
  message: z.string(),
  details: z.unknown().nullable().optional(),
  retryable: z.boolean(),
});

export const apiErrorResponseSchema = z.object({
  success: z.literal(false),
  error: apiErrorPayloadSchema,
  request_id: z.string(),
});

export const createSuccessSchema = <T extends z.ZodTypeAny>(dataSchema: T) =>
  z.object({
    success: z.literal(true),
    data: dataSchema,
    request_id: z.string(),
  });

export const healthSchema = z.object({
  status: z.string(),
  app_name: z.string(),
  version: z.string(),
  environment: z.string(),
  database: z.string(),
  go_version: z.string(),
  platform: z.string(),
  goroutines: z.number(),
  uptime_seconds: z.number(),
  timestamp: z.string(),
});

export const userSchema = z.object({
  id: z.string(),
  name: z.string(),
  email: z.string(),
  created_at: z.string(),
  updated_at: z.string(),
});

export const recordSchema = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string(),
  created_at: z.string(),
  updated_at: z.string(),
});

export const taskStatusSchema = z.enum([
  "queued",
  "running",
  "completed",
  "cancelled",
  "failed",
]);

export const taskSchema = z.object({
  id: z.string(),
  name: z.string(),
  status: taskStatusSchema,
  progress: z.number(),
  current_step: z.number(),
  total_steps: z.number(),
  error: z.string().optional(),
  created_at: z.string(),
  updated_at: z.string(),
});

export type HealthInfo = z.infer<typeof healthSchema>;
export type User = z.infer<typeof userSchema>;
export type TestRecord = z.infer<typeof recordSchema>;
export type BackgroundTask = z.infer<typeof taskSchema>;
export type ApiErrorPayload = z.infer<typeof apiErrorPayloadSchema>;
