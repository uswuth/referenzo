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
    dotClass: "bg-[var(--rfz-success)]",
    textClass: "text-[var(--rfz-success)]",
  },
  connecting: {
    label: "Connecting",
    dotClass: "bg-[var(--rfz-info)] animate-pulse",
    textClass: "text-[var(--rfz-info)]",
  },
  disconnected: {
    label: "Disconnected",
    dotClass: "bg-[var(--rfz-fg-subtle)]",
    textClass: "text-[var(--rfz-fg-muted)]",
  },
  error: {
    label: "Error",
    dotClass: "bg-[var(--rfz-destructive)]",
    textClass: "text-[var(--rfz-destructive)]",
  },
  unknown: {
    label: "Unknown",
    dotClass: "bg-[var(--rfz-fg-subtle)] opacity-60",
    textClass: "text-[var(--rfz-fg-muted)]",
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
        className={cn("size-2 shrink-0 rounded-full", cfg.dotClass)}
      />
      {showLabel ? (
        <span className={cfg.textClass}>{cfg.label}</span>
      ) : (
        <span className="sr-only">{cfg.label}</span>
      )}
    </span>
  );
}
