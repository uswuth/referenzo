import { describe, expect, it } from "vite-plus/test";
import type { DirectiveDTO } from "@/types/api/directives";
import type {
  ContextNodeDTO,
  ContextRelationshipDTO,
} from "@/types/api/contextNodes";
import { adaptGraphToCanvas, reconcileCanvasNodes } from "./graphAdapter";
import { useContextGraphStore } from "./useContextGraphStore";

const SPACE_A = "11111111-1111-4111-8111-111111111111";
const SPACE_B = "99999999-9999-4999-8999-999999999999";
const GRAPH_A = "22222222-2222-4222-8222-222222222222";
const DIR_1 = "33333333-3333-4333-8333-333333333333";

function makeNode(overrides: Partial<ContextNodeDTO>): ContextNodeDTO {
  return {
    id: "n1",
    graph_id: GRAPH_A,
    context_space_id: SPACE_A,
    directive_id: DIR_1,
    is_master_node: false,
    parent_id: null,
    node_type: "requirement",
    name: "Node",
    slug: "node",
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
    path: "/n1",
    status: "active",
    created_by: "u1",
    created_by_type: "admin",
    created_at: "2026-12-01T00:00:00Z",
    updated_at: "2026-12-01T00:00:00Z",
    ...overrides,
  };
}

const DIRECTIVES: DirectiveDTO[] = [
  {
    id: DIR_1,
    context_space_id: SPACE_A,
    graph_id: GRAPH_A,
    master_node_id: "n1",
    name: "Architecture",
    slug: "architecture",
    description: "",
    icon: "",
    color: "",
    default_retrieval_scope: "branch",
    inherit_global_rules: true,
    sort_order: 0,
    directive_version: 1,
    status: "active",
    created_by: "u1",
    created_by_type: "admin",
    created_at: "2026-12-01T00:00:00Z",
    updated_at: "2026-12-01T00:00:00Z",
  },
];

describe("adaptGraphToCanvas", () => {
  it("maps nodes, hierarchy containment edges, and directive labels", () => {
    const nodes = [
      makeNode({ id: "n1", name: "Master", is_master_node: true }),
      makeNode({ id: "n2", name: "Child", parent_id: "n1", depth: 1 }),
    ];

    const result = adaptGraphToCanvas({
      spaceId: SPACE_A,
      graphId: GRAPH_A,
      nodes,
      relationships: [],
      directives: DIRECTIVES,
      showHierarchyEdges: true,
      showSemanticEdges: true,
      reducedMotion: false,
    });

    expect(result.nodes).toHaveLength(2);
    expect(result.nodes[0].data.node.is_master_node).toBe(true);
    expect(result.nodes[0].data.directiveName).toBe("Architecture");
    expect(result.edges).toHaveLength(1);
    expect(result.edges[0].data?.kind).toBe("hierarchy");
    // Unpositioned nodes receive distinct deterministic fallback positions.
    expect(result.nodes[0].position).not.toEqual(result.nodes[1].position);
  });

  it("rejects cross-Context-Space relationships and out-of-scope nodes", () => {
    const nodes = [
      makeNode({ id: "n1" }),
      makeNode({ id: "n2", position_x: 300, position_y: 0 }),
      makeNode({ id: "foreign", context_space_id: SPACE_B }),
    ];

    const relationships: ContextRelationshipDTO[] = [
      {
        id: "r-ok",
        context_space_id: SPACE_A,
        graph_id: GRAPH_A,
        source_node_id: "n1",
        target_node_id: "n2",
        relationship_type: "depends_on",
        label: "requires",
        relationship_version: 1,
        created_by: "u1",
        created_by_type: "admin",
        created_at: "2026-12-01T00:00:00Z",
        updated_at: "2026-12-01T00:00:00Z",
      },
      {
        id: "r-cross-space",
        context_space_id: SPACE_B,
        graph_id: GRAPH_A,
        source_node_id: "n1",
        target_node_id: "n2",
        relationship_type: "references",
        label: "illegal",
        relationship_version: 1,
        created_by: "u1",
        created_by_type: "admin",
        created_at: "2026-12-01T00:00:00Z",
        updated_at: "2026-12-01T00:00:00Z",
      },
    ];

    const result = adaptGraphToCanvas({
      spaceId: SPACE_A,
      graphId: GRAPH_A,
      nodes,
      relationships,
      directives: DIRECTIVES,
      showHierarchyEdges: false,
      showSemanticEdges: true,
      reducedMotion: true,
    });

    expect(result.nodes).toHaveLength(2);
    expect(result.edges).toHaveLength(1);
    expect(result.edges[0].id).toBe("rel:r-ok");
    expect(result.edges[0].animated).toBe(false); // reducedMotion honored
    expect(result.rejectedRelationshipCount).toBe(1);
  });

  it("supports selection and per-space viewport persistence in store", () => {
    const store = useContextGraphStore.getState();
    store.setSelection(["n1", "n2"], null);
    expect(useContextGraphStore.getState().selectedNodeIds).toEqual(["n1", "n2"]);

    store.setViewport(SPACE_A, { x: 100, y: 50, zoom: 1.25 });
    expect(useContextGraphStore.getState().viewportBySpace[SPACE_A]).toEqual({
      x: 100,
      y: 50,
      zoom: 1.25,
    });

    store.clearSelection();
    expect(useContextGraphStore.getState().selectedNodeIds).toEqual([]);
  });
});

describe("reconcileCanvasNodes", () => {
  it("preserves React Flow measured bounds, dragging state, and object references", () => {
    const raw = [
      makeNode({ id: "n1", position_x: 10, position_y: 20 }),
      makeNode({ id: "n2", position_x: 300, position_y: 40 }),
    ];
    const adapted = adaptGraphToCanvas({
      spaceId: SPACE_A,
      graphId: GRAPH_A,
      nodes: raw,
      relationships: [],
      directives: DIRECTIVES,
      showHierarchyEdges: true,
      showSemanticEdges: true,
      reducedMotion: false,
    });

    // Simulate React Flow populating measured bounds via applyNodeChanges.
    const prev = adapted.nodes.map((n) => ({
      ...n,
      measured: { width: 252, height: 112 },
      dragging: n.id === "n1",
    }));

    // Unchanged reconciliation returns the exact same array reference.
    expect(reconcileCanvasNodes(prev, adapted.nodes, new Set(), new Set())).toBe(prev);

    // Server refresh moves n1 and updates n2's name while n1 is protected (dragging).
    const nextAdapted = adaptGraphToCanvas({
      spaceId: SPACE_A,
      graphId: GRAPH_A,
      nodes: [
        makeNode({ id: "n1", position_x: 999, position_y: 999 }),
        makeNode({ id: "n2", name: "Renamed", position_x: 320, position_y: 60 }),
      ],
      relationships: [],
      directives: DIRECTIVES,
      showHierarchyEdges: true,
      showSemanticEdges: true,
      reducedMotion: false,
    });

    const reconciled = reconcileCanvasNodes(
      prev,
      nextAdapted.nodes,
      new Set(["n2"]),
      new Set(["n1"]),
    );

    // n1 keeps live position, measured bounds, and dragging flag while protected.
    expect(reconciled[0].position).toEqual({ x: 10, y: 20 });
    expect(reconciled[0].measured).toEqual({ width: 252, height: 112 });
    expect(reconciled[0].dragging).toBe(true);

    // n2 updates data/position/selection while retaining measured dimensions.
    expect(reconciled[1].data.node.name).toBe("Renamed");
    expect(reconciled[1].position).toEqual({ x: 320, y: 60 });
    expect(reconciled[1].selected).toBe(true);
    expect(reconciled[1].measured).toEqual({ width: 252, height: 112 });
  });
});
