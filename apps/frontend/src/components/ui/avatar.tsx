import { cva, type VariantProps } from "class-variance-authority";
import { Avatar as AvatarPrimitive } from "radix-ui";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

const avatarVariants = cva(
  "group/avatar relative flex shrink-0 select-none items-center justify-center overflow-hidden rounded-[var(--rfz-radius-pill)] border border-[var(--rfz-border)] bg-[var(--rfz-surface-elevated)] transition-[border-radius] duration-[var(--rfz-duration-layout)] ease-[var(--rfz-ease-standard)]",
  {
    variants: {
      size: {
        xs: "size-6",
        sm: "size-8",
        md: "size-10",
        lg: "size-12",
        xl: "size-16",
      },
    },
    defaultVariants: {
      size: "md",
    },
  },
);

const avatarGroupCountVariants = cva(
  "relative flex shrink-0 items-center justify-center rounded-[var(--rfz-radius-pill)] border border-[var(--rfz-border)] bg-[var(--rfz-surface-secondary)] font-medium text-[var(--rfz-fg-secondary)] ring-2 ring-[var(--rfz-surface-primary)] transition-[border-radius] duration-[var(--rfz-duration-layout)] ease-[var(--rfz-ease-standard)]",
  {
    variants: {
      size: {
        xs: "size-6 text-[10px]",
        sm: "size-8 text-xs",
        md: "size-10 text-xs",
        lg: "size-12 text-sm",
        xl: "size-16 text-base",
      },
    },
    defaultVariants: {
      size: "md",
    },
  },
);

export type AvatarSize = NonNullable<VariantProps<typeof avatarVariants>["size"]>;

export interface AvatarProps
  extends ComponentProps<typeof AvatarPrimitive.Root>, VariantProps<typeof avatarVariants> {}

export function Avatar({ className, size = "md", ...props }: AvatarProps) {
  return (
    <AvatarPrimitive.Root
      data-slot="avatar"
      data-size={size}
      className={cn(avatarVariants({ size }), className)}
      {...props}
    />
  );
}

export function AvatarImage({
  className,
  ...props
}: ComponentProps<typeof AvatarPrimitive.Image>) {
  return (
    <AvatarPrimitive.Image
      data-slot="avatar-image"
      className={cn("aspect-square size-full object-contain", className)}
      {...props}
    />
  );
}

export function AvatarFallback({
  className,
  ...props
}: ComponentProps<typeof AvatarPrimitive.Fallback>) {
  return (
    <AvatarPrimitive.Fallback
      data-slot="avatar-fallback"
      className={cn(
        "flex size-full items-center justify-center rounded-[var(--rfz-radius-pill)] bg-[var(--rfz-surface-elevated)] text-xs font-medium text-[var(--rfz-fg-secondary)] transition-[border-radius] duration-[var(--rfz-duration-layout)] ease-[var(--rfz-ease-standard)]",
        className,
      )}
      {...props}
    />
  );
}

export function AvatarGroup({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      data-slot="avatar-group"
      className={cn(
        "group/avatar-group flex items-center -space-x-2 *:ring-2 *:ring-[var(--rfz-surface-primary)]",
        className,
      )}
      {...props}
    />
  );
}

export interface AvatarGroupCountProps
  extends ComponentProps<"div">, VariantProps<typeof avatarGroupCountVariants> {}

export function AvatarGroupCount({ className, size = "md", ...props }: AvatarGroupCountProps) {
  return (
    <div
      data-slot="avatar-group-count"
      data-size={size}
      className={cn(avatarGroupCountVariants({ size }), className)}
      {...props}
    />
  );
}
