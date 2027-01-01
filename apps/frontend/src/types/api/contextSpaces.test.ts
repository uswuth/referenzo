import { describe, expect, it } from "vite-plus/test";
import {
  contextSpaceSchema,
  createContextSpaceInputSchema,
  updateContextSpaceInputSchema,
} from "@/types/api/contextSpaces";

const validSpace = {
  id: "11111111-1111-4111-8111-111111111111",
  workspace_id: "22222222-2222-4222-8222-222222222222",
  global_context_node_id: null,
  space_version: 1,
  name: "Core Architecture",
  slug: "core-architecture",
  description: "Shared system context and architectural decisions.",
  icon: "layers",
  color: "primary",
  sort_order: 0,
  status: "active" as const,
  created_by: "33333333-3333-4333-8333-333333333333",
  created_by_type: "admin",
  graph: {
    id: "44444444-4444-4444-8444-444444444444",
    context_space_id: "11111111-1111-4111-8111-111111111111",
    workspace_id: "22222222-2222-4222-8222-222222222222",
    graph_version: 3,
    created_at: "2026-12-01T10:00:00Z",
    updated_at: "2026-12-30T10:00:00Z",
  },
  created_at: "2026-12-01T10:00:00Z",
  updated_at: "2026-12-30T10:00:00Z",
  archived_at: null,
};

describe("contextSpacesApi schemas", () => {
  it("parses a valid Context Space DTO with its 1:1 ContextGraph", () => {
    const parsed = contextSpaceSchema.parse(validSpace);
    expect(parsed.id).toBe(validSpace.id);
    expect(parsed.graph.graph_version).toBe(3);
    expect(parsed.status).toBe("active");
  });

  it("rejects an invalid Context Space status", () => {
    expect(() =>
      contextSpaceSchema.parse({ ...validSpace, status: "deleted" }),
    ).toThrow();
  });

  it("validates create input constraints matching backend", () => {
    expect(
      createContextSpaceInputSchema.safeParse({ name: "A" }).success,
    ).toBe(false);
    expect(
      createContextSpaceInputSchema.safeParse({
        name: "Product Specs",
        slug: "",
        description: "Specs for v2",
      }).success,
    ).toBe(true);
    expect(
      createContextSpaceInputSchema.safeParse({
        name: "Product Specs",
        slug: "x",
      }).success,
    ).toBe(false);
  });

  it("validates partial update input", () => {
    expect(
      updateContextSpaceInputSchema.safeParse({ description: "Updated" }).success,
    ).toBe(true);
    expect(
      updateContextSpaceInputSchema.safeParse({ name: "Z" }).success,
    ).toBe(false);
  });
});
