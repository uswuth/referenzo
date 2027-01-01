import { Search } from "lucide-react";
import { useMemo, useState } from "react";
import { MCPAgentAvatar, MCPAgentStatus } from "@/components/mcp";
import { ExpressiveBadge, ExpressiveButton } from "@/components/expressive";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import type { RegisteredAgent } from "@/lib/observatoryApi";
import { cn } from "@/lib/utils";
import {
  agentConnectionStatus,
  formatRelativeTime,
  toClientIdentity,
} from "./observatoryHelpers";

type StatusFilter = "all" | "connected" | "disconnected" | "revoked";

interface ObservatoryAgentsViewProps {
  agents: RegisteredAgent[];
  isLoading: boolean;
  error: Error | null;
  selectedAgentId?: string;
  onSelectAgent: (agent: RegisteredAgent) => void;
}

export function ObservatoryAgentsView({
  agents,
  isLoading,
  error,
  selectedAgentId,
  onSelectAgent,
}: ObservatoryAgentsViewProps) {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const debouncedSearch = useDebouncedValue(search);

  const filtered = useMemo(() => {
    const q = debouncedSearch.trim().toLowerCase();
    return agents.filter((agent) => {
      if (statusFilter === "connected" && !(agent.connected || agent.active_connections > 0)) {
        return false;
      }
      if (statusFilter === "disconnected" && (agent.connected || agent.active_connections > 0 || agent.status === "revoked")) {
        return false;
      }
      if (statusFilter === "revoked" && agent.status !== "revoked") {
        return false;
      }
      if (!q) return true;
      return (
        agent.name.toLowerCase().includes(q) ||
        (agent.canonical_name ?? "").toLowerCase().includes(q) ||
        (agent.vendor ?? "").toLowerCase().includes(q) ||
        (agent.latest_client_name ?? "").toLowerCase().includes(q)
      );
    });
  }, [agents, debouncedSearch, statusFilter]);

  if (isLoading) {
    return (
      <div className="rounded-[var(--md-sys-shape-corner-large)] border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-low)] p-6 font-mono text-xs text-[var(--md-sys-color-on-surface-variant)]">
        Loading registered MCP agents…
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-[var(--md-sys-shape-corner-large)] border border-[var(--md-sys-color-error)] bg-[var(--md-sys-color-surface-container-low)] p-4 text-xs text-[var(--md-sys-color-error)]">
        Failed to load agents: {error.message}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[200px] flex-1">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--md-sys-color-on-surface-variant)]"
            aria-hidden="true"
          />
          <input
            id="observatory-agents-search"
            name="observatory_agents_search"
            type="search"
            autoComplete="off"
            aria-label="Filter agents"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search agents, vendors, or declared clients…"
            className="m3-shape-field h-9 w-full bg-[var(--md-sys-color-surface-container-low)] pr-3 pl-9 text-xs text-[var(--md-sys-color-on-surface)] placeholder:text-[var(--md-sys-color-on-surface-variant)] ring-1 ring-[var(--md-sys-color-outline-variant)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--md-sys-color-focus-ring)]"
          />
        </div>
        <div className="flex items-center gap-1">
          {(["all", "connected", "disconnected", "revoked"] as const).map((filter) => (
            <ExpressiveButton
              key={filter}
              type="button"
              size="sm"
              variant={statusFilter === filter ? "filled" : "text"}
              onClick={() => setStatusFilter(filter)}
              className="capitalize"
            >
              {filter}
            </ExpressiveButton>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-[var(--md-sys-shape-corner-large)] border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-low)] p-8 text-center">
          <p className="text-sm font-medium text-[var(--md-sys-color-on-surface)]">No matching agents</p>
          <p className="mt-1 text-xs text-[var(--md-sys-color-on-surface-variant)]">
            {agents.length === 0
              ? "Register an MCP agent in this workspace to issue an rfz_mcp_* credential."
              : "Adjust your search or connection status filter."}
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-[var(--md-sys-shape-corner-large)] border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-low)]">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-[var(--md-sys-color-outline-variant)] text-[var(--md-sys-color-on-surface-variant)]">
                <th className="px-3 py-2 font-medium">Agent</th>
                <th className="px-3 py-2 font-medium">Status</th>
                <th className="px-3 py-2 font-medium">Active Sessions</th>
                <th className="px-3 py-2 font-medium">Declared Client</th>
                <th className="px-3 py-2 font-medium">Last Activity</th>
                <th className="px-3 py-2 font-medium">Transport</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--md-sys-color-outline-variant)]">
              {filtered.map((agent) => {
                const selected = selectedAgentId === agent.id;
                const connStatus = agentConnectionStatus(agent);
                return (
                  <tr
                    key={agent.id}
                    onClick={() => onSelectAgent(agent)}
                    className={cn(
                      "cursor-pointer transition-colors hover:bg-[var(--md-sys-color-surface-container-high)]",
                      selected && "bg-[var(--md-sys-color-secondary-container)]",
                    )}
                  >
                    <td className="px-3 py-2.5">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <MCPAgentAvatar client={toClientIdentity(agent)} size="sm" />
                        <div className="min-w-0">
                          <div className="truncate font-medium text-[var(--md-sys-color-on-surface)]">
                            {agent.name}
                          </div>
                          <div className="truncate text-[11px] text-[var(--md-sys-color-on-surface-variant)]">
                            {agent.vendor || agent.canonical_name || agent.category}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-2.5">
                      <MCPAgentStatus
                        status={connStatus}
                        className="motion-reduce:[&_span]:animate-none"
                      />
                    </td>
                    <td className="px-3 py-2.5 font-mono">
                      <ExpressiveBadge tone={agent.active_connections > 0 ? "success" : "neutral"}>
                        {agent.active_connections}
                      </ExpressiveBadge>
                    </td>
                    <td className="px-3 py-2.5 text-[var(--md-sys-color-on-surface-variant)]">
                      {agent.latest_client_name ? (
                        <span className="font-mono text-[11px]">
                          {agent.latest_client_name}
                          {agent.latest_client_version ? ` v${agent.latest_client_version}` : ""}
                        </span>
                      ) : (
                        <span className="text-[var(--md-sys-color-on-surface-variant)]">None declared</span>
                      )}
                    </td>
                    <td className="px-3 py-2.5 font-mono text-[11px] text-[var(--md-sys-color-on-surface-variant)]">
                      {formatRelativeTime(agent.last_activity_at ?? agent.last_connected_at)}
                    </td>
                    <td className="px-3 py-2.5 font-mono text-[11px] text-[var(--md-sys-color-on-surface-variant)]">
                      {agent.transport}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
