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
  active: "bg-[var(--md-sys-color-success)]",
  processing: "bg-[var(--md-sys-color-info)] animate-pulse",
  idle: "bg-[var(--md-sys-color-outline)]",
  disconnected: "bg-[var(--md-sys-color-outline)] opacity-60",
  error: "bg-[var(--md-sys-color-error)]",
  revoked: "bg-[var(--md-sys-color-error)] opacity-70",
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
          "border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-high)]",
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
        <AvatarFallback className="bg-[var(--md-sys-color-primary-container)] text-[10px] font-semibold text-[var(--md-sys-color-on-primary-container)]">
          {getInitials(name)}
        </AvatarFallback>
      </Avatar>
      {status && (
        <span
          aria-label={`Status: ${status}`}
          className={cn(
            "absolute -bottom-0.5 -right-0.5 size-2.5 rounded-[var(--md-sys-shape-corner-full)] border-2 border-[var(--md-sys-color-surface)]",
            statusDotClasses[status],
          )}
        />
      )}
    </span>
  );
}
