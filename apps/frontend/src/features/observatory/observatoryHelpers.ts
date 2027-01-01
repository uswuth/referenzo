import type { MCPClientIdentity, MCPConnectionStatus } from "@/lib/mcpIdentity";
import type { RegisteredAgent, RequestOutcome } from "@/lib/observatoryApi";

export function toClientIdentity(agent: RegisteredAgent): MCPClientIdentity {
  return {
    id: agent.id,
    name: agent.latest_client_name || agent.canonical_name || agent.name,
    title: agent.name,
    version: agent.latest_client_version,
    icons: agent.icon_url
      ? [{ src: agent.icon_url }]
      : agent.avatar_url
        ? [{ src: agent.avatar_url }]
        : undefined,
    identitySource: agent.icon_url
      ? "icon-catalog"
      : agent.avatar_url
        ? "mcp-client-icon"
        : "mcp-client-info",
  };
}

export function agentConnectionStatus(agent: RegisteredAgent): MCPConnectionStatus {
  if (agent.connected || agent.active_connections > 0) return "connected";
  if (agent.status === "error") return "error";
  if (agent.status === "revoked") return "error";
  return "disconnected";
}

export function outcomeBadgeVariant(
  outcome: RequestOutcome,
): "success" | "warning" | "destructive" | "info" | "default" {
  switch (outcome) {
    case "succeeded":
      return "success";
    case "failed":
    case "rejected":
      return "destructive";
    case "cancelled":
      return "warning";
    case "executing":
    case "requested":
      return "info";
    default:
      return "default";
  }
}

export function outcomeBadgeTone(
  outcome: RequestOutcome,
): "success" | "warning" | "error" | "info" | "neutral" {
  switch (outcome) {
    case "succeeded":
      return "success";
    case "failed":
    case "rejected":
      return "error";
    case "cancelled":
      return "warning";
    case "executing":
    case "requested":
      return "info";
    default:
      return "neutral";
  }
}

export function formatRelativeTime(iso?: string | null): string {
  if (!iso) return "Never";
  const ts = new Date(iso).getTime();
  if (Number.isNaN(ts)) return "—";
  const diffSec = Math.floor((Date.now() - ts) / 1000);
  if (diffSec < 5) return "just now";
  if (diffSec < 60) return `${diffSec}s ago`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  return new Date(iso).toLocaleDateString();
}

export function formatTimestamp(iso?: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleTimeString([], { hour12: false, hour: "2-digit", minute: "2-digit", second: "2-digit" });
}
