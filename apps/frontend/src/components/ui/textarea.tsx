import type { TextareaHTMLAttributes } from "react";
import { cn } from "@/lib/utils";

export function Textarea({ className, ...props }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      className={cn(
        "flex min-h-[84px] w-full rounded-[var(--rfz-radius-md)] border border-[var(--rfz-border)] bg-[var(--rfz-input-bg)] px-3 py-2 text-sm text-[var(--rfz-fg)] placeholder:text-[var(--rfz-fg-subtle)] transition-colors duration-[var(--rfz-duration-fast)] focus-visible:border-[var(--rfz-ring)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rfz-ring)]/30 disabled:cursor-not-allowed disabled:opacity-50",
        className,
      )}
      {...props}
    />
  );
}
