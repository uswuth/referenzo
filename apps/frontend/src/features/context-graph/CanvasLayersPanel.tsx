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
import { ExpressiveBadge, ExpressiveIconButton } from "@/components/expressive";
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
  /** Offsets panel below floating canvas header pill when fullscreen. */
  offsetForHeader?: boolean;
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
  offsetForHeader = false,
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
    <Panel position="top-left" className={offsetForHeader ? "!mt-[4.75rem] !ml-[4.25rem]" : "!m-3.5"}>
      <aside
        aria-label="Canvas layers and spaces"
        className="m3-surface-glass m3-surface-glass--high m3-shape-panel flex max-h-[min(32rem,calc(100dvh_-_11.5rem))] w-[min(17.5rem,calc(100vw_-_1.75rem))] flex-col overflow-hidden bg-[var(--md-sys-color-surface-container-low)] shadow-[var(--md-sys-elevation-level-3)]"
      >
        <div className="flex items-center justify-between gap-2 border-b border-[var(--md-sys-color-outline-variant)]/60 px-3.5 py-2.5">
          <div className="flex items-center gap-2">
            <Layers
              className="h-4 w-4 text-[var(--md-sys-color-primary)]"
              aria-hidden="true"
            />
            <h3 className="m3-type-label-medium uppercase tracking-wider text-[var(--md-sys-color-on-surface)]">
              Layers
            </h3>
            <ExpressiveBadge tone="neutral" className="m3-type-numeric">
              {nodes.length}
            </ExpressiveBadge>
          </div>
          <ExpressiveIconButton
            variant="standard"
            size="sm"
            label="Hide layers panel"
            onClick={onClose}
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </ExpressiveIconButton>
        </div>

        <div className="space-y-2.5 border-b border-[var(--md-sys-color-outline-variant)]/60 p-3">
          <label htmlFor="canvas-layers-workspace" className="block space-y-1">
            <span className="m3-type-label-small block uppercase tracking-wider text-[var(--md-sys-color-on-surface-variant)]">
              Workspace
            </span>
            <select
              id="canvas-layers-workspace"
              name="canvas-workspace"
              value={workspaceId}
              onChange={(event) => onSelectTarget(event.target.value, "")}
              className="m3-shape-field h-9 w-full cursor-pointer truncate bg-[var(--md-sys-color-surface-container-high)] px-2.5 text-xs font-medium text-[var(--md-sys-color-on-surface)] focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-[var(--md-sys-color-focus-ring)]"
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

          <label htmlFor="canvas-layers-space" className="block space-y-1">
            <span className="m3-type-label-small block uppercase tracking-wider text-[var(--md-sys-color-on-surface-variant)]">
              Context Space
            </span>
            <select
              id="canvas-layers-space"
              name="canvas-context-space"
              value={space.id}
              onChange={(event) => onSelectTarget(space.workspace_id, event.target.value)}
              className="m3-shape-field h-9 w-full cursor-pointer truncate bg-[var(--md-sys-color-surface-container-high)] px-2.5 text-xs font-medium text-[var(--md-sys-color-on-surface)] focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-[var(--md-sys-color-focus-ring)]"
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
            <label htmlFor="canvas-layers-search" className="sr-only">
              Search layers
            </label>
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--md-sys-color-on-surface-variant)]"
              aria-hidden="true"
            />
            <input
              id="canvas-layers-search"
              name="canvas-layers-search"
              type="search"
              autoComplete="off"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search layers…"
              className="m3-shape-button h-9 w-full bg-[var(--md-sys-color-surface-container-high)] pr-3 pl-8.5 text-xs text-[var(--md-sys-color-on-surface)] placeholder:text-[var(--md-sys-color-on-surface-variant)] focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-[var(--md-sys-color-focus-ring)]"
            />
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto p-2">
          {filteredNodes.length === 0 ? (
            <p className="px-3 py-5 text-center text-[11px] leading-relaxed text-[var(--md-sys-color-on-surface-variant)]">
              {nodes.length === 0
                ? "No nodes in this Context Space yet."
                : "No layers match your search."}
            </p>
          ) : (
            <ul className="space-y-1" aria-label="Graph nodes">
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
                      className={`m3-shape-nav-item flex w-full cursor-pointer items-center gap-2.5 px-2.5 py-2 text-left transition-colors duration-[var(--md-sys-motion-duration-short)] ${
                        isSelected
                          ? "bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)]"
                          : "text-[var(--md-sys-color-on-surface)] hover:bg-[var(--md-sys-color-surface-container-high)]"
                      }`}
                    >
                      <span
                        aria-hidden="true"
                        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-[10px] ${
                          node.is_master_node
                            ? "bg-[var(--md-sys-color-tertiary-container)] text-[var(--md-sys-color-on-tertiary-container)]"
                            : "bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)]"
                        }`}
                      >
                        <Icon className="h-3.5 w-3.5" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-xs font-semibold">{node.name}</span>
                        <span className="block truncate text-[10px] opacity-75">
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
