import { AvatarGroup, AvatarGroupCount } from "@/components/ui/avatar";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { type MCPClientIdentity, type MCPConnectionStatus, resolveMCPIdentity } from "@/lib/mcpIdentity";
import { cn } from "@/lib/utils";
import { useAppearanceStore } from "@/store/useAppearanceStore";
import { MCPAgentAvatar, type MCPAvatarSize } from "./MCPAgentAvatar";

export interface MCPAgentGroupItem {
  client: MCPClientIdentity;
  status: MCPConnectionStatus;
}

export interface MCPAgentAvatarGroupProps {
  agents: MCPAgentGroupItem[];
  max?: number;
  size?: MCPAvatarSize;
  className?: string;
}

/** Displays multiple overlapping MCP agent avatars using the M3 AvatarGroup primitive. */
export function MCPAgentAvatarGroup({
  agents,
  max = 4,
  size = "sm",
  className,
}: MCPAgentAvatarGroupProps) {
  const theme = useAppearanceStore((s) => s.theme);

  if (agents.length === 0) {
    return (
      <span
        data-slot="mcp-agent-avatar-group"
        className={cn("text-xs text-[var(--md-sys-color-on-surface-variant)]", className)}
      >
        No agents connected
      </span>
    );
  }

  const safeMax = Math.max(1, max);
  const visible = agents.slice(0, safeMax);
  const overflowCount = Math.max(0, agents.length - safeMax);

  return (
    <TooltipProvider>
      <AvatarGroup data-slot="mcp-agent-avatar-group" className={className}>
        {visible.map(({ client, status }) => {
          const resolved = resolveMCPIdentity(client, theme);
          return (
            <Tooltip key={client.id}>
              <TooltipTrigger asChild>
                <MCPAgentAvatar
                  client={client}
                  size={size}
                  tabIndex={0}
                  className="focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--md-sys-color-focus-ring)]"
                />
              </TooltipTrigger>
              <TooltipContent side="top" className="text-xs">
                <span className="font-medium">{resolved.displayName}</span>
                <span className="ml-1.5 opacity-80">({status})</span>
              </TooltipContent>
            </Tooltip>
          );
        })}

        {overflowCount > 0 && (
          <AvatarGroupCount
            size={size}
            data-slot="mcp-agent-avatar-overflow"
            aria-label={`${overflowCount} more agents`}
          >
            +{overflowCount}
          </AvatarGroupCount>
        )}
      </AvatarGroup>
    </TooltipProvider>
  );
}
