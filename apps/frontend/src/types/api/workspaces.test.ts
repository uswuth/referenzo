import { describe, expect, it } from "vite-plus/test";
import {
  createWorkspaceInputSchema,
  workspaceSummarySchema,
} from "@/types/api/workspaces";

describe("workspace API schemas", () => {
  it("parses a backend WorkspaceSummary DTO with optional fields omitted", () => {
    const parsed = workspaceSummarySchema.parse({
      id: "11111111-1111-4111-8111-111111111111",
      name: "Core Workspace",
      slug: "core-workspace",
      my_role: "owner",
      created_at: "2026-12-30T10:00:00Z",
    });

    expect(parsed.name).toBe("Core Workspace");
    expect(parsed.my_role).toBe("owner");
    expect(parsed.description).toBeUndefined();
    expect(parsed.updated_at).toBeUndefined();
  });

  it("rejects a WorkspaceSummary DTO without required role or timestamps", () => {
    expect(
      workspaceSummarySchema.safeParse({
        id: "11111111-1111-4111-8111-111111111111",
        name: "Core Workspace",
        slug: "core-workspace",
        created_at: "2026-12-30T10:00:00Z",
      }).success,
    ).toBe(false);
  });

  it("keeps create input constraints intact", () => {
    expect(createWorkspaceInputSchema.safeParse({ name: "A" }).success).toBe(false);
    expect(
      createWorkspaceInputSchema.safeParse({
        name: "Core Workspace",
        description: "Shared product context.",
      }).success,
    ).toBe(true);
  });
});
