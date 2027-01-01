import {
  Background,
  BackgroundVariant,
  ConnectionLineType,
  MiniMap,
  PanOnScrollMode,
  ReactFlow,
  SelectionMode,
  useReactFlow,
  type Connection,
  type EdgeTypes,
  type NodeTypes,
  type OnNodesChange,
  type OnSelectionChangeParams,
  type Viewport,
  type XYPosition,
} from "@xyflow/react";
import { memo, useCallback, useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { ContextGraphEdge } from "./ContextGraphEdge";
import { ContextGraphNode } from "./ContextGraphNode";
import { reconcileCanvasNodes } from "./graphAdapter";
import type {
  CanvasBackgroundStyle,
  CanvasInteractionMode,
  ContextCanvasEdge,
  ContextCanvasNode,
  EdgePathStyle,
} from "./types";

// Defined outside component body per @xyflow/react performance contract.
const NODE_TYPES: NodeTypes = {
  contextNode: ContextGraphNode,
};

const EDGE_TYPES: EdgeTypes = {
  contextEdge: ContextGraphEdge,
};

const SNAP_GRID: [number, number] = [16, 16];
const PAN_ON_DRAG_SELECT: number[] = [1, 2];
const PRO_OPTIONS = { hideAttribution: false } as const;
const CONNECTION_LINE_STYLE = { stroke: "var(--md-sys-color-primary)", strokeWidth: 2 } as const;
const MINIMAP_STYLE = { width: 152, height: 96 } as const;
const AUTO_FIT_PADDING = { top: "76px", right: "340px", bottom: "96px", left: "88px" } as const;

function isValidCanvasConnection(connection: Connection | ContextCanvasEdge): boolean {
  if (!connection.source || !connection.target) return false;
  if (connection.source === connection.target) return false;
  return true;
}

function getMiniMapNodeColor(node: ContextCanvasNode): string {
  if (node.selected) return "var(--md-sys-color-primary)";
  if (node.data?.node?.is_master_node) return "var(--md-sys-color-tertiary)";
  if (node.data?.node?.status === "archived") return "var(--md-sys-color-surface-container-highest)";
  return "var(--md-sys-color-secondary)";
}

export interface CanvasViewportProps {
  spaceId: string;
  adaptedNodes: ContextCanvasNode[];
  edges: ContextCanvasEdge[];
  selectedNodeIds: string[];
  pendingPositionsRef: RefObject<Map<string, number>>;
  savedViewport?: Viewport;
  readOnly: boolean;
  snapToGrid: boolean;
  interactionMode: CanvasInteractionMode;
  edgeStyle: EdgePathStyle;
  backgroundStyle: CanvasBackgroundStyle;
  onSelectionChange: (params: OnSelectionChangeParams<ContextCanvasNode, ContextCanvasEdge>) => void;
  onNodeClick: (event: React.MouseEvent, node: ContextCanvasNode) => void;
  onEdgeClick: (event: React.MouseEvent, edge: ContextCanvasEdge) => void;
  onEdgeContextMenu: (event: React.MouseEvent, edge: ContextCanvasEdge) => void;
  onPaneClick: () => void;
  onPaneContextMenu: (event: MouseEvent | React.MouseEvent) => void;
  onNodeContextMenu: (event: React.MouseEvent, node: ContextCanvasNode) => void;
  onMoveEnd: (event: unknown, viewport: Viewport) => void;
  onConnect: (connection: Connection) => void;
  onNodeDragBegin?: () => void;
  onNodeMoveCommit: (nodeId: string, startPos: XYPosition, finalPos: XYPosition) => void;
  children?: ReactNode;
}

/**
 * Isolated high-frequency React Flow viewport boundary.
 *
 * Owns controlled `nodes` state and `changes.applyTo(current)` updates so
 * intermediate drag pointer-moves never re-render the parent Canvas shell,
 * toolbar, Inspector, Layers panel, or Context Menu.
 */
function CanvasViewportInner({
  spaceId,
  adaptedNodes,
  edges,
  selectedNodeIds,
  pendingPositionsRef,
  savedViewport,
  readOnly,
  snapToGrid,
  interactionMode,
  edgeStyle,
  backgroundStyle,
  onSelectionChange,
  onNodeClick,
  onEdgeClick,
  onEdgeContextMenu,
  onPaneClick,
  onPaneContextMenu,
  onNodeContextMenu,
  onMoveEnd,
  onConnect,
  onNodeDragBegin,
  onNodeMoveCommit,
  children,
}: CanvasViewportProps) {
  const reactFlow = useReactFlow<ContextCanvasNode, ContextCanvasEdge>();
  const [nodes, setNodes] = useState<ContextCanvasNode[]>([]);

  const dragStartPosRef = useRef<Map<string, XYPosition>>(new Map());
  const draggingNodeIdsRef = useRef<Set<string>>(new Set());
  const didAutoFitRef = useRef(false);

  // Reconcile query-derived nodes into React Flow's controlled node state while
  // preserving `measured` dimensions (prevents Error #015), `dragging`, and
  // in-flight drag/save positions.
  useEffect(() => {
    const selectedSet = new Set(selectedNodeIds);
    const protectedIds = new Set<string>([
      ...draggingNodeIdsRef.current,
      ...(pendingPositionsRef.current ? pendingPositionsRef.current.keys() : []),
    ]);
    setNodes((prev) =>
      reconcileCanvasNodes(prev, adaptedNodes, selectedSet, protectedIds),
    );
  }, [adaptedNodes, pendingPositionsRef, selectedNodeIds]);

  // One-time fitView after initial nodes arrive when no viewport is saved.
  useEffect(() => {
    if (savedViewport || didAutoFitRef.current || nodes.length === 0) return;
    didAutoFitRef.current = true;
    const raf = window.requestAnimationFrame(() => {
      void reactFlow.fitView({ padding: AUTO_FIT_PADDING, maxZoom: 1, duration: 0 });
    });
    return () => window.cancelAnimationFrame(raf);
  }, [nodes.length, reactFlow, savedViewport]);

  const handleNodesChange = useCallback<OnNodesChange<ContextCanvasNode>>((changes) => {
    setNodes((current) => changes.applyTo(current));
  }, []);

  const handleNodeDragStart = useCallback(
    (_event: unknown, node: ContextCanvasNode) => {
      onNodeDragBegin?.();
      draggingNodeIdsRef.current.add(node.id);
      dragStartPosRef.current.set(node.id, { x: node.position.x, y: node.position.y });
    },
    [onNodeDragBegin],
  );

  const handleNodeDragStop = useCallback(
    (_event: unknown, node: ContextCanvasNode) => {
      draggingNodeIdsRef.current.delete(node.id);
      const startPos = dragStartPosRef.current.get(node.id);
      dragStartPosRef.current.delete(node.id);

      if (!startPos) return;
      const finalPos: XYPosition = { x: node.position.x, y: node.position.y };

      if (readOnly) {
        setNodes((current) =>
          current.map((candidate) =>
            candidate.id === node.id ? { ...candidate, position: startPos } : candidate,
          ),
        );
        return;
      }

      if (
        Math.abs(startPos.x - finalPos.x) <= 0.5 &&
        Math.abs(startPos.y - finalPos.y) <= 0.5
      ) {
        return;
      }

      onNodeMoveCommit(node.id, startPos, finalPos);
    },
    [onNodeMoveCommit, readOnly],
  );

  const resolvedBgVariant =
    backgroundStyle === "lines"
      ? BackgroundVariant.Lines
      : backgroundStyle === "cross"
        ? BackgroundVariant.Cross
        : BackgroundVariant.Dots;

  const connectionLineType =
    edgeStyle === "bezier"
      ? ConnectionLineType.Bezier
      : edgeStyle === "straight"
        ? ConnectionLineType.Straight
        : ConnectionLineType.SmoothStep;

  return (
    <ReactFlow<ContextCanvasNode, ContextCanvasEdge>
      key={spaceId}
      nodes={nodes}
      edges={edges}
      nodeTypes={NODE_TYPES}
      edgeTypes={EDGE_TYPES}
      defaultViewport={savedViewport}
      minZoom={0.2}
      maxZoom={2}
      snapToGrid={snapToGrid}
      snapGrid={SNAP_GRID}
      panOnScroll
      panOnScrollMode={PanOnScrollMode.Free}
      zoomOnScroll={false}
      zoomActivationKeyCode="Control"
      panOnDrag={interactionMode === "pan" ? true : PAN_ON_DRAG_SELECT}
      selectionOnDrag={interactionMode === "select"}
      elevateNodesOnSelect
      elevateEdgesOnSelect
      connectOnClick
      autoPanOnConnect
      autoPanOnNodeDrag
      autoPanOnSelection
      connectionLineType={connectionLineType}
      connectionLineStyle={CONNECTION_LINE_STYLE}
      nodesDraggable={!readOnly}
      nodesConnectable={!readOnly}
      isValidConnection={isValidCanvasConnection}
      onConnect={onConnect}
      selectionMode={SelectionMode.Partial}
      multiSelectionKeyCode="Shift"
      onNodesChange={handleNodesChange}
      onSelectionChange={onSelectionChange}
      onNodeClick={onNodeClick}
      onEdgeClick={onEdgeClick}
      onEdgeContextMenu={onEdgeContextMenu}
      onPaneClick={onPaneClick}
      onPaneContextMenu={onPaneContextMenu}
      onNodeContextMenu={onNodeContextMenu}
      onMoveEnd={onMoveEnd}
      onNodeDragStart={handleNodeDragStart}
      onNodeDragStop={handleNodeDragStop}
      proOptions={PRO_OPTIONS}
    >
      {backgroundStyle !== "none" ? (
        <Background
          variant={resolvedBgVariant}
          gap={backgroundStyle === "lines" ? 32 : 24}
          size={backgroundStyle === "dots" ? 1.25 : 1}
          color="var(--rfz-canvas-grid-color)"
        />
      ) : null}

      <MiniMap<ContextCanvasNode>
        position="bottom-left"
        pannable
        zoomable
        className="hidden !mb-3.5 !ml-[4.25rem] lg:block"
        style={MINIMAP_STYLE}
        nodeColor={getMiniMapNodeColor}
      />

      {children}
    </ReactFlow>
  );
}

export const CanvasViewport = memo(CanvasViewportInner);
