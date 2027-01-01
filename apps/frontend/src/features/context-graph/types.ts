import type { Edge, Node } from "@xyflow/react";
import type { DirectiveDTO } from "@/types/api/directives";
import type {
  ContextNodeDTO,
  ContextRelationshipDTO,
  RelationshipType,
} from "@/types/api/contextNodes";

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
  directiveMap: Map<string, DirectiveDTO>;
}
