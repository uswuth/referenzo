import { describe, expect, it } from "vite-plus/test";
import { adaptGraphToCanvas } from "@/features/context-graph/graphAdapter";
import type { ContextNodeDTO } from "@/lib/contextGraphApi";
import {
  createDirectiveInputSchema,
  directiveSchema,
  updateMasterNodeInputSchema,
} from "@/types/api/directives";

const SPACE_ID = "22222222-2222-4222-8222-222222222222";
const OTHER_SPACE_ID = "99999999-9999-4999-8999-999999999999";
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

const sampleMasterNode: ContextNodeDTO = {
  id: MASTER_ID,
  graph_id: GRAPH_ID,
  context_space_id: SPACE_ID,
  directive_id: DIR_ID,
  is_master_node: true,
  parent_id: null,
  node_type: "documentation",
  name: "Authentication Standards",
  slug: "dir-auth-standards",
  description: "Root Master Node.",
  summary: "Root",
  content_schema_version: 1,
  content_hash: "abc",
  node_version: 1,
  inheritance_policy: "always_inherit",
  is_entry_point: true,
  entry_point_slug: "auth-standards",
  verification_state: "draft",
  verified_version: null,
  position_x: 100,
  position_y: 80,
  sort_order: 0,
  depth: 0,
  path: `/${MASTER_ID}`,
  status: "active",
  created_by: "55555555-5555-4555-8555-555555555555",
  created_by_type: "admin",
  created_at: "2026-12-30T10:00:00Z",
  updated_at: "2026-12-30T10:00:00Z",
};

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

  it("binds Master Node to matching Directive and Context Space on the canvas", () => {
    const adapted = adaptGraphToCanvas({
      spaceId: SPACE_ID,
      graphId: GRAPH_ID,
      nodes: [
        sampleMasterNode,
        {
          ...sampleMasterNode,
          id: "foreign-node",
          context_space_id: OTHER_SPACE_ID,
        },
      ],
      relationships: [],
      directives: [directiveSchema.parse(sampleDirective)],
      showHierarchyEdges: true,
      showSemanticEdges: true,
      reducedMotion: false,
    });

    expect(adapted.nodes).toHaveLength(1);
    expect(adapted.nodes[0].id).toBe(MASTER_ID);
    expect(adapted.nodes[0].data.node.is_master_node).toBe(true);
    expect(adapted.nodes[0].data.directiveName).toBe("Authentication Standards");
  });

  it("rejects cross-Context-Space semantic relationships", () => {
    const childNode: ContextNodeDTO = {
      ...sampleMasterNode,
      id: "66666666-6666-4666-8666-666666666666",
      is_master_node: false,
      parent_id: MASTER_ID,
      depth: 1,
      name: "Session Rules",
      slug: "session-rules",
    };

    const adapted = adaptGraphToCanvas({
      spaceId: SPACE_ID,
      graphId: GRAPH_ID,
      nodes: [sampleMasterNode, childNode],
      relationships: [
        {
          id: "rel-cross",
          context_space_id: OTHER_SPACE_ID,
          graph_id: GRAPH_ID,
          source_node_id: childNode.id,
          target_node_id: MASTER_ID,
          relationship_type: "depends_on",
          label: "invalid cross-space",
          relationship_version: 1,
          created_by: "55555555-5555-4555-8555-555555555555",
          created_by_type: "admin",
          created_at: "2026-12-30T10:00:00Z",
          updated_at: "2026-12-30T10:00:00Z",
        },
      ],
      directives: [directiveSchema.parse(sampleDirective)],
      showHierarchyEdges: true,
      showSemanticEdges: true,
      reducedMotion: false,
    });

    expect(adapted.rejectedRelationshipCount).toBe(1);
    // Only the hierarchy containment edge exists — semantic cross-space edge dropped.
    expect(adapted.edges).toHaveLength(1);
    expect(adapted.edges[0].data?.kind).toBe("hierarchy");
  });
});
