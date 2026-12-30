import { cn } from "@/lib/utils";
import type { MCPConnectionStatus } from "@/lib/mcpIdentity";

export interface MCPAgentStatusProps {
  status: MCPConnectionStatus;
  showLabel?: boolean;
  className?: string;
}

const statusConfig: Record<
  MCPConnectionStatus,
  { label: string; dotClass: string; textClass: string }
> = {
  connected: {
    label: "Connected",
    dotClass: "bg-[var(--md-sys-color-success)]",
    textClass: "text-[var(--md-sys-color-success)]",
  },
  connecting: {
    label: "Connecting",
    dotClass: "bg-[var(--md-sys-color-info)] animate-pulse",
    textClass: "text-[var(--md-sys-color-info)]",
  },
  disconnected: {
    label: "Disconnected",
    dotClass: "bg-[var(--md-sys-color-outline)]",
    textClass: "text-[var(--md-sys-color-on-surface-variant)]",
  },
  error: {
    label: "Error",
    dotClass: "bg-[var(--md-sys-color-error)]",
    textClass: "text-[var(--md-sys-color-error)]",
  },
  unknown: {
    label: "Unknown",
    dotClass: "bg-[var(--md-sys-color-outline)] opacity-60",
    textClass: "text-[var(--md-sys-color-on-surface-variant)]",
  },
};

export function MCPAgentStatus({
  status,
  showLabel = true,
  className,
}: MCPAgentStatusProps) {
  const cfg = statusConfig[status];

  return (
    <span
      data-slot="mcp-agent-status"
      data-status={status}
      className={cn("inline-flex items-center gap-1.5 text-xs font-medium", className)}
    >
      <span
        aria-hidden="true"
        className={cn("size-2 shrink-0 rounded-[var(--md-sys-shape-corner-full)]", cfg.dotClass)}
      />
      {showLabel ? (
        <span className={cfg.textClass}>{cfg.label}</span>
      ) : (
        <span className="sr-only">{cfg.label}</span>
      )}
    </span>
  );
}
