import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import type { ButtonHTMLAttributes } from "react";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-[var(--md-sys-shape-corner-full)] font-semibold tracking-tight transition-[background-color,color,box-shadow,transform,border-radius] duration-[var(--md-sys-motion-duration-short)] ease-[var(--md-sys-ease-shape)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--md-sys-color-focus-ring)] disabled:pointer-events-none disabled:opacity-40 active:scale-[0.95] active:rounded-[var(--md-sys-shape-corner-medium)]",
  {
    variants: {
      variant: {
        default:
          "bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)] shadow-[var(--md-sys-elevation-level-1)] hover:shadow-[var(--md-sys-elevation-level-2)] hover:brightness-105",
        tonal:
          "bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)] hover:brightness-97 dark:hover:brightness-110",
        secondary:
          "bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface)] hover:bg-[var(--md-sys-color-surface-container-highest)]",
        destructive:
          "bg-[var(--md-sys-color-error)] text-[var(--md-sys-color-on-error)] shadow-[var(--md-sys-elevation-level-1)] hover:brightness-105",
        ghost:
          "text-[var(--md-sys-color-on-surface-variant)] hover:bg-[var(--md-sys-color-surface-container-high)] hover:text-[var(--md-sys-color-on-surface)]",
        outline:
          "border border-[var(--md-sys-color-outline-variant)] bg-transparent text-[var(--md-sys-color-on-surface)] hover:bg-[var(--md-sys-color-surface-container-high)]",
        fab:
          "rounded-[var(--md-sys-shape-corner-large-increased)] bg-[var(--md-sys-color-tertiary-container)] text-[var(--md-sys-color-on-tertiary-container)] shadow-[var(--md-sys-elevation-level-2)] hover:rounded-[var(--md-sys-shape-corner-full)] hover:shadow-[var(--md-sys-elevation-level-3)]",
      },
      size: {
        default: "h-10 px-5 text-sm",
        sm: "h-8.5 px-3.5 text-xs",
        lg: "h-12 px-7 text-base",
        icon: "h-10 w-10 p-0",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

export interface ButtonProps
  extends ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

export function Button({ className, variant, size, asChild = false, ...props }: ButtonProps) {
  const Comp = asChild ? Slot : "button";
  return <Comp className={cn(buttonVariants({ variant, size, className }))} {...props} />;
}
