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
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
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
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {mode === "edit" ? "Edit Directive" : "New Directive"}
          </DialogTitle>
          <DialogDescription>
            {mode === "edit"
              ? "Updates the Directive metadata and increments directive_version. Edit the mandatory Master Node separately inside the Directive detail panel."
              : "Creates a Directive and atomically initializes its mandatory Master Node inside this Context Space graph."}
          </DialogDescription>
        </DialogHeader>

        <form
          onSubmit={form.handleSubmit(onSubmit)}
          className="space-y-4"
          noValidate
        >
          <div className="space-y-1.5">
            <label
              htmlFor="directive-name"
              className="text-xs font-medium text-[var(--md-sys-color-on-surface)]"
            >
              Name
            </label>
            <Input
              id="directive-name"
              placeholder="e.g. Authentication Standards"
              disabled={pending}
              {...form.register("name")}
            />
            {form.formState.errors.name ? (
              <p className="text-xs text-[var(--md-sys-color-error)]">
                {form.formState.errors.name.message}
              </p>
            ) : null}
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label
                htmlFor="directive-slug"
                className="text-xs font-medium text-[var(--md-sys-color-on-surface)]"
              >
                Slug <span className="font-normal text-[var(--md-sys-color-on-surface-variant)]">(optional)</span>
              </label>
              <Input
                id="directive-slug"
                placeholder="auth-standards"
                disabled={pending}
                className="font-mono text-xs"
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
                className="text-xs font-medium text-[var(--md-sys-color-on-surface)]"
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
                className="flex h-10 w-full rounded-[var(--md-sys-shape-corner-small)] border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-low)] px-3 text-sm text-[var(--md-sys-color-on-surface)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--md-sys-color-focus-ring)] disabled:opacity-50"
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
              className="text-xs font-medium text-[var(--md-sys-color-on-surface)]"
            >
              Description
            </label>
            <Textarea
              id="directive-description"
              rows={3}
              placeholder="Summarize the scope and intent of this directive…"
              disabled={pending}
              {...form.register("description")}
            />
            {form.formState.errors.description ? (
              <p className="text-xs text-[var(--md-sys-color-error)]">
                {form.formState.errors.description.message}
              </p>
            ) : null}
          </div>

          <label className="flex cursor-pointer items-center justify-between gap-3 rounded-[var(--md-sys-shape-corner-medium)] border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-low)] px-3 py-2.5">
            <span className="space-y-0.5">
              <span className="block text-xs font-medium text-[var(--md-sys-color-on-surface)]">
                Inherit global space rules
              </span>
              <span className="block text-[11px] text-[var(--md-sys-color-on-surface-variant)]">
                Include the Context Space global context root during retrieval.
              </span>
            </span>
            <Switch
              checked={inheritGlobalRules}
              disabled={pending}
              onCheckedChange={(checked) =>
                form.setValue("inherit_global_rules", checked, {
                  shouldDirty: true,
                })
              }
              aria-label="Inherit global space rules"
            />
          </label>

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
                  ? "Save Changes"
                  : "Create Directive"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
