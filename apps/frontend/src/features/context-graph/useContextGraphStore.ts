import type { Viewport } from "@xyflow/react";
import { create } from "zustand";
import type { NodePositionPatch } from "./graphLayout";
import type {
  CanvasBackgroundStyle,
  CanvasInteractionMode,
  CanvasLayoutDirection,
  EdgePathStyle,
} from "./types";

const MAX_HISTORY_PER_SPACE = 25;

interface PositionHistoryEntry {
  before: NodePositionPatch[];
  after: NodePositionPatch[];
}

interface SpaceHistory {
  past: PositionHistoryEntry[];
  future: PositionHistoryEntry[];
}

const EMPTY_HISTORY: SpaceHistory = { past: [], future: [] };

interface ContextGraphUiState {
  selectedNodeIds: string[];
  selectedEdgeId: string | null;
  viewportBySpace: Record<string, Viewport>;
  showHierarchyEdges: boolean;
  showSemanticEdges: boolean;
  inspectorOpen: boolean;
  edgeStyle: EdgePathStyle;
  backgroundStyle: CanvasBackgroundStyle;
  snapToGrid: boolean;
  interactionMode: CanvasInteractionMode;
  layoutDirection: CanvasLayoutDirection;
  historyBySpace: Record<string, SpaceHistory>;
  setSelection: (nodeIds: string[], edgeId: string | null) => void;
  clearSelection: () => void;
  setViewport: (spaceId: string, viewport: Viewport) => void;
  toggleHierarchyEdges: () => void;
  toggleSemanticEdges: () => void;
  setInspectorOpen: (open: boolean) => void;
  setEdgeStyle: (style: EdgePathStyle) => void;
  setBackgroundStyle: (style: CanvasBackgroundStyle) => void;
  toggleSnapToGrid: () => void;
  setInteractionMode: (mode: CanvasInteractionMode) => void;
  setLayoutDirection: (direction: CanvasLayoutDirection) => void;
  pushHistory: (spaceId: string, entry: PositionHistoryEntry) => void;
  popUndo: (spaceId: string) => PositionHistoryEntry | null;
  popRedo: (spaceId: string) => PositionHistoryEntry | null;
}

/**
 * UI-only state for the Context Graph canvas.
 * Canonical graph nodes, relationships, and directives remain in TanStack Query.
 */
export const useContextGraphStore = create<ContextGraphUiState>((set, get) => ({
  selectedNodeIds: [],
  selectedEdgeId: null,
  viewportBySpace: {},
  showHierarchyEdges: true,
  showSemanticEdges: true,
  inspectorOpen: true,
  edgeStyle: "smooth",
  backgroundStyle: "dots",
  snapToGrid: false,
  interactionMode: "select",
  layoutDirection: "TB",
  historyBySpace: {},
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
  setEdgeStyle: (edgeStyle) => set({ edgeStyle }),
  setBackgroundStyle: (backgroundStyle) => set({ backgroundStyle }),
  toggleSnapToGrid: () => set((state) => ({ snapToGrid: !state.snapToGrid })),
  setInteractionMode: (interactionMode) => set({ interactionMode }),
  setLayoutDirection: (layoutDirection) => set({ layoutDirection }),
  pushHistory: (spaceId, entry) =>
    set((state) => {
      const current = state.historyBySpace[spaceId] ?? EMPTY_HISTORY;
      const past = [...current.past, entry].slice(-MAX_HISTORY_PER_SPACE);
      return {
        historyBySpace: {
          ...state.historyBySpace,
          [spaceId]: { past, future: [] },
        },
      };
    }),
  popUndo: (spaceId) => {
    const current = get().historyBySpace[spaceId];
    if (!current || current.past.length === 0) return null;
    const entry = current.past[current.past.length - 1];
    set((state) => ({
      historyBySpace: {
        ...state.historyBySpace,
        [spaceId]: {
          past: current.past.slice(0, -1),
          future: [entry, ...current.future].slice(0, MAX_HISTORY_PER_SPACE),
        },
      },
    }));
    return entry;
  },
  popRedo: (spaceId) => {
    const current = get().historyBySpace[spaceId];
    if (!current || current.future.length === 0) return null;
    const [entry, ...rest] = current.future;
    set((state) => ({
      historyBySpace: {
        ...state.historyBySpace,
        [spaceId]: {
          past: [...current.past, entry].slice(-MAX_HISTORY_PER_SPACE),
          future: rest,
        },
      },
    }));
    return entry;
  },
}));
