import { useReactFlow, useViewportStore } from "@xyflow/react";
import {
  GitBranch,
  Hand,
  Layers,
  LayoutGrid,
  Maximize2,
  MousePointer2,
  Network,
  Orbit,
  Waypoints,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { memo, useEffect, useRef, useState } from "react";
import { ExpressiveIconButton } from "@/components/expressive";
import { shouldReduceMotion } from "@/lib/motion";
import type { GraphLayoutMode } from "./graphLayout";
import type { CanvasInteractionMode } from "./types";

export interface CanvasLeftDockProps {
  interactionMode: CanvasInteractionMode;
  layersOpen: boolean;
  showHierarchyEdges: boolean;
  showSemanticEdges: boolean;
  readOnly: boolean;
  nodeCount: number;
  onSetInteractionMode: (mode: CanvasInteractionMode) => void;
  onToggleLayers: () => void;
  onToggleHierarchy: () => void;
  onToggleSemantic: () => void;
  onRunLayout: (mode: GraphLayoutMode) => void;
}

/**
 * Left vertical utility dock:
 * navigation, selection, viewport, and layout controls.
 */
function CanvasLeftDockInner({
  interactionMode,
  layersOpen,
  showHierarchyEdges,
  showSemanticEdges,
  readOnly,
  nodeCount,
  onSetInteractionMode,
  onToggleLayers,
  onToggleHierarchy,
  onToggleSemantic,
  onRunLayout,
}: CanvasLeftDockProps) {
  const { zoomIn, zoomOut, zoomTo, fitView } = useReactFlow();
  const zoomPercent = useViewportStore((s) => Math.round(s.transform[2] * 100));
  const [layoutOpen, setLayoutOpen] = useState(false);
  const layoutRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!layoutOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (layoutRef.current && !layoutRef.current.contains(e.target as Node)) {
        setLayoutOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setLayoutOpen(false);
    };
    window.addEventListener("mousedown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("mousedown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [layoutOpen]);

  const zoomDuration = shouldReduceMotion() ? 0 : 180;
  const fitDuration = shouldReduceMotion() ? 0 : 220;

  const divider = (
    <span aria-hidden="true" className="my-0.5 h-px w-6 bg-[var(--md-sys-color-outline-variant)]/60" />
  );

  return (
    <aside
      aria-label="Canvas navigation and utility dock"
      className="pointer-events-auto m3-surface-glass m3-surface-glass--high m3-shape-toolbar flex flex-col items-center gap-1 bg-[var(--md-sys-color-surface-container-high)] p-1.5 shadow-[var(--md-sys-elevation-level-3)]"
    >
      {/* Selection & Pan */}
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
        label="Hand / Pan mode"
        aria-pressed={interactionMode === "pan"}
        onClick={() => onSetInteractionMode("pan")}
      >
        <Hand className="h-4 w-4" aria-hidden="true" />
      </ExpressiveIconButton>

      {divider}

      {/* Panels & Edge Visibility */}
      <ExpressiveIconButton
        variant={layersOpen ? "tonal" : "standard"}
        size="sm"
        label={layersOpen ? "Hide layers panel (L)" : "Show layers panel (L)"}
        aria-pressed={layersOpen}
        onClick={onToggleLayers}
      >
        <Layers className="h-4 w-4" aria-hidden="true" />
      </ExpressiveIconButton>
      <ExpressiveIconButton
        variant={showHierarchyEdges ? "tonal" : "standard"}
        size="sm"
        label={showHierarchyEdges ? "Hide hierarchy edges" : "Show hierarchy edges"}
        aria-pressed={showHierarchyEdges}
        onClick={onToggleHierarchy}
      >
        <GitBranch className="h-4 w-4" aria-hidden="true" />
      </ExpressiveIconButton>
      <ExpressiveIconButton
        variant={showSemanticEdges ? "tonal" : "standard"}
        size="sm"
        label={showSemanticEdges ? "Hide semantic links" : "Show semantic links"}
        aria-pressed={showSemanticEdges}
        onClick={onToggleSemantic}
      >
        <Waypoints className="h-4 w-4" aria-hidden="true" />
      </ExpressiveIconButton>

      {divider}

      {/* Viewport */}
      <ExpressiveIconButton
        variant="standard"
        size="sm"
        label="Zoom in"
        onClick={() => void zoomIn({ duration: zoomDuration })}
      >
        <ZoomIn className="h-4 w-4" aria-hidden="true" />
      </ExpressiveIconButton>
      <button
        type="button"
        title="Reset zoom to 100%"
        aria-label={`Zoom ${zoomPercent} percent. Reset to 100 percent`}
        onClick={() => void zoomTo(1, { duration: zoomDuration })}
        className="m3-shape-chip m3-type-mono cursor-pointer px-1 py-0.5 text-[10px] font-bold text-[var(--md-sys-color-on-surface-variant)] transition-colors hover:bg-[var(--md-sys-color-surface-container-highest)] hover:text-[var(--md-sys-color-on-surface)]"
      >
        {zoomPercent}%
      </button>
      <ExpressiveIconButton
        variant="standard"
        size="sm"
        label="Zoom out"
        onClick={() => void zoomOut({ duration: zoomDuration })}
      >
        <ZoomOut className="h-4 w-4" aria-hidden="true" />
      </ExpressiveIconButton>
      <ExpressiveIconButton
        variant="standard"
        size="sm"
        label="Fit graph to view (F)"
        onClick={() => void fitView({ padding: 0.35, maxZoom: 1, duration: fitDuration })}
      >
        <Maximize2 className="h-4 w-4" aria-hidden="true" />
      </ExpressiveIconButton>

      {!readOnly ? (
        <>
          {divider}
          {/* Auto-Layout Popover */}
          <div className="relative" ref={layoutRef}>
            <ExpressiveIconButton
              variant={layoutOpen ? "tonal" : "standard"}
              size="sm"
              label="Auto-layout options"
              disabled={nodeCount < 2}
              aria-expanded={layoutOpen}
              onClick={() => setLayoutOpen((open) => !open)}
            >
              <Network className="h-4 w-4" aria-hidden="true" />
            </ExpressiveIconButton>

            {layoutOpen ? (
              <div
                role="menu"
                aria-label="Auto-layout modes"
                className="m3-surface-glass m3-surface-glass--high m3-shape-menu absolute top-0 left-full z-40 ml-2.5 flex w-44 flex-col gap-0.5 bg-[var(--md-sys-color-surface-container-high)] p-1.5 shadow-[var(--md-sys-elevation-level-4)]"
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    onRunLayout("tree-tb");
                    setLayoutOpen(false);
                  }}
                  className="m3-shape-nav-item flex cursor-pointer items-center gap-2 px-2.5 py-2 text-left text-xs font-medium text-[var(--md-sys-color-on-surface)] hover:bg-[var(--md-sys-color-surface-container-highest)]"
                >
                  <Network className="h-3.5 w-3.5 text-[var(--md-sys-color-primary)]" />
                  Tree (Top → Bottom)
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    onRunLayout("tree-lr");
                    setLayoutOpen(false);
                  }}
                  className="m3-shape-nav-item flex cursor-pointer items-center gap-2 px-2.5 py-2 text-left text-xs font-medium text-[var(--md-sys-color-on-surface)] hover:bg-[var(--md-sys-color-surface-container-highest)]"
                >
                  <Network className="h-3.5 w-3.5 rotate-90 text-[var(--md-sys-color-primary)]" />
                  Tree (Left → Right)
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    onRunLayout("grid");
                    setLayoutOpen(false);
                  }}
                  className="m3-shape-nav-item flex cursor-pointer items-center gap-2 px-2.5 py-2 text-left text-xs font-medium text-[var(--md-sys-color-on-surface)] hover:bg-[var(--md-sys-color-surface-container-highest)]"
                >
                  <LayoutGrid className="h-3.5 w-3.5 text-[var(--md-sys-color-on-surface-variant)]" />
                  Tidy grid
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    onRunLayout("radial");
                    setLayoutOpen(false);
                  }}
                  className="m3-shape-nav-item flex cursor-pointer items-center gap-2 px-2.5 py-2 text-left text-xs font-medium text-[var(--md-sys-color-on-surface)] hover:bg-[var(--md-sys-color-surface-container-highest)]"
                >
                  <Orbit className="h-3.5 w-3.5 text-[var(--md-sys-color-on-surface-variant)]" />
                  Radial
                </button>
              </div>
            ) : null}
          </div>
        </>
      ) : null}
    </aside>
  );
}

export const CanvasLeftDock = memo(CanvasLeftDockInner);
