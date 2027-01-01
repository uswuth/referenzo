import type { DirectiveDTO } from "@/types/api/directives";
import type {
  ContextNodeDTO,
  ContextRelationshipDTO,
} from "@/types/api/contextNodes";
import type {
  AdaptedGraphResult,
  ContextCanvasEdge,
  ContextCanvasNode,
} from "./types";

const FALLBACK_COL_WIDTH = 280;
const FALLBACK_ROW_HEIGHT = 160;
const FALLBACK_COLS = 4;

/**
 * Pure adapter translating backend Context Graph DTOs into React Flow nodes and edges.
 *
 * Enforces canonical Referenzo domain boundaries:
 * - Only nodes belonging to the active (spaceId, graphId) are rendered.
 * - Hierarchy edges represent parent-child containment.
 * - Relationship edges represent semantic links and NEVER cross Context Spaces or Graphs.
 * - React Flow objects are derived view state; backend DTOs stay canonical in TanStack Query.
 */
export function adaptGraphToCanvas(params: {
  spaceId: string;
  graphId: string;
  nodes: ContextNodeDTO[];
  relationships: ContextRelationshipDTO[];
  directives: DirectiveDTO[];
  showHierarchyEdges: boolean;
  showSemanticEdges: boolean;
  reducedMotion: boolean;
}): AdaptedGraphResult {
  const {
    spaceId,
    graphId,
    nodes,
    relationships,
    directives,
    showHierarchyEdges,
    showSemanticEdges,
    reducedMotion,
  } = params;

  const directiveMap = new Map<string, DirectiveDTO>();
  for (const directive of directives) {
    if (directive.context_space_id === spaceId && directive.graph_id === graphId) {
      directiveMap.set(directive.id, directive);
    }
  }

  const scopedNodes = nodes.filter(
    (node) => node.context_space_id === spaceId && node.graph_id === graphId,
  );
  const nodeIds = new Set(scopedNodes.map((n) => n.id));

  // Detect unpositioned graphs (all at 0,0) and apply deterministic read-only grid placement.
  const allUnpositioned =
    scopedNodes.length > 1 &&
    scopedNodes.every((n) => n.position_x === 0 && n.position_y === 0);

  const canvasNodes: ContextCanvasNode[] = scopedNodes.map((node, idx) => {
    const directive = node.directive_id ? directiveMap.get(node.directive_id) : undefined;
    const x = allUnpositioned ? (idx % FALLBACK_COLS) * FALLBACK_COL_WIDTH : node.position_x;
    const y = allUnpositioned
      ? Math.floor(idx / FALLBACK_COLS) * FALLBACK_ROW_HEIGHT
      : node.position_y;

    return {
      id: node.id,
      type: "contextNode",
      position: { x, y },
      data: {
        node,
        directiveName: directive?.name ?? null,
      },
      ...(node.width ? { width: node.width } : {}),
      ...(node.height ? { height: node.height } : {}),
    };
  });

  const canvasEdges: ContextCanvasEdge[] = [];

  if (showHierarchyEdges) {
    for (const node of scopedNodes) {
      if (!node.parent_id || !nodeIds.has(node.parent_id)) continue;
      canvasEdges.push({
        id: `hier:${node.parent_id}->${node.id}`,
        type: "contextEdge",
        source: node.parent_id,
        target: node.id,
        animated: false,
        data: {
          kind: "hierarchy",
          label: "contains",
        },
      });
    }
  }

  let rejectedRelationshipCount = 0;
  for (const rel of relationships) {
    const withinBoundary =
      rel.context_space_id === spaceId &&
      rel.graph_id === graphId &&
      nodeIds.has(rel.source_node_id) &&
      nodeIds.has(rel.target_node_id);

    if (!withinBoundary) {
      rejectedRelationshipCount += 1;
      continue;
    }

    if (!showSemanticEdges) continue;

    canvasEdges.push({
      id: `rel:${rel.id}`,
      type: "contextEdge",
      source: rel.source_node_id,
      target: rel.target_node_id,
      animated: !reducedMotion && (rel.relationship_type === "depends_on" || rel.relationship_type === "blocks"),
      data: {
        kind: "relationship",
        label: rel.label || rel.relationship_type.replaceAll("_", " "),
        relationshipType: rel.relationship_type,
        relationship: rel,
      },
    });
  }

  return {
    nodes: canvasNodes,
    edges: canvasEdges,
    rejectedRelationshipCount,
    directiveMap,
  };
}
