export type GraphNodeId =
  | "project"
  | "requirements"
  | "architecture"
  | "decisions"
  | "design"
  | "rules"
  | "references";

export type GraphColor = "paper" | "sage" | "lilac" | "stone";

export type GraphNode = {
  id: GraphNodeId;
  label: string;
  kind: string;
  description: string;
  position: [number, number, number];
  shape: "box" | "sphere" | "torus" | "octa";
  size: [number, number, number] | number;
  color: GraphColor;
  labelOffset: number;
  showLabel: boolean;
};

export type GraphEdge = {
  from: GraphNodeId;
  to: GraphNodeId;
  bend?: number;
  zBend?: number;
};

export const GRAPH_NODES: GraphNode[] = [
  {
    id: "project",
    label: "Project · Atlas",
    kind: "Project root",
    description: "One structured source of truth for the whole project.",
    position: [0, 0, 0],
    shape: "box",
    size: [1.18, 1.18, 1.18],
    color: "paper",
    labelOffset: 0.98,
    showLabel: true,
  },
  {
    id: "requirements",
    label: "Requirements",
    kind: "Context node",
    description: "What the product must do, linked to the architecture that delivers it.",
    position: [-2.05, 1.02, 0.45],
    shape: "box",
    size: [0.78, 0.88, 0.72],
    color: "sage",
    labelOffset: 0.72,
    showLabel: true,
  },
  {
    id: "architecture",
    label: "Architecture",
    kind: "Context node",
    description: "Services, components and dependencies in one connected map.",
    position: [1.95, 1.18, -0.4],
    shape: "box",
    size: [0.84, 0.84, 0.84],
    color: "lilac",
    labelOffset: 0.72,
    showLabel: true,
  },
  {
    id: "decisions",
    label: "Decisions",
    kind: "Context node",
    description: "The reasoning behind the system, kept next to the work it affects.",
    position: [2.1, -0.68, 0.5],
    shape: "sphere",
    size: 0.4,
    color: "paper",
    labelOffset: 0.66,
    showLabel: true,
  },
  {
    id: "design",
    label: "Design",
    kind: "Context node",
    description: "UX flows and interface decisions tied to requirements and rules.",
    position: [-1.85, -1.02, 0.4],
    shape: "torus",
    size: 0.46,
    color: "stone",
    labelOffset: 0.76,
    showLabel: true,
  },
  {
    id: "rules",
    label: "Rules",
    kind: "Constraint",
    description: "Do and don't constraints that travel with the context.",
    position: [0.42, -1.78, 0.55],
    shape: "box",
    size: [0.58, 0.58, 0.58],
    color: "lilac",
    labelOffset: 0.56,
    showLabel: false,
  },
  {
    id: "references",
    label: "References",
    kind: "Context node",
    description: "Source documents and research that inform the project.",
    position: [-0.42, 1.92, -0.85],
    shape: "octa",
    size: 0.34,
    color: "sage",
    labelOffset: 0.52,
    showLabel: false,
  },
];

export const GRAPH_EDGES: GraphEdge[] = [
  { from: "project", to: "requirements", bend: 0.34, zBend: 0.15 },
  { from: "project", to: "architecture", bend: -0.32, zBend: -0.1 },
  { from: "project", to: "decisions", bend: 0.32, zBend: 0.2 },
  { from: "project", to: "design", bend: -0.3, zBend: 0.1 },
  { from: "project", to: "rules", bend: 0.24, zBend: 0.25 },
  { from: "project", to: "references", bend: 0.2, zBend: -0.15 },
  { from: "requirements", to: "references", bend: 0.2, zBend: 0.1 },
  { from: "requirements", to: "architecture", bend: -0.72, zBend: -0.3 },
  { from: "architecture", to: "decisions", bend: -0.28, zBend: 0.18 },
  { from: "design", to: "rules", bend: 0.28, zBend: 0.12 },
  { from: "rules", to: "decisions", bend: 0.22, zBend: 0.15 },
];

export const NODE_HEX: Record<GraphColor, string> = {
  paper: "#F1EFE9",
  sage: "#B6C5A5",
  lilac: "#B9A8D8",
  stone: "#A7A79C",
};

export const NODE_BY_ID: Record<GraphNodeId, GraphNode> = GRAPH_NODES.reduce(
  (acc, node) => {
    acc[node.id] = node;
    return acc;
  },
  {} as Record<GraphNodeId, GraphNode>,
);

export const NODE_CONNECTIONS: Record<GraphNodeId, number> = GRAPH_EDGES.reduce(
  (acc, edge) => {
    acc[edge.from] = (acc[edge.from] ?? 0) + 1;
    acc[edge.to] = (acc[edge.to] ?? 0) + 1;
    return acc;
  },
  {} as Record<GraphNodeId, number>,
);
