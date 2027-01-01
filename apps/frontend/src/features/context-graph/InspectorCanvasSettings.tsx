import { Check, Download, Grid3x3 } from "lucide-react";
import { ExpressiveButton } from "@/components/expressive";
import type { CanvasBackgroundStyle, EdgePathStyle } from "./types";

export interface InspectorCanvasSettingsProps {
  edgeStyle: EdgePathStyle;
  backgroundStyle: CanvasBackgroundStyle;
  snapToGrid: boolean;
  onSetEdgeStyle: (style: EdgePathStyle) => void;
  onSetBackgroundStyle: (style: CanvasBackgroundStyle) => void;
  onToggleSnapToGrid: () => void;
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

/**
 * Canvas-only settings rendered inside the Right Inspector.
 * Strictly excludes global app appearance/theme settings.
 */
export function InspectorCanvasSettings({
  edgeStyle,
  backgroundStyle,
  snapToGrid,
  onSetEdgeStyle,
  onSetBackgroundStyle,
  onToggleSnapToGrid,
  onExportJson,
}: InspectorCanvasSettingsProps) {
  return (
    <div className="space-y-4">
      <div className="space-y-0.5">
        <h4 className="m3-type-title-medium text-[var(--md-sys-color-on-surface)]">
          Canvas Settings
        </h4>
        <p className="m3-type-body-small text-[var(--md-sys-color-on-surface-variant)]">
          Configure routing, grid, and interaction behavior for the graph canvas.
        </p>
      </div>

      <div className="space-y-1.5">
        <p className="m3-type-label-small uppercase tracking-wider text-[var(--md-sys-color-on-surface-variant)]">
          Edge Routing Style
        </p>
        <div className="flex gap-1.5">
          {EDGE_STYLES.map((item) => (
            <button
              key={item.id}
              type="button"
              aria-pressed={edgeStyle === item.id}
              onClick={() => onSetEdgeStyle(item.id)}
              className={`m3-shape-button flex-1 cursor-pointer px-2 py-2 text-xs font-semibold transition-colors ${edgeStyle === item.id
                  ? "bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)]"
                  : "bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface-variant)] hover:bg-[var(--md-sys-color-surface-container-highest)]"
                }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-1.5">
        <p className="m3-type-label-small uppercase tracking-wider text-[var(--md-sys-color-on-surface-variant)]">
          Background Grid
        </p>
        <div className="grid grid-cols-2 gap-1.5">
          {BG_STYLES.map((item) => (
            <button
              key={item.id}
              type="button"
              aria-pressed={backgroundStyle === item.id}
              onClick={() => onSetBackgroundStyle(item.id)}
              className={`m3-shape-button cursor-pointer px-2 py-2 text-xs font-semibold transition-colors ${backgroundStyle === item.id
                  ? "bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)]"
                  : "bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface-variant)] hover:bg-[var(--md-sys-color-surface-container-highest)]"
                }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      <button
        type="button"
        aria-pressed={snapToGrid}
        onClick={onToggleSnapToGrid}
        className="m3-shape-card flex w-full cursor-pointer items-center justify-between gap-2 bg-[var(--md-sys-color-surface-container)] px-3.5 py-3 text-xs font-semibold text-[var(--md-sys-color-on-surface)] transition-colors hover:bg-[var(--md-sys-color-surface-container-high)]"
      >
        <span className="flex items-center gap-2">
          <Grid3x3 className="h-4 w-4 text-[var(--md-sys-color-primary)]" aria-hidden="true" />
          Snap to grid (16px)
        </span>
        {snapToGrid ? (
          <Check className="h-4 w-4 text-[var(--md-sys-color-primary)]" aria-hidden="true" />
        ) : null}
      </button>

      <div className="m3-shape-card space-y-2 bg-[var(--md-sys-color-surface-container)] p-3.5 text-[11px] text-[var(--md-sys-color-on-surface-variant)]">
        <p className="m3-type-label-small uppercase tracking-wider text-[var(--md-sys-color-on-surface)]">
          Navigation Shortcuts
        </p>
        <div className="flex items-center justify-between">
          <span>Scroll up / down</span>
          <kbd className="m3-shape-chip bg-[var(--md-sys-color-surface-container-highest)] px-1.5 py-0.5 font-mono text-[10px]">
            Wheel
          </kbd>
        </div>
        <div className="flex items-center justify-between">
          <span>Scroll left / right</span>
          <kbd className="m3-shape-chip bg-[var(--md-sys-color-surface-container-highest)] px-1.5 py-0.5 font-mono text-[10px]">
            Shift + Wheel
          </kbd>
        </div>
        <div className="flex items-center justify-between">
          <span>Zoom canvas</span>
          <kbd className="m3-shape-chip bg-[var(--md-sys-color-surface-container-highest)] px-1.5 py-0.5 font-mono text-[10px]">
            Ctrl + Wheel
          </kbd>
        </div>
        <div className="flex items-center justify-between">
          <span>Undo / Redo move</span>
          <kbd className="m3-shape-chip bg-[var(--md-sys-color-surface-container-highest)] px-1.5 py-0.5 font-mono text-[10px]">
            Ctrl + Z
          </kbd>
        </div>
        <div className="flex items-center justify-between">
          <span>Fit graph</span>
          <kbd className="m3-shape-chip bg-[var(--md-sys-color-surface-container-highest)] px-1.5 py-0.5 font-mono text-[10px]">
            F
          </kbd>
        </div>
      </div>

      <ExpressiveButton
        type="button"
        variant="tonal"
        size="sm"
        shape="pill"
        className="w-full"
        leadingIcon={<Download className="h-3.5 w-3.5" />}
        onClick={onExportJson}
      >
        Export graph JSON
      </ExpressiveButton>
    </div>
  );
}
