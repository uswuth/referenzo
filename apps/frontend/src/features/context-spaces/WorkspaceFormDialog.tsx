import { zodResolver } from "@hookform/resolvers/zod";
import { type RefObject, useEffect } from "react";
import { useForm } from "react-hook-form";
import { ExpressiveButton, ExpressiveDialog } from "@/components/expressive";
import {
  createWorkspaceInputSchema,
  type CreateWorkspaceInput,
} from "@/types/api/workspaces";

export interface WorkspaceFormDialogProps {
  open: boolean;
  pending?: boolean;
  errorMessage?: string | null;
  returnFocusRef?: RefObject<HTMLElement | null>;
  onOpenChange: (open: boolean) => void;
  onSubmit: (values: CreateWorkspaceInput) => void;
}

export function WorkspaceFormDialog({
  open,
  pending = false,
  errorMessage,
  returnFocusRef,
  onOpenChange,
  onSubmit,
}: WorkspaceFormDialogProps) {
  const form = useForm<CreateWorkspaceInput>({
    resolver: zodResolver(createWorkspaceInputSchema),
    defaultValues: { name: "", description: "" },
  });

  useEffect(() => {
    if (open) {
      form.reset({ name: "", description: "" });
    }
  }, [open, form]);

  return (
    <ExpressiveDialog
      open={open}
      onOpenChange={onOpenChange}
      returnFocusRef={returnFocusRef}
      size="md"
      title="Create Workspace"
      description="Workspaces own membership, authorization, and Context Spaces."
    >
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4" noValidate>
        <div className="space-y-1.5">
          <label
            htmlFor="workspace-name"
            className="m3-type-label-medium block text-[var(--md-sys-color-on-surface)]"
          >
            Name
          </label>
          <input
            id="workspace-name"
            placeholder="e.g. Core Product"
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

        <div className="space-y-1.5">
          <label
            htmlFor="workspace-description"
            className="m3-type-label-medium block text-[var(--md-sys-color-on-surface)]"
          >
            Description{" "}
            <span className="font-normal text-[var(--md-sys-color-on-surface-variant)]">
              (optional)
            </span>
          </label>
          <textarea
            id="workspace-description"
            rows={3}
            placeholder="What teams or products live inside this workspace?"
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
            Create Workspace
          </ExpressiveButton>
        </div>
      </form>
    </ExpressiveDialog>
  );
}
