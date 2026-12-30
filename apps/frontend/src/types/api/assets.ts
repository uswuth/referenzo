import { z } from "zod";

export const assetStatusSchema = z.enum(["active", "archived"]);
export type AssetStatus = z.infer<typeof assetStatusSchema>;

export const assetSchema = z.object({
  id: z.string(),
  context_space_id: z.string(),
  storage_key: z.string(),
  file_name: z.string(),
  mime_type: z.string(),
  byte_size: z.number().int().nonnegative(),
  sha256_checksum: z.string(),
  asset_version: z.number().int().positive().default(1),
  status: assetStatusSchema.default("active"),
  created_by: z.string(),
  created_by_type: z.string(),
  created_at: z.string(),
  updated_at: z.string(),
  archived_at: z.string().nullable().optional(),
});
export type AssetDTO = z.infer<typeof assetSchema>;

export const createAssetInputSchema = z.object({
  storage_key: z
    .string()
    .trim()
    .min(3, "Storage key must be at least 3 characters")
    .max(512, "Storage key must be 512 characters or fewer"),
  file_name: z
    .string()
    .trim()
    .min(1, "File name is required")
    .max(255, "File name must be 255 characters or fewer"),
  mime_type: z
    .string()
    .trim()
    .min(3, "MIME type is required (e.g. image/png)")
    .max(128, "MIME type must be 128 characters or fewer"),
  byte_size: z
    .number()
    .int()
    .min(0, "Byte size must be 0 or greater"),
  sha256_checksum: z
    .string()
    .trim()
    .regex(/^[a-fA-F0-9]{64}$/, "SHA-256 checksum must be 64 hexadecimal characters"),
});
export type CreateAssetInput = z.infer<typeof createAssetInputSchema>;
