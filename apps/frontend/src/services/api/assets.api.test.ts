import { describe, expect, it } from "vite-plus/test";
import { formatByteSize } from "@/features/assets/utils/queryKeys";
import { assetSchema, createAssetInputSchema } from "@/types/api/assets";

const VALID_SHA =
  "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855";

describe("Assets schemas and helpers", () => {
  it("parses a valid AssetDTO", () => {
    const parsed = assetSchema.parse({
      id: "11111111-1111-4111-8111-111111111111",
      context_space_id: "22222222-2222-4222-8222-222222222222",
      storage_key: "spaces/core/spec.pdf",
      file_name: "spec.pdf",
      mime_type: "application/pdf",
      byte_size: 4096,
      sha256_checksum: VALID_SHA,
      asset_version: 1,
      status: "active",
      created_by: "33333333-3333-4333-8333-333333333333",
      created_by_type: "admin",
      created_at: "2026-12-30T10:00:00Z",
      updated_at: "2026-12-30T10:00:00Z",
    });
    expect(parsed.file_name).toBe("spec.pdf");
    expect(parsed.status).toBe("active");
  });

  it("validates 64-character hex SHA-256 checksum on create", () => {
    expect(
      createAssetInputSchema.safeParse({
        storage_key: "spaces/core/spec.pdf",
        file_name: "spec.pdf",
        mime_type: "application/pdf",
        byte_size: 1024,
        sha256_checksum: VALID_SHA,
      }).success,
    ).toBe(true);

    expect(
      createAssetInputSchema.safeParse({
        storage_key: "spaces/core/spec.pdf",
        file_name: "spec.pdf",
        mime_type: "application/pdf",
        byte_size: 1024,
        sha256_checksum: "not-a-sha256",
      }).success,
    ).toBe(false);
  });

  it("formats byte sizes cleanly", () => {
    expect(formatByteSize(0)).toBe("0 B");
    expect(formatByteSize(512)).toBe("512 B");
    expect(formatByteSize(1536)).toBe("1.5 KB");
    expect(formatByteSize(1024 * 1024 * 2)).toBe("2.0 MB");
  });
});
