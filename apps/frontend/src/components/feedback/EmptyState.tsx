import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { Card, CardContent } from "@/components/ui/card";

export interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  description: string;
  action?: ReactNode;
  className?: string;
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  className,
}: EmptyStateProps) {
  return (
    <Card className={className}>
      <CardContent className="flex flex-col items-center gap-3 py-12 text-center">
        <Icon
          className="h-8 w-8 text-[var(--md-sys-color-on-surface-variant)]"
          aria-hidden="true"
        />
        <div className="space-y-1">
          <p className="text-sm font-medium text-[var(--md-sys-color-on-surface)]">
            {title}
          </p>
          <p className="max-w-md text-xs leading-relaxed text-[var(--md-sys-color-on-surface-variant)]">
            {description}
          </p>
        </div>
        {action}
      </CardContent>
    </Card>
  );
}
