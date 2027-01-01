import { Handle, Position, type NodeProps } from "@xyflow/react";
import { Crown, FileText, GitBranch, Layers, Shield, Sparkles } from "lucide-react";
import { memo } from "react";
import { Badge } from "@/components/ui/badge";
import type { ContextNodeType } from "@/types/api/contextNodes";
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

function verificationBadgeVariant(state: string): "success" | "warning" | "default" {
  if (state === "verified") return "success";
  if (state === "needs_review") return "warning";
  return "default";
}

function ContextGraphNodeInner({ data, selected }: NodeProps<ContextCanvasNode>) {
  const { node, directiveName } = data;
  const meta = NODE_TYPE_META[node.node_type];
  const Icon = node.is_master_node ? Crown : meta.icon;
  const archived = node.status === "archived";

  return (
    <div
      data-node-id={node.id}
      data-master-node={node.is_master_node || undefined}
      data-selected={selected || undefined}
      className={`w-[240px] rounded-[var(--md-sys-shape-corner-medium)] border p-3 text-left transition-[border-color,background-color,box-shadow] duration-[var(--md-sys-motion-duration-short)] ease-[var(--md-sys-spring-effects)] ${
        selected
          ? "border-[var(--rfz-node-selected-outline)] bg-[var(--rfz-node-surface-hover)] shadow-[0_0_0_3px_var(--rfz-node-selected-ring)]"
          : node.is_master_node
            ? "border-[var(--rfz-node-directive-accent)] bg-[var(--rfz-node-surface)] hover:bg-[var(--rfz-node-surface-hover)]"
            : "border-[var(--rfz-node-border)] bg-[var(--rfz-node-surface)] hover:bg-[var(--rfz-node-surface-hover)]"
      } ${archived ? "opacity-70" : ""}`}
    >
      <Handle
        type="target"
        position={Position.Top}
        id="in"
        className="!h-2 !w-2 !border-0 !bg-[var(--rfz-graph-relationship-active)] opacity-0 transition-opacity hover:opacity-100"
      />

      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <span
            aria-hidden="true"
            className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-[var(--md-sys-shape-corner-small)] ${
              node.is_master_node
                ? "bg-[var(--md-sys-color-tertiary-container)] text-[var(--md-sys-color-on-tertiary-container)]"
                : "bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)]"
            }`}
          >
            <Icon className="h-3.5 w-3.5" />
          </span>
          <div className="min-w-0">
            <p className="truncate text-[10px] font-semibold uppercase tracking-wide text-[var(--md-sys-color-on-surface-variant)]">
              {node.is_master_node ? "Master Node" : meta.label}
            </p>
            <p className="truncate text-xs font-semibold text-[var(--md-sys-color-on-surface)]">
              {node.name}
            </p>
          </div>
        </div>
      </div>

      {node.summary || node.description ? (
        <p className="mt-2 line-clamp-2 text-[11px] leading-snug text-[var(--md-sys-color-on-surface-variant)]">
          {node.summary || node.description}
        </p>
      ) : null}

      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-1.5 border-t border-[var(--md-sys-color-outline-variant)] pt-2">
        <Badge
          variant={verificationBadgeVariant(node.verification_state)}
          className="text-[10px]"
        >
          {node.verification_state.replaceAll("_", " ")}
        </Badge>
        <span className="truncate font-mono text-[10px] text-[var(--md-sys-color-on-surface-variant)] tabular-nums">
          v{node.node_version}
          {directiveName ? ` · ${directiveName}` : ""}
        </span>
      </div>

      <Handle
        type="source"
        position={Position.Bottom}
        id="out"
        className="!h-2 !w-2 !border-0 !bg-[var(--rfz-graph-relationship-active)] opacity-0 transition-opacity hover:opacity-100"
      />
    </div>
  );
}

export const ContextGraphNode = memo(ContextGraphNodeInner);
