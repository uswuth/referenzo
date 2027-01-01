import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect } from "react";
import { useForm, useWatch } from "react-hook-form";
import { ExpressiveButton } from "@/components/expressive";
import {
  createNodeInputSchema,
  type ContextNodeDTO,
  type ContextNodeType,
  type CreateNodeInput,
} from "@/types/api/contextNodes";

type InheritancePolicy = NonNullable<CreateNodeInput["inheritance_policy"]>;

export interface InspectorNodeFormProps {
  mode: "create-root" | "create-child" | "edit";
  initialNode?: ContextNodeDTO | null;
  parentNode?: ContextNodeDTO | null;
  defaultNodeType?: ContextNodeType;
  pending?: boolean;
  errorMessage?: string | null;
  onCancel: () => void;
  onSubmit: (values: CreateNodeInput) => void;
}

const NODE_TYPES: Array<{ value: ContextNodeType; label: string }> = [
  { value: "requirement", label: "Requirement" },
  { value: "rule", label: "Rule" },
  { value: "design", label: "Design" },
  { value: "documentation", label: "Docs" },
  { value: "feature", label: "Feature" },
  { value: "reference", label: "Reference" },
];

const INHERITANCE_OPTIONS: Array<{ value: InheritancePolicy; label: string }> = [
  { value: "always_inherit", label: "Always inherit" },
  { value: "contextual", label: "Contextual" },
  { value: "opt_in", label: "Opt in" },
  { value: "explicit_only", label: "Explicit only" },
  { value: "excluded", label: "Excluded" },
];

function toInheritancePolicy(raw: string): InheritancePolicy {
  const valid: InheritancePolicy[] = [
    "always_inherit",
    "contextual",
    "opt_in",
    "explicit_only",
    "excluded",
  ];
  return valid.includes(raw as InheritancePolicy) ? (raw as InheritancePolicy) : "contextual";
}

export function InspectorNodeForm({
  mode,
  initialNode,
  parentNode,
  defaultNodeType = "requirement",
  pending = false,
  errorMessage,
  onCancel,
  onSubmit,
}: InspectorNodeFormProps) {
  const form = useForm<CreateNodeInput>({
    resolver: zodResolver(createNodeInputSchema),
    defaultValues: {
      node_type: defaultNodeType,
      name: "",
      summary: "",
      description: "",
      inheritance_policy: "contextual",
    },
  });

  const selectedType = useWatch({ control: form.control, name: "node_type" }) ?? defaultNodeType;
  const selectedInheritance =
    useWatch({ control: form.control, name: "inheritance_policy" }) ?? "contextual";

  useEffect(() => {
    if (mode === "edit" && initialNode) {
      form.reset({
        node_type: initialNode.node_type,
        name: initialNode.name,
        summary: initialNode.summary,
        description: initialNode.description,
        inheritance_policy: toInheritancePolicy(initialNode.inheritance_policy),
      });
    } else {
      form.reset({
        node_type: defaultNodeType,
        name: "",
        summary: "",
        description: "",
        inheritance_policy: "contextual",
      });
    }
  }, [defaultNodeType, form, initialNode, mode]);

  const title =
    mode === "edit"
      ? "Edit Node"
      : mode === "create-child"
        ? `Add Child to ${parentNode?.name ?? "Node"}`
        : "New Context Node";

  return (
    <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-3.5" noValidate>
      <div className="space-y-0.5">
        <h4 className="m3-type-title-medium text-[var(--md-sys-color-on-surface)]">{title}</h4>
        <p className="m3-type-body-small text-[var(--md-sys-color-on-surface-variant)]">
          {mode === "edit"
            ? "Updates node details directly in this graph."
            : "Creates a canonical node inside the active Context Space."}
        </p>
      </div>

      <div className="space-y-1">
        <label
          htmlFor="inspector-node-name"
          className="m3-type-label-small block uppercase tracking-wider text-[var(--md-sys-color-on-surface-variant)]"
        >
          Name
        </label>
        <input
          id="inspector-node-name"
          autoComplete="off"
          disabled={pending}
          placeholder="e.g. Token Validation Policy"
          className="m3-shape-field h-9 w-full bg-[var(--md-sys-color-surface-container-high)] px-3 text-xs text-[var(--md-sys-color-on-surface)] placeholder:text-[var(--md-sys-color-on-surface-variant)] ring-1 ring-[var(--md-sys-color-outline-variant)]/70 focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-[var(--md-sys-color-focus-ring)] disabled:opacity-50"
          {...form.register("name")}
        />
        {form.formState.errors.name ? (
          <p className="text-[11px] text-[var(--md-sys-color-error)]">
            {form.formState.errors.name.message}
          </p>
        ) : null}
      </div>

      <div className="space-y-1">
        <span className="m3-type-label-small block uppercase tracking-wider text-[var(--md-sys-color-on-surface-variant)]">
          Type
        </span>
        <div className="grid grid-cols-3 gap-1">
          {NODE_TYPES.map((t) => {
            const active = selectedType === t.value;
            return (
              <button
                key={t.value}
                type="button"
                disabled={pending}
                aria-pressed={active}
                onClick={() => form.setValue("node_type", t.value, { shouldDirty: true })}
                className={`m3-shape-button cursor-pointer px-2 py-1.5 text-[11px] font-semibold transition-colors ${
                  active
                    ? "bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)]"
                    : "bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface-variant)] hover:bg-[var(--md-sys-color-surface-container-highest)]"
                }`}
              >
                {t.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="space-y-1">
        <label
          htmlFor="inspector-node-summary"
          className="m3-type-label-small block uppercase tracking-wider text-[var(--md-sys-color-on-surface-variant)]"
        >
          Summary
        </label>
        <input
          id="inspector-node-summary"
          autoComplete="off"
          disabled={pending}
          placeholder="Concise one-line intent…"
          className="m3-shape-field h-9 w-full bg-[var(--md-sys-color-surface-container-high)] px-3 text-xs text-[var(--md-sys-color-on-surface)] placeholder:text-[var(--md-sys-color-on-surface-variant)] ring-1 ring-[var(--md-sys-color-outline-variant)]/70 focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-[var(--md-sys-color-focus-ring)] disabled:opacity-50"
          {...form.register("summary")}
        />
      </div>

      <div className="space-y-1">
        <label
          htmlFor="inspector-node-description"
          className="m3-type-label-small block uppercase tracking-wider text-[var(--md-sys-color-on-surface-variant)]"
        >
          Description
        </label>
        <textarea
          id="inspector-node-description"
          autoComplete="off"
          rows={3}
          disabled={pending}
          placeholder="Detailed guidance or acceptance criteria…"
          className="m3-shape-field w-full resize-y bg-[var(--md-sys-color-surface-container-high)] px-3 py-2 text-xs text-[var(--md-sys-color-on-surface)] placeholder:text-[var(--md-sys-color-on-surface-variant)] ring-1 ring-[var(--md-sys-color-outline-variant)]/70 focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-[var(--md-sys-color-focus-ring)] disabled:opacity-50"
          {...form.register("description")}
        />
      </div>

      <div className="space-y-1">
        <span className="m3-type-label-small block uppercase tracking-wider text-[var(--md-sys-color-on-surface-variant)]">
          Inheritance
        </span>
        <div className="flex flex-col gap-1">
          {INHERITANCE_OPTIONS.map((opt) => {
            const active = selectedInheritance === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                disabled={pending}
                aria-pressed={active}
                onClick={() =>
                  form.setValue("inheritance_policy", opt.value, { shouldDirty: true })
                }
                className={`m3-shape-nav-item cursor-pointer px-3 py-1.5 text-left text-xs font-medium transition-colors ${
                  active
                    ? "bg-[var(--md-sys-color-secondary-container)] font-semibold text-[var(--md-sys-color-on-secondary-container)]"
                    : "bg-[var(--md-sys-color-surface-container)] text-[var(--md-sys-color-on-surface-variant)] hover:bg-[var(--md-sys-color-surface-container-high)]"
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      {errorMessage ? (
        <div
          role="alert"
          className="m3-shape-card bg-[var(--md-sys-color-error-container)] px-3 py-2 text-[11px] text-[var(--md-sys-color-on-error-container)]"
        >
          {errorMessage}
        </div>
      ) : null}

      <div className="flex items-center justify-end gap-2 pt-2">
        <ExpressiveButton type="button" variant="text" size="sm" disabled={pending} onClick={onCancel}>
          Cancel
        </ExpressiveButton>
        <ExpressiveButton type="submit" variant="filled" size="sm" shape="pill" loading={pending}>
          {mode === "edit" ? "Save Node" : "Create Node"}
        </ExpressiveButton>
      </div>
    </form>
  );
}
