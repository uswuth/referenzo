import {
  BaseEdge,
  EdgeLabelRenderer,
  EdgeToolbar,
  getBezierPath,
  getSmoothStepPath,
  getStraightPath,
  type EdgeProps,
} from "@xyflow/react";
import { ArrowLeftRight, Trash2 } from "lucide-react";
import { memo } from "react";
import type { ContextCanvasEdge } from "./types";

function ContextGraphEdgeInner({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  markerStart,
  markerEnd,
  data,
  selected,
}: EdgeProps<ContextCanvasEdge>) {
  const edgeStyle = data?.edgeStyle ?? "smooth";

  const [edgePath, labelX, labelY] =
    edgeStyle === "bezier"
      ? getBezierPath({ sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition })
      : edgeStyle === "straight"
        ? getStraightPath({ sourceX, sourceY, targetX, targetY })
        : getSmoothStepPath({
            sourceX,
            sourceY,
            targetX,
            targetY,
            sourcePosition,
            targetPosition,
            borderRadius: 16,
          });

  const isHierarchy = data?.kind === "hierarchy";
  const relType = data?.relationshipType;
  const isBlocking = relType === "blocks";
  const isDependency = relType === "depends_on";

  const strokeColor = selected
    ? "var(--rfz-graph-relationship-active)"
    : isHierarchy
      ? "var(--md-sys-color-outline)"
      : isBlocking
        ? "var(--md-sys-color-error)"
        : isDependency
          ? "var(--md-sys-color-primary)"
          : "var(--rfz-graph-relationship-color)";

  const dashArray = isHierarchy ? "5 5" : isBlocking ? "6 4" : undefined;

  return (
    <>
      <BaseEdge
        id={id}
        path={edgePath}
        markerStart={markerStart}
        markerEnd={markerEnd}
        interactionWidth={24}
        style={{
          stroke: strokeColor,
          strokeWidth: selected ? 2.75 : isHierarchy ? 1.5 : 2,
          strokeDasharray: dashArray,
        }}
      />

      {!isHierarchy && data?.label ? (
        <EdgeLabelRenderer>
          <div
            style={{
              position: "absolute",
              transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)`,
              pointerEvents: "all",
            }}
            className={`nodrag nopan m3-shape-badge inline-flex items-center gap-1 px-2.5 py-0.5 text-[10px] font-semibold tracking-wide whitespace-nowrap shadow-[var(--md-sys-elevation-level-1)] transition-colors duration-[var(--md-sys-motion-duration-short)] ${
              selected
                ? "bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)] ring-1.5 ring-[var(--rfz-graph-relationship-active)]"
                : isBlocking
                  ? "bg-[var(--md-sys-color-error-container)] text-[var(--md-sys-color-on-error-container)]"
                  : "bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface-variant)] ring-1 ring-[var(--md-sys-color-outline-variant)]/70"
            }`}
          >
            <span>{data.label}</span>
          </div>
        </EdgeLabelRenderer>
      ) : null}

      {/* Floating React Flow EdgeToolbar for selected semantic edges */}
      {!isHierarchy && selected && !data?.readOnly && data?.relationship ? (
        <EdgeToolbar edgeId={id} x={labelX} y={labelY - 26} isVisible>
          <div className="nodrag nopan m3-surface-glass m3-surface-glass--high m3-shape-toolbar flex items-center gap-0.5 bg-[var(--md-sys-color-surface-container-high)] p-1 shadow-[var(--md-sys-elevation-level-3)]">
            {data.onReverseEdge ? (
              <button
                type="button"
                aria-label="Reverse relationship direction"
                title="Reverse direction"
                onClick={() => data.onReverseEdge?.(data.relationship!)}
                className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-full text-[var(--md-sys-color-on-surface)] transition-colors hover:bg-[var(--md-sys-color-primary-container)] hover:text-[var(--md-sys-color-on-primary-container)]"
              >
                <ArrowLeftRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            ) : null}
            {data.onDeleteEdge ? (
              <button
                type="button"
                aria-label="Delete relationship"
                title="Delete link"
                onClick={() => data.onDeleteEdge?.(data.relationship!)}
                className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-full text-[var(--md-sys-color-error)] transition-colors hover:bg-[var(--md-sys-color-error-container)] hover:text-[var(--md-sys-color-on-error-container)]"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            ) : null}
          </div>
        </EdgeToolbar>
      ) : null}
    </>
  );
}

export const ContextGraphEdge = memo(ContextGraphEdgeInner);
