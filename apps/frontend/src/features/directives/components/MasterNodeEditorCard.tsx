import { Crown, Network, Save } from "lucide-react";
import { useState } from "react";
import { ErrorState } from "@/components/feedback";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { formatApiError } from "@/lib/api";
import type { ContextNodeDTO } from "@/types/api/contextNodes";
import type {
  InheritancePolicy,
  UpdateMasterNodeInput,
} from "@/types/api/directives";

export interface MasterNodeEditorCardProps {
  masterNodeId: string;
  node?: ContextNodeDTO | null;
  isLoading: boolean;
  error: unknown;
  readOnly?: boolean;
  saving?: boolean;
  saveError?: string | null;
  onRetry: () => void;
  onSave: (input: UpdateMasterNodeInput) => void;
  onFocusOnGraph: () => void;
}

const INHERITANCE_OPTIONS: { value: InheritancePolicy; label: string }[] = [
  { value: "always_inherit", label: "Always inherit" },
  { value: "contextual", label: "Contextual" },
  { value: "explicit_only", label: "Explicit only" },
  { value: "opt_in", label: "Opt-in" },
  { value: "excluded", label: "Excluded" },
];

export function MasterNodeEditorCard({
  masterNodeId,
  node,
  isLoading,
  error,
  readOnly = false,
  saving = false,
  saveError,
  onRetry,
  onSave,
  onFocusOnGraph,
}: MasterNodeEditorCardProps) {
  const [draft, setDraft] = useState<{
    name: string;
    summary: string;
    description: string;
    inheritancePolicy: InheritancePolicy;
  } | null>(null);

  if (isLoading) {
    return (
      <Card className="border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container)]">
        <CardContent className="py-6 text-center text-xs text-[var(--md-sys-color-on-surface-variant)]">
          Loading mandatory Master Node…
        </CardContent>
      </Card>
    );
  }

  if (error) {
    return (
      <ErrorState
        message={`Could not load Master Node (${masterNodeId.slice(0, 8)}): ${formatApiError(error)}`}
        onRetry={onRetry}
      />
    );
  }

  if (!node) return null;

  const isEditing = draft !== null && !readOnly;

  const handleStartEdit = () => {
    setDraft({
      name: node.name,
      summary: node.summary,
      description: node.description,
      inheritancePolicy: node.inheritance_policy as InheritancePolicy,
    });
  };

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!draft) return;
    onSave({
      name: draft.name.trim(),
      summary: draft.summary.trim(),
      description: draft.description.trim(),
      inheritance_policy: draft.inheritancePolicy,
      expected_node_version: node.node_version,
    });
    setDraft(null);
  };

  return (
    <Card className="border-[var(--md-sys-color-tertiary)] bg-[var(--md-sys-color-surface-container)]">
      <CardHeader className="gap-2">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge variant="default" className="gap-1">
                <Crown className="h-3 w-3" aria-hidden="true" />
                Mandatory Master Node
              </Badge>
              <Badge variant="info">{node.node_type}</Badge>
              <Badge
                variant={
                  node.verification_state === "verified"
                    ? "success"
                    : node.verification_state === "needs_review"
                      ? "warning"
                      : "default"
                }
              >
                {node.verification_state.replaceAll("_", " ")}
              </Badge>
            </div>
            <CardTitle className="truncate text-sm">{node.name}</CardTitle>
            <CardDescription className="font-mono text-[11px] tabular-nums">
              /{node.slug} · Node v{node.node_version} · Depth {node.depth}
            </CardDescription>
          </div>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="tonal"
              size="sm"
              onClick={onFocusOnGraph}
            >
              <Network className="h-3.5 w-3.5" aria-hidden="true" />
              Inspect on Graph
            </Button>
            {!readOnly && !isEditing ? (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={handleStartEdit}
              >
                Edit Node
              </Button>
            ) : null}
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-3">
        {isEditing && draft ? (
          <form onSubmit={handleSubmit} className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <label
                  htmlFor="master-node-name"
                  className="text-xs font-medium text-[var(--md-sys-color-on-surface)]"
                >
                  Node Name
                </label>
                <Input
                  id="master-node-name"
                  value={draft.name}
                  disabled={saving}
                  onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                  required
                />
              </div>
              <div className="space-y-1">
                <label
                  htmlFor="master-node-policy"
                  className="text-xs font-medium text-[var(--md-sys-color-on-surface)]"
                >
                  Inheritance Policy
                </label>
                <select
                  id="master-node-policy"
                  value={draft.inheritancePolicy}
                  disabled={saving}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      inheritancePolicy: e.target.value as InheritancePolicy,
                    })
                  }
                  className="flex h-10 w-full rounded-[var(--md-sys-shape-corner-small)] border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-low)] px-3 text-sm text-[var(--md-sys-color-on-surface)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--md-sys-color-focus-ring)]"
                >
                  {INHERITANCE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="space-y-1">
              <label
                htmlFor="master-node-summary"
                className="text-xs font-medium text-[var(--md-sys-color-on-surface)]"
              >
                Summary
              </label>
              <Input
                id="master-node-summary"
                value={draft.summary}
                disabled={saving}
                onChange={(e) => setDraft({ ...draft, summary: e.target.value })}
                placeholder="Brief summary surfaced during retrieval"
              />
            </div>

            <div className="space-y-1">
              <label
                htmlFor="master-node-description"
                className="text-xs font-medium text-[var(--md-sys-color-on-surface)]"
              >
                Description
              </label>
              <Textarea
                id="master-node-description"
                rows={4}
                value={draft.description}
                disabled={saving}
                onChange={(e) =>
                  setDraft({ ...draft, description: e.target.value })
                }
                placeholder="Canonical Master Node guidance…"
              />
            </div>

            {saveError ? (
              <div
                role="alert"
                className="rounded-[var(--md-sys-shape-corner-small)] border border-[var(--md-sys-color-error)] bg-[var(--md-sys-color-error-container)] px-3 py-2 text-xs text-[var(--md-sys-color-on-error-container)]"
              >
                {saveError}
              </div>
            ) : null}

            <div className="flex items-center justify-end gap-2">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={saving}
                onClick={() => setDraft(null)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                size="sm"
                disabled={saving || draft.name.trim().length === 0}
              >
                <Save className="h-3.5 w-3.5" aria-hidden="true" />
                {saving ? "Saving…" : "Save Master Node"}
              </Button>
            </div>
          </form>
        ) : (
          <div className="space-y-2.5 text-xs">
            <p className="leading-relaxed text-[var(--md-sys-color-on-surface-variant)]">
              {node.description ||
                node.summary ||
                "No content added to this Master Node yet."}
            </p>
            <dl className="grid gap-2 font-mono text-[11px] sm:grid-cols-3">
              <div className="rounded-[var(--md-sys-shape-corner-small)] border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-low)] p-2">
                <dt className="text-[var(--md-sys-color-on-surface-variant)]">
                  Node ID
                </dt>
                <dd className="mt-0.5 truncate text-[var(--md-sys-color-on-surface)]">
                  {node.id}
                </dd>
              </div>
              <div className="rounded-[var(--md-sys-shape-corner-small)] border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-low)] p-2">
                <dt className="text-[var(--md-sys-color-on-surface-variant)]">
                  Inheritance
                </dt>
                <dd className="mt-0.5 text-[var(--md-sys-color-on-surface)]">
                  {node.inheritance_policy}
                </dd>
              </div>
              <div className="rounded-[var(--md-sys-shape-corner-small)] border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-low)] p-2">
                <dt className="text-[var(--md-sys-color-on-surface-variant)]">
                  Entry Point
                </dt>
                <dd className="mt-0.5 truncate text-[var(--md-sys-color-on-surface)]">
                  {node.is_entry_point
                    ? node.entry_point_slug || "enabled"
                    : "disabled"}
                </dd>
              </div>
            </dl>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
