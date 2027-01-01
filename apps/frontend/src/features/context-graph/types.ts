import type { Edge, Node } from "@xyflow/react";
import type { DirectiveDTO } from "@/types/api/directives";
import type {
  ContextNodeDTO,
  ContextRelationshipDTO,
  RelationshipType,
} from "@/types/api/contextNodes";

export type EdgePathStyle = "smooth" | "bezier" | "straight";
export type CanvasBackgroundStyle = "dots" | "lines" | "cross" | "none";
export type CanvasInteractionMode = "select" | "pan";
export type CanvasLayoutDirection = "TB" | "LR";

export type ContextCanvasNodeData = {
  [key: string]: unknown;
  node: ContextNodeDTO;
  directiveName: string | null;
  layoutDirection?: CanvasLayoutDirection;
};

export type ContextCanvasNode = Node<ContextCanvasNodeData, "contextNode">;

export type ContextCanvasEdgeKind = "hierarchy" | "relationship";

export type ContextCanvasEdgeData = {
  [key: string]: unknown;
  kind: ContextCanvasEdgeKind;
  label: string;
  edgeStyle: EdgePathStyle;
  relationshipType?: RelationshipType;
  relationship?: ContextRelationshipDTO;
  readOnly?: boolean;
  onDeleteEdge?: (relationship: ContextRelationshipDTO) => void;
  onReverseEdge?: (relationship: ContextRelationshipDTO) => void;
};

export type ContextCanvasEdge = Edge<ContextCanvasEdgeData, "contextEdge">;

export interface AdaptedGraphResult {
  nodes: ContextCanvasNode[];
  edges: ContextCanvasEdge[];
  rejectedRelationshipCount: number;
  directiveMap: Map<string, DirectiveDTO>;
}
