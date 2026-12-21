import type { InputHTMLAttributes } from "react";
import { cn } from "@/lib/utils";

export function Input({ className, type = "text", ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      type={type}
      className={cn(
        "flex h-[var(--rfz-control-height)] w-full rounded-[var(--rfz-radius-md)] border border-[var(--rfz-border)] bg-[var(--rfz-input-bg)] px-[var(--rfz-control-px)] py-1 text-sm text-[var(--rfz-fg)] placeholder:text-[var(--rfz-fg-subtle)] transition-colors duration-[var(--rfz-duration-fast)] focus-visible:border-[var(--rfz-ring)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rfz-ring)]/30 disabled:cursor-not-allowed disabled:opacity-50",
        className,
      )}
      {...props}
    />
  );
}
