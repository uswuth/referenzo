import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect } from "react";
import { useForm, useWatch } from "react-hook-form";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import type { ContextNodeDTO, RelationshipType } from "@/types/api/contextNodes";
import {
  createRelationshipInputSchema,
  type CreateRelationshipInput,
} from "@/types/api/contextNodes";

export interface RelationshipFormDialogProps {
  open: boolean;
  nodes: ContextNodeDTO[];
  initialSourceId?: string;
  pending?: boolean;
  errorMessage?: string | null;
  onOpenChange: (open: boolean) => void;
  onSubmit: (values: CreateRelationshipInput) => void;
}

const REL_TYPE_OPTIONS: { value: RelationshipType; label: string }[] = [
  { value: "depends_on", label: "Depends on (acyclic)" },
  { value: "blocks", label: "Blocks (acyclic)" },
  { value: "implements", label: "Implements" },
  { value: "references", label: "References" },
  { value: "related_to", label: "Related to" },
];

export function RelationshipFormDialog({
  open,
  nodes,
  initialSourceId,
  pending = false,
  errorMessage,
  onOpenChange,
  onSubmit,
}: RelationshipFormDialogProps) {
  const form = useForm<CreateRelationshipInput>({
    resolver: zodResolver(createRelationshipInputSchema),
    defaultValues: {
      source_node_id: initialSourceId || nodes[0]?.id || "",
      target_node_id:
        nodes.find((n) => n.id !== (initialSourceId || nodes[0]?.id))?.id || "",
      relationship_type: "depends_on",
      label: "",
    },
  });

  useEffect(() => {
    if (!open) return;
    const defaultSource = initialSourceId || nodes[0]?.id || "";
    const defaultTarget = nodes.find((n) => n.id !== defaultSource)?.id || "";
    form.reset({
      source_node_id: defaultSource,
      target_node_id: defaultTarget,
      relationship_type: "depends_on",
      label: "",
    });
  }, [open, initialSourceId, nodes, form]);

  const sourceId =
    useWatch({ control: form.control, name: "source_node_id" }) ?? "";
  const targetId =
    useWatch({ control: form.control, name: "target_node_id" }) ?? "";
  const relType =
    useWatch({ control: form.control, name: "relationship_type" }) ??
    "depends_on";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Create Semantic Relationship</DialogTitle>
          <DialogDescription>
            Links two nodes inside this same Context Space graph. Semantic
            relationships are independent of parent-child hierarchy.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4" noValidate>
          <div className="space-y-1.5">
            <label
              htmlFor="rel-source"
              className="text-xs font-medium text-[var(--md-sys-color-on-surface)]"
            >
              Source Node
            </label>
            <select
              id="rel-source"
              value={sourceId}
              disabled={pending}
              onChange={(e) =>
                form.setValue("source_node_id", e.target.value, {
                  shouldDirty: true,
                })
              }
              className="flex h-10 w-full rounded-[var(--md-sys-shape-corner-small)] border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-low)] px-3 text-sm text-[var(--md-sys-color-on-surface)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--md-sys-color-focus-ring)]"
            >
              {nodes.map((n) => (
                <option key={n.id} value={n.id}>
                  {n.name} ({n.node_type})
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="rel-type"
              className="text-xs font-medium text-[var(--md-sys-color-on-surface)]"
            >
              Relationship Type
            </label>
            <select
              id="rel-type"
              value={relType}
              disabled={pending}
              onChange={(e) =>
                form.setValue(
                  "relationship_type",
                  e.target.value as RelationshipType,
                  { shouldDirty: true },
                )
              }
              className="flex h-10 w-full rounded-[var(--md-sys-shape-corner-small)] border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-low)] px-3 text-sm text-[var(--md-sys-color-on-surface)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--md-sys-color-focus-ring)]"
            >
              {REL_TYPE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="rel-target"
              className="text-xs font-medium text-[var(--md-sys-color-on-surface)]"
            >
              Target Node
            </label>
            <select
              id="rel-target"
              value={targetId}
              disabled={pending}
              onChange={(e) =>
                form.setValue("target_node_id", e.target.value, {
                  shouldDirty: true,
                })
              }
              className="flex h-10 w-full rounded-[var(--md-sys-shape-corner-small)] border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-low)] px-3 text-sm text-[var(--md-sys-color-on-surface)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--md-sys-color-focus-ring)]"
            >
              {nodes.map((n) => (
                <option key={n.id} value={n.id}>
                  {n.name} ({n.node_type})
                </option>
              ))}
            </select>
            {form.formState.errors.target_node_id ? (
              <p className="text-xs text-[var(--md-sys-color-error)]">
                {form.formState.errors.target_node_id.message}
              </p>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="rel-label"
              className="text-xs font-medium text-[var(--md-sys-color-on-surface)]"
            >
              Label{" "}
              <span className="font-normal text-[var(--md-sys-color-on-surface-variant)]">
                (optional)
              </span>
            </label>
            <Input
              id="rel-label"
              placeholder="e.g. validates token via"
              disabled={pending}
              {...form.register("label")}
            />
          </div>

          {errorMessage ? (
            <div
              role="alert"
              className="rounded-[var(--md-sys-shape-corner-small)] border border-[var(--md-sys-color-error)] bg-[var(--md-sys-color-error-container)] px-3 py-2 text-xs text-[var(--md-sys-color-on-error-container)]"
            >
              {errorMessage}
            </div>
          ) : null}

          <DialogFooter>
            <Button
              type="button"
              variant="ghost"
              disabled={pending}
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={pending || nodes.length < 2}>
              {pending ? "Linking…" : "Create Link"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
