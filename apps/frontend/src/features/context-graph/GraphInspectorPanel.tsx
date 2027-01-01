import {
  Archive,
  ArrowLeftRight,
  Crown,
  Link2,
  Pencil,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import type { ReactNode } from "react";
import {
  ExpressiveBadge,
  ExpressiveButton,
  ExpressiveIconButton,
} from "@/components/expressive";
import type { DirectiveDTO } from "@/types/api/directives";
import type {
  ContextNodeDTO,
  ContextRelationshipDTO,
} from "@/types/api/contextNodes";
import type { ContextSpace } from "@/types/api/contextSpaces";

export type InspectorMode =
  | "details"
  | "create-root"
  | "create-child"
  | "edit-node"
  | "create-link"
  | "settings";

export interface GraphInspectorPanelProps {
  space: ContextSpace;
  mode?: InspectorMode;
  overrideContent?: ReactNode;
  selectedNodes: ContextNodeDTO[];
  selectedEdge: ContextRelationshipDTO | null;
  directiveMap: Map<string, DirectiveDTO>;
  nodeMap?: Map<string, ContextNodeDTO>;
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
  onReverseRelationship?: (rel: ContextRelationshipDTO) => void;
  onDeleteRelationship?: (rel: ContextRelationshipDTO) => void;
}

const MODE_TITLES: Record<InspectorMode, string> = {
  details: "Inspector",
  "create-root": "New Node",
  "create-child": "Add Child",
  "edit-node": "Edit Node",
  "create-link": "Link Nodes",
  settings: "Canvas Settings",
};

export function GraphInspectorPanel({
  space,
  mode = "details",
  overrideContent,
  selectedNodes,
  selectedEdge,
  directiveMap,
  nodeMap,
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
  onReverseRelationship,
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
          ? "m3-surface-glass m3-surface-glass--high m3-shape-panel pointer-events-auto flex h-full max-h-full w-full flex-col overflow-hidden bg-[var(--md-sys-color-surface-container-low)] shadow-[var(--md-sys-elevation-level-3)]"
          : "m3-surface-glass m3-surface-glass--low flex h-full w-full flex-col border-t bg-[var(--md-sys-color-surface-container-low)] lg:w-[var(--rfz-inspector-width)] lg:min-w-[var(--rfz-inspector-min-width)] lg:max-w-[var(--rfz-inspector-max-width)] lg:border-t-0 lg:border-l"
      }
    >
      <div className="flex items-center justify-between gap-2 border-b border-[var(--md-sys-color-outline-variant)]/60 px-4 py-3">
        <h3 className="m3-type-label-medium uppercase tracking-wider text-[var(--md-sys-color-on-surface)]">
          {MODE_TITLES[mode]}
        </h3>
        <div className="flex items-center gap-1">
          {mode === "details" && (selectedNodes.length > 0 || selectedEdge) ? (
            <ExpressiveButton type="button" variant="text" size="sm" onClick={onClearSelection}>
              Clear
            </ExpressiveButton>
          ) : null}
          <ExpressiveIconButton
            variant="standard"
            size="sm"
            label="Close inspector"
            onClick={onClose}
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </ExpressiveIconButton>
        </div>
      </div>

      <div className="flex-1 space-y-4 overflow-y-auto p-4 text-xs">
        {overrideContent ? (
          overrideContent
        ) : singleNode ? (
          <div className="space-y-4">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {singleNode.is_master_node ? (
                  <ExpressiveBadge tone="tertiary">
                    <Crown className="h-3 w-3" aria-hidden="true" />
                    Master Node
                  </ExpressiveBadge>
                ) : null}
                <ExpressiveBadge tone="primary">{singleNode.node_type}</ExpressiveBadge>
                <ExpressiveBadge
                  tone={
                    singleNode.verification_state === "verified"
                      ? "success"
                      : singleNode.verification_state === "needs_review"
                        ? "warning"
                        : "neutral"
                  }
                >
                  {singleNode.verification_state.replaceAll("_", " ")}
                </ExpressiveBadge>
              </div>
              <h4 className="m3-type-title-large text-[var(--md-sys-color-on-surface)]">
                {singleNode.name}
              </h4>
            </div>

            {singleNode.summary || singleNode.description ? (
              <p className="m3-type-body-small leading-relaxed text-[var(--md-sys-color-on-surface-variant)]">
                {singleNode.summary || singleNode.description}
              </p>
            ) : null}

            <dl className="m3-shape-card grid grid-cols-2 gap-3 bg-[var(--md-sys-color-surface-container)] p-3.5 text-[11px]">
              <div>
                <dt className="m3-type-label-small uppercase tracking-wider text-[var(--md-sys-color-on-surface-variant)]">
                  Version
                </dt>
                <dd className="m3-type-mono mt-0.5 font-semibold text-[var(--md-sys-color-on-surface)]">
                  v{singleNode.node_version}
                </dd>
              </div>
              <div>
                <dt className="m3-type-label-small uppercase tracking-wider text-[var(--md-sys-color-on-surface-variant)]">
                  Depth
                </dt>
                <dd className="m3-type-mono mt-0.5 font-semibold text-[var(--md-sys-color-on-surface)]">
                  {singleNode.depth}
                </dd>
              </div>
              <div className="col-span-2">
                <dt className="m3-type-label-small uppercase tracking-wider text-[var(--md-sys-color-on-surface-variant)]">
                  Directive
                </dt>
                <dd className="mt-0.5 truncate font-medium text-[var(--md-sys-color-on-surface)]">
                  {directive?.name ?? singleNode.directive_id ?? "Space-level node"}
                </dd>
              </div>
              <div className="col-span-2">
                <dt className="m3-type-label-small uppercase tracking-wider text-[var(--md-sys-color-on-surface-variant)]">
                  Inheritance
                </dt>
                <dd className="mt-0.5 capitalize text-[var(--md-sys-color-on-surface)]">
                  {singleNode.inheritance_policy.replaceAll("_", " ")}
                </dd>
              </div>
            </dl>

            {!readOnly ? (
              <div className="flex flex-wrap gap-2 pt-1">
                {onEditNode ? (
                  <ExpressiveButton
                    type="button"
                    variant="filled"
                    size="sm"
                    shape="pill"
                    disabled={mutating}
                    leadingIcon={<Pencil className="h-3.5 w-3.5" />}
                    onClick={() => onEditNode(singleNode)}
                  >
                    Edit
                  </ExpressiveButton>
                ) : null}
                {onAddChildNode ? (
                  <ExpressiveButton
                    type="button"
                    variant="tonal"
                    size="sm"
                    shape="squircle"
                    disabled={mutating}
                    leadingIcon={<Plus className="h-3.5 w-3.5" />}
                    onClick={() => onAddChildNode(singleNode)}
                  >
                    Child
                  </ExpressiveButton>
                ) : null}
                {onLinkFromNode ? (
                  <ExpressiveButton
                    type="button"
                    variant="outlined"
                    size="sm"
                    shape="squircle"
                    disabled={mutating || totalNodeCount < 2}
                    leadingIcon={<Link2 className="h-3.5 w-3.5" />}
                    onClick={() => onLinkFromNode(singleNode)}
                  >
                    Link
                  </ExpressiveButton>
                ) : null}
                {onArchiveNode && !singleNode.is_master_node ? (
                  <ExpressiveButton
                    type="button"
                    variant="text"
                    size="sm"
                    disabled={mutating}
                    leadingIcon={<Archive className="h-3.5 w-3.5" />}
                    onClick={() => onArchiveNode(singleNode)}
                  >
                    Archive
                  </ExpressiveButton>
                ) : null}
              </div>
            ) : null}

            {singleNode.is_master_node ? (
              <p className="m3-shape-card bg-[var(--md-sys-color-surface-container)] p-3 text-[11px] leading-relaxed text-[var(--md-sys-color-on-surface-variant)]">
                Mandatory Directive Master Node — protected from direct archival. Archive its
                Directive to retire it.
              </p>
            ) : null}
          </div>
        ) : selectedNodes.length > 1 ? (
          <div className="space-y-3">
            <h4 className="m3-type-title-medium text-[var(--md-sys-color-on-surface)]">
              {selectedNodes.length} nodes selected
            </h4>
            <ul className="space-y-1.5">
              {selectedNodes.map((n) => (
                <li
                  key={n.id}
                  className="m3-shape-card flex items-center justify-between gap-2 bg-[var(--md-sys-color-surface-container)] px-3 py-2.5"
                >
                  <span className="truncate font-semibold text-[var(--md-sys-color-on-surface)]">
                    {n.name}
                  </span>
                  <ExpressiveBadge tone="neutral">{n.node_type}</ExpressiveBadge>
                </li>
              ))}
            </ul>
          </div>
        ) : selectedEdge ? (
          <div className="space-y-3">
            <ExpressiveBadge tone="primary">
              {selectedEdge.relationship_type.replaceAll("_", " ")}
            </ExpressiveBadge>
            <h4 className="m3-type-title-medium text-[var(--md-sys-color-on-surface)]">
              {selectedEdge.label || "Semantic Relationship"}
            </h4>
            <dl className="m3-shape-card space-y-2.5 bg-[var(--md-sys-color-surface-container)] p-3.5 text-[11px]">
              <div>
                <dt className="m3-type-label-small uppercase tracking-wider text-[var(--md-sys-color-on-surface-variant)]">
                  From (Source)
                </dt>
                <dd className="mt-0.5 truncate font-semibold text-[var(--md-sys-color-on-surface)]">
                  {nodeMap?.get(selectedEdge.source_node_id)?.name ?? selectedEdge.source_node_id}
                </dd>
              </div>
              <div>
                <dt className="m3-type-label-small uppercase tracking-wider text-[var(--md-sys-color-on-surface-variant)]">
                  To (Target)
                </dt>
                <dd className="mt-0.5 truncate font-semibold text-[var(--md-sys-color-on-surface)]">
                  {nodeMap?.get(selectedEdge.target_node_id)?.name ?? selectedEdge.target_node_id}
                </dd>
              </div>
              <div>
                <dt className="m3-type-label-small uppercase tracking-wider text-[var(--md-sys-color-on-surface-variant)]">
                  Version
                </dt>
                <dd className="m3-type-mono mt-0.5 font-semibold text-[var(--md-sys-color-on-surface)]">
                  v{selectedEdge.relationship_version}
                </dd>
              </div>
            </dl>
            {!readOnly ? (
              <div className="flex flex-wrap gap-2">
                {onReverseRelationship ? (
                  <ExpressiveButton
                    type="button"
                    variant="tonal"
                    size="sm"
                    shape="squircle"
                    disabled={mutating}
                    leadingIcon={<ArrowLeftRight className="h-3.5 w-3.5" />}
                    onClick={() => onReverseRelationship(selectedEdge)}
                  >
                    Reverse direction
                  </ExpressiveButton>
                ) : null}
                {onDeleteRelationship ? (
                  <ExpressiveButton
                    type="button"
                    variant="danger"
                    size="sm"
                    shape="pill"
                    disabled={mutating}
                    leadingIcon={<Trash2 className="h-3.5 w-3.5" />}
                    onClick={() => onDeleteRelationship(selectedEdge)}
                  >
                    Delete Link
                  </ExpressiveButton>
                ) : null}
              </div>
            ) : null}
          </div>
        ) : (
          <div className="space-y-3">
            <p className="m3-type-title-medium text-[var(--md-sys-color-on-surface)]">
              {space.name}
            </p>
            <p className="m3-type-body-small leading-relaxed text-[var(--md-sys-color-on-surface-variant)]">
              Select a node or relationship to inspect its properties, or use the bottom dock to
              add nodes and links directly here.
            </p>
            <dl className="m3-shape-card grid grid-cols-2 gap-3 bg-[var(--md-sys-color-surface-container)] p-3.5 text-[11px]">
              <div>
                <dt className="m3-type-label-small uppercase tracking-wider text-[var(--md-sys-color-on-surface-variant)]">
                  Nodes
                </dt>
                <dd className="m3-type-title-medium m3-type-numeric mt-0.5 text-[var(--md-sys-color-on-surface)]">
                  {totalNodeCount}
                </dd>
              </div>
              <div>
                <dt className="m3-type-label-small uppercase tracking-wider text-[var(--md-sys-color-on-surface-variant)]">
                  Edges
                </dt>
                <dd className="m3-type-title-medium m3-type-numeric mt-0.5 text-[var(--md-sys-color-on-surface)]">
                  {totalEdgeCount}
                </dd>
              </div>
              <div className="col-span-2">
                <dt className="m3-type-label-small uppercase tracking-wider text-[var(--md-sys-color-on-surface-variant)]">
                  Graph Version
                </dt>
                <dd className="m3-type-mono mt-0.5 font-semibold text-[var(--md-sys-color-on-surface)]">
                  v{space.graph.graph_version}
                </dd>
              </div>
            </dl>
            {rejectedRelationshipCount > 0 ? (
              <p className="m3-shape-card bg-[var(--md-sys-color-warning-container)] px-3 py-2.5 text-[11px] text-[var(--md-sys-color-on-warning-container)]">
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
