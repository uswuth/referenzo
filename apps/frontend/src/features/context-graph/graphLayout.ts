import type {
  ContextNodeDTO,
  ContextRelationshipDTO,
} from "@/types/api/contextNodes";

export type GraphLayoutMode = "tree-tb" | "tree-lr" | "grid" | "radial";

export interface NodePositionPatch {
  id: string;
  position_x: number;
  position_y: number;
}

const NODE_WIDTH = 252;
const NODE_HEIGHT = 128;
const H_GAP = 64;
const V_GAP = 84;
const SUBTREE_GAP = 96;

function roundCoord(value: number): number {
  return Math.round(value * 100) / 100;
}

/**
 * Computes deterministic positions for a set of Context Graph nodes using
 * hierarchy parent-child links (with Master Nodes anchored as roots) and
 * optional semantic relationships as tie-breakers.
 *
 * Pure function: zero DOM or React Flow runtime dependency, safe against cycles.
 */
export function computeGraphLayout(
  nodes: ContextNodeDTO[],
  relationships: ContextRelationshipDTO[],
  mode: GraphLayoutMode,
): NodePositionPatch[] {
  if (nodes.length === 0) return [];

  const sortedNodes = [...nodes].sort((a, b) => {
    if (a.is_master_node !== b.is_master_node) return a.is_master_node ? -1 : 1;
    if (a.sort_order !== b.sort_order) return a.sort_order - b.sort_order;
    return a.name.localeCompare(b.name);
  });

  if (mode === "grid") {
    const cols = Math.max(2, Math.ceil(Math.sqrt(sortedNodes.length)));
    return sortedNodes.map((node, index) => ({
      id: node.id,
      position_x: roundCoord((index % cols) * (NODE_WIDTH + H_GAP)),
      position_y: roundCoord(Math.floor(index / cols) * (NODE_HEIGHT + V_GAP)),
    }));
  }

  if (mode === "radial") {
    const masterNodes = sortedNodes.filter((n) => n.is_master_node);
    const otherNodes = sortedNodes.filter((n) => !n.is_master_node);
    const positions = new Map<string, { x: number; y: number }>();

    if (masterNodes.length === 1) {
      positions.set(masterNodes[0].id, { x: 0, y: 0 });
    } else if (masterNodes.length > 1) {
      const innerRadius = Math.max(220, masterNodes.length * 100);
      masterNodes.forEach((node, idx) => {
        const angle = (2 * Math.PI * idx) / masterNodes.length - Math.PI / 2;
        positions.set(node.id, {
          x: Math.cos(angle) * innerRadius,
          y: Math.sin(angle) * innerRadius,
        });
      });
    }

    const outerRadius =
      masterNodes.length > 0
        ? Math.max(460, masterNodes.length * 110 + otherNodes.length * 24)
        : Math.max(240, otherNodes.length * 60);

    otherNodes.forEach((node, idx) => {
      const angle = (2 * Math.PI * idx) / Math.max(1, otherNodes.length) - Math.PI / 2;
      positions.set(node.id, {
        x: Math.cos(angle) * outerRadius,
        y: Math.sin(angle) * outerRadius,
      });
    });

    return sortedNodes.map((node) => {
      const pos = positions.get(node.id) ?? { x: 0, y: 0 };
      return {
        id: node.id,
        position_x: roundCoord(pos.x),
        position_y: roundCoord(pos.y),
      };
    });
  }

  // Hierarchical tree layout (TB or LR) with cycle protection.
  const nodeIds = new Set(sortedNodes.map((n) => n.id));
  const childrenByParent = new Map<string, ContextNodeDTO[]>();
  const hasParent = new Set<string>();

  for (const node of sortedNodes) {
    if (node.parent_id && nodeIds.has(node.parent_id) && node.parent_id !== node.id) {
      const list = childrenByParent.get(node.parent_id) ?? [];
      list.push(node);
      childrenByParent.set(node.parent_id, list);
      hasParent.add(node.id);
    }
  }

  // Fallback: if no explicit hierarchy links exist, use semantic relationships as DAG hints.
  const hasExplicitHierarchy = hasParent.size > 0;
  if (!hasExplicitHierarchy && relationships.length > 0) {
    const byId = new Map(sortedNodes.map((n) => [n.id, n]));
    for (const rel of relationships) {
      if (
        !nodeIds.has(rel.source_node_id) ||
        !nodeIds.has(rel.target_node_id) ||
        rel.source_node_id === rel.target_node_id ||
        hasParent.has(rel.target_node_id)
      ) {
        continue;
      }
      const targetNode = byId.get(rel.target_node_id);
      if (!targetNode || targetNode.is_master_node) continue;
      const list = childrenByParent.get(rel.source_node_id) ?? [];
      list.push(targetNode);
      childrenByParent.set(rel.source_node_id, list);
      hasParent.add(rel.target_node_id);
    }
  }

  const roots = sortedNodes.filter((n) => !hasParent.has(n.id));
  const visited = new Set<string>();
  const leafSpanCache = new Map<string, number>();

  const measureSpan = (nodeId: string, stack: Set<string>): number => {
    if (leafSpanCache.has(nodeId)) return leafSpanCache.get(nodeId)!;
    if (stack.has(nodeId)) return 1;
    stack.add(nodeId);
    const children = (childrenByParent.get(nodeId) ?? []).filter(
      (c) => !stack.has(c.id),
    );
    const span =
      children.length === 0
        ? 1
        : children.reduce((sum, child) => sum + measureSpan(child.id, stack), 0);
    stack.delete(nodeId);
    leafSpanCache.set(nodeId, span);
    return span;
  };

  const isHorizontal = mode === "tree-lr";
  const primaryUnit = isHorizontal ? NODE_WIDTH + H_GAP * 1.4 : NODE_HEIGHT + V_GAP;
  const secondaryUnit = isHorizontal ? NODE_HEIGHT + V_GAP * 0.7 : NODE_WIDTH + H_GAP;
  const coords = new Map<string, { x: number; y: number }>();

  const placeSubtree = (node: ContextNodeDTO, depth: number, startSlot: number) => {
    if (visited.has(node.id)) return;
    visited.add(node.id);

    const span = measureSpan(node.id, new Set());
    const centerSlot = startSlot + span / 2 - 0.5;
    const x = isHorizontal ? depth * primaryUnit : centerSlot * secondaryUnit;
    const y = isHorizontal ? centerSlot * secondaryUnit : depth * primaryUnit;
    coords.set(node.id, { x, y });

    let cursor = startSlot;
    for (const child of childrenByParent.get(node.id) ?? []) {
      if (visited.has(child.id)) continue;
      const childSpan = measureSpan(child.id, new Set());
      placeSubtree(child, depth + 1, cursor);
      cursor += childSpan;
    }
  };

  let slotCursor = 0;
  for (const root of roots) {
    if (visited.has(root.id)) continue;
    const span = measureSpan(root.id, new Set());
    placeSubtree(root, 0, slotCursor);
    slotCursor += span + SUBTREE_GAP / secondaryUnit;
  }

  // Place any unreachable cycle nodes cleanly in a trailing row/column.
  for (const node of sortedNodes) {
    if (!visited.has(node.id)) {
      placeSubtree(node, 0, slotCursor);
      slotCursor += 1;
    }
  }

  return sortedNodes.map((node) => {
    const pos = coords.get(node.id) ?? { x: 0, y: 0 };
    return {
      id: node.id,
      position_x: roundCoord(pos.x),
      position_y: roundCoord(pos.y),
    };
  });
}

export function isHorizontalLayout(mode: GraphLayoutMode): boolean {
  return mode === "tree-lr";
}
