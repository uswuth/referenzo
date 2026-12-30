import type { Viewport } from "@xyflow/react";
import { create } from "zustand";

interface ContextGraphUiState {
  selectedNodeIds: string[];
  selectedEdgeId: string | null;
  viewportBySpace: Record<string, Viewport>;
  showHierarchyEdges: boolean;
  showSemanticEdges: boolean;
  inspectorOpen: boolean;
  setSelection: (nodeIds: string[], edgeId: string | null) => void;
  clearSelection: () => void;
  setViewport: (spaceId: string, viewport: Viewport) => void;
  toggleHierarchyEdges: () => void;
  toggleSemanticEdges: () => void;
  setInspectorOpen: (open: boolean) => void;
}

/**
 * UI-only state for the Context Graph canvas.
 * Canonical graph nodes, relationships, and directives remain in TanStack Query.
 */
export const useContextGraphStore = create<ContextGraphUiState>((set) => ({
  selectedNodeIds: [],
  selectedEdgeId: null,
  viewportBySpace: {},
  showHierarchyEdges: true,
  showSemanticEdges: true,
  inspectorOpen: true,
  setSelection: (selectedNodeIds, selectedEdgeId) =>
    set({ selectedNodeIds, selectedEdgeId }),
  clearSelection: () => set({ selectedNodeIds: [], selectedEdgeId: null }),
  setViewport: (spaceId, viewport) =>
    set((state) => ({
      viewportBySpace: {
        ...state.viewportBySpace,
        [spaceId]: viewport,
      },
    })),
  toggleHierarchyEdges: () =>
    set((state) => ({ showHierarchyEdges: !state.showHierarchyEdges })),
  toggleSemanticEdges: () =>
    set((state) => ({ showSemanticEdges: !state.showSemanticEdges })),
  setInspectorOpen: (inspectorOpen) => set({ inspectorOpen }),
}));
