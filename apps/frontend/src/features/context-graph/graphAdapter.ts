import { MarkerType } from "@xyflow/react";
import type { DirectiveDTO } from "@/types/api/directives";
import type {
  ContextNodeDTO,
  ContextRelationshipDTO,
} from "@/types/api/contextNodes";
import type {
  AdaptedGraphResult,
  CanvasLayoutDirection,
  ContextCanvasEdge,
  ContextCanvasNode,
  EdgePathStyle,
} from "./types";

const FALLBACK_COL_WIDTH = 316;
const FALLBACK_ROW_HEIGHT = 180;
const FALLBACK_COLS = 4;

/**
 * Pure adapter translating backend Context Graph DTOs into React Flow nodes and edges.
 *
 * Enforces canonical Referenzo domain boundaries:
 * - Only nodes belonging to the active (spaceId, graphId) are rendered.
 * - Hierarchy edges represent parent-child containment with directional arrows.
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
  edgeStyle?: EdgePathStyle;
  layoutDirection?: CanvasLayoutDirection;
  readOnly?: boolean;
  onDeleteEdge?: (relationship: ContextRelationshipDTO) => void;
  onReverseEdge?: (relationship: ContextRelationshipDTO) => void;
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
    edgeStyle = "smooth",
    layoutDirection = "TB",
    readOnly = false,
    onDeleteEdge,
    onReverseEdge,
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
        layoutDirection,
      },
      ...(node.width ? { width: node.width } : {}),
      ...(node.height ? { height: node.height } : {}),
    };
  });

  const isHorizontal = layoutDirection === "LR";
  const sourceHandle = isHorizontal ? "out-right" : "out-bottom";
  const targetHandle = isHorizontal ? "in-left" : "in-top";

  const canvasEdges: ContextCanvasEdge[] = [];

  if (showHierarchyEdges) {
    for (const node of scopedNodes) {
      if (!node.parent_id || !nodeIds.has(node.parent_id)) continue;
      canvasEdges.push({
        id: `hier:${node.parent_id}->${node.id}`,
        type: "contextEdge",
        source: node.parent_id,
        target: node.id,
        sourceHandle,
        targetHandle,
        animated: false,
        markerEnd: {
          type: MarkerType.Arrow,
          width: 16,
          height: 16,
          color: "var(--md-sys-color-outline)",
        },
        data: {
          kind: "hierarchy",
          label: "contains",
          edgeStyle,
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

    const isBlocking = rel.relationship_type === "blocks";
    const isDependency = rel.relationship_type === "depends_on";
    const isBidirectional = rel.relationship_type === "related_to";
    const markerColor = isBlocking
      ? "var(--md-sys-color-error)"
      : isDependency
        ? "var(--md-sys-color-primary)"
        : "var(--rfz-graph-relationship-color)";

    canvasEdges.push({
      id: `rel:${rel.id}`,
      type: "contextEdge",
      source: rel.source_node_id,
      target: rel.target_node_id,
      sourceHandle,
      targetHandle,
      animated: !reducedMotion && (isDependency || isBlocking),
      ...(isBidirectional
        ? {
            markerStart: {
              type: MarkerType.ArrowClosed,
              width: 14,
              height: 14,
              color: markerColor,
            },
          }
        : {}),
      markerEnd: {
        type: MarkerType.ArrowClosed,
        width: 15,
        height: 15,
        color: markerColor,
      },
      data: {
        kind: "relationship",
        label: rel.label || rel.relationship_type.replaceAll("_", " "),
        edgeStyle,
        relationshipType: rel.relationship_type,
        relationship: rel,
        readOnly,
        onDeleteEdge,
        onReverseEdge,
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

/**
 * Reconciles fresh React Flow nodes derived from TanStack Query with the live
 * controlled nodes array owned by React Flow.
 *
 * Preserves React Flow's internal `measured` dimensions and `dragging` flag so
 * drag/drop never loses initialization (Error #015), preserves in-flight
 * positions for protected (dragging or pending-save) nodes, and reuses object
 * references when a node is unchanged so `React.memo` avoids wasted renders.
 */
export function reconcileCanvasNodes(
  prevNodes: ContextCanvasNode[],
  nextAdaptedNodes: ContextCanvasNode[],
  selectedNodeIds: ReadonlySet<string>,
  protectedNodeIds: ReadonlySet<string>,
): ContextCanvasNode[] {
  if (prevNodes.length === 0) {
    return nextAdaptedNodes.map((node) =>
      selectedNodeIds.has(node.id) ? { ...node, selected: true } : node,
    );
  }

  const prevById = new Map<string, ContextCanvasNode>();
  for (const prev of prevNodes) {
    prevById.set(prev.id, prev);
  }

  let arrayChanged = prevNodes.length !== nextAdaptedNodes.length;
  const reconciled: ContextCanvasNode[] = nextAdaptedNodes.map((next, idx) => {
    const existing = prevById.get(next.id);
    const shouldSelect = selectedNodeIds.has(next.id);

    if (!existing) {
      arrayChanged = true;
      return shouldSelect ? { ...next, selected: true } : next;
    }

    const keepPosition = protectedNodeIds.has(next.id);
    const nextPosition = keepPosition ? existing.position : next.position;
    const positionUnchanged =
      existing.position.x === nextPosition.x &&
      existing.position.y === nextPosition.y;
    const dataUnchanged =
      existing.data.node === next.data.node &&
      existing.data.directiveName === next.data.directiveName &&
      existing.data.layoutDirection === next.data.layoutDirection;
    const selectedUnchanged = Boolean(existing.selected) === shouldSelect;
    const sizeUnchanged =
      existing.width === next.width && existing.height === next.height;

    if (positionUnchanged && dataUnchanged && selectedUnchanged && sizeUnchanged) {
      if (prevNodes[idx] !== existing) {
        arrayChanged = true;
      }
      return existing;
    }

    arrayChanged = true;
    return {
      ...next,
      position: nextPosition,
      selected: shouldSelect,
      ...(existing.measured ? { measured: existing.measured } : {}),
      ...(existing.dragging !== undefined ? { dragging: existing.dragging } : {}),
    };
  });

  return arrayChanged ? reconciled : prevNodes;
}
