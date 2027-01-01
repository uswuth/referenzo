import { Panel, useReactFlow, useViewport, type PanelPosition } from "@xyflow/react";
import {
  GitBranch,
  Maximize2,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  RefreshCw,
  Waypoints,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { Button } from "@/components/ui/button";

export interface CanvasToolbarProps {
  showHierarchyEdges: boolean;
  showSemanticEdges: boolean;
  inspectorOpen: boolean;
  layersOpen?: boolean;
  placement?: "top-left" | "bottom-center";
  isRefreshing?: boolean;
  onToggleLayers?: () => void;
  onToggleHierarchy: () => void;
  onToggleSemantic: () => void;
  onToggleInspector: () => void;
  onRefresh: () => void;
}

export function CanvasToolbar({
  showHierarchyEdges,
  showSemanticEdges,
  inspectorOpen,
  layersOpen = false,
  placement = "top-left",
  isRefreshing = false,
  onToggleLayers,
  onToggleHierarchy,
  onToggleSemantic,
  onToggleInspector,
  onRefresh,
}: CanvasToolbarProps) {
  const { zoomIn, zoomOut, zoomTo, fitView } = useReactFlow();
  const { zoom } = useViewport();
  const isDock = placement === "bottom-center";
  const panelPosition: PanelPosition = isDock ? "bottom-center" : "top-left";

  const separator = (
    <span
      aria-hidden="true"
      className="mx-0.5 h-5 w-px shrink-0 bg-[var(--md-sys-color-outline-variant)]"
    />
  );

  return (
    <Panel position={panelPosition} className="!m-3">
      <div
        role="toolbar"
        aria-label="Graph canvas controls"
        className={`m3-surface-glass m3-surface-glass--high flex max-w-[calc(100vw_-_1.5rem)] flex-nowrap items-center gap-0.5 overflow-x-auto border p-1 shadow-[var(--md-sys-elevation-level-2)] ${
          isDock
            ? "rounded-[var(--md-sys-shape-corner-extra-large)]"
            : "rounded-[var(--md-sys-shape-corner-full)]"
        }`}
      >
        {onToggleLayers ? (
          <>
            <Button
              type="button"
              variant={layersOpen ? "tonal" : "ghost"}
              size="icon"
              aria-label={layersOpen ? "Hide layers panel" : "Show layers panel"}
              aria-pressed={layersOpen}
              title={layersOpen ? "Hide layers panel" : "Show layers panel"}
              onClick={onToggleLayers}
            >
              {layersOpen ? (
                <PanelLeftClose className="h-4 w-4" aria-hidden="true" />
              ) : (
                <PanelLeftOpen className="h-4 w-4" aria-hidden="true" />
              )}
            </Button>
            {separator}
          </>
        ) : null}

        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label="Zoom out"
          title="Zoom out"
          onClick={() => void zoomOut({ duration: 180 })}
        >
          <ZoomOut className="h-4 w-4" aria-hidden="true" />
        </Button>
        <button
          type="button"
          onClick={() => void zoomTo(1, { duration: 180 })}
          aria-label={`Zoom ${Math.round(zoom * 100)} percent. Reset to 100 percent`}
          title="Reset zoom to 100%"
          className="min-w-[3.25rem] shrink-0 rounded-[var(--md-sys-shape-corner-full)] px-2 py-1.5 text-center font-mono text-[11px] tabular-nums text-[var(--md-sys-color-on-surface-variant)] transition-colors hover:bg-[var(--md-sys-color-surface-container-highest)] hover:text-[var(--md-sys-color-on-surface)]"
        >
          {Math.round(zoom * 100)}%
        </button>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label="Zoom in"
          title="Zoom in"
          onClick={() => void zoomIn({ duration: 180 })}
        >
          <ZoomIn className="h-4 w-4" aria-hidden="true" />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label="Fit graph to view"
          title="Fit graph to view"
          onClick={() => void fitView({ padding: 0.2, duration: 220 })}
        >
          <Maximize2 className="h-4 w-4" aria-hidden="true" />
        </Button>

        {separator}

        <Button
          type="button"
          variant={showHierarchyEdges ? "tonal" : "ghost"}
          size="sm"
          aria-pressed={showHierarchyEdges}
          title="Toggle hierarchy edges"
          onClick={onToggleHierarchy}
        >
          <GitBranch className="h-3.5 w-3.5" aria-hidden="true" />
          <span className="hidden sm:inline">Hierarchy</span>
        </Button>
        <Button
          type="button"
          variant={showSemanticEdges ? "tonal" : "ghost"}
          size="sm"
          aria-pressed={showSemanticEdges}
          title="Toggle semantic links"
          onClick={onToggleSemantic}
        >
          <Waypoints className="h-3.5 w-3.5" aria-hidden="true" />
          <span className="hidden sm:inline">Links</span>
        </Button>

        {separator}

        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label="Refresh graph"
          title="Refresh graph"
          disabled={isRefreshing}
          onClick={onRefresh}
        >
          <RefreshCw
            className={`h-4 w-4 ${isRefreshing ? "animate-spin" : ""}`}
            aria-hidden="true"
          />
        </Button>
        <Button
          type="button"
          variant={inspectorOpen ? "tonal" : "ghost"}
          size="icon"
          aria-label={inspectorOpen ? "Hide graph inspector" : "Show graph inspector"}
          aria-pressed={inspectorOpen}
          title={inspectorOpen ? "Hide inspector" : "Show inspector"}
          onClick={onToggleInspector}
        >
          {inspectorOpen ? (
            <PanelRightClose className="h-4 w-4" aria-hidden="true" />
          ) : (
            <PanelRightOpen className="h-4 w-4" aria-hidden="true" />
          )}
        </Button>
      </div>
    </Panel>
  );
}
