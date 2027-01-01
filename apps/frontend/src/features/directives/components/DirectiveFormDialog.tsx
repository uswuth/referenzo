import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect } from "react";
import { useForm, useWatch } from "react-hook-form";
import { ExpressiveButton, ExpressiveDialog } from "@/components/expressive";
import {
  createDirectiveInputSchema,
  type CreateDirectiveInput,
  type DirectiveDTO,
  type RetrievalScope,
} from "@/types/api/directives";

export interface DirectiveFormDialogProps {
  open: boolean;
  mode: "create" | "edit";
  initialDirective?: DirectiveDTO | null;
  pending?: boolean;
  errorMessage?: string | null;
  onOpenChange: (open: boolean) => void;
  onSubmit: (values: CreateDirectiveInput) => void;
}

const DEFAULT_VALUES: CreateDirectiveInput = {
  name: "",
  slug: "",
  description: "",
  default_retrieval_scope: "branch",
  inherit_global_rules: true,
  sort_order: 0,
};

export function DirectiveFormDialog({
  open,
  mode,
  initialDirective,
  pending = false,
  errorMessage,
  onOpenChange,
  onSubmit,
}: DirectiveFormDialogProps) {
  const form = useForm<CreateDirectiveInput>({
    resolver: zodResolver(createDirectiveInputSchema),
    defaultValues: DEFAULT_VALUES,
  });

  useEffect(() => {
    if (!open) return;
    if (mode === "edit" && initialDirective) {
      form.reset({
        name: initialDirective.name,
        slug: initialDirective.slug,
        description: initialDirective.description,
        default_retrieval_scope: initialDirective.default_retrieval_scope,
        inherit_global_rules: initialDirective.inherit_global_rules,
        sort_order: initialDirective.sort_order,
      });
    } else {
      form.reset(DEFAULT_VALUES);
    }
  }, [open, mode, initialDirective, form]);

  const inheritGlobalRules =
    useWatch({ control: form.control, name: "inherit_global_rules" }) ?? true;
  const retrievalScope =
    useWatch({ control: form.control, name: "default_retrieval_scope" }) ??
    "branch";

  return (
    <ExpressiveDialog
      open={open}
      onOpenChange={onOpenChange}
      size="lg"
      title={mode === "edit" ? "Edit Directive" : "New Directive"}
      description={
        mode === "edit"
          ? "Update this directive's metadata. Edit its Master Node and graph connections inside Canvas."
          : "Creates a new directive scoped to this Context Space and initializes its Master Node in the graph."
      }
    >
      <form
        onSubmit={form.handleSubmit(onSubmit)}
        className="space-y-4"
        noValidate
      >
        <div className="space-y-1.5">
          <label
            htmlFor="directive-name"
            className="m3-type-label-medium block text-[var(--md-sys-color-on-surface)]"
          >
            Name
          </label>
          <input
            id="directive-name"
            placeholder="e.g. Authentication Standards"
            disabled={pending}
            className="m3-shape-field flex h-11 w-full bg-[var(--md-sys-color-surface-container-low)] px-3.5 text-sm text-[var(--md-sys-color-on-surface)] placeholder:text-[var(--md-sys-color-on-surface-variant)] ring-1 ring-[var(--md-sys-color-outline-variant)] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--md-sys-color-focus-ring)] disabled:opacity-50"
            {...form.register("name")}
          />
          {form.formState.errors.name ? (
            <p className="text-xs text-[var(--md-sys-color-error)]">
              {form.formState.errors.name.message}
            </p>
          ) : null}
        </div>

        <div className="space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor="directive-slug"
              className="m3-type-label-medium block text-[var(--md-sys-color-on-surface)]"
            >
              Slug{" "}
              <span className="font-normal text-[var(--md-sys-color-on-surface-variant)]">
                (optional)
              </span>
            </label>
            <input
              id="directive-slug"
              placeholder="auth-standards"
              disabled={pending}
              className="m3-shape-field m3-type-mono flex h-11 w-full bg-[var(--md-sys-color-surface-container-low)] px-3.5 text-xs text-[var(--md-sys-color-on-surface)] placeholder:text-[var(--md-sys-color-on-surface-variant)] ring-1 ring-[var(--md-sys-color-outline-variant)] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--md-sys-color-focus-ring)] disabled:opacity-50"
              {...form.register("slug")}
            />
            {form.formState.errors.slug ? (
              <p className="text-xs text-[var(--md-sys-color-error)]">
                {form.formState.errors.slug.message}
              </p>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="directive-scope"
              className="m3-type-label-medium block text-[var(--md-sys-color-on-surface)]"
            >
              Retrieval Scope
            </label>
            <select
              id="directive-scope"
              value={retrievalScope}
              disabled={pending}
              onChange={(e) =>
                form.setValue(
                  "default_retrieval_scope",
                  e.target.value as RetrievalScope,
                  { shouldDirty: true },
                )
              }
              className="m3-shape-field flex h-11 w-full bg-[var(--md-sys-color-surface-container-low)] px-3.5 text-sm text-[var(--md-sys-color-on-surface)] ring-1 ring-[var(--md-sys-color-outline-variant)] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--md-sys-color-focus-ring)] disabled:opacity-50"
            >
              <option value="branch">Branch (Master + descendants)</option>
              <option value="master_only">Master node only</option>
              <option value="with_relations">Branch + semantic relations</option>
            </select>
          </div>
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="directive-description"
            className="m3-type-label-medium block text-[var(--md-sys-color-on-surface)]"
          >
            Description
          </label>
          <textarea
            id="directive-description"
            rows={3}
            placeholder="Summarize the scope and intent of this directive…"
            disabled={pending}
            className="m3-shape-field flex w-full resize-y bg-[var(--md-sys-color-surface-container-low)] px-3.5 py-2.5 text-sm text-[var(--md-sys-color-on-surface)] placeholder:text-[var(--md-sys-color-on-surface-variant)] ring-1 ring-[var(--md-sys-color-outline-variant)] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--md-sys-color-focus-ring)] disabled:opacity-50"
            {...form.register("description")}
          />
          {form.formState.errors.description ? (
            <p className="text-xs text-[var(--md-sys-color-error)]">
              {form.formState.errors.description.message}
            </p>
          ) : null}
        </div>

        <label className="m3-shape-card flex cursor-pointer items-center justify-between gap-3 bg-[var(--md-sys-color-surface-container)] px-4 py-3">
          <span className="space-y-0.5">
            <span className="m3-type-label-medium block text-[var(--md-sys-color-on-surface)]">
              Inherit global space rules
            </span>
            <span className="m3-type-body-small block text-[var(--md-sys-color-on-surface-variant)]">
              Include the Context Space global context root during retrieval.
            </span>
          </span>
          <input
            id="directive-inherit-global-rules"
            name="inherit_global_rules"
            type="checkbox"
            checked={inheritGlobalRules}
            disabled={pending}
            onChange={(e) =>
              form.setValue("inherit_global_rules", e.target.checked, {
                shouldDirty: true,
              })
            }
            aria-label="Inherit global space rules"
            className="h-4.5 w-4.5 shrink-0 cursor-pointer accent-[var(--md-sys-color-primary)]"
          />
        </label>

        {errorMessage ? (
          <div
            role="alert"
            className="m3-shape-card bg-[var(--md-sys-color-error-container)] px-3.5 py-2.5 text-xs text-[var(--md-sys-color-on-error-container)]"
          >
            {errorMessage}
          </div>
        ) : null}

        <div className="flex items-center justify-end gap-2 pt-2">
          <ExpressiveButton
            type="button"
            variant="text"
            size="md"
            disabled={pending}
            onClick={() => onOpenChange(false)}
          >
            Cancel
          </ExpressiveButton>
          <ExpressiveButton
            type="submit"
            variant="filled"
            size="md"
            shape="pill"
            loading={pending}
          >
            {mode === "edit" ? "Save Changes" : "Create Directive"}
          </ExpressiveButton>
        </div>
      </form>
    </ExpressiveDialog>
  );
}
