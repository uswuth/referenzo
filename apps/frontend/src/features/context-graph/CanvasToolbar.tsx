import { Panel, useReactFlow, useViewport, type PanelPosition } from "@xyflow/react";
import {
  Check,
  Download,
  GitBranch,
  Grid3x3,
  Hand,
  LayoutGrid,
  Maximize2,
  MousePointer2,
  Network,
  Orbit,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  Redo2,
  SlidersHorizontal,
  Undo2,
  Waypoints,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { ExpressiveButton, ExpressiveIconButton } from "@/components/expressive";
import { shouldReduceMotion } from "@/lib/motion";
import type { GraphLayoutMode } from "./graphLayout";
import type {
  CanvasBackgroundStyle,
  CanvasInteractionMode,
  EdgePathStyle,
} from "./types";

export interface CanvasToolbarProps {
  showHierarchyEdges: boolean;
  showSemanticEdges: boolean;
  inspectorOpen: boolean;
  layersOpen?: boolean;
  placement?: "top-left" | "bottom-center";
  readOnly?: boolean;
  canUndo?: boolean;
  canRedo?: boolean;
  interactionMode: CanvasInteractionMode;
  edgeStyle: EdgePathStyle;
  backgroundStyle: CanvasBackgroundStyle;
  snapToGrid: boolean;
  nodeCount: number;
  onToggleLayers?: () => void;
  onToggleHierarchy: () => void;
  onToggleSemantic: () => void;
  onToggleInspector: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onSetInteractionMode: (mode: CanvasInteractionMode) => void;
  onSetEdgeStyle: (style: EdgePathStyle) => void;
  onSetBackgroundStyle: (style: CanvasBackgroundStyle) => void;
  onToggleSnapToGrid: () => void;
  onRunLayout: (mode: GraphLayoutMode) => void;
  onExportJson: () => void;
}

const EDGE_STYLES: Array<{ id: EdgePathStyle; label: string }> = [
  { id: "smooth", label: "Smooth" },
  { id: "bezier", label: "Bezier" },
  { id: "straight", label: "Straight" },
];

const BG_STYLES: Array<{ id: CanvasBackgroundStyle; label: string }> = [
  { id: "dots", label: "Dots" },
  { id: "lines", label: "Lines" },
  { id: "cross", label: "Cross" },
  { id: "none", label: "Blank" },
];

export function CanvasToolbar({
  showHierarchyEdges,
  showSemanticEdges,
  inspectorOpen,
  layersOpen = false,
  placement = "top-left",
  readOnly = false,
  canUndo = false,
  canRedo = false,
  interactionMode,
  edgeStyle,
  backgroundStyle,
  snapToGrid,
  nodeCount,
  onToggleLayers,
  onToggleHierarchy,
  onToggleSemantic,
  onToggleInspector,
  onUndo,
  onRedo,
  onSetInteractionMode,
  onSetEdgeStyle,
  onSetBackgroundStyle,
  onToggleSnapToGrid,
  onRunLayout,
  onExportJson,
}: CanvasToolbarProps) {
  const { zoomIn, zoomOut, zoomTo, fitView } = useReactFlow();
  const { zoom } = useViewport();
  const [optionsOpen, setOptionsOpen] = useState(false);
  const optionsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!optionsOpen) return;
    const onPointerDown = (event: MouseEvent) => {
      if (optionsRef.current && !optionsRef.current.contains(event.target as Node)) {
        setOptionsOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOptionsOpen(false);
    };
    window.addEventListener("mousedown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("mousedown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [optionsOpen]);

  const isDock = placement === "bottom-center";
  const panelPosition: PanelPosition = isDock ? "bottom-center" : "top-left";
  const zoomDuration = shouldReduceMotion() ? 0 : 180;
  const fitDuration = shouldReduceMotion() ? 0 : 220;

  const separator = (
    <span
      aria-hidden="true"
      className="mx-0.5 h-5 w-px shrink-0 bg-[var(--md-sys-color-outline-variant)]/70"
    />
  );

  return (
    <Panel position={panelPosition} className="!m-3.5">
      <div className="relative" ref={optionsRef}>
        {optionsOpen ? (
          <div
            role="dialog"
            aria-label="Canvas options"
            className={`m3-surface-glass m3-surface-glass--high m3-shape-panel absolute z-40 w-64 space-y-3.5 bg-[var(--md-sys-color-surface-container-high)] p-3.5 shadow-[var(--md-sys-elevation-level-4)] ${
              isDock ? "right-0 bottom-full mb-2.5" : "left-0 top-full mt-2.5"
            }`}
          >
            {!readOnly && nodeCount > 1 ? (
              <div className="space-y-1.5">
                <p className="m3-type-label-small uppercase tracking-wider text-[var(--md-sys-color-on-surface-variant)]">
                  Auto-Layout
                </p>
                <div className="grid grid-cols-2 gap-1.5">
                  <ExpressiveButton
                    type="button"
                    variant="tonal"
                    size="sm"
                    shape="squircle"
                    leadingIcon={<Network className="h-3.5 w-3.5" />}
                    onClick={() => {
                      onRunLayout("tree-tb");
                      setOptionsOpen(false);
                    }}
                  >
                    Tree TB
                  </ExpressiveButton>
                  <ExpressiveButton
                    type="button"
                    variant="tonal"
                    size="sm"
                    shape="squircle"
                    leadingIcon={<Network className="h-3.5 w-3.5 rotate-90" />}
                    onClick={() => {
                      onRunLayout("tree-lr");
                      setOptionsOpen(false);
                    }}
                  >
                    Tree LR
                  </ExpressiveButton>
                  <ExpressiveButton
                    type="button"
                    variant="outlined"
                    size="sm"
                    shape="squircle"
                    leadingIcon={<LayoutGrid className="h-3.5 w-3.5" />}
                    onClick={() => {
                      onRunLayout("grid");
                      setOptionsOpen(false);
                    }}
                  >
                    Grid
                  </ExpressiveButton>
                  <ExpressiveButton
                    type="button"
                    variant="outlined"
                    size="sm"
                    shape="squircle"
                    leadingIcon={<Orbit className="h-3.5 w-3.5" />}
                    onClick={() => {
                      onRunLayout("radial");
                      setOptionsOpen(false);
                    }}
                  >
                    Radial
                  </ExpressiveButton>
                </div>
              </div>
            ) : null}

            <div className="space-y-1.5">
              <p className="m3-type-label-small uppercase tracking-wider text-[var(--md-sys-color-on-surface-variant)]">
                Edge Style
              </p>
              <div className="flex gap-1">
                {EDGE_STYLES.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    aria-pressed={edgeStyle === item.id}
                    onClick={() => onSetEdgeStyle(item.id)}
                    className={`m3-shape-button flex-1 cursor-pointer px-2 py-1.5 text-[11px] font-semibold transition-colors ${
                      edgeStyle === item.id
                        ? "bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)]"
                        : "bg-[var(--md-sys-color-surface-container)] text-[var(--md-sys-color-on-surface-variant)] hover:bg-[var(--md-sys-color-surface-container-highest)]"
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <p className="m3-type-label-small uppercase tracking-wider text-[var(--md-sys-color-on-surface-variant)]">
                Background
              </p>
              <div className="grid grid-cols-4 gap-1">
                {BG_STYLES.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    aria-pressed={backgroundStyle === item.id}
                    onClick={() => onSetBackgroundStyle(item.id)}
                    className={`m3-shape-button cursor-pointer px-1.5 py-1.5 text-[11px] font-semibold transition-colors ${
                      backgroundStyle === item.id
                        ? "bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)]"
                        : "bg-[var(--md-sys-color-surface-container)] text-[var(--md-sys-color-on-surface-variant)] hover:bg-[var(--md-sys-color-surface-container-highest)]"
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5 border-t border-[var(--md-sys-color-outline-variant)]/50 pt-2.5">
              <button
                type="button"
                aria-pressed={snapToGrid}
                onClick={onToggleSnapToGrid}
                className="m3-shape-nav-item flex w-full cursor-pointer items-center justify-between gap-2 px-2.5 py-2 text-xs font-medium text-[var(--md-sys-color-on-surface)] transition-colors hover:bg-[var(--md-sys-color-surface-container)]"
              >
                <span className="flex items-center gap-2">
                  <Grid3x3 className="h-3.5 w-3.5 text-[var(--md-sys-color-primary)]" aria-hidden="true" />
                  Snap to grid (16px)
                </span>
                {snapToGrid ? (
                  <Check className="h-3.5 w-3.5 text-[var(--md-sys-color-primary)]" aria-hidden="true" />
                ) : null}
              </button>

              <button
                type="button"
                onClick={() => {
                  onExportJson();
                  setOptionsOpen(false);
                }}
                className="m3-shape-nav-item flex w-full cursor-pointer items-center gap-2 px-2.5 py-2 text-xs font-medium text-[var(--md-sys-color-on-surface)] transition-colors hover:bg-[var(--md-sys-color-surface-container)]"
              >
                <Download className="h-3.5 w-3.5 text-[var(--md-sys-color-on-surface-variant)]" aria-hidden="true" />
                Export graph JSON
              </button>
            </div>
          </div>
        ) : null}

        <div
          role="toolbar"
          aria-label="Graph canvas controls"
          className="m3-surface-glass m3-surface-glass--high m3-shape-toolbar flex max-w-[calc(100vw_-_1.5rem)] flex-nowrap items-center gap-1 overflow-x-auto bg-[var(--md-sys-color-surface-container-high)] p-1.5 shadow-[var(--md-sys-elevation-level-3)]"
        >
          {onToggleLayers ? (
            <>
              <ExpressiveIconButton
                variant={layersOpen ? "tonal" : "standard"}
                size="sm"
                label={layersOpen ? "Hide layers panel" : "Show layers panel"}
                aria-pressed={layersOpen}
                onClick={onToggleLayers}
              >
                {layersOpen ? (
                  <PanelLeftClose className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <PanelLeftOpen className="h-4 w-4" aria-hidden="true" />
                )}
              </ExpressiveIconButton>
              {separator}
            </>
          ) : null}

          <ExpressiveIconButton
            variant={interactionMode === "select" ? "tonal" : "standard"}
            size="sm"
            label="Select mode"
            aria-pressed={interactionMode === "select"}
            onClick={() => onSetInteractionMode("select")}
          >
            <MousePointer2 className="h-4 w-4" aria-hidden="true" />
          </ExpressiveIconButton>
          <ExpressiveIconButton
            variant={interactionMode === "pan" ? "tonal" : "standard"}
            size="sm"
            label="Pan mode"
            aria-pressed={interactionMode === "pan"}
            onClick={() => onSetInteractionMode("pan")}
          >
            <Hand className="h-4 w-4" aria-hidden="true" />
          </ExpressiveIconButton>

          {!readOnly ? (
            <>
              {separator}
              <ExpressiveIconButton
                variant="standard"
                size="sm"
                label="Undo layout or move (Ctrl+Z)"
                disabled={!canUndo}
                onClick={onUndo}
              >
                <Undo2 className="h-4 w-4" aria-hidden="true" />
              </ExpressiveIconButton>
              <ExpressiveIconButton
                variant="standard"
                size="sm"
                label="Redo layout or move (Ctrl+Shift+Z)"
                disabled={!canRedo}
                onClick={onRedo}
              >
                <Redo2 className="h-4 w-4" aria-hidden="true" />
              </ExpressiveIconButton>
            </>
          ) : null}

          {separator}

          <ExpressiveIconButton
            variant="standard"
            size="sm"
            label="Zoom out"
            onClick={() => void zoomOut({ duration: zoomDuration })}
          >
            <ZoomOut className="h-4 w-4" aria-hidden="true" />
          </ExpressiveIconButton>
          <button
            type="button"
            onClick={() => void zoomTo(1, { duration: zoomDuration })}
            aria-label={`Zoom ${Math.round(zoom * 100)} percent. Reset to 100 percent`}
            title="Reset zoom to 100%"
            className="m3-shape-button m3-type-mono min-w-[3.25rem] shrink-0 cursor-pointer px-2 py-1.5 text-center text-[11px] font-semibold text-[var(--md-sys-color-on-surface-variant)] transition-colors hover:bg-[var(--md-sys-color-surface-container-highest)] hover:text-[var(--md-sys-color-on-surface)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--md-sys-color-focus-ring)]"
          >
            {Math.round(zoom * 100)}%
          </button>
          <ExpressiveIconButton
            variant="standard"
            size="sm"
            label="Zoom in"
            onClick={() => void zoomIn({ duration: zoomDuration })}
          >
            <ZoomIn className="h-4 w-4" aria-hidden="true" />
          </ExpressiveIconButton>
          <ExpressiveIconButton
            variant="standard"
            size="sm"
            label="Fit graph to view (F)"
            onClick={() => void fitView({ padding: 0.35, maxZoom: 1, duration: fitDuration })}
          >
            <Maximize2 className="h-4 w-4" aria-hidden="true" />
          </ExpressiveIconButton>

          {separator}

          <ExpressiveButton
            type="button"
            variant={showHierarchyEdges ? "tonal" : "text"}
            size="sm"
            shape={showHierarchyEdges ? "pill" : "squircle"}
            aria-pressed={showHierarchyEdges}
            leadingIcon={<GitBranch className="h-3.5 w-3.5" />}
            onClick={onToggleHierarchy}
          >
            <span className="hidden md:inline">Hierarchy</span>
          </ExpressiveButton>
          <ExpressiveButton
            type="button"
            variant={showSemanticEdges ? "tonal" : "text"}
            size="sm"
            shape={showSemanticEdges ? "pill" : "squircle"}
            aria-pressed={showSemanticEdges}
            leadingIcon={<Waypoints className="h-3.5 w-3.5" />}
            onClick={onToggleSemantic}
          >
            <span className="hidden md:inline">Links</span>
          </ExpressiveButton>

          {separator}

          <ExpressiveIconButton
            variant={optionsOpen ? "tonal" : "standard"}
            size="sm"
            label="Layout, edge style, and canvas options"
            aria-expanded={optionsOpen}
            onClick={() => setOptionsOpen((open) => !open)}
          >
            <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
          </ExpressiveIconButton>
          <ExpressiveIconButton
            variant={inspectorOpen ? "tonal" : "standard"}
            size="sm"
            label={inspectorOpen ? "Hide graph inspector (I)" : "Show graph inspector (I)"}
            aria-pressed={inspectorOpen}
            onClick={onToggleInspector}
          >
            {inspectorOpen ? (
              <PanelRightClose className="h-4 w-4" aria-hidden="true" />
            ) : (
              <PanelRightOpen className="h-4 w-4" aria-hidden="true" />
            )}
          </ExpressiveIconButton>
        </div>
      </div>
    </Panel>
  );
}
