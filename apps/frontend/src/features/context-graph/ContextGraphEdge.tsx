import { BaseEdge, EdgeLabelRenderer, getSmoothStepPath, type EdgeProps } from "@xyflow/react";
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
  data,
  selected,
}: EdgeProps<ContextCanvasEdge>) {
  const [edgePath, labelX, labelY] = getSmoothStepPath({
    sourceX,
    sourceY,
    targetX,
    targetY,
    sourcePosition,
    targetPosition,
    borderRadius: 12,
  });

  const isHierarchy = data?.kind === "hierarchy";
  const strokeColor = selected
    ? "var(--rfz-graph-relationship-active)"
    : isHierarchy
      ? "var(--md-sys-color-outline-variant)"
      : "var(--rfz-graph-relationship-color)";

  return (
    <>
      <BaseEdge
        id={id}
        path={edgePath}
        style={{
          stroke: strokeColor,
          strokeWidth: selected ? 2.5 : isHierarchy ? 1.5 : 2,
          strokeDasharray: isHierarchy ? "5 4" : undefined,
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
            className={`rounded-[var(--md-sys-shape-corner-full)] border px-2 py-0.5 text-[10px] font-medium whitespace-nowrap ${
              selected
                ? "border-[var(--rfz-graph-relationship-active)] bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)]"
                : "border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container)] text-[var(--md-sys-color-on-surface-variant)]"
            }`}
          >
            {data.label}
          </div>
        </EdgeLabelRenderer>
      ) : null}
    </>
  );
}

export const ContextGraphEdge = memo(ContextGraphEdgeInner);
