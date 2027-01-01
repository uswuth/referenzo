import { ArrowLeftRight } from "lucide-react";
import { useState } from "react";
import { ExpressiveButton } from "@/components/expressive";
import type {
  ContextNodeDTO,
  CreateRelationshipInput,
  RelationshipType,
} from "@/types/api/contextNodes";
import type { DirectiveDTO } from "@/types/api/directives";
import { NodeSearchSelector } from "./NodeSearchSelector";

export interface InspectorLinkFormProps {
  nodes: ContextNodeDTO[];
  directiveMap?: Map<string, DirectiveDTO>;
  initialSourceId?: string;
  initialTargetId?: string;
  pending?: boolean;
  errorMessage?: string | null;
  onCancel: () => void;
  onSubmit: (values: CreateRelationshipInput) => void;
}

const RELATIONSHIP_TYPES: Array<{ value: RelationshipType; label: string }> = [
  { value: "depends_on", label: "Depends on" },
  { value: "blocks", label: "Blocks" },
  { value: "implements", label: "Implements" },
  { value: "references", label: "References" },
  { value: "related_to", label: "Related to" },
];

export function InspectorLinkForm({
  nodes,
  directiveMap,
  initialSourceId = "",
  initialTargetId = "",
  pending = false,
  errorMessage,
  onCancel,
  onSubmit,
}: InspectorLinkFormProps) {
  const [sourceId, setSourceId] = useState(initialSourceId);
  const [targetId, setTargetId] = useState(initialTargetId);
  const [relType, setRelType] = useState<RelationshipType>("depends_on");
  const [label, setLabel] = useState("");
  const [validationError, setValidationError] = useState<string | null>(null);

  const handleSwap = () => {
    setSourceId(targetId);
    setTargetId(sourceId);
  };

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    setValidationError(null);
    if (!sourceId || !targetId) {
      setValidationError("Select both source and target nodes.");
      return;
    }
    if (sourceId === targetId) {
      setValidationError("Source and target nodes must be different.");
      return;
    }
    onSubmit({
      source_node_id: sourceId,
      target_node_id: targetId,
      relationship_type: relType,
      label: label.trim() || relType.replaceAll("_", " "),
    });
  };

  const displayError = validationError ?? errorMessage;

  return (
    <form onSubmit={handleSubmit} className="space-y-3.5" noValidate>
      <div className="space-y-0.5">
        <h4 className="m3-type-title-medium text-[var(--md-sys-color-on-surface)]">
          Link Nodes
        </h4>
        <p className="m3-type-body-small text-[var(--md-sys-color-on-surface-variant)]">
          Create a directional semantic relationship within this Context Space.
        </p>
      </div>

      <NodeSearchSelector
        label="Source Node"
        nodes={nodes}
        directiveMap={directiveMap}
        selectedId={sourceId}
        excludeId={targetId}
        disabled={pending}
        onSelect={setSourceId}
      />

      <div className="flex justify-center">
        <button
          type="button"
          disabled={pending || (!sourceId && !targetId)}
          onClick={handleSwap}
          aria-label="Swap link direction"
          title="Swap source and target direction"
          className="m3-shape-button inline-flex cursor-pointer items-center gap-1.5 bg-[var(--md-sys-color-surface-container-high)] px-3 py-1 text-[11px] font-semibold text-[var(--md-sys-color-on-surface-variant)] transition-colors hover:bg-[var(--md-sys-color-surface-container-highest)] hover:text-[var(--md-sys-color-on-surface)] disabled:opacity-40"
        >
          <ArrowLeftRight className="h-3 w-3" aria-hidden="true" />
          Reverse direction
        </button>
      </div>

      <NodeSearchSelector
        label="Target Node"
        nodes={nodes}
        directiveMap={directiveMap}
        selectedId={targetId}
        excludeId={sourceId}
        disabled={pending}
        onSelect={setTargetId}
      />

      <div className="space-y-1">
        <span className="m3-type-label-small block uppercase tracking-wider text-[var(--md-sys-color-on-surface-variant)]">
          Relationship Type
        </span>
        <div className="flex flex-wrap gap-1.5">
          {RELATIONSHIP_TYPES.map((item) => {
            const active = relType === item.value;
            return (
              <button
                key={item.value}
                type="button"
                disabled={pending}
                aria-pressed={active}
                onClick={() => setRelType(item.value)}
                className={`m3-shape-button cursor-pointer px-2.5 py-1.5 text-[11px] font-semibold transition-colors ${
                  active
                    ? "bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)]"
                    : "bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface-variant)] hover:bg-[var(--md-sys-color-surface-container-highest)]"
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="space-y-1">
        <label
          htmlFor="inspector-link-label"
          className="m3-type-label-small block uppercase tracking-wider text-[var(--md-sys-color-on-surface-variant)]"
        >
          Label <span className="font-normal normal-case opacity-70">(optional)</span>
        </label>
        <input
          id="inspector-link-label"
          name="link-label"
          autoComplete="off"
          disabled={pending}
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          placeholder={relType.replaceAll("_", " ")}
          className="m3-shape-field h-9 w-full bg-[var(--md-sys-color-surface-container-high)] px-3 text-xs text-[var(--md-sys-color-on-surface)] placeholder:text-[var(--md-sys-color-on-surface-variant)] ring-1 ring-[var(--md-sys-color-outline-variant)]/70 focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-[var(--md-sys-color-focus-ring)] disabled:opacity-50"
        />
      </div>

      {displayError ? (
        <div
          role="alert"
          className="m3-shape-card bg-[var(--md-sys-color-error-container)] px-3 py-2 text-[11px] text-[var(--md-sys-color-on-error-container)]"
        >
          {displayError}
        </div>
      ) : null}

      <div className="flex items-center justify-end gap-2 pt-2">
        <ExpressiveButton type="button" variant="text" size="sm" disabled={pending} onClick={onCancel}>
          Cancel
        </ExpressiveButton>
        <ExpressiveButton type="submit" variant="filled" size="sm" shape="pill" loading={pending}>
          Create Link
        </ExpressiveButton>
      </div>
    </form>
  );
}
