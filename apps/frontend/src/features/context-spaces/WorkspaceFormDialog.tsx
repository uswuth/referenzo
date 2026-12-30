import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect } from "react";
import { useForm } from "react-hook-form";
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
import {
  createWorkspaceInputSchema,
  type CreateWorkspaceInput,
} from "@/types/api/workspaces";

export interface WorkspaceFormDialogProps {
  open: boolean;
  pending?: boolean;
  errorMessage?: string | null;
  onOpenChange: (open: boolean) => void;
  onSubmit: (values: CreateWorkspaceInput) => void;
}

export function WorkspaceFormDialog({
  open,
  pending = false,
  errorMessage,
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
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Create Workspace</DialogTitle>
          <DialogDescription>
            Workspaces own membership, authorization, and Context Spaces.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4" noValidate>
          <div className="space-y-1.5">
            <label
              htmlFor="workspace-name"
              className="text-xs font-medium text-[var(--md-sys-color-on-surface)]"
            >
              Name
            </label>
            <Input
              id="workspace-name"
              placeholder="e.g. Core Product"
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
              htmlFor="workspace-description"
              className="text-xs font-medium text-[var(--md-sys-color-on-surface)]"
            >
              Description{" "}
              <span className="font-normal text-[var(--md-sys-color-on-surface-variant)]">
                (optional)
              </span>
            </label>
            <Textarea
              id="workspace-description"
              rows={3}
              placeholder="What teams or products live inside this workspace?"
              disabled={pending}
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
              {pending ? "Creating…" : "Create Workspace"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
