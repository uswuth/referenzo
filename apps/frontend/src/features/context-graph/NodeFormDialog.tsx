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
import { Textarea } from "@/components/ui/textarea";
import type { ContextNodeDTO, ContextNodeType } from "@/types/api/contextNodes";
import {
  createNodeInputSchema,
  type CreateNodeInput,
} from "@/types/api/contextNodes";
import type { InheritancePolicy } from "@/types/api/directives";

export interface NodeFormDialogProps {
  open: boolean;
  mode: "create-root" | "create-child" | "edit";
  parentNode?: ContextNodeDTO | null;
  initialNode?: ContextNodeDTO | null;
  pending?: boolean;
  errorMessage?: string | null;
  onOpenChange: (open: boolean) => void;
  onSubmit: (values: CreateNodeInput) => void;
}

const NODE_TYPE_OPTIONS: { value: ContextNodeType; label: string }[] = [
  { value: "requirement", label: "Requirement" },
  { value: "documentation", label: "Documentation" },
  { value: "design", label: "Design" },
  { value: "rule", label: "Rule" },
  { value: "reference", label: "Reference" },
  { value: "feature", label: "Feature" },
];

const POLICY_OPTIONS: { value: InheritancePolicy; label: string }[] = [
  { value: "always_inherit", label: "Always inherit" },
  { value: "contextual", label: "Contextual" },
  { value: "explicit_only", label: "Explicit only" },
  { value: "opt_in", label: "Opt-in" },
  { value: "excluded", label: "Excluded" },
];

export function NodeFormDialog({
  open,
  mode,
  parentNode,
  initialNode,
  pending = false,
  errorMessage,
  onOpenChange,
  onSubmit,
}: NodeFormDialogProps) {
  const form = useForm<CreateNodeInput>({
    resolver: zodResolver(createNodeInputSchema),
    defaultValues: {
      node_type: "documentation",
      name: "",
      slug: "",
      summary: "",
      description: "",
      inheritance_policy: "contextual",
    },
  });

  useEffect(() => {
    if (!open) return;
    if (mode === "edit" && initialNode) {
      form.reset({
        node_type: initialNode.node_type,
        name: initialNode.name,
        slug: initialNode.slug,
        summary: initialNode.summary,
        description: initialNode.description,
        inheritance_policy: initialNode.inheritance_policy as InheritancePolicy,
      });
    } else {
      form.reset({
        node_type: "documentation",
        name: "",
        slug: "",
        summary: "",
        description: "",
        inheritance_policy: "contextual",
      });
    }
  }, [open, mode, initialNode, form]);

  const nodeType =
    useWatch({ control: form.control, name: "node_type" }) ?? "documentation";
  const inheritancePolicy =
    useWatch({ control: form.control, name: "inheritance_policy" }) ??
    "contextual";

  const title =
    mode === "edit"
      ? initialNode?.is_master_node
        ? "Edit Master Node"
        : "Edit Context Node"
      : mode === "create-child"
        ? "Add Child Node"
        : "Add Root Node";

  const description =
    mode === "edit"
      ? "Updates node content and version metadata."
      : mode === "create-child" && parentNode
        ? `Creates a containment child under "${parentNode.name}". Hierarchy is distinct from semantic relationships.`
        : "Creates a new root node in this Context Space graph.";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>

        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4" noValidate>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label
                htmlFor="node-name"
                className="text-xs font-medium text-[var(--md-sys-color-on-surface)]"
              >
                Name
              </label>
              <Input
                id="node-name"
                placeholder="e.g. Session Cookie Policy"
                disabled={pending}
                {...form.register("name")}
              />
              {form.formState.errors.name ? (
                <p className="text-xs text-[var(--md-sys-color-error)]">
                  {form.formState.errors.name.message}
                </p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="node-type"
                className="text-xs font-medium text-[var(--md-sys-color-on-surface)]"
              >
                Node Type
              </label>
              <select
                id="node-type"
                value={nodeType}
                disabled={pending}
                onChange={(e) =>
                  form.setValue("node_type", e.target.value as ContextNodeType, {
                    shouldDirty: true,
                  })
                }
                className="flex h-10 w-full rounded-[var(--md-sys-shape-corner-small)] border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-low)] px-3 text-sm text-[var(--md-sys-color-on-surface)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--md-sys-color-focus-ring)]"
              >
                {NODE_TYPE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label
                htmlFor="node-slug"
                className="text-xs font-medium text-[var(--md-sys-color-on-surface)]"
              >
                Slug{" "}
                <span className="font-normal text-[var(--md-sys-color-on-surface-variant)]">
                  {mode === "edit" ? "(read-only)" : "(optional)"}
                </span>
              </label>
              <Input
                id="node-slug"
                placeholder="session-cookie-policy"
                disabled={pending || mode === "edit"}
                className="font-mono text-xs"
                {...form.register("slug")}
              />
              {mode === "edit" ? (
                <p className="text-[11px] text-[var(--md-sys-color-on-surface-variant)]">
                  Slugs cannot be changed after creation.
                </p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="node-policy"
                className="text-xs font-medium text-[var(--md-sys-color-on-surface)]"
              >
                Inheritance Policy
              </label>
              <select
                id="node-policy"
                value={inheritancePolicy}
                disabled={pending}
                onChange={(e) =>
                  form.setValue(
                    "inheritance_policy",
                    e.target.value as InheritancePolicy,
                    { shouldDirty: true },
                  )
                }
                className="flex h-10 w-full rounded-[var(--md-sys-shape-corner-small)] border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-low)] px-3 text-sm text-[var(--md-sys-color-on-surface)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--md-sys-color-focus-ring)]"
              >
                {POLICY_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="node-summary"
              className="text-xs font-medium text-[var(--md-sys-color-on-surface)]"
            >
              Summary
            </label>
            <Input
              id="node-summary"
              placeholder="Short summary surfaced in graph nodes and retrieval"
              disabled={pending}
              {...form.register("summary")}
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="node-description"
              className="text-xs font-medium text-[var(--md-sys-color-on-surface)]"
            >
              Description
            </label>
            <Textarea
              id="node-description"
              rows={3}
              placeholder="Detailed context, rules, or documentation…"
              disabled={pending}
              {...form.register("description")}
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
            <Button type="submit" disabled={pending}>
              {pending
                ? mode === "edit"
                  ? "Saving…"
                  : "Creating…"
                : mode === "edit"
                  ? "Save Node"
                  : "Create Node"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
