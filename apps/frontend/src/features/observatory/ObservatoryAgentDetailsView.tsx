import { useQuery } from "@tanstack/react-query";
import { MCPAgentProfile } from "@/components/mcp";
import { ExpressiveBadge } from "@/components/expressive";
import { observatoryApi, type RegisteredAgent } from "@/lib/observatoryApi";
import {
  agentConnectionStatus,
  formatRelativeTime,
  formatTimestamp,
  outcomeBadgeTone,
  toClientIdentity,
} from "./observatoryHelpers";

interface ObservatoryAgentDetailsViewProps {
  workspaceId: string;
  agent: RegisteredAgent | null;
}

export function ObservatoryAgentDetailsView({
  workspaceId,
  agent,
}: ObservatoryAgentDetailsViewProps) {
  const agentId = agent?.id;

  const summaryQuery = useQuery({
    queryKey: ["observatory", "agent-summary", workspaceId, agentId],
    queryFn: ({ signal }) => observatoryApi.getAgentSummary(workspaceId, agentId!, { signal }),
    enabled: Boolean(workspaceId && agentId),
  });

  const connectionsQuery = useQuery({
    queryKey: ["observatory", "agent-connections", workspaceId, agentId],
    queryFn: ({ signal }) =>
      observatoryApi.listAgentConnections(workspaceId, agentId!, 25, { signal }),
    enabled: Boolean(workspaceId && agentId),
  });

  const activityQuery = useQuery({
    queryKey: ["observatory", "agent-activity", workspaceId, agentId],
    queryFn: ({ signal }) =>
      observatoryApi.listAgentActivity(workspaceId, agentId!, { limit: 25 }, { signal }),
    enabled: Boolean(workspaceId && agentId),
  });

  if (!agent) {
    return (
      <div className="rounded-[var(--md-sys-shape-corner-large)] border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-low)] p-8 text-center">
        <p className="text-sm font-medium text-[var(--md-sys-color-on-surface)]">Select an agent</p>
        <p className="mt-1 text-xs text-[var(--md-sys-color-on-surface-variant)]">
          Choose an agent from the Agents tab to inspect its verified identity, connections, scopes, and activity timeline.
        </p>
      </div>
    );
  }

  const connections = connectionsQuery.data ?? [];
  const latestConn = connections[0];
  const activity = activityQuery.data?.items ?? [];
  const summary = summaryQuery.data;

  return (
    <div className="space-y-4">
      <MCPAgentProfile
        variant="expanded"
        client={toClientIdentity(agent)}
        status={agentConnectionStatus(agent)}
        activity={
          summary
            ? `${summary.active_connections} active · ${summary.total_requests} total requests · avg ${summary.avg_duration_ms.toFixed(1)}ms`
            : undefined
        }
      />

      <div className="grid gap-3 md:grid-cols-2">
        <section className="rounded-[var(--md-sys-shape-corner-large)] border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-low)] p-[var(--md-sys-space-4)]">
          <div className="mb-2 flex items-center justify-between">
            <h4 className="text-xs font-semibold uppercase tracking-wide text-[var(--md-sys-color-on-surface-variant)]">
              Verified Identity
            </h4>
            <ExpressiveBadge tone="success">Server-observed</ExpressiveBadge>
          </div>
          <dl className="space-y-1.5 text-xs">
            <div className="flex justify-between gap-2">
              <dt className="text-[var(--md-sys-color-on-surface-variant)]">Agent ID</dt>
              <dd className="truncate font-mono text-[var(--md-sys-color-on-surface)]">{agent.id}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-[var(--md-sys-color-on-surface-variant)]">Credential Prefix</dt>
              <dd className="font-mono text-[var(--md-sys-color-on-surface)]">{agent.key_prefix || "Revoked"}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-[var(--md-sys-color-on-surface-variant)]">Transport</dt>
              <dd className="font-mono text-[var(--md-sys-color-on-surface)]">{agent.transport}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-[var(--md-sys-color-on-surface-variant)]">Network (approx.)</dt>
              <dd className="truncate font-mono text-[var(--md-sys-color-on-surface-variant)]">
                {latestConn?.remote_addr || "Not observed"}
              </dd>
            </div>
          </dl>
          <div className="my-3 h-px bg-[var(--md-sys-color-outline-variant)]/60" />
          <div>
            <p className="mb-1.5 text-[11px] font-medium text-[var(--md-sys-color-on-surface-variant)]">
              Permission Scopes
            </p>
            <div className="flex flex-wrap gap-1">
              {agent.scopes.length > 0 ? (
                agent.scopes.map((scope) => (
                  <ExpressiveBadge key={scope} className="font-mono text-[10px]">
                    {scope}
                  </ExpressiveBadge>
                ))
              ) : (
                <span className="text-xs text-[var(--md-sys-color-on-surface-variant)]">No scopes granted</span>
              )}
            </div>
          </div>
        </section>

        <section className="rounded-[var(--md-sys-shape-corner-large)] border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-low)] p-[var(--md-sys-space-4)]">
          <div className="mb-2 flex items-center justify-between">
            <h4 className="text-xs font-semibold uppercase tracking-wide text-[var(--md-sys-color-on-surface-variant)]">
              Declared Client Metadata
            </h4>
            <ExpressiveBadge tone="warning">Self-reported</ExpressiveBadge>
          </div>
          <dl className="space-y-1.5 text-xs">
            <div className="flex justify-between gap-2">
              <dt className="text-[var(--md-sys-color-on-surface-variant)]">Client Name</dt>
              <dd className="truncate font-mono text-[var(--md-sys-color-on-surface)]">
                {latestConn?.client_name || "—"}
              </dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-[var(--md-sys-color-on-surface-variant)]">Client Version</dt>
              <dd className="font-mono text-[var(--md-sys-color-on-surface)]">
                {latestConn?.client_version || "—"}
              </dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-[var(--md-sys-color-on-surface-variant)]">Protocol</dt>
              <dd className="font-mono text-[var(--md-sys-color-on-surface)]">
                {latestConn?.protocol_version || "—"}
              </dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-[var(--md-sys-color-on-surface-variant)]">User Agent</dt>
              <dd className="truncate font-mono text-[var(--md-sys-color-on-surface-variant)]">
                {latestConn?.user_agent || "—"}
              </dd>
            </div>
          </dl>
          <p className="mt-3 text-[11px] text-[var(--md-sys-color-on-surface-variant)]">
            Client-declared fields are display metadata only and never prove agent authenticity. Network addresses are approximate.
          </p>
        </section>
      </div>

      <section className="rounded-[var(--md-sys-shape-corner-large)] border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-low)] p-[var(--md-sys-space-4)]">
        <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-[var(--md-sys-color-on-surface-variant)]">
          Connections ({connections.length})
        </h4>
        {connections.length === 0 ? (
          <p className="text-xs text-[var(--md-sys-color-on-surface-variant)]">No connections recorded yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--md-sys-color-outline-variant)] text-[var(--md-sys-color-on-surface-variant)]">
                  <th className="py-1.5 pr-3 font-medium">Status</th>
                  <th className="py-1.5 pr-3 font-medium">Session</th>
                  <th className="py-1.5 pr-3 font-medium">Client</th>
                  <th className="py-1.5 pr-3 font-medium">Connected</th>
                  <th className="py-1.5 pr-3 font-medium">Last Activity</th>
                  <th className="py-1.5 font-medium">Reason</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--md-sys-color-outline-variant)] font-mono text-[11px]">
                {connections.map((conn) => (
                  <tr key={conn.id}>
                    <td className="py-1.5 pr-3">
                      <ExpressiveBadge
                        tone={
                          conn.status === "initialized" || conn.status === "connecting"
                            ? "success"
                            : conn.status === "failed"
                              ? "error"
                              : "neutral"
                        }
                      >
                        {conn.status}
                      </ExpressiveBadge>
                    </td>
                    <td className="py-1.5 pr-3 text-[var(--md-sys-color-on-surface-variant)]">
                      {conn.session_id.slice(0, 12)}
                    </td>
                    <td className="py-1.5 pr-3 text-[var(--md-sys-color-on-surface)]">
                      {conn.client_name || "—"}
                    </td>
                    <td className="py-1.5 pr-3 text-[var(--md-sys-color-on-surface-variant)]">
                      {formatRelativeTime(conn.connected_at)}
                    </td>
                    <td className="py-1.5 pr-3 text-[var(--md-sys-color-on-surface-variant)]">
                      {formatRelativeTime(conn.last_activity_at)}
                    </td>
                    <td className="py-1.5 text-[var(--md-sys-color-on-surface-variant)]">
                      {conn.disconnect_reason || conn.error_message || "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="rounded-[var(--md-sys-shape-corner-large)] border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-low)] p-[var(--md-sys-space-4)]">
        <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-[var(--md-sys-color-on-surface-variant)]">
          Recent Timeline ({activity.length})
        </h4>
        {activity.length === 0 ? (
          <p className="text-xs text-[var(--md-sys-color-on-surface-variant)]">No activity events recorded for this agent.</p>
        ) : (
          <div className="divide-y divide-[var(--md-sys-color-outline-variant)] text-xs">
            {activity.map((evt) => (
              <div key={evt.id} className="flex items-center justify-between gap-2 py-2">
                <div className="min-w-0">
                  <span className="font-mono text-[11px] text-[var(--md-sys-color-primary)]">
                    {evt.tool_name || evt.method}
                  </span>{" "}
                  <ExpressiveBadge tone={outcomeBadgeTone(evt.outcome)}>{evt.outcome}</ExpressiveBadge>
                  {evt.error_message ? (
                    <p className="mt-0.5 font-mono text-[11px] text-[var(--md-sys-color-error)]">
                      {evt.error_message}
                    </p>
                  ) : null}
                </div>
                <span className="shrink-0 font-mono text-[11px] text-[var(--md-sys-color-on-surface-variant)]">
                  {evt.duration_ms > 0 ? `${evt.duration_ms}ms · ` : ""}
                  {formatTimestamp(evt.started_at)}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
