import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { ExpressiveIllustration, type IllustrationVariant } from "./shapes";

export interface ExpressiveEmptyStateProps {
  variant?: IllustrationVariant;
  icon?: ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
  className?: string;
}

export function ExpressiveEmptyState({
  variant = "spaces",
  icon,
  title,
  description,
  action,
  className,
}: ExpressiveEmptyStateProps) {
  return (
    <div
      className={cn(
        "m3-surface-low m3-shape-card-expressive flex flex-col items-center justify-center gap-4 px-6 py-12 text-center",
        className,
      )}
    >
      <ExpressiveIllustration variant={variant} icon={icon} size="md" />
      <div className="max-w-md space-y-1.5">
        <h3 className="m3-type-title-large text-[var(--md-sys-color-on-surface)]">{title}</h3>
        <p className="m3-type-body-medium text-[var(--md-sys-color-on-surface-variant)]">
          {description}
        </p>
      </div>
      {action ? <div className="pt-1">{action}</div> : null}
    </div>
  );
}
