import type { InputHTMLAttributes } from "react";
import { cn } from "@/lib/utils";

export function Input({ className, type = "text", ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      type={type}
      className={cn(
        "flex h-11 w-full rounded-[18px] bg-[var(--md-sys-color-surface-container-high)] px-4 py-2 text-sm text-[var(--md-sys-color-on-surface)] placeholder:text-[var(--md-sys-color-on-surface-variant)]/70 transition-[background-color,box-shadow,border-radius] duration-[var(--md-sys-motion-duration-short)] ease-[var(--md-sys-spring-effects)] hover:bg-[var(--md-sys-color-surface-container-highest)] focus-visible:rounded-[var(--md-sys-shape-corner-full)] focus-visible:bg-[var(--md-sys-color-surface-container-highest)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--md-sys-color-primary)] disabled:cursor-not-allowed disabled:opacity-45",
        className,
      )}
      {...props}
    />
  );
}
