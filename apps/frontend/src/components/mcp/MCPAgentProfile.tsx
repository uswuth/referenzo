import { Badge } from "@/components/ui/badge";
import {
  type MCPClientIdentity,
  type MCPConnectionStatus,
  resolveMCPIdentity,
} from "@/lib/mcpIdentity";
import { cn } from "@/lib/utils";
import { useAppearanceStore } from "@/store/useAppearanceStore";
import { MCPAgentAvatar, type MCPAvatarSize } from "./MCPAgentAvatar";
import { MCPAgentStatus } from "./MCPAgentStatus";

export interface MCPAgentProfileProps {
  client: MCPClientIdentity;
  status?: MCPConnectionStatus;
  activity?: string;
  variant?: "compact" | "expanded";
  avatarSize?: MCPAvatarSize;
  className?: string;
}

/**
 * Displays an MCP agent's avatar, declared name, optional vendor/version,
 * connection status, and current activity.
 */
export function MCPAgentProfile({
  client,
  status = "unknown",
  activity,
  variant = "compact",
  avatarSize,
  className,
}: MCPAgentProfileProps) {
  const theme = useAppearanceStore((s) => s.theme);
  const resolved = resolveMCPIdentity(client, theme);
  const size = avatarSize ?? (variant === "expanded" ? "lg" : "sm");

  if (variant === "compact") {
    return (
      <div
        data-slot="mcp-agent-profile"
        data-variant="compact"
        className={cn("inline-flex min-w-0 items-center gap-2.5", className)}
      >
        <MCPAgentAvatar client={client} size={size} />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span className="truncate text-sm font-medium text-[var(--rfz-fg)]">
              {resolved.displayName}
            </span>
            {resolved.version && (
              <span className="shrink-0 font-mono text-[11px] text-[var(--rfz-fg-subtle)]">
                v{resolved.version}
              </span>
            )}
          </div>
          <div className="truncate text-xs text-[var(--rfz-fg-muted)]">
            {activity ?? resolved.vendor ?? "Self-reported client"}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      data-slot="mcp-agent-profile"
      data-variant="expanded"
      className={cn(
        "flex flex-col gap-3 rounded-[var(--rfz-radius-panel)] border border-[var(--rfz-border)] bg-[var(--rfz-surface-primary)] p-[var(--rfz-panel-padding)]",
        className,
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <MCPAgentAvatar client={client} size={size} />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="truncate text-sm font-semibold text-[var(--rfz-fg)]">
                {resolved.displayName}
              </h3>
              {resolved.version && (
                <Badge className="font-mono text-[10px]">
                  v{resolved.version}
                </Badge>
              )}
            </div>
            <p className="mt-0.5 truncate text-xs text-[var(--rfz-fg-muted)]">
              {resolved.vendor ? `${resolved.vendor} · ` : ""}
              {resolved.identitySource === "fallback" ? "Generic MCP client" : "Declared client"}
            </p>
          </div>
        </div>
        <MCPAgentStatus status={status} />
      </div>

      {activity && (
        <div className="rounded-[var(--rfz-radius-md)] border border-[var(--rfz-border-subtle)] bg-[var(--rfz-surface-secondary)] px-3 py-2 text-xs text-[var(--rfz-fg-secondary)]">
          {activity}
        </div>
      )}
    </div>
  );
}
