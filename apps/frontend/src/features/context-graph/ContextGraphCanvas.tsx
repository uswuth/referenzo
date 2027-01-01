import "@xyflow/react/dist/style.css";
import "./context-graph.css";
import {
  ReactFlowProvider,
  useReactFlow,
  type Connection,
  type OnSelectionChangeParams,
  type Viewport,
  type XYPosition,
} from "@xyflow/react";
import {
  AlertCircle,
  ArrowLeft,
  ChevronRight,
  Download,
  Layers,
  Plus,
  Redo2,
  Settings2,
  Undo2,
  UserCircle,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ExpressiveBadge,
  ExpressiveButton,
  ExpressiveIconButton,
} from "@/components/expressive";
import {
  useContextGraphDirectivesQuery,
  useContextGraphMutations,
  useContextGraphNodesQuery,
  useContextGraphRelationshipsQuery,
} from "@/hooks/context-graph/useContextGraph";
import { useFocusNodeRequest } from "@/hooks/context-graph/useFocusNodeRequest";
import { formatApiError } from "@/lib/api";
import { useAppearanceStore } from "@/store/useAppearanceStore";
import type {
  ContextNodeDTO,
  ContextNodeType,
  ContextRelationshipDTO,
} from "@/types/api/contextNodes";
import type { ContextSpace } from "@/types/api/contextSpaces";
import { CanvasActionsContext, type CanvasNodeActions } from "./CanvasActionsContext";
import { CanvasBottomDock } from "./CanvasBottomDock";
import { CanvasContextMenu, type CanvasContextMenuState } from "./CanvasContextMenu";
import { CanvasLayersPanel, type CanvasLayersWorkspace } from "./CanvasLayersPanel";
import { CanvasLeftDock } from "./CanvasLeftDock";
import { CanvasViewport } from "./CanvasViewport";
import { adaptGraphToCanvas } from "./graphAdapter";
import { computeGraphLayout, isHorizontalLayout, type GraphLayoutMode } from "./graphLayout";
import { GraphInspectorPanel, type InspectorMode } from "./GraphInspectorPanel";
import { InspectorCanvasSettings } from "./InspectorCanvasSettings";
import { InspectorLinkForm } from "./InspectorLinkForm";
import { InspectorNodeForm } from "./InspectorNodeForm";
import type { ContextCanvasEdge, ContextCanvasNode } from "./types";
import { useContextGraphStore } from "./useContextGraphStore";

const POSITION_SAVE_DEBOUNCE_MS = 1000;
const EMPTY_HISTORY = { past: [], future: [] };

export interface ContextGraphCanvasProps {
  workspaceId: string;
  space: ContextSpace;
  onBack: () => void;
  fullscreen?: boolean;
  workspaces?: CanvasLayersWorkspace[];
  spaces?: ContextSpace[];
  focusNodeId?: string;
  onFocusNodeConsumed?: () => void;
  onSelectTarget?: (workspaceId: string, spaceId: string) => void;
  onOpenProfile?: () => void;
}

function ContextGraphCanvasInner({
  workspaceId,
  space,
  onBack,
  fullscreen = false,
  workspaces = [],
  spaces = [],
  focusNodeId,
  onFocusNodeConsumed,
  onSelectTarget,
  onOpenProfile,
}: ContextGraphCanvasProps) {
  const reducedMotion = useAppearanceStore((s) => s.reducedMotion);
  const reactFlow = useReactFlow<ContextCanvasNode, ContextCanvasEdge>();

  const selectedNodeIds = useContextGraphStore((s) => s.selectedNodeIds);
  const selectedEdgeId = useContextGraphStore((s) => s.selectedEdgeId);
  const savedViewport = useContextGraphStore((s) => s.viewportBySpace[space.id]);
  const showHierarchyEdges = useContextGraphStore((s) => s.showHierarchyEdges);
  const showSemanticEdges = useContextGraphStore((s) => s.showSemanticEdges);
  const inspectorOpen = useContextGraphStore((s) => s.inspectorOpen);
  const edgeStyle = useContextGraphStore((s) => s.edgeStyle);
  const backgroundStyle = useContextGraphStore((s) => s.backgroundStyle);
  const snapToGrid = useContextGraphStore((s) => s.snapToGrid);
  const interactionMode = useContextGraphStore((s) => s.interactionMode);
  const layoutDirection = useContextGraphStore((s) => s.layoutDirection);
  const spaceHistory = useContextGraphStore((s) => s.historyBySpace[space.id] ?? EMPTY_HISTORY);

  const setSelection = useContextGraphStore((s) => s.setSelection);
  const clearSelection = useContextGraphStore((s) => s.clearSelection);
  const setViewport = useContextGraphStore((s) => s.setViewport);
  const toggleHierarchyEdges = useContextGraphStore((s) => s.toggleHierarchyEdges);
  const toggleSemanticEdges = useContextGraphStore((s) => s.toggleSemanticEdges);
  const setInspectorOpen = useContextGraphStore((s) => s.setInspectorOpen);
  const setEdgeStyle = useContextGraphStore((s) => s.setEdgeStyle);
  const setBackgroundStyle = useContextGraphStore((s) => s.setBackgroundStyle);
  const toggleSnapToGrid = useContextGraphStore((s) => s.toggleSnapToGrid);
  const setInteractionMode = useContextGraphStore((s) => s.setInteractionMode);
  const setLayoutDirection = useContextGraphStore((s) => s.setLayoutDirection);
  const pushHistory = useContextGraphStore((s) => s.pushHistory);
  const popUndo = useContextGraphStore((s) => s.popUndo);
  const popRedo = useContextGraphStore((s) => s.popRedo);

  // All creation/editing/settings open strictly INSIDE the Right Inspector (no popup dialogs).
  const [inspectorMode, setInspectorMode] = useState<InspectorMode>("details");
  const [draftDefaultType, setDraftDefaultType] = useState<ContextNodeType>("requirement");
  const [draftParentNode, setDraftParentNode] = useState<ContextNodeDTO | null>(null);
  const [draftTargetNode, setDraftTargetNode] = useState<ContextNodeDTO | null>(null);
  const [draftLinkSourceId, setDraftLinkSourceId] = useState("");
  const [draftLinkTargetId, setDraftLinkTargetId] = useState("");
  const [inspectorError, setInspectorError] = useState<string | null>(null);

  const [contextMenu, setContextMenu] = useState<CanvasContextMenuState | null>(null);
  const [layersOpen, setLayersOpen] = useState(false);
  const [hasUnsavedPositions, setHasUnsavedPositions] = useState(false);

  const pendingPositionsRef = useRef<Map<string, number>>(new Map());
  const dirtyPositionsRef = useRef<Map<string, { position: XYPosition; token: number }>>(
    new Map(),
  );
  const saveTimerRef = useRef<number | null>(null);
  const dragTokenRef = useRef(0);

  // Responsive panel auto-collapse on shrink below 1024px.
  useEffect(() => {
    if (!fullscreen || typeof window === "undefined" || typeof window.matchMedia !== "function") {
      return;
    }
    const mq = window.matchMedia("(max-width: 1023px)");
    const enforceSinglePanel = () => {
      if (mq.matches && useContextGraphStore.getState().inspectorOpen) {
        setInspectorOpen(false);
      }
    };
    enforceSinglePanel();
    mq.addEventListener("change", enforceSinglePanel);
    return () => mq.removeEventListener("change", enforceSinglePanel);
  }, [fullscreen, setInspectorOpen]);

  const openInspectorMode = useCallback(
    (mode: InspectorMode) => {
      setInspectorError(null);
      setInspectorMode(mode);
      setInspectorOpen(true);
      if (typeof window !== "undefined" && window.innerWidth < 1024) {
        setLayersOpen(false);
      }
    },
    [setInspectorOpen],
  );

  const handleToggleLayers = useCallback(() => {
    setLayersOpen((open) => {
      const next = !open;
      if (next && typeof window !== "undefined" && window.innerWidth < 1024) {
        setInspectorOpen(false);
      }
      return next;
    });
  }, [setInspectorOpen]);

  const handleToggleSettings = useCallback(() => {
    if (inspectorOpen && inspectorMode === "settings") {
      setInspectorMode("details");
      setInspectorOpen(false);
    } else {
      openInspectorMode("settings");
    }
  }, [inspectorMode, inspectorOpen, openInspectorMode, setInspectorOpen]);

  const graphId = space.graph.id;
  const isArchivedSpace = space.status === "archived";
  const workspaceName = workspaces.find((w) => w.id === workspaceId)?.name;

  useEffect(() => {
    clearSelection();
  }, [clearSelection]);

  const nodesQuery = useContextGraphNodesQuery(workspaceId, space.id, graphId);
  const relsQuery = useContextGraphRelationshipsQuery(workspaceId, space.id, graphId);
  const directivesQuery = useContextGraphDirectivesQuery(workspaceId, space.id);
  const {
    positionMutation,
    bulkPositionsMutation,
    createRootMutation: nodeCreateRootMutation,
    createChildMutation: nodeCreateChildMutation,
    updateNodeMutation: nodeUpdateMutation,
    archiveNodeMutation: nodeArchiveMutation,
    createRelationshipMutation: relCreateMutation,
    deleteRelationshipMutation: relDeleteMutation,
  } = useContextGraphMutations(workspaceId, space.id, graphId);

  const anyMutating =
    nodeCreateRootMutation.isPending ||
    nodeCreateChildMutation.isPending ||
    nodeUpdateMutation.isPending ||
    nodeArchiveMutation.isPending ||
    relCreateMutation.isPending ||
    relDeleteMutation.isPending ||
    bulkPositionsMutation.isPending;

  const handleDeleteRelationship = useCallback(
    (rel: ContextRelationshipDTO) => {
      if (isArchivedSpace) return;
      relDeleteMutation.mutate(rel.id, {
        onSuccess: () => {
          clearSelection();
          setInspectorMode("details");
        },
      });
    },
    [clearSelection, isArchivedSpace, relDeleteMutation],
  );

  const handleReverseRelationship = useCallback(
    (rel: ContextRelationshipDTO) => {
      if (isArchivedSpace || anyMutating) return;
      relDeleteMutation.mutate(rel.id, {
        onSuccess: () => {
          relCreateMutation.mutate(
            {
              source_node_id: rel.target_node_id,
              target_node_id: rel.source_node_id,
              relationship_type: rel.relationship_type,
              label: rel.label || rel.relationship_type.replaceAll("_", " "),
            },
            {
              onSuccess: (created) => {
                setSelection([], `rel:${created.id}`);
              },
            },
          );
        },
      });
    },
    [anyMutating, isArchivedSpace, relCreateMutation, relDeleteMutation, setSelection],
  );

  const adapted = useMemo(
    () =>
      adaptGraphToCanvas({
        spaceId: space.id,
        graphId,
        nodes: nodesQuery.data?.items ?? [],
        relationships: relsQuery.data ?? [],
        directives: directivesQuery.data ?? [],
        showHierarchyEdges,
        showSemanticEdges,
        reducedMotion,
        edgeStyle,
        layoutDirection,
        readOnly: isArchivedSpace,
        onDeleteEdge: handleDeleteRelationship,
        onReverseEdge: handleReverseRelationship,
      }),
    [
      space.id,
      graphId,
      nodesQuery.data?.items,
      relsQuery.data,
      directivesQuery.data,
      showHierarchyEdges,
      showSemanticEdges,
      reducedMotion,
      edgeStyle,
      layoutDirection,
      isArchivedSpace,
      handleDeleteRelationship,
      handleReverseRelationship,
    ],
  );

  const nodeMap = useMemo(() => {
    const map = new Map<string, ContextNodeDTO>();
    for (const n of nodesQuery.data?.items ?? []) {
      map.set(n.id, n);
    }
    return map;
  }, [nodesQuery.data?.items]);

  const displayEdges = useMemo(
    () =>
      adapted.edges.map((edge) => ({
        ...edge,
        selected: edge.id === selectedEdgeId,
      })),
    [adapted.edges, selectedEdgeId],
  );

  const selectedNodes = useMemo<ContextNodeDTO[]>(() => {
    const selectedSet = new Set(selectedNodeIds);
    return (nodesQuery.data?.items ?? []).filter((n) => selectedSet.has(n.id));
  }, [nodesQuery.data?.items, selectedNodeIds]);

  const selectedEdge = useMemo(() => {
    if (!selectedEdgeId || !selectedEdgeId.startsWith("rel:")) return null;
    const rawId = selectedEdgeId.slice(4);
    return (relsQuery.data ?? []).find((r) => r.id === rawId) ?? null;
  }, [relsQuery.data, selectedEdgeId]);

  const handleSelectionChange = useCallback(
    ({ nodes, edges }: OnSelectionChangeParams<ContextCanvasNode, ContextCanvasEdge>) => {
      const nextNodeIds = nodes.map((n) => n.id);
      const nextEdgeId = edges[0]?.id ?? null;
      if (nextNodeIds.length > 0 || nextEdgeId) {
        setSelection(nextNodeIds, nextEdgeId);
      }
    },
    [setSelection],
  );

  const handleNodeClick = useCallback(
    (event: React.MouseEvent, node: ContextCanvasNode) => {
      setContextMenu(null);
      setInspectorMode("details");
      if (event.shiftKey) {
        const exists = selectedNodeIds.includes(node.id);
        const next = exists
          ? selectedNodeIds.filter((id) => id !== node.id)
          : [...selectedNodeIds, node.id];
        setSelection(next, null);
      } else {
        setSelection([node.id], null);
        setInspectorOpen(true);
      }
    },
    [selectedNodeIds, setInspectorOpen, setSelection],
  );

  const handleEdgeClick = useCallback(
    (_event: React.MouseEvent, edge: ContextCanvasEdge) => {
      setContextMenu(null);
      setSelection([], edge.id);
      setInspectorMode("details");
      setInspectorOpen(true);
    },
    [setInspectorOpen, setSelection],
  );

  const handlePaneClick = useCallback(() => {
    setContextMenu(null);
    clearSelection();
    if (inspectorMode !== "settings") {
      setInspectorMode("details");
    }
  }, [clearSelection, inspectorMode]);

  const handleMoveEnd = useCallback(
    (_event: unknown, viewport: Viewport) => {
      setViewport(space.id, viewport);
    },
    [setViewport, space.id],
  );

  const handleNodeDragBegin = useCallback(() => {
    setContextMenu(null);
  }, []);

  const handleEdgeContextMenu = useCallback(
    (event: React.MouseEvent, edge: ContextCanvasEdge) => {
      event.preventDefault();
      setSelection([], edge.id);
      setInspectorMode("details");
      setInspectorOpen(true);
    },
    [setInspectorOpen, setSelection],
  );

  const handlePaneContextMenu = useCallback((event: MouseEvent | React.MouseEvent) => {
    event.preventDefault();
    setContextMenu({ x: event.clientX, y: event.clientY });
  }, []);

  const handleNodeContextMenu = useCallback(
    (event: React.MouseEvent, node: ContextCanvasNode) => {
      event.preventDefault();
      setSelection([node.id], null);
      setContextMenu({ x: event.clientX, y: event.clientY, node: node.data.node });
    },
    [setSelection],
  );

  const flushDirtyPositions = useCallback(() => {
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    if (dirtyPositionsRef.current.size === 0) return;

    const snapshot = Array.from(dirtyPositionsRef.current.entries());
    dirtyPositionsRef.current.clear();
    setHasUnsavedPositions(false);

    bulkPositionsMutation.mutate(
      snapshot.map(([id, entry]) => ({
        id,
        position_x: entry.position.x,
        position_y: entry.position.y,
      })),
      {
        onSettled: () => {
          for (const [id, entry] of snapshot) {
            if (pendingPositionsRef.current.get(id) === entry.token) {
              pendingPositionsRef.current.delete(id);
            }
          }
        },
      },
    );
  }, [bulkPositionsMutation]);

  const flushDirtyPositionsRef = useRef(flushDirtyPositions);
  useEffect(() => {
    flushDirtyPositionsRef.current = flushDirtyPositions;
  }, [flushDirtyPositions]);

  // Flush any queued position edits when leaving the Canvas or switching spaces.
  useEffect(() => {
    return () => {
      flushDirtyPositionsRef.current();
    };
  }, [space.id]);

  // Receives ONLY committed final drop coordinates from CanvasViewport —
  // never intermediate pointer-move frames.
  const handleNodeMoveCommit = useCallback(
    (nodeId: string, startPos: XYPosition, finalPos: XYPosition) => {
      pushHistory(space.id, {
        before: [{ id: nodeId, position_x: startPos.x, position_y: startPos.y }],
        after: [{ id: nodeId, position_x: finalPos.x, position_y: finalPos.y }],
      });

      const token = ++dragTokenRef.current;
      pendingPositionsRef.current.set(nodeId, token);
      dirtyPositionsRef.current.set(nodeId, { position: finalPos, token });
      setHasUnsavedPositions(true);

      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
      }
      saveTimerRef.current = window.setTimeout(() => {
        saveTimerRef.current = null;
        flushDirtyPositions();
      }, POSITION_SAVE_DEBOUNCE_MS);
    },
    [flushDirtyPositions, pushHistory, space.id],
  );

  const handleConnect = useCallback(
    (connection: Connection) => {
      if (isArchivedSpace || !connection.source || !connection.target) return;
      if (connection.source === connection.target) return;
      setDraftLinkSourceId(connection.source);
      setDraftLinkTargetId(connection.target);
      openInspectorMode("create-link");
    },
    [isArchivedSpace, openInspectorMode],
  );

  const handleRunLayout = useCallback(
    (mode: GraphLayoutMode) => {
      if (isArchivedSpace) return;
      const rawNodes = nodesQuery.data?.items ?? [];
      if (rawNodes.length < 2) return;

      const before = rawNodes.map((n) => ({
        id: n.id,
        position_x: n.position_x,
        position_y: n.position_y,
      }));
      const after = computeGraphLayout(rawNodes, relsQuery.data ?? [], mode);

      setLayoutDirection(isHorizontalLayout(mode) ? "LR" : "TB");
      pushHistory(space.id, { before, after });
      bulkPositionsMutation.mutate(after, {
        onSuccess: () => {
          window.requestAnimationFrame(() => {
            void reactFlow.fitView({
              padding: 0.35,
              maxZoom: 1,
              duration: reducedMotion ? 0 : 280,
            });
          });
        },
      });
    },
    [
      bulkPositionsMutation,
      isArchivedSpace,
      nodesQuery.data?.items,
      pushHistory,
      reactFlow,
      reducedMotion,
      relsQuery.data,
      setLayoutDirection,
      space.id,
    ],
  );

  const handleUndo = useCallback(() => {
    if (isArchivedSpace) return;
    const entry = popUndo(space.id);
    if (!entry) return;
    bulkPositionsMutation.mutate(entry.before);
  }, [bulkPositionsMutation, isArchivedSpace, popUndo, space.id]);

  const handleRedo = useCallback(() => {
    if (isArchivedSpace) return;
    const entry = popRedo(space.id);
    if (!entry) return;
    bulkPositionsMutation.mutate(entry.after);
  }, [bulkPositionsMutation, isArchivedSpace, popRedo, space.id]);

  const handleExportJson = useCallback(() => {
    const payload = {
      exportedAt: new Date().toISOString(),
      workspaceId,
      space: {
        id: space.id,
        name: space.name,
        graphId,
        graphVersion: space.graph.graph_version,
      },
      nodes: nodesQuery.data?.items ?? [],
      relationships: relsQuery.data ?? [],
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${space.slug || "context-graph"}-export.json`;
    link.click();
    URL.revokeObjectURL(url);
  }, [graphId, nodesQuery.data?.items, relsQuery.data, space, workspaceId]);

  const openCreateRootNode = useCallback(
    (defaultType: ContextNodeType = "requirement") => {
      setDraftDefaultType(defaultType);
      setDraftParentNode(null);
      setDraftTargetNode(null);
      openInspectorMode("create-root");
    },
    [openInspectorMode],
  );

  const openCreateLink = useCallback(
    (sourceId = "") => {
      setDraftLinkSourceId(sourceId || selectedNodeIds[0] || "");
      setDraftLinkTargetId("");
      openInspectorMode("create-link");
    },
    [openInspectorMode, selectedNodeIds],
  );

  const focusNode = useCallback(
    (node: ContextNodeDTO) => {
      setSelection([node.id], null);
      setInspectorMode("details");
      setInspectorOpen(true);
      const measuredNode = reactFlow.getNode(node.id);
      const adaptedNode = adapted.nodes.find((candidate) => candidate.id === node.id);
      const position = measuredNode?.position ?? adaptedNode?.position;
      if (!position) return;
      const width = measuredNode?.measured?.width ?? 252;
      const height = measuredNode?.measured?.height ?? 120;
      void reactFlow.setCenter(position.x + width / 2, position.y + height / 2, {
        zoom: Math.max(reactFlow.getZoom(), 0.85),
        duration: reducedMotion ? 0 : 260,
      });
    },
    [adapted.nodes, reactFlow, reducedMotion, setInspectorOpen, setSelection],
  );

  const handleArchiveNode = useCallback(
    (node: ContextNodeDTO) => {
      if (!node.is_master_node && !isArchivedSpace) {
        nodeArchiveMutation.mutate(node.id, {
          onSuccess: () => {
            clearSelection();
            setInspectorMode("details");
          },
        });
      }
    },
    [clearSelection, isArchivedSpace, nodeArchiveMutation],
  );

  // Canvas keyboard shortcuts (strictly ignored inside inputs, textareas, selects, dialogs).
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable ||
          target.closest('[role="dialog"]'))
      ) {
        return;
      }

      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "z") {
        event.preventDefault();
        if (event.shiftKey) {
          handleRedo();
        } else {
          handleUndo();
        }
        return;
      }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "y") {
        event.preventDefault();
        handleRedo();
        return;
      }
      if (event.ctrlKey || event.metaKey || event.altKey) return;

      const key = event.key.toLowerCase();
      if (key === "f") {
        event.preventDefault();
        void reactFlow.fitView({
          padding: 0.35,
          maxZoom: 1,
          duration: reducedMotion ? 0 : 220,
        });
      } else if (key === "g") {
        event.preventDefault();
        toggleSnapToGrid();
      } else if (key === "l") {
        event.preventDefault();
        handleToggleLayers();
      } else if (key === "escape") {
        setContextMenu(null);
        setInspectorMode("details");
        clearSelection();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [clearSelection, handleRedo, handleToggleLayers, handleUndo, reactFlow, reducedMotion, toggleSnapToGrid]);

  useFocusNodeRequest({
    focusNodeId,
    ready: nodesQuery.isSuccess,
    nodes: nodesQuery.data?.items,
    onFocus: focusNode,
    onConsumed: onFocusNodeConsumed,
  });

  const canvasNodeActions = useMemo<CanvasNodeActions>(
    () => ({
      readOnly: isArchivedSpace,
      mutating: anyMutating,
      totalNodeCount: adapted.nodes.length,
      onEditNode: (node) => {
        setDraftTargetNode(node);
        setDraftParentNode(null);
        openInspectorMode("edit-node");
      },
      onAddChildNode: (parent) => {
        setDraftParentNode(parent);
        setDraftTargetNode(null);
        setDraftDefaultType("requirement");
        openInspectorMode("create-child");
      },
      onLinkFromNode: (source) => openCreateLink(source.id),
      onFocusNode: focusNode,
      onArchiveNode: handleArchiveNode,
    }),
    [
      adapted.nodes.length,
      anyMutating,
      focusNode,
      handleArchiveNode,
      isArchivedSpace,
      openCreateLink,
      openInspectorMode,
    ],
  );

  const isLoading = nodesQuery.isLoading || relsQuery.isLoading;
  const error = nodesQuery.error ?? relsQuery.error ?? directivesQuery.error;

  const inspectorOverride =
    inspectorMode === "create-root" ||
      inspectorMode === "create-child" ||
      inspectorMode === "edit-node" ? (
      <InspectorNodeForm
        mode={inspectorMode === "edit-node" ? "edit" : inspectorMode}
        defaultNodeType={draftDefaultType}
        parentNode={draftParentNode}
        initialNode={draftTargetNode}
        pending={
          nodeCreateRootMutation.isPending ||
          nodeCreateChildMutation.isPending ||
          nodeUpdateMutation.isPending
        }
        errorMessage={inspectorError}
        onCancel={() => {
          setInspectorError(null);
          setInspectorMode("details");
        }}
        onSubmit={(values) => {
          setInspectorError(null);
          if (inspectorMode === "edit-node" && draftTargetNode) {
            nodeUpdateMutation.mutate(
              {
                nodeId: draftTargetNode.id,
                input: {
                  node_type: values.node_type,
                  name: values.name,
                  summary: values.summary,
                  description: values.description,
                  inheritance_policy: values.inheritance_policy,
                  expected_node_version: draftTargetNode.node_version,
                },
              },
              {
                onSuccess: () => setInspectorMode("details"),
                onError: (err) => setInspectorError(formatApiError(err)),
              },
            );
          } else if (inspectorMode === "create-child" && draftParentNode) {
            nodeCreateChildMutation.mutate(
              { parentId: draftParentNode.id, input: values },
              {
                onSuccess: (created) => {
                  setSelection([created.id], null);
                  setInspectorMode("details");
                },
                onError: (err) => setInspectorError(formatApiError(err)),
              },
            );
          } else {
            nodeCreateRootMutation.mutate(values, {
              onSuccess: (created) => {
                setSelection([created.id], null);
                setInspectorMode("details");
              },
              onError: (err) => setInspectorError(formatApiError(err)),
            });
          }
        }}
      />
    ) : inspectorMode === "create-link" ? (
      <InspectorLinkForm
        nodes={nodesQuery.data?.items ?? []}
        directiveMap={adapted.directiveMap}
        initialSourceId={draftLinkSourceId}
        initialTargetId={draftLinkTargetId}
        pending={relCreateMutation.isPending}
        errorMessage={inspectorError}
        onCancel={() => {
          setInspectorError(null);
          setInspectorMode("details");
        }}
        onSubmit={(values) => {
          setInspectorError(null);
          relCreateMutation.mutate(values, {
            onSuccess: (created) => {
              setSelection([], `rel:${created.id}`);
              setInspectorMode("details");
            },
            onError: (err) => setInspectorError(formatApiError(err)),
          });
        }}
      />
    ) : inspectorMode === "settings" ? (
      <InspectorCanvasSettings
        edgeStyle={edgeStyle}
        backgroundStyle={backgroundStyle}
        snapToGrid={snapToGrid}
        onSetEdgeStyle={setEdgeStyle}
        onSetBackgroundStyle={setBackgroundStyle}
        onToggleSnapToGrid={toggleSnapToGrid}
        onExportJson={handleExportJson}
      />
    ) : undefined;

  const inspectorPanel = (
    <GraphInspectorPanel
      space={space}
      mode={inspectorMode}
      overrideContent={inspectorOverride}
      selectedNodes={selectedNodes}
      selectedEdge={selectedEdge}
      directiveMap={adapted.directiveMap}
      nodeMap={nodeMap}
      totalNodeCount={adapted.nodes.length}
      totalEdgeCount={adapted.edges.length}
      rejectedRelationshipCount={adapted.rejectedRelationshipCount}
      readOnly={isArchivedSpace}
      mutating={anyMutating}
      floating={fullscreen}
      onClearSelection={clearSelection}
      onClose={() => {
        setInspectorMode("details");
        setInspectorOpen(false);
      }}
      onEditNode={canvasNodeActions.onEditNode}
      onAddChildNode={canvasNodeActions.onAddChildNode}
      onLinkFromNode={canvasNodeActions.onLinkFromNode}
      onArchiveNode={handleArchiveNode}
      onReverseRelationship={handleReverseRelationship}
      onDeleteRelationship={handleDeleteRelationship}
    />
  );

  return (
    <CanvasActionsContext.Provider value={canvasNodeActions}>
      <div
        className={
          fullscreen
            ? "rfz-canvas-shell relative flex h-dvh min-h-0 w-full flex-col overflow-hidden bg-[var(--md-sys-color-surface)]"
            : "rfz-canvas-shell flex h-[calc(100vh-8rem)] min-h-[520px] flex-col overflow-hidden rounded-[var(--md-sys-shape-corner-large)] border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface)]"
        }
      >
        {/* TOP TOOLBAR: workspace/space identity, sync status, canvas-level actions */}
        <div
          className={
            fullscreen
              ? "pointer-events-none fixed inset-x-0 top-0 z-30 flex items-start justify-between gap-3 p-3.5"
              : "m3-surface-glass m3-surface-glass--low flex flex-wrap items-center justify-between gap-2 border-b px-4 py-2.5"
          }
        >
          <div
            className={
              fullscreen
                ? "m3-surface-glass m3-surface-glass--high m3-shape-toolbar pointer-events-auto flex min-w-0 items-center gap-1.5 bg-[var(--md-sys-color-surface-container-high)] py-1.5 pr-3.5 pl-1.5 shadow-[var(--md-sys-elevation-level-2)]"
                : "flex min-w-0 items-center gap-2.5"
            }
          >
            <ExpressiveIconButton
              variant="standard"
              size="sm"
              label={fullscreen ? "Back to Dashboard" : "Back to Context Spaces"}
              onClick={onBack}
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            </ExpressiveIconButton>
            <span
              aria-hidden="true"
              className="h-4 w-px bg-[var(--md-sys-color-outline-variant)]/70"
            />
            <nav aria-label="Canvas breadcrumb" className="flex min-w-0 items-center gap-1.5 px-1">
              {workspaceName ? (
                <>
                  <span className="hidden max-w-[9rem] truncate text-xs font-medium text-[var(--md-sys-color-on-surface-variant)] md:inline">
                    {workspaceName}
                  </span>
                  <ChevronRight
                    className="hidden h-3.5 w-3.5 shrink-0 text-[var(--md-sys-color-on-surface-variant)] md:block"
                    aria-hidden="true"
                  />
                </>
              ) : null}
              <h2 className="m3-type-title-small truncate text-[var(--md-sys-color-on-surface)]">
                {space.name}
              </h2>
              <ExpressiveBadge tone="neutral" className="m3-type-numeric hidden sm:inline-flex">
                {adapted.nodes.length} · {adapted.edges.length}
              </ExpressiveBadge>
            </nav>
          </div>

          <div
            className={
              fullscreen
                ? "pointer-events-auto flex items-center gap-2"
                : "flex items-center gap-2"
            }
          >
            {positionMutation.isPending || bulkPositionsMutation.isPending ? (
              <ExpressiveBadge tone="warning">Saving…</ExpressiveBadge>
            ) : hasUnsavedPositions ? (
              <ExpressiveBadge tone="neutral">Unsaved</ExpressiveBadge>
            ) : null}
            {positionMutation.isError || bulkPositionsMutation.isError ? (
              <ExpressiveBadge tone="error">Save failed</ExpressiveBadge>
            ) : null}
            {isArchivedSpace ? <ExpressiveBadge tone="neutral">Read-only</ExpressiveBadge> : null}

            {!isArchivedSpace ? (
              <div
                role="group"
                aria-label="History controls"
                className="m3-surface-glass m3-surface-glass--high m3-shape-toolbar flex items-center gap-0.5 bg-[var(--md-sys-color-surface-container-high)] p-1 shadow-[var(--md-sys-elevation-level-2)]"
              >
                <ExpressiveIconButton
                  variant="standard"
                  size="sm"
                  label="Undo (Ctrl+Z)"
                  disabled={spaceHistory.past.length === 0}
                  onClick={handleUndo}
                >
                  <Undo2 className="h-4 w-4" aria-hidden="true" />
                </ExpressiveIconButton>
                <ExpressiveIconButton
                  variant="standard"
                  size="sm"
                  label="Redo (Ctrl+Shift+Z)"
                  disabled={spaceHistory.future.length === 0}
                  onClick={handleRedo}
                >
                  <Redo2 className="h-4 w-4" aria-hidden="true" />
                </ExpressiveIconButton>
              </div>
            ) : null}

            <div className="m3-surface-glass m3-surface-glass--high m3-shape-toolbar flex items-center gap-1 bg-[var(--md-sys-color-surface-container-high)] p-1 shadow-[var(--md-sys-elevation-level-2)]">
              <ExpressiveIconButton
                variant="standard"
                size="sm"
                label="Export graph JSON"
                onClick={handleExportJson}
              >
                <Download className="h-4 w-4" aria-hidden="true" />
              </ExpressiveIconButton>
              <ExpressiveIconButton
                variant={inspectorOpen && inspectorMode === "settings" ? "tonal" : "standard"}
                size="sm"
                label="Canvas settings"
                onClick={handleToggleSettings}
              >
                <Settings2 className="h-4 w-4" aria-hidden="true" />
              </ExpressiveIconButton>
              {onOpenProfile ? (
                <>
                  <span
                    aria-hidden="true"
                    className="mx-0.5 h-4 w-px bg-[var(--md-sys-color-outline-variant)]/70"
                  />
                  <ExpressiveIconButton
                    variant="standard"
                    size="sm"
                    label="Open profile"
                    onClick={onOpenProfile}
                  >
                    <UserCircle className="h-4 w-4" aria-hidden="true" />
                  </ExpressiveIconButton>
                </>
              ) : null}
            </div>
          </div>
        </div>

        {/* FULL-BLEED CANVAS WORKSPACE */}
        <div className={fullscreen ? "relative min-h-0 flex-1 overflow-hidden" : "flex min-h-0 flex-1"}>
          <div className={fullscreen ? "rfz-graph-canvas absolute inset-0" : "rfz-graph-canvas min-h-[340px] flex-1"}>
            {isLoading ? (
              <div
                role="status"
                aria-live="polite"
                className="flex h-full items-center justify-center text-sm text-[var(--md-sys-color-on-surface-variant)]"
              >
                Loading Context Graph…
              </div>
            ) : error ? (
              <div
                role="alert"
                className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center"
              >
                <AlertCircle className="h-8 w-8 text-[var(--md-sys-color-error)]" aria-hidden="true" />
                <p className="max-w-md text-sm text-[var(--md-sys-color-error)]">
                  {formatApiError(error)}
                </p>
                <ExpressiveButton
                  type="button"
                  variant="tonal"
                  size="sm"
                  onClick={() => {
                    void nodesQuery.refetch();
                    void relsQuery.refetch();
                    void directivesQuery.refetch();
                  }}
                >
                  Retry
                </ExpressiveButton>
              </div>
            ) : (
              <CanvasViewport
                spaceId={space.id}
                adaptedNodes={adapted.nodes}
                edges={displayEdges}
                selectedNodeIds={selectedNodeIds}
                pendingPositionsRef={pendingPositionsRef}
                savedViewport={savedViewport}
                readOnly={isArchivedSpace}
                snapToGrid={snapToGrid}
                interactionMode={interactionMode}
                edgeStyle={edgeStyle}
                backgroundStyle={backgroundStyle}
                onSelectionChange={handleSelectionChange}
                onNodeClick={handleNodeClick}
                onEdgeClick={handleEdgeClick}
                onEdgeContextMenu={handleEdgeContextMenu}
                onPaneClick={handlePaneClick}
                onPaneContextMenu={handlePaneContextMenu}
                onNodeContextMenu={handleNodeContextMenu}
                onMoveEnd={handleMoveEnd}
                onConnect={handleConnect}
                onNodeDragBegin={handleNodeDragBegin}
                onNodeMoveCommit={handleNodeMoveCommit}
              >
                {/* LEFT VERTICAL UTILITY DOCK */}
                <div className="pointer-events-none fixed top-[4.75rem] left-3.5 z-20">
                  <CanvasLeftDock
                    interactionMode={interactionMode}
                    layersOpen={layersOpen}
                    showHierarchyEdges={showHierarchyEdges}
                    showSemanticEdges={showSemanticEdges}
                    readOnly={isArchivedSpace}
                    nodeCount={adapted.nodes.length}
                    onSetInteractionMode={setInteractionMode}
                    onToggleLayers={handleToggleLayers}
                    onToggleHierarchy={toggleHierarchyEdges}
                    onToggleSemantic={toggleSemanticEdges}
                    onRunLayout={handleRunLayout}
                  />
                </div>

                {/* LAYERS PANEL (opens cleanly beside Left Utility Dock) */}
                {fullscreen && layersOpen ? (
                  <CanvasLayersPanel
                    key={space.id}
                    workspaceId={workspaceId}
                    workspaces={workspaces}
                    spaces={spaces}
                    space={space}
                    nodes={nodesQuery.data?.items ?? []}
                    selectedNodeIds={selectedNodeIds}
                    offsetForHeader
                    onSelectTarget={(wsId, spId) => onSelectTarget?.(wsId, spId)}
                    onSelectNode={focusNode}
                    onClose={() => setLayersOpen(false)}
                  />
                ) : null}

                {/* BOTTOM-CENTER CREATION & INSERTION DOCK */}
                <div className="pointer-events-none fixed inset-x-0 bottom-3.5 z-20 flex justify-center">
                  <CanvasBottomDock
                    readOnly={isArchivedSpace}
                    mutating={anyMutating}
                    nodeCount={adapted.nodes.length}
                    onAddNode={openCreateRootNode}
                    onLinkNodes={() => openCreateLink()}
                  />
                </div>

                {adapted.nodes.length === 0 ? (
                  <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-6">
                    <div className="m3-shape-card-expressive pointer-events-auto max-w-sm bg-[var(--md-sys-color-surface-container-low)] p-6 text-center shadow-[var(--md-sys-elevation-level-2)]">
                      <Layers
                        className="mx-auto h-7 w-7 text-[var(--md-sys-color-primary)]"
                        aria-hidden="true"
                      />
                      <p className="m3-type-title-medium mt-2.5 text-[var(--md-sys-color-on-surface)]">
                        Empty Context Graph
                      </p>
                      <p className="m3-type-body-small mt-1 leading-relaxed text-[var(--md-sys-color-on-surface-variant)]">
                        Add your first node to start mapping {space.name}.
                      </p>
                      {!isArchivedSpace ? (
                        <div className="mt-4 flex justify-center">
                          <ExpressiveButton
                            type="button"
                            variant="filled"
                            size="md"
                            shape="pill"
                            disabled={anyMutating}
                            leadingIcon={<Plus className="h-4 w-4" />}
                            onClick={() => openCreateRootNode("requirement")}
                          >
                            Add Node
                          </ExpressiveButton>
                        </div>
                      ) : null}
                    </div>
                  </div>
                ) : null}
              </CanvasViewport>
            )}
          </div>

          {/* RIGHT INSPECTOR PANEL (properties, inline forms, Canvas settings) */}
          {inspectorOpen && fullscreen ? (
            <div className="pointer-events-none absolute top-[4.75rem] right-3.5 bottom-3.5 z-20 flex w-[min(var(--rfz-inspector-width),calc(100%_-_5rem))]">
              {inspectorPanel}
            </div>
          ) : null}

          {inspectorOpen && !fullscreen ? inspectorPanel : null}
        </div>

        {contextMenu ? (
          <CanvasContextMenu
            menu={contextMenu}
            readOnly={isArchivedSpace}
            totalNodeCount={adapted.nodes.length}
            onClose={() => setContextMenu(null)}
            onAddNode={() => openCreateRootNode("requirement")}
            onEditNode={canvasNodeActions.onEditNode}
            onAddChildNode={canvasNodeActions.onAddChildNode}
            onLinkFromNode={canvasNodeActions.onLinkFromNode}
            onFocusNode={focusNode}
            onArchiveNode={handleArchiveNode}
            onRunLayout={handleRunLayout}
            onFitView={() =>
              void reactFlow.fitView({
                padding: 0.35,
                maxZoom: 1,
                duration: reducedMotion ? 0 : 220,
              })
            }
          />
        ) : null}
      </div>
    </CanvasActionsContext.Provider>
  );
}

export function ContextGraphCanvas(props: ContextGraphCanvasProps) {
  return (
    <ReactFlowProvider key={props.space.id}>
      <ContextGraphCanvasInner {...props} />
    </ReactFlowProvider>
  );
}
