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
  createContextSpaceInputSchema,
  type ContextSpace,
  type CreateContextSpaceInput,
} from "@/types/api/contextSpaces";

export interface ContextSpaceFormDialogProps {
  open: boolean;
  mode: "create" | "edit";
  initialSpace?: ContextSpace | null;
  pending?: boolean;
  errorMessage?: string | null;
  onOpenChange: (open: boolean) => void;
  onSubmit: (values: CreateContextSpaceInput) => void;
}

export function ContextSpaceFormDialog({
  open,
  mode,
  initialSpace = null,
  pending = false,
  errorMessage = null,
  onOpenChange,
  onSubmit,
}: ContextSpaceFormDialogProps) {
  const form = useForm<CreateContextSpaceInput>({
    resolver: zodResolver(createContextSpaceInputSchema),
    defaultValues: {
      name: "",
      slug: "",
      description: "",
      icon: "",
      color: "",
    },
  });

  useEffect(() => {
    if (!open) return;
    if (mode === "edit" && initialSpace) {
      form.reset({
        name: initialSpace.name,
        slug: initialSpace.slug,
        description: initialSpace.description,
        icon: initialSpace.icon,
        color: initialSpace.color,
      });
    } else {
      form.reset({
        name: "",
        slug: "",
        description: "",
        icon: "",
        color: "",
      });
    }
  }, [open, mode, initialSpace, form]);

  const title = mode === "edit" ? "Edit Context Space" : "Create Context Space";
  const description =
    mode === "edit"
      ? "Update metadata for this Context Space. Its isolated Context Graph remains intact."
      : "A Context Space owns one isolated Context Graph inside the selected workspace.";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>

        <form
          onSubmit={form.handleSubmit((values) => onSubmit(values))}
          className="space-y-4"
        >
          <div className="space-y-1.5">
            <label
              htmlFor="cs-name"
              className="text-xs font-medium text-[var(--md-sys-color-on-surface)]"
            >
              Name
            </label>
            <Input
              id="cs-name"
              placeholder="e.g. Core Architecture"
              disabled={pending}
              aria-invalid={Boolean(form.formState.errors.name)}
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
              htmlFor="cs-slug"
              className="text-xs font-medium text-[var(--md-sys-color-on-surface)]"
            >
              Slug (optional)
            </label>
            <Input
              id="cs-slug"
              placeholder="core-architecture"
              disabled={pending}
              aria-invalid={Boolean(form.formState.errors.slug)}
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
              htmlFor="cs-description"
              className="text-xs font-medium text-[var(--md-sys-color-on-surface)]"
            >
              Description
            </label>
            <Textarea
              id="cs-description"
              rows={3}
              placeholder="What project knowledge, rules, or decisions live in this space?"
              disabled={pending}
              aria-invalid={Boolean(form.formState.errors.description)}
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
              {pending
                ? mode === "edit"
                  ? "Saving…"
                  : "Creating…"
                : mode === "edit"
                  ? "Save Changes"
                  : "Create Space"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
