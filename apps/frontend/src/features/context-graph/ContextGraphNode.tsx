import { Handle, NodeToolbar, Position, type NodeProps } from "@xyflow/react";
import {
  Archive,
  Crosshair,
  Crown,
  FileText,
  GitBranch,
  Layers,
  Link2,
  Pencil,
  Plus,
  Shield,
  Sparkles,
} from "lucide-react";
import { memo } from "react";
import { ExpressiveBadge } from "@/components/expressive";
import type { ContextNodeType } from "@/types/api/contextNodes";
import { useCanvasNodeActions } from "./CanvasActionsContext";
import type { ContextCanvasNode } from "./types";

const NODE_TYPE_META: Record<
  ContextNodeType,
  { label: string; icon: React.ComponentType<{ className?: string }> }
> = {
  requirement: { label: "Requirement", icon: Shield },
  documentation: { label: "Docs", icon: FileText },
  design: { label: "Design", icon: Sparkles },
  rule: { label: "Rule", icon: Layers },
  reference: { label: "Reference", icon: GitBranch },
  feature: { label: "Feature", icon: Layers },
};

function verificationBadgeTone(state: string): "success" | "warning" | "neutral" {
  if (state === "verified") return "success";
  if (state === "needs_review") return "warning";
  return "neutral";
}

const HANDLE_CLASS =
  "!h-2.5 !w-2.5 !border-2 !border-[var(--rfz-canvas-bg)] !bg-[var(--rfz-graph-relationship-active)] opacity-30 transition-[opacity,transform] duration-[var(--md-sys-motion-duration-short)] ease-[var(--md-sys-ease-shape)] hover:!scale-125 group-hover:opacity-100";

function ContextGraphNodeInner({ data, selected, dragging }: NodeProps<ContextCanvasNode>) {
  const { node, directiveName } = data;
  const actions = useCanvasNodeActions();
  const meta = NODE_TYPE_META[node.node_type];
  const Icon = node.is_master_node ? Crown : meta.icon;
  const archived = node.status === "archived";

  return (
    <div
      data-node-id={node.id}
      data-master-node={node.is_master_node || undefined}
      data-selected={selected || undefined}
      className={`group w-[252px] rounded-[20px] p-3.5 text-left transition-[background-color,box-shadow] duration-[var(--md-sys-motion-duration-short)] ease-[var(--md-sys-spring-effects)] ${
        selected
          ? "bg-[var(--rfz-node-surface-hover)] shadow-[0_0_0_2px_var(--rfz-node-selected-outline),0_0_0_6px_var(--rfz-node-selected-ring),var(--md-sys-elevation-level-3)]"
          : node.is_master_node
            ? "bg-[var(--md-sys-color-surface-container-high)] ring-1.5 ring-[var(--rfz-node-directive-accent)]/75 shadow-[var(--md-sys-elevation-level-2)] hover:bg-[var(--rfz-node-surface-hover)] hover:shadow-[var(--md-sys-elevation-level-3)]"
            : "bg-[var(--rfz-node-surface)] ring-1 ring-[var(--md-sys-color-outline-variant)]/70 shadow-[var(--md-sys-elevation-level-1)] hover:bg-[var(--rfz-node-surface-hover)] hover:shadow-[var(--md-sys-elevation-level-2)]"
      } ${archived ? "opacity-65" : ""}`}
    >
      {/* Contextual React Flow NodeToolbar — visible only when selected and not dragging */}
      <NodeToolbar
        isVisible={selected && !dragging}
        position={Position.Top}
        offset={10}
        className="nodrag nopan m3-surface-glass m3-surface-glass--high m3-shape-toolbar flex items-center gap-0.5 bg-[var(--md-sys-color-surface-container-high)] p-1 shadow-[var(--md-sys-elevation-level-3)]"
      >
        {!actions.readOnly ? (
          <>
            <button
              type="button"
              disabled={actions.mutating}
              aria-label={`Edit ${node.name}`}
              title="Edit node"
              onClick={() => actions.onEditNode(node)}
              className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-full text-[var(--md-sys-color-on-surface)] transition-colors hover:bg-[var(--md-sys-color-primary-container)] hover:text-[var(--md-sys-color-on-primary-container)] disabled:opacity-40"
            >
              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              disabled={actions.mutating}
              aria-label={`Add child node to ${node.name}`}
              title="Add child node"
              onClick={() => actions.onAddChildNode(node)}
              className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-full text-[var(--md-sys-color-on-surface)] transition-colors hover:bg-[var(--md-sys-color-secondary-container)] hover:text-[var(--md-sys-color-on-secondary-container)] disabled:opacity-40"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              disabled={actions.mutating || actions.totalNodeCount < 2}
              aria-label={`Link from ${node.name}`}
              title="Create relationship"
              onClick={() => actions.onLinkFromNode(node)}
              className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-full text-[var(--md-sys-color-on-surface)] transition-colors hover:bg-[var(--md-sys-color-secondary-container)] hover:text-[var(--md-sys-color-on-secondary-container)] disabled:opacity-40"
            >
              <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </>
        ) : null}
        <button
          type="button"
          aria-label={`Focus ${node.name}`}
          title="Center node"
          onClick={() => actions.onFocusNode(node)}
          className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-full text-[var(--md-sys-color-on-surface)] transition-colors hover:bg-[var(--md-sys-color-surface-container-highest)]"
        >
          <Crosshair className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
        {!actions.readOnly && !node.is_master_node ? (
          <button
            type="button"
            disabled={actions.mutating}
            aria-label={`Archive ${node.name}`}
            title="Archive node"
            onClick={() => actions.onArchiveNode(node)}
            className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-full text-[var(--md-sys-color-error)] transition-colors hover:bg-[var(--md-sys-color-error-container)] hover:text-[var(--md-sys-color-on-error-container)] disabled:opacity-40"
          >
            <Archive className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        ) : null}
      </NodeToolbar>

      {/* 4-way directional handles supporting both Vertical (TB) and Horizontal (LR) layouts */}
      <Handle type="target" position={Position.Top} id="in-top" className={HANDLE_CLASS} />
      <Handle type="target" position={Position.Left} id="in-left" className={HANDLE_CLASS} />

      <div className="flex items-start gap-2.5">
        <span
          aria-hidden="true"
          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-[12px] transition-[border-radius,transform] duration-[var(--md-sys-motion-duration-medium)] ease-[var(--md-sys-ease-shape)] group-hover:rounded-[var(--md-sys-shape-corner-full)] ${
            node.is_master_node
              ? "bg-[var(--md-sys-color-tertiary-container)] text-[var(--md-sys-color-on-tertiary-container)]"
              : "bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)]"
          }`}
        >
          <Icon className="h-4 w-4" />
        </span>

        <div className="min-w-0 flex-1">
          <p className="truncate text-[10px] font-bold uppercase tracking-wider text-[var(--md-sys-color-on-surface-variant)]">
            {node.is_master_node ? "Master Node" : meta.label}
          </p>
          <p className="truncate text-[13px] font-semibold leading-snug text-[var(--md-sys-color-on-surface)]">
            {node.name}
          </p>
        </div>
      </div>

      {node.summary || node.description ? (
        <p className="mt-2.5 line-clamp-2 text-[11px] leading-relaxed text-[var(--md-sys-color-on-surface-variant)]">
          {node.summary || node.description}
        </p>
      ) : null}

      <div className="mt-3 flex flex-wrap items-center justify-between gap-1.5 border-t border-[var(--md-sys-color-outline-variant)]/50 pt-2.5">
        <ExpressiveBadge tone={verificationBadgeTone(node.verification_state)}>
          {node.verification_state.replaceAll("_", " ")}
        </ExpressiveBadge>
        {directiveName ? (
          <span className="max-w-[116px] truncate text-[10px] font-medium text-[var(--md-sys-color-on-surface-variant)]">
            {directiveName}
          </span>
        ) : null}
      </div>

      <Handle type="source" position={Position.Bottom} id="out-bottom" className={HANDLE_CLASS} />
      <Handle type="source" position={Position.Right} id="out-right" className={HANDLE_CLASS} />
    </div>
  );
}

export const ContextGraphNode = memo(ContextGraphNodeInner);
