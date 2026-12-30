import "@xyflow/react/dist/style.css";
import "./context-graph.css";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Background,
  BackgroundVariant,
  MiniMap,
  ReactFlow,
  ReactFlowProvider,
  SelectionMode,
  type EdgeTypes,
  type NodeTypes,
  type OnSelectionChangeParams,
  type Viewport,
} from "@xyflow/react";
import { AlertCircle, ArrowLeft, Layers, Link2, Plus } from "lucide-react";
import { useCallback, useMemo, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatApiError } from "@/lib/api";
import { contextGraphApi, type ContextNodeDTO } from "@/lib/contextGraphApi";
import type { ContextSpace } from "@/lib/contextSpacesApi";
import { contextNodesApi } from "@/services/api/contextNodes.api";
import { useAppearanceStore } from "@/store/useAppearanceStore";
import type {
  CreateNodeInput,
  CreateRelationshipInput,
} from "@/types/api/contextNodes";
import { CanvasToolbar } from "./CanvasToolbar";
import { ContextGraphEdge } from "./ContextGraphEdge";
import { ContextGraphNode } from "./ContextGraphNode";
import { adaptGraphToCanvas } from "./graphAdapter";
import { GraphInspectorPanel } from "./GraphInspectorPanel";
import { NodeFormDialog } from "./NodeFormDialog";
import { contextGraphKeys } from "./queryKeys";
import { RelationshipFormDialog } from "./RelationshipFormDialog";
import type { ContextCanvasEdge, ContextCanvasNode } from "./types";
import { useContextGraphStore } from "./useContextGraphStore";

// Defined outside component body per @xyflow/react performance contract.
const NODE_TYPES: NodeTypes = {
  contextNode: ContextGraphNode,
};

const EDGE_TYPES: EdgeTypes = {
  contextEdge: ContextGraphEdge,
};

export interface ContextGraphCanvasProps {
  workspaceId: string;
  space: ContextSpace;
  onBack: () => void;
}

function ContextGraphCanvasInner({ workspaceId, space, onBack }: ContextGraphCanvasProps) {
  const queryClient = useQueryClient();
  const reducedMotion = useAppearanceStore((s) => s.reducedMotion);

  const selectedNodeIds = useContextGraphStore((s) => s.selectedNodeIds);
  const selectedEdgeId = useContextGraphStore((s) => s.selectedEdgeId);
  const savedViewport = useContextGraphStore((s) => s.viewportBySpace[space.id]);
  const showHierarchyEdges = useContextGraphStore((s) => s.showHierarchyEdges);
  const showSemanticEdges = useContextGraphStore((s) => s.showSemanticEdges);
  const inspectorOpen = useContextGraphStore((s) => s.inspectorOpen);
  const setSelection = useContextGraphStore((s) => s.setSelection);
  const clearSelection = useContextGraphStore((s) => s.clearSelection);
  const setViewport = useContextGraphStore((s) => s.setViewport);
  const toggleHierarchyEdges = useContextGraphStore((s) => s.toggleHierarchyEdges);
  const toggleSemanticEdges = useContextGraphStore((s) => s.toggleSemanticEdges);
  const setInspectorOpen = useContextGraphStore((s) => s.setInspectorOpen);

  const [nodeDialog, setNodeDialog] = useState<{
    open: boolean;
    mode: "create-root" | "create-child" | "edit";
    parentNode: ContextNodeDTO | null;
    targetNode: ContextNodeDTO | null;
  }>({ open: false, mode: "create-root", parentNode: null, targetNode: null });
  const [relDialog, setRelDialog] = useState<{
    open: boolean;
    sourceId: string;
  }>({ open: false, sourceId: "" });
  const [dialogError, setDialogError] = useState<string | null>(null);

  const graphId = space.graph.id;
  const isArchivedSpace = space.status === "archived";

  const nodesQuery = useQuery({
    queryKey: contextGraphKeys.nodes(workspaceId, space.id, graphId),
    queryFn: ({ signal }) =>
      contextGraphApi.listNodes(workspaceId, space.id, graphId, { limit: 500 }, { signal }),
  });

  const relsQuery = useQuery({
    queryKey: contextGraphKeys.relationships(workspaceId, space.id, graphId),
    queryFn: ({ signal }) =>
      contextGraphApi.listRelationships(workspaceId, space.id, graphId, { signal }),
  });

  const directivesQuery = useQuery({
    queryKey: contextGraphKeys.directives(workspaceId, space.id),
    queryFn: ({ signal }) =>
      contextGraphApi.listDirectives(workspaceId, space.id, { signal }),
  });

  const positionMutation = useMutation({
    mutationFn: (node: ContextCanvasNode) =>
      contextGraphApi.bulkUpdatePositions(workspaceId, space.id, graphId, [
        {
          id: node.id,
          position_x: Math.round(node.position.x * 100) / 100,
          position_y: Math.round(node.position.y * 100) / 100,
        },
      ]),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: contextGraphKeys.nodes(workspaceId, space.id, graphId),
      });
    },
  });

  const invalidateGraph = useCallback(() => {
    void Promise.all([
      queryClient.invalidateQueries({
        queryKey: contextGraphKeys.nodes(workspaceId, space.id, graphId),
      }),
      queryClient.invalidateQueries({
        queryKey: contextGraphKeys.relationships(workspaceId, space.id, graphId),
      }),
    ]);
  }, [queryClient, workspaceId, space.id, graphId]);

  const nodeCreateRootMutation = useMutation({
    mutationFn: (input: CreateNodeInput) =>
      contextNodesApi.createRoot(workspaceId, space.id, graphId, input),
    onSuccess: (created) => {
      setDialogError(null);
      setNodeDialog({ open: false, mode: "create-root", parentNode: null, targetNode: null });
      setSelection([created.id], null);
      invalidateGraph();
    },
    onError: (err) => setDialogError(formatApiError(err)),
  });

  const nodeCreateChildMutation = useMutation({
    mutationFn: ({ parentId, input }: { parentId: string; input: CreateNodeInput }) =>
      contextNodesApi.createChild(workspaceId, space.id, graphId, parentId, input),
    onSuccess: (created) => {
      setDialogError(null);
      setNodeDialog({ open: false, mode: "create-root", parentNode: null, targetNode: null });
      setSelection([created.id], null);
      invalidateGraph();
    },
    onError: (err) => setDialogError(formatApiError(err)),
  });

  const nodeUpdateMutation = useMutation({
    mutationFn: ({ nodeId, input }: { nodeId: string; input: CreateNodeInput & { expected_node_version: number } }) =>
      contextNodesApi.update(workspaceId, space.id, graphId, nodeId, {
        node_type: input.node_type,
        name: input.name,
        summary: input.summary,
        description: input.description,
        inheritance_policy: input.inheritance_policy,
        expected_node_version: input.expected_node_version,
      }),
    onSuccess: () => {
      setDialogError(null);
      setNodeDialog({ open: false, mode: "create-root", parentNode: null, targetNode: null });
      invalidateGraph();
    },
    onError: (err) => setDialogError(formatApiError(err)),
  });

  const nodeArchiveMutation = useMutation({
    mutationFn: (nodeId: string) =>
      contextNodesApi.archive(workspaceId, space.id, graphId, nodeId),
    onSuccess: () => {
      clearSelection();
      invalidateGraph();
    },
  });

  const relCreateMutation = useMutation({
    mutationFn: (input: CreateRelationshipInput) =>
      contextNodesApi.createRelationship(workspaceId, space.id, graphId, input),
    onSuccess: (created) => {
      setDialogError(null);
      setRelDialog({ open: false, sourceId: "" });
      setSelection([], `rel:${created.id}`);
      invalidateGraph();
    },
    onError: (err) => setDialogError(formatApiError(err)),
  });

  const relDeleteMutation = useMutation({
    mutationFn: (relId: string) =>
      contextNodesApi.deleteRelationship(workspaceId, space.id, graphId, relId),
    onSuccess: () => {
      clearSelection();
      invalidateGraph();
    },
  });

  const anyMutating =
    nodeCreateRootMutation.isPending ||
    nodeCreateChildMutation.isPending ||
    nodeUpdateMutation.isPending ||
    nodeArchiveMutation.isPending ||
    relCreateMutation.isPending ||
    relDeleteMutation.isPending;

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
    ],
  );

  // Overlay selection state cleanly without duplicating DTOs into Zustand.
  const displayNodes = useMemo(() => {
    const selectedSet = new Set(selectedNodeIds);
    return adapted.nodes.map((node) => ({
      ...node,
      selected: selectedSet.has(node.id),
    }));
  }, [adapted.nodes, selectedNodeIds]);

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
      if (event.shiftKey) {
        const exists = selectedNodeIds.includes(node.id);
        const next = exists
          ? selectedNodeIds.filter((id) => id !== node.id)
          : [...selectedNodeIds, node.id];
        setSelection(next, null);
      } else {
        setSelection([node.id], null);
      }
    },
    [selectedNodeIds, setSelection],
  );

  const handleEdgeClick = useCallback(
    (_event: React.MouseEvent, edge: ContextCanvasEdge) => {
      setSelection([], edge.id);
    },
    [setSelection],
  );

  const handlePaneClick = useCallback(() => {
    clearSelection();
  }, [clearSelection]);

  const handleMoveEnd = useCallback(
    (_event: unknown, viewport: Viewport) => {
      setViewport(space.id, viewport);
    },
    [setViewport, space.id],
  );

  const handleNodeDragStop = useCallback(
    (_event: unknown, node: ContextCanvasNode) => {
      if (space.status === "archived") return;
      positionMutation.mutate(node);
    },
    [positionMutation, space.status],
  );

  const handleRefresh = useCallback(() => {
    void nodesQuery.refetch();
    void relsQuery.refetch();
    void directivesQuery.refetch();
  }, [nodesQuery, relsQuery, directivesQuery]);

  const isLoading = nodesQuery.isLoading || relsQuery.isLoading;
  const error = nodesQuery.error ?? relsQuery.error ?? directivesQuery.error;
  const isRefreshing =
    nodesQuery.isFetching || relsQuery.isFetching || directivesQuery.isFetching;

  return (
    <div className="flex h-[calc(100vh-8rem)] min-h-[520px] flex-col overflow-hidden rounded-[var(--md-sys-shape-corner-large)] border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface)]">
      {/* Canvas Header */}
      <header className="m3-surface-glass m3-surface-glass--low flex flex-wrap items-center justify-between gap-2 border-b px-4 py-2.5">
        <div className="flex min-w-0 items-center gap-2.5">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={onBack}
            aria-label="Back to Context Spaces"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span className="hidden sm:inline">Spaces</span>
          </Button>
          <span
            aria-hidden="true"
            className="h-5 w-px bg-[var(--md-sys-color-outline-variant)]"
          />
          <div className="min-w-0">
            <h2 className="truncate text-sm font-semibold text-[var(--md-sys-color-on-surface)]">
              {space.name}
            </h2>
            <p className="truncate font-mono text-[11px] text-[var(--md-sys-color-on-surface-variant)] tabular-nums">
              Graph v{space.graph.graph_version} · {adapted.nodes.length} nodes ·{" "}
              {adapted.edges.length} edges
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!isArchivedSpace ? (
            <>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={anyMutating || (nodesQuery.data?.items.length ?? 0) < 2}
                onClick={() => {
                  setDialogError(null);
                  setRelDialog({ open: true, sourceId: selectedNodeIds[0] ?? "" });
                }}
              >
                <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
                Link Nodes
              </Button>
              <Button
                type="button"
                size="sm"
                disabled={anyMutating}
                onClick={() => {
                  setDialogError(null);
                  setNodeDialog({
                    open: true,
                    mode: "create-root",
                    parentNode: null,
                    targetNode: null,
                  });
                }}
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Add Node
              </Button>
            </>
          ) : null}
          {positionMutation.isPending ? (
            <Badge variant="warning">Saving position…</Badge>
          ) : null}
          {positionMutation.isError ? (
            <Badge variant="destructive">Position save failed</Badge>
          ) : null}
          <Badge variant={space.status === "archived" ? "default" : "success"}>
            {space.status === "archived" ? "Read-only (Archived)" : "Active Graph"}
          </Badge>
        </div>
      </header>

      {/* Main Split: Canvas + Contextual Inspector */}
      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        <div className="rfz-graph-canvas min-h-[340px] flex-1">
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
              <Button type="button" variant="secondary" size="sm" onClick={handleRefresh}>
                Retry
              </Button>
            </div>
          ) : (
            <ReactFlow<ContextCanvasNode, ContextCanvasEdge>
              nodes={displayNodes}
              edges={displayEdges}
              nodeTypes={NODE_TYPES}
              edgeTypes={EDGE_TYPES}
              defaultViewport={savedViewport}
              fitView={!savedViewport && displayNodes.length > 0}
              fitViewOptions={{ padding: 0.2 }}
              minZoom={0.2}
              maxZoom={2}
              nodesDraggable={space.status !== "archived"}
              nodesConnectable={false}
              selectionMode={SelectionMode.Partial}
              multiSelectionKeyCode="Shift"
              onlyRenderVisibleElements
              onSelectionChange={handleSelectionChange}
              onNodeClick={handleNodeClick}
              onEdgeClick={handleEdgeClick}
              onPaneClick={handlePaneClick}
              onMoveEnd={handleMoveEnd}
              onNodeDragStop={handleNodeDragStop}
              proOptions={{ hideAttribution: false }}
            >
              <Background
                variant={BackgroundVariant.Dots}
                gap={24}
                size={1.25}
                color="var(--rfz-canvas-grid-color)"
              />
              <MiniMap<ContextCanvasNode>
                pannable
                zoomable
                className="hidden sm:block"
                style={{ width: 140, height: 90 }}
                nodeColor={(n) =>
                  n.data?.node?.is_master_node
                    ? "var(--md-sys-color-tertiary)"
                    : "var(--md-sys-color-primary)"
                }
              />
              <CanvasToolbar
                showHierarchyEdges={showHierarchyEdges}
                showSemanticEdges={showSemanticEdges}
                inspectorOpen={inspectorOpen}
                isRefreshing={isRefreshing}
                onToggleHierarchy={toggleHierarchyEdges}
                onToggleSemantic={toggleSemanticEdges}
                onToggleInspector={() => setInspectorOpen(!inspectorOpen)}
                onRefresh={handleRefresh}
              />

              {displayNodes.length === 0 ? (
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-6">
                  <div className="pointer-events-auto max-w-sm rounded-[var(--md-sys-shape-corner-large)] border border-dashed border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-low)] p-6 text-center shadow-[var(--md-sys-elevation-level-1)]">
                    <Layers
                      className="mx-auto h-7 w-7 text-[var(--md-sys-color-on-surface-variant)]"
                      aria-hidden="true"
                    />
                    <p className="mt-2 text-sm font-semibold text-[var(--md-sys-color-on-surface)]">
                      Empty Context Graph
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-[var(--md-sys-color-on-surface-variant)]">
                      This Context Space has an initialized graph with no nodes yet. Directive and
                      node authoring land in Milestones 3 and 4.
                    </p>
                  </div>
                </div>
              ) : null}
            </ReactFlow>
          )}
        </div>

        {inspectorOpen ? (
          <GraphInspectorPanel
            space={space}
            selectedNodes={selectedNodes}
            selectedEdge={selectedEdge}
            directiveMap={adapted.directiveMap}
            totalNodeCount={adapted.nodes.length}
            totalEdgeCount={adapted.edges.length}
            rejectedRelationshipCount={adapted.rejectedRelationshipCount}
            readOnly={isArchivedSpace}
            mutating={anyMutating}
            onClearSelection={clearSelection}
            onClose={() => setInspectorOpen(false)}
            onEditNode={(node) => {
              setDialogError(null);
              setNodeDialog({
                open: true,
                mode: "edit",
                parentNode: null,
                targetNode: node,
              });
            }}
            onAddChildNode={(parent) => {
              setDialogError(null);
              setNodeDialog({
                open: true,
                mode: "create-child",
                parentNode: parent,
                targetNode: null,
              });
            }}
            onLinkFromNode={(source) => {
              setDialogError(null);
              setRelDialog({ open: true, sourceId: source.id });
            }}
            onArchiveNode={(node) => {
              if (!node.is_master_node) {
                nodeArchiveMutation.mutate(node.id);
              }
            }}
            onDeleteRelationship={(rel) => {
              relDeleteMutation.mutate(rel.id);
            }}
          />
        ) : null}
      </div>

      <NodeFormDialog
        open={nodeDialog.open}
        mode={nodeDialog.mode}
        parentNode={nodeDialog.parentNode}
        initialNode={nodeDialog.targetNode}
        pending={
          nodeCreateRootMutation.isPending ||
          nodeCreateChildMutation.isPending ||
          nodeUpdateMutation.isPending
        }
        errorMessage={dialogError}
        onOpenChange={(open) => {
          if (!open) {
            setDialogError(null);
            setNodeDialog({
              open: false,
              mode: "create-root",
              parentNode: null,
              targetNode: null,
            });
          }
        }}
        onSubmit={(values) => {
          setDialogError(null);
          if (nodeDialog.mode === "edit" && nodeDialog.targetNode) {
            nodeUpdateMutation.mutate({
              nodeId: nodeDialog.targetNode.id,
              input: {
                ...values,
                expected_node_version: nodeDialog.targetNode.node_version,
              },
            });
          } else if (nodeDialog.mode === "create-child" && nodeDialog.parentNode) {
            nodeCreateChildMutation.mutate({
              parentId: nodeDialog.parentNode.id,
              input: values,
            });
          } else {
            nodeCreateRootMutation.mutate(values);
          }
        }}
      />

      <RelationshipFormDialog
        open={relDialog.open}
        nodes={nodesQuery.data?.items ?? []}
        initialSourceId={relDialog.sourceId}
        pending={relCreateMutation.isPending}
        errorMessage={dialogError}
        onOpenChange={(open) => {
          if (!open) {
            setDialogError(null);
            setRelDialog({ open: false, sourceId: "" });
          }
        }}
        onSubmit={(values) => {
          setDialogError(null);
          relCreateMutation.mutate(values);
        }}
      />
    </div>
  );
}

export function ContextGraphCanvas(props: ContextGraphCanvasProps) {
  return (
    <ReactFlowProvider>
      <ContextGraphCanvasInner {...props} />
    </ReactFlowProvider>
  );
}
