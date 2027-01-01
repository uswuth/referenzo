import { describe, expect, it } from "vite-plus/test";
import {
  createDirectiveInputSchema,
  directiveSchema,
  updateMasterNodeInputSchema,
} from "@/types/api/directives";

const SPACE_ID = "22222222-2222-4222-8222-222222222222";
const GRAPH_ID = "33333333-3333-4333-8333-333333333333";
const DIR_ID = "11111111-1111-4111-8111-111111111111";
const MASTER_ID = "44444444-4444-4444-8444-444444444444";

const sampleDirective = {
  id: DIR_ID,
  context_space_id: SPACE_ID,
  graph_id: GRAPH_ID,
  master_node_id: MASTER_ID,
  name: "Authentication Standards",
  slug: "auth-standards",
  description: "Mandatory auth invariants for this Context Space.",
  icon: "",
  color: "",
  default_retrieval_scope: "branch",
  inherit_global_rules: true,
  sort_order: 0,
  directive_version: 1,
  status: "active",
  created_by: "55555555-5555-4555-8555-555555555555",
  created_by_type: "admin",
  created_at: "2026-12-30T10:00:00Z",
  updated_at: "2026-12-30T10:00:00Z",
};

describe("directive payload compatibility", () => {
  it("parses backend directive payloads across all valid scopes and statuses", () => {
    for (const default_retrieval_scope of [
      "master_only",
      "branch",
      "with_relations",
    ] as const) {
      for (const status of ["active", "archived"] as const) {
        const payload = {
          ...sampleDirective,
          default_retrieval_scope,
          status,
          ...(status === "archived"
            ? { archived_at: "2026-12-30T11:00:00Z" }
            : {}),
        };
        const parsed = directiveSchema.parse(payload);

        expect(parsed.default_retrieval_scope).toBe(default_retrieval_scope);
        expect(parsed.status).toBe(status);
        expect(parsed.archived_at).toBe(
          status === "archived" ? "2026-12-30T11:00:00Z" : undefined,
        );
      }
    }
  });

  it("rejects retrieval scopes outside the backend contract", () => {
    expect(
      directiveSchema.safeParse({
        ...sampleDirective,
        default_retrieval_scope: "custom",
      }).success,
    ).toBe(false);
  });

  it("applies canonical defaults for optional defaulted fields", () => {
    const parsed = directiveSchema.parse({
      id: DIR_ID,
      context_space_id: SPACE_ID,
      graph_id: GRAPH_ID,
      master_node_id: MASTER_ID,
      name: "Authentication Standards",
      slug: "auth-standards",
      created_by: "55555555-5555-4555-8555-555555555555",
      created_by_type: "admin",
      created_at: "2026-12-30T10:00:00Z",
      updated_at: "2026-12-30T10:00:00Z",
    });

    expect(parsed).toMatchObject({
      description: "",
      icon: "",
      color: "",
      default_retrieval_scope: "branch",
      inherit_global_rules: true,
      sort_order: 0,
      directive_version: 1,
      status: "active",
    });
  });
});

describe("Directives & Master Node invariants", () => {
  it("parses a valid backend DirectiveDTO with mandatory master_node_id", () => {
    const parsed = directiveSchema.parse(sampleDirective);
    expect(parsed.master_node_id).toBe(MASTER_ID);
    expect(parsed.default_retrieval_scope).toBe("branch");
    expect(parsed.status).toBe("active");
  });

  it("rejects a DirectiveDTO missing master_node_id", () => {
    const { master_node_id: _omitted, ...invalid } = sampleDirective;
    expect(() => directiveSchema.parse(invalid)).toThrow();
  });

  it("rejects empty or invalid retrieval scopes and names", () => {
    expect(createDirectiveInputSchema.safeParse({ name: "A" }).success).toBe(
      false,
    );
    expect(
      createDirectiveInputSchema.safeParse({
        name: "Auth Rules",
        slug: "x",
      }).success,
    ).toBe(false);
    expect(
      createDirectiveInputSchema.safeParse({
        name: "Auth Rules",
        default_retrieval_scope: "with_relations",
        inherit_global_rules: true,
      }).success,
    ).toBe(true);
  });

  it("enforces positive expected_node_version for optimistic concurrency", () => {
    expect(
      updateMasterNodeInputSchema.safeParse({
        name: "Auth Root",
        inheritance_policy: "always_inherit",
        expected_node_version: 2,
      }).success,
    ).toBe(true);
    expect(
      updateMasterNodeInputSchema.safeParse({
        expected_node_version: 0,
      }).success,
    ).toBe(false);
    expect(
      updateMasterNodeInputSchema.safeParse({
        expected_node_version: -1,
      }).success,
    ).toBe(false);
  });
});
