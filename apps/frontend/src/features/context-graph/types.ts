import type { Edge, Node } from "@xyflow/react";
import type {
  ContextDirectiveDTO,
  ContextNodeDTO,
  ContextRelationshipDTO,
  RelationshipType,
} from "@/lib/contextGraphApi";

export type ContextCanvasNodeData = {
  [key: string]: unknown;
  node: ContextNodeDTO;
  directiveName: string | null;
};

export type ContextCanvasNode = Node<ContextCanvasNodeData, "contextNode">;

export type ContextCanvasEdgeKind = "hierarchy" | "relationship";

export type ContextCanvasEdgeData = {
  [key: string]: unknown;
  kind: ContextCanvasEdgeKind;
  label: string;
  relationshipType?: RelationshipType;
  relationship?: ContextRelationshipDTO;
};

export type ContextCanvasEdge = Edge<ContextCanvasEdgeData, "contextEdge">;

export interface AdaptedGraphResult {
  nodes: ContextCanvasNode[];
  edges: ContextCanvasEdge[];
  rejectedRelationshipCount: number;
  directiveMap: Map<string, ContextDirectiveDTO>;
}
