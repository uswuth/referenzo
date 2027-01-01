import { describe, expect, it } from "vite-plus/test";
import type { ContextNodeDTO, ContextRelationshipDTO } from "@/types/api/contextNodes";
import { computeGraphLayout, isHorizontalLayout } from "./graphLayout";

function makeNode(overrides: Partial<ContextNodeDTO> & { id: string; name: string }): ContextNodeDTO {
  return {
    graph_id: "graph-1",
    context_space_id: "space-1",
    directive_id: null,
    is_master_node: false,
    parent_id: null,
    node_type: "documentation",
    slug: overrides.id,
    description: "",
    summary: "",
    content_schema_version: 1,
    content_hash: "",
    node_version: 1,
    inheritance_policy: "contextual",
    is_entry_point: false,
    entry_point_slug: null,
    verification_state: "draft",
    verified_version: null,
    position_x: 0,
    position_y: 0,
    sort_order: 0,
    depth: 0,
    path: `/${overrides.id}`,
    status: "active",
    created_by: "u1",
    created_by_type: "admin",
    created_at: "2027-01-01T00:00:00Z",
    updated_at: "2027-01-01T00:00:00Z",
    ...overrides,
  };
}

function makeRel(source: string, target: string, id = `${source}->${target}`): ContextRelationshipDTO {
  return {
    id,
    context_space_id: "space-1",
    graph_id: "graph-1",
    source_node_id: source,
    target_node_id: target,
    relationship_type: "depends_on",
    label: "depends on",
    relationship_version: 1,
    created_by: "u1",
    created_by_type: "admin",
    created_at: "2027-01-01T00:00:00Z",
    updated_at: "2027-01-01T00:00:00Z",
  };
}

describe("computeGraphLayout", () => {
  it("returns empty array for empty graph", () => {
    expect(computeGraphLayout([], [], "tree-tb")).toEqual([]);
  });

  it("places child nodes below parent in tree-tb mode", () => {
    const root = makeNode({ id: "root", name: "Root", is_master_node: true });
    const childA = makeNode({ id: "a", name: "Alpha", parent_id: "root" });
    const childB = makeNode({ id: "b", name: "Beta", parent_id: "root" });

    const result = computeGraphLayout([root, childA, childB], [], "tree-tb");
    const byId = new Map(result.map((p) => [p.id, p]));

    expect(byId.get("a")!.position_y).toBeGreaterThan(byId.get("root")!.position_y);
    expect(byId.get("b")!.position_y).toBe(byId.get("a")!.position_y);
    expect(byId.get("b")!.position_x).toBeGreaterThan(byId.get("a")!.position_x);
  });

  it("places child nodes to the right of parent in tree-lr mode", () => {
    const root = makeNode({ id: "root", name: "Root", is_master_node: true });
    const child = makeNode({ id: "c", name: "Child", parent_id: "root" });

    const result = computeGraphLayout([root, child], [], "tree-lr");
    const byId = new Map(result.map((p) => [p.id, p]));

    expect(isHorizontalLayout("tree-lr")).toBe(true);
    expect(isHorizontalLayout("tree-tb")).toBe(false);
    expect(byId.get("c")!.position_x).toBeGreaterThan(byId.get("root")!.position_x);
  });

  it("uses semantic relationships as DAG hints when no hierarchy exists", () => {
    const a = makeNode({ id: "a", name: "Master A", is_master_node: true });
    const b = makeNode({ id: "b", name: "Detail B" });
    const result = computeGraphLayout([a, b], [makeRel("a", "b")], "tree-tb");
    const byId = new Map(result.map((p) => [p.id, p]));

    expect(byId.get("b")!.position_y).toBeGreaterThan(byId.get("a")!.position_y);
  });

  it("produces distinct grid coordinates for every node", () => {
    const nodes = [
      makeNode({ id: "n1", name: "One" }),
      makeNode({ id: "n2", name: "Two" }),
      makeNode({ id: "n3", name: "Three" }),
      makeNode({ id: "n4", name: "Four" }),
    ];
    const result = computeGraphLayout(nodes, [], "grid");
    const uniqueCoords = new Set(result.map((p) => `${p.position_x},${p.position_y}`));
    expect(uniqueCoords.size).toBe(4);
  });

  it("handles radial layout with master node centered at origin", () => {
    const master = makeNode({ id: "m", name: "Master", is_master_node: true });
    const c1 = makeNode({ id: "c1", name: "C1" });
    const c2 = makeNode({ id: "c2", name: "C2" });

    const result = computeGraphLayout([master, c1, c2], [], "radial");
    const byId = new Map(result.map((p) => [p.id, p]));

    expect(byId.get("m")).toEqual({ id: "m", position_x: 0, position_y: 0 });
    expect(byId.get("c1")!.position_y).not.toBe(byId.get("c2")!.position_y);
  });

  it("handles cycles safely without infinite recursion", () => {
    const a = makeNode({ id: "a", name: "A", parent_id: "b" });
    const b = makeNode({ id: "b", name: "B", parent_id: "a" });
    const result = computeGraphLayout([a, b], [], "tree-tb");
    expect(result).toHaveLength(2);
  });
});
