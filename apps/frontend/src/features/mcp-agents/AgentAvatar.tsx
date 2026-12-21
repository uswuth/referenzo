import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { cn } from "@/lib/utils";

export type AgentConnectionStatus =
  | "idle"
  | "active"
  | "processing"
  | "disconnected"
  | "error"
  | "revoked";

export interface AgentAvatarProps {
  name: string;
  iconUrl?: string;
  avatarUrl?: string;
  catalogSlug?: string;
  status?: AgentConnectionStatus;
  size?: "sm" | "default" | "lg";
  className?: string;
}

const sizeClasses: Record<NonNullable<AgentAvatarProps["size"]>, string> = {
  sm: "size-7",
  default: "size-9",
  lg: "size-11",
};

const statusDotClasses: Record<AgentConnectionStatus, string> = {
  active: "bg-[var(--rfz-success)]",
  processing: "bg-[var(--rfz-info)] animate-pulse",
  idle: "bg-[var(--rfz-fg-subtle)]",
  disconnected: "bg-[var(--rfz-fg-subtle)] opacity-60",
  error: "bg-[var(--rfz-destructive)]",
  revoked: "bg-[var(--rfz-destructive)] opacity-70",
};

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "AG";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

/**
 * Displays an MCP agent profile avatar requested from the Referenzo server
 * (or a custom avatar URL). Visual logos describe the client harness only
 * and never represent verified agent authentication.
 */
export function AgentAvatar({
  name,
  iconUrl,
  avatarUrl,
  catalogSlug,
  status,
  size = "default",
  className,
}: AgentAvatarProps) {
  const resolvedSrc =
    avatarUrl || iconUrl || (catalogSlug ? `/api/v1/agent-catalog/${catalogSlug}/icon` : undefined);

  return (
    <span className={cn("relative inline-flex shrink-0", className)}>
      <Avatar
        className={cn(
          sizeClasses[size],
          "border border-[var(--rfz-border)] bg-[var(--rfz-surface-elevated)]",
        )}
      >
        {resolvedSrc && (
          <AvatarImage
            src={resolvedSrc}
            alt={name}
            className="object-contain p-1.5"
            loading="lazy"
          />
        )}
        <AvatarFallback className="bg-[var(--rfz-surface-secondary)] text-[10px] font-medium text-[var(--rfz-fg-secondary)]">
          {getInitials(name)}
        </AvatarFallback>
      </Avatar>
      {status && (
        <span
          aria-label={`Status: ${status}`}
          className={cn(
            "absolute -bottom-0.5 -right-0.5 size-2.5 rounded-full border-2 border-[var(--rfz-surface-primary)]",
            statusDotClasses[status],
          )}
        />
      )}
    </span>
  );
}
