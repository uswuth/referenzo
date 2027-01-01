import { Archive, Crown, Link2, Pencil, Plus, Trash2, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { DirectiveDTO } from "@/types/api/directives";
import type {
  ContextNodeDTO,
  ContextRelationshipDTO,
} from "@/types/api/contextNodes";
import type { ContextSpace } from "@/types/api/contextSpaces";

export interface GraphInspectorPanelProps {
  space: ContextSpace;
  selectedNodes: ContextNodeDTO[];
  selectedEdge: ContextRelationshipDTO | null;
  directiveMap: Map<string, DirectiveDTO>;
  totalNodeCount: number;
  totalEdgeCount: number;
  rejectedRelationshipCount: number;
  readOnly?: boolean;
  mutating?: boolean;
  /** Floats over the canvas as a self-contained panel instead of docking in a split layout. */
  floating?: boolean;
  onClearSelection: () => void;
  onClose: () => void;
  onEditNode?: (node: ContextNodeDTO) => void;
  onAddChildNode?: (parent: ContextNodeDTO) => void;
  onLinkFromNode?: (source: ContextNodeDTO) => void;
  onArchiveNode?: (node: ContextNodeDTO) => void;
  onDeleteRelationship?: (rel: ContextRelationshipDTO) => void;
}

export function GraphInspectorPanel({
  space,
  selectedNodes,
  selectedEdge,
  directiveMap,
  totalNodeCount,
  totalEdgeCount,
  rejectedRelationshipCount,
  readOnly = false,
  mutating = false,
  floating = false,
  onClearSelection,
  onClose,
  onEditNode,
  onAddChildNode,
  onLinkFromNode,
  onArchiveNode,
  onDeleteRelationship,
}: GraphInspectorPanelProps) {
  const singleNode = selectedNodes.length === 1 ? selectedNodes[0] : null;
  const directive = singleNode?.directive_id
    ? directiveMap.get(singleNode.directive_id)
    : undefined;

  return (
    <aside
      aria-label="Graph inspector"
      className={
        floating
          ? "m3-surface-glass m3-surface-glass--high pointer-events-auto flex h-full max-h-full w-full flex-col overflow-hidden rounded-[var(--md-sys-shape-corner-large)] border bg-[var(--md-sys-color-surface-container-low)] shadow-[var(--md-sys-elevation-level-2)]"
          : "m3-surface-glass m3-surface-glass--low flex h-full w-full flex-col border-t bg-[var(--md-sys-color-surface-container-low)] lg:w-[var(--rfz-inspector-width)] lg:min-w-[var(--rfz-inspector-min-width)] lg:max-w-[var(--rfz-inspector-max-width)] lg:border-t-0 lg:border-l"
      }
    >
      <div className="flex items-center justify-between gap-2 border-b border-[var(--md-sys-color-outline-variant)] px-4 py-3">
        <h3 className="text-sm font-semibold text-[var(--md-sys-color-on-surface)]">
          Inspector
        </h3>
        <div className="flex items-center gap-1">
          {selectedNodes.length > 0 || selectedEdge ? (
            <Button type="button" variant="ghost" size="sm" onClick={onClearSelection}>
              Clear
            </Button>
          ) : null}
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="Close inspector"
            onClick={onClose}
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </Button>
        </div>
      </div>

      <div className="flex-1 space-y-4 overflow-y-auto p-4 text-xs">
        {singleNode ? (
          <div className="space-y-4">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-1.5">
                {singleNode.is_master_node ? (
                  <Badge variant="default" className="gap-1">
                    <Crown className="h-3 w-3" aria-hidden="true" />
                    Master Node
                  </Badge>
                ) : null}
                <Badge variant="info">{singleNode.node_type}</Badge>
                <Badge
                  variant={
                    singleNode.verification_state === "verified"
                      ? "success"
                      : singleNode.verification_state === "needs_review"
                        ? "warning"
                        : "default"
                  }
                >
                  {singleNode.verification_state.replaceAll("_", " ")}
                </Badge>
              </div>
              <h4 className="text-base font-semibold text-[var(--md-sys-color-on-surface)]">
                {singleNode.name}
              </h4>
              <p className="font-mono text-[11px] text-[var(--md-sys-color-on-surface-variant)]">
                /{singleNode.slug}
              </p>
            </div>

            {singleNode.summary || singleNode.description ? (
              <p className="leading-relaxed text-[var(--md-sys-color-on-surface-variant)]">
                {singleNode.summary || singleNode.description}
              </p>
            ) : null}

            <dl className="grid grid-cols-2 gap-2 rounded-[var(--md-sys-shape-corner-medium)] border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container)] p-3 font-mono text-[11px]">
              <div>
                <dt className="text-[var(--md-sys-color-on-surface-variant)]">Version</dt>
                <dd className="mt-0.5 text-[var(--md-sys-color-on-surface)] tabular-nums">
                  v{singleNode.node_version}
                </dd>
              </div>
              <div>
                <dt className="text-[var(--md-sys-color-on-surface-variant)]">Depth</dt>
                <dd className="mt-0.5 text-[var(--md-sys-color-on-surface)] tabular-nums">
                  {singleNode.depth}
                </dd>
              </div>
              <div className="col-span-2">
                <dt className="text-[var(--md-sys-color-on-surface-variant)]">Directive</dt>
                <dd className="mt-0.5 truncate text-[var(--md-sys-color-on-surface)]">
                  {directive?.name ?? singleNode.directive_id ?? "Space-level node"}
                </dd>
              </div>
              <div className="col-span-2">
                <dt className="text-[var(--md-sys-color-on-surface-variant)]">Node ID</dt>
                <dd className="mt-0.5 truncate text-[var(--md-sys-color-on-surface)]">
                  {singleNode.id}
                </dd>
              </div>
              <div className="col-span-2">
                <dt className="text-[var(--md-sys-color-on-surface-variant)]">Inheritance</dt>
                <dd className="mt-0.5 text-[var(--md-sys-color-on-surface)]">
                  {singleNode.inheritance_policy}
                </dd>
              </div>
            </dl>

            {!readOnly ? (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {onEditNode ? (
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={mutating}
                    onClick={() => onEditNode(singleNode)}
                  >
                    <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                    Edit
                  </Button>
                ) : null}
                {onAddChildNode ? (
                  <Button
                    type="button"
                    variant="tonal"
                    size="sm"
                    disabled={mutating}
                    onClick={() => onAddChildNode(singleNode)}
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    Child
                  </Button>
                ) : null}
                {onLinkFromNode ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={mutating || totalNodeCount < 2}
                    onClick={() => onLinkFromNode(singleNode)}
                  >
                    <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Link
                  </Button>
                ) : null}
                {onArchiveNode && !singleNode.is_master_node ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={mutating}
                    onClick={() => onArchiveNode(singleNode)}
                  >
                    <Archive className="h-3.5 w-3.5" aria-hidden="true" />
                    Archive
                  </Button>
                ) : null}
              </div>
            ) : null}
            {singleNode.is_master_node ? (
              <p className="text-[11px] leading-relaxed text-[var(--md-sys-color-on-surface-variant)]">
                Mandatory Directive Master Node — protected from direct archival.
                Archive its Directive to retire it.
              </p>
            ) : null}
          </div>
        ) : selectedNodes.length > 1 ? (
          <div className="space-y-3">
            <h4 className="text-sm font-semibold text-[var(--md-sys-color-on-surface)]">
              {selectedNodes.length} nodes selected
            </h4>
            <ul className="space-y-1.5">
              {selectedNodes.map((n) => (
                <li
                  key={n.id}
                  className="flex items-center justify-between gap-2 rounded-[var(--md-sys-shape-corner-small)] border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container)] px-2.5 py-2"
                >
                  <span className="truncate font-medium text-[var(--md-sys-color-on-surface)]">
                    {n.name}
                  </span>
                  <Badge variant="default" className="shrink-0 text-[10px]">
                    {n.node_type}
                  </Badge>
                </li>
              ))}
            </ul>
          </div>
        ) : selectedEdge ? (
          <div className="space-y-3">
            <Badge variant="info">
              {selectedEdge.relationship_type.replaceAll("_", " ")}
            </Badge>
            <h4 className="text-sm font-semibold text-[var(--md-sys-color-on-surface)]">
              {selectedEdge.label || "Semantic Relationship"}
            </h4>
            <dl className="space-y-2 rounded-[var(--md-sys-shape-corner-medium)] border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container)] p-3 font-mono text-[11px]">
              <div>
                <dt className="text-[var(--md-sys-color-on-surface-variant)]">Source Node</dt>
                <dd className="mt-0.5 truncate text-[var(--md-sys-color-on-surface)]">
                  {selectedEdge.source_node_id}
                </dd>
              </div>
              <div>
                <dt className="text-[var(--md-sys-color-on-surface-variant)]">Target Node</dt>
                <dd className="mt-0.5 truncate text-[var(--md-sys-color-on-surface)]">
                  {selectedEdge.target_node_id}
                </dd>
              </div>
              <div>
                <dt className="text-[var(--md-sys-color-on-surface-variant)]">Version</dt>
                <dd className="mt-0.5 text-[var(--md-sys-color-on-surface)] tabular-nums">
                  v{selectedEdge.relationship_version}
                </dd>
              </div>
            </dl>
            {!readOnly && onDeleteRelationship ? (
              <Button
                type="button"
                variant="destructive"
                size="sm"
                disabled={mutating}
                onClick={() => onDeleteRelationship(selectedEdge)}
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                Delete Link
              </Button>
            ) : null}
          </div>
        ) : (
          <div className="space-y-3">
            <p className="text-sm font-medium text-[var(--md-sys-color-on-surface)]">
              {space.name}
            </p>
            <p className="leading-relaxed text-[var(--md-sys-color-on-surface-variant)]">
              Select a node or semantic link to inspect its canonical details. Hold{" "}
              <kbd className="rounded border border-[var(--md-sys-color-outline-variant)] px-1 font-mono text-[10px]">
                Shift
              </kbd>{" "}
              to multi-select.
            </p>
            <dl className="grid grid-cols-2 gap-2 rounded-[var(--md-sys-shape-corner-medium)] border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container)] p-3 font-mono text-[11px]">
              <div>
                <dt className="text-[var(--md-sys-color-on-surface-variant)]">Nodes</dt>
                <dd className="mt-0.5 text-[var(--md-sys-color-on-surface)] tabular-nums">
                  {totalNodeCount}
                </dd>
              </div>
              <div>
                <dt className="text-[var(--md-sys-color-on-surface-variant)]">Edges</dt>
                <dd className="mt-0.5 text-[var(--md-sys-color-on-surface)] tabular-nums">
                  {totalEdgeCount}
                </dd>
              </div>
              <div className="col-span-2">
                <dt className="text-[var(--md-sys-color-on-surface-variant)]">Graph Version</dt>
                <dd className="mt-0.5 text-[var(--md-sys-color-on-surface)] tabular-nums">
                  v{space.graph.graph_version}
                </dd>
              </div>
            </dl>
            {rejectedRelationshipCount > 0 ? (
              <p className="rounded-[var(--md-sys-shape-corner-small)] border border-[var(--md-sys-color-warning)] bg-[var(--md-sys-color-warning-container)] px-2.5 py-2 text-[11px] text-[var(--md-sys-color-on-warning-container)]">
                {rejectedRelationshipCount} out-of-scope relationship
                {rejectedRelationshipCount === 1 ? "" : "s"} hidden by Context Space boundary
                enforcement.
              </p>
            ) : null}
          </div>
        )}
      </div>
    </aside>
  );
}
