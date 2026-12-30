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
import {
  createAssetInputSchema,
  type CreateAssetInput,
} from "@/types/api/assets";

export interface AssetFormDialogProps {
  open: boolean;
  pending?: boolean;
  errorMessage?: string | null;
  onOpenChange: (open: boolean) => void;
  onSubmit: (values: CreateAssetInput) => void;
}

const DEFAULT_VALUES: CreateAssetInput = {
  storage_key: "",
  file_name: "",
  mime_type: "application/pdf",
  byte_size: 0,
  sha256_checksum: "",
};

export function AssetFormDialog({
  open,
  pending = false,
  errorMessage,
  onOpenChange,
  onSubmit,
}: AssetFormDialogProps) {
  const form = useForm<CreateAssetInput>({
    resolver: zodResolver(createAssetInputSchema),
    defaultValues: DEFAULT_VALUES,
  });

  useEffect(() => {
    if (open) form.reset(DEFAULT_VALUES);
  }, [open, form]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Register Asset Metadata</DialogTitle>
          <DialogDescription>
            Registers an asset record inside this Context Space. Note: binary
            file upload endpoints are not yet exposed by the backend — supply
            the storage key and SHA-256 checksum directly.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4" noValidate>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label
                htmlFor="asset-file-name"
                className="text-xs font-medium text-[var(--md-sys-color-on-surface)]"
              >
                File Name
              </label>
              <Input
                id="asset-file-name"
                placeholder="architecture-spec.pdf"
                disabled={pending}
                {...form.register("file_name")}
              />
              {form.formState.errors.file_name ? (
                <p className="text-xs text-[var(--md-sys-color-error)]">
                  {form.formState.errors.file_name.message}
                </p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="asset-mime-type"
                className="text-xs font-medium text-[var(--md-sys-color-on-surface)]"
              >
                MIME Type
              </label>
              <Input
                id="asset-mime-type"
                placeholder="application/pdf"
                disabled={pending}
                className="font-mono text-xs"
                {...form.register("mime_type")}
              />
              {form.formState.errors.mime_type ? (
                <p className="text-xs text-[var(--md-sys-color-error)]">
                  {form.formState.errors.mime_type.message}
                </p>
              ) : null}
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1.5 sm:col-span-2">
              <label
                htmlFor="asset-storage-key"
                className="text-xs font-medium text-[var(--md-sys-color-on-surface)]"
              >
                Storage Key
              </label>
              <Input
                id="asset-storage-key"
                placeholder="spaces/core/architecture-spec.pdf"
                disabled={pending}
                className="font-mono text-xs"
                {...form.register("storage_key")}
              />
              {form.formState.errors.storage_key ? (
                <p className="text-xs text-[var(--md-sys-color-error)]">
                  {form.formState.errors.storage_key.message}
                </p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="asset-byte-size"
                className="text-xs font-medium text-[var(--md-sys-color-on-surface)]"
              >
                Size (bytes)
              </label>
              <Input
                id="asset-byte-size"
                type="number"
                min={0}
                disabled={pending}
                className="font-mono text-xs tabular-nums"
                {...form.register("byte_size", { valueAsNumber: true })}
              />
              {form.formState.errors.byte_size ? (
                <p className="text-xs text-[var(--md-sys-color-error)]">
                  {form.formState.errors.byte_size.message}
                </p>
              ) : null}
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="asset-sha256"
              className="text-xs font-medium text-[var(--md-sys-color-on-surface)]"
            >
              SHA-256 Checksum (64 hex chars)
            </label>
            <Input
              id="asset-sha256"
              placeholder="e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"
              disabled={pending}
              className="font-mono text-xs"
              {...form.register("sha256_checksum")}
            />
            {form.formState.errors.sha256_checksum ? (
              <p className="text-xs text-[var(--md-sys-color-error)]">
                {form.formState.errors.sha256_checksum.message}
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
              {pending ? "Registering…" : "Register Asset"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
