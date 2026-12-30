import { Panel, useReactFlow } from "@xyflow/react";
import {
  GitBranch,
  Maximize2,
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
  isRefreshing?: boolean;
  onToggleHierarchy: () => void;
  onToggleSemantic: () => void;
  onToggleInspector: () => void;
  onRefresh: () => void;
}

export function CanvasToolbar({
  showHierarchyEdges,
  showSemanticEdges,
  inspectorOpen,
  isRefreshing = false,
  onToggleHierarchy,
  onToggleSemantic,
  onToggleInspector,
  onRefresh,
}: CanvasToolbarProps) {
  const { zoomIn, zoomOut, fitView } = useReactFlow();

  return (
    <Panel position="top-left" className="!m-3">
      <div
        role="toolbar"
        aria-label="Graph canvas controls"
        className="m3-surface-glass m3-surface-glass--high flex max-w-[calc(100vw-4rem)] flex-nowrap items-center gap-1 overflow-x-auto rounded-[var(--md-sys-shape-corner-full)] border p-1 shadow-[var(--md-sys-elevation-level-2)]"
      >
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label="Zoom in"
          onClick={() => void zoomIn({ duration: 180 })}
        >
          <ZoomIn className="h-4 w-4" aria-hidden="true" />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label="Zoom out"
          onClick={() => void zoomOut({ duration: 180 })}
        >
          <ZoomOut className="h-4 w-4" aria-hidden="true" />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label="Fit graph to view"
          onClick={() => void fitView({ padding: 0.2, duration: 220 })}
        >
          <Maximize2 className="h-4 w-4" aria-hidden="true" />
        </Button>

        <span
          aria-hidden="true"
          className="mx-1 h-5 w-px bg-[var(--md-sys-color-outline-variant)]"
        />

        <Button
          type="button"
          variant={showHierarchyEdges ? "tonal" : "ghost"}
          size="sm"
          aria-pressed={showHierarchyEdges}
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
          onClick={onToggleSemantic}
        >
          <Waypoints className="h-3.5 w-3.5" aria-hidden="true" />
          <span className="hidden sm:inline">Links</span>
        </Button>

        <span
          aria-hidden="true"
          className="mx-1 h-5 w-px bg-[var(--md-sys-color-outline-variant)]"
        />

        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label="Refresh graph"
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
