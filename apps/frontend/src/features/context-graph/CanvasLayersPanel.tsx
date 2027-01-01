import { Panel } from "@xyflow/react";
import {
  Crown,
  FileText,
  GitBranch,
  Layers,
  Search,
  Shield,
  Sparkles,
  X,
} from "lucide-react";
import { useMemo, useState } from "react";
import { Input } from "@/components/ui/input";
import type { ContextNodeDTO, ContextNodeType } from "@/types/api/contextNodes";
import type { ContextSpace } from "@/types/api/contextSpaces";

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

export interface CanvasLayersWorkspace {
  id: string;
  name: string;
}

export interface CanvasLayersPanelProps {
  workspaceId: string;
  workspaces: CanvasLayersWorkspace[];
  spaces: ContextSpace[];
  space: ContextSpace;
  nodes: ContextNodeDTO[];
  selectedNodeIds: string[];
  onSelectTarget: (workspaceId: string, spaceId: string) => void;
  onSelectNode: (node: ContextNodeDTO) => void;
  onClose: () => void;
}

export function CanvasLayersPanel({
  workspaceId,
  workspaces,
  spaces,
  space,
  nodes,
  selectedNodeIds,
  onSelectTarget,
  onSelectNode,
  onClose,
}: CanvasLayersPanelProps) {
  const [query, setQuery] = useState("");

  const selectedSet = useMemo(() => new Set(selectedNodeIds), [selectedNodeIds]);

  const filteredNodes = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return nodes;
    return nodes.filter((node) => {
      const haystack = `${node.name} ${node.slug} ${node.node_type}`.toLowerCase();
      return haystack.includes(needle);
    });
  }, [nodes, query]);

  return (
    <Panel position="top-left" className="!m-3">
      <aside
        aria-label="Canvas layers and spaces"
        className="m3-surface-glass m3-surface-glass--high flex max-h-[min(30rem,calc(100dvh_-_13rem))] w-[min(17rem,calc(100vw_-_1.5rem))] flex-col overflow-hidden rounded-[var(--md-sys-shape-corner-large)] border shadow-[var(--md-sys-elevation-level-2)]"
      >
        <div className="flex items-center justify-between gap-2 border-b border-[var(--md-sys-color-outline-variant)] px-3 py-2.5">
          <div className="flex items-center gap-2">
            <Layers className="h-3.5 w-3.5 text-[var(--md-sys-color-on-surface-variant)]" aria-hidden="true" />
            <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--md-sys-color-on-surface)]">
              Layers
            </h3>
            <span className="rounded-full bg-[var(--md-sys-color-surface-container-highest)] px-1.5 py-0.5 font-mono text-[10px] tabular-nums text-[var(--md-sys-color-on-surface-variant)]">
              {nodes.length}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Hide layers panel"
            className="flex h-7 w-7 items-center justify-center rounded-full text-[var(--md-sys-color-on-surface-variant)] transition-colors hover:bg-[var(--md-sys-color-surface-container-highest)] hover:text-[var(--md-sys-color-on-surface)]"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>

        <div className="space-y-2 border-b border-[var(--md-sys-color-outline-variant)] p-3">
          <label className="block space-y-1">
            <span className="block text-[10px] font-semibold uppercase tracking-wide text-[var(--md-sys-color-on-surface-variant)]">
              Workspace
            </span>
            <select
              aria-label="Switch workspace"
              value={workspaceId}
              onChange={(event) => onSelectTarget(event.target.value, "")}
              className="h-8 w-full truncate rounded-[var(--md-sys-shape-corner-small)] border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-lowest)] px-2 text-xs text-[var(--md-sys-color-on-surface)] focus-visible:border-[var(--md-sys-color-primary)] focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-[var(--md-sys-color-focus-ring)]"
            >
              {workspaces.length === 0 ? (
                <option value={workspaceId}>{workspaceId}</option>
              ) : null}
              {workspaces.map((workspace) => (
                <option key={workspace.id} value={workspace.id}>
                  {workspace.name}
                </option>
              ))}
            </select>
          </label>

          <label className="block space-y-1">
            <span className="block text-[10px] font-semibold uppercase tracking-wide text-[var(--md-sys-color-on-surface-variant)]">
              Context Space
            </span>
            <select
              aria-label="Switch Context Space"
              value={space.id}
              onChange={(event) => onSelectTarget(space.workspace_id, event.target.value)}
              className="h-8 w-full truncate rounded-[var(--md-sys-shape-corner-small)] border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-lowest)] px-2 text-xs text-[var(--md-sys-color-on-surface)] focus-visible:border-[var(--md-sys-color-primary)] focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-[var(--md-sys-color-focus-ring)]"
            >
              {!spaces.some((candidate) => candidate.id === space.id) ? (
                <option value={space.id}>{space.name}</option>
              ) : null}
              {spaces.map((candidate) => (
                <option key={candidate.id} value={candidate.id}>
                  {candidate.name}
                  {candidate.status === "archived" ? " (archived)" : ""}
                </option>
              ))}
            </select>
          </label>

          <div className="relative">
            <Search
              className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--md-sys-color-on-surface-variant)]"
              aria-hidden="true"
            />
            <Input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search layers…"
              aria-label="Search layers"
              className="h-8 rounded-[var(--md-sys-shape-corner-small)] pl-8 pr-2.5 text-xs"
            />
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto p-1.5">
          {filteredNodes.length === 0 ? (
            <p className="px-2.5 py-4 text-center text-[11px] leading-relaxed text-[var(--md-sys-color-on-surface-variant)]">
              {nodes.length === 0
                ? "No nodes in this Context Space yet."
                : "No layers match your search."}
            </p>
          ) : (
            <ul className="space-y-0.5" aria-label="Graph nodes">
              {filteredNodes.map((node) => {
                const meta = NODE_TYPE_META[node.node_type] ?? {
                  label: node.node_type,
                  icon: Layers,
                };
                const Icon = node.is_master_node ? Crown : meta.icon;
                const isSelected = selectedSet.has(node.id);
                return (
                  <li key={node.id}>
                    <button
                      type="button"
                      onClick={() => onSelectNode(node)}
                      aria-pressed={isSelected}
                      className={`flex w-full items-center gap-2 rounded-[var(--md-sys-shape-corner-small)] px-2 py-1.5 text-left transition-colors ${
                        isSelected
                          ? "bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)]"
                          : "text-[var(--md-sys-color-on-surface)] hover:bg-[var(--md-sys-color-surface-container-highest)]"
                      }`}
                    >
                      <span
                        aria-hidden="true"
                        className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-[var(--md-sys-shape-corner-extra-small)] ${
                          node.is_master_node
                            ? "bg-[var(--md-sys-color-tertiary-container)] text-[var(--md-sys-color-on-tertiary-container)]"
                            : "bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)]"
                        }`}
                      >
                        <Icon className="h-3.5 w-3.5" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-xs font-medium">{node.name}</span>
                        <span className="block truncate font-mono text-[10px] opacity-70">
                          {node.is_master_node ? "Master" : meta.label}
                          {node.status === "archived" ? " · archived" : ""}
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </aside>
    </Panel>
  );
}
