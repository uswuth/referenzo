import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import type { ButtonHTMLAttributes } from "react";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-[var(--rfz-radius-md)] text-sm font-medium transition-[background-color,border-color,color,transform] duration-[var(--rfz-duration-fast)] ease-[var(--rfz-ease-standard)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rfz-ring)] disabled:pointer-events-none disabled:opacity-45 active:scale-[0.98]",
  {
    variants: {
      variant: {
        default:
          "bg-[var(--rfz-primary)] text-[var(--rfz-primary-fg)] hover:bg-[var(--rfz-primary-hover)] shadow-[var(--rfz-shadow-sm)]",
        secondary:
          "bg-[var(--rfz-surface-elevated)] text-[var(--rfz-fg)] border border-[var(--rfz-border)] hover:border-[var(--rfz-border-strong)] hover:bg-[var(--rfz-surface-secondary)]",
        destructive:
          "bg-[var(--rfz-destructive)] text-white hover:opacity-90",
        ghost:
          "text-[var(--rfz-fg-secondary)] hover:bg-[var(--rfz-surface-elevated)] hover:text-[var(--rfz-fg)]",
        outline:
          "border border-[var(--rfz-border-strong)] bg-transparent text-[var(--rfz-fg)] hover:bg-[var(--rfz-surface-elevated)]",
      },
      size: {
        default: "h-[var(--rfz-control-height)] px-[var(--rfz-control-px)]",
        sm: "h-7 px-2.5 text-xs",
        lg: "h-10 px-5 text-sm",
        icon: "h-[var(--rfz-control-height)] w-[var(--rfz-control-height)] p-0",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

export interface ButtonProps
  extends ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

export function Button({ className, variant, size, asChild = false, ...props }: ButtonProps) {
  const Comp = asChild ? Slot : "button";
  return <Comp className={cn(buttonVariants({ variant, size, className }))} {...props} />;
}
