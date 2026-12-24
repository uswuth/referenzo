import { useQuery } from "@tanstack/react-query";
import { MCPAgentProfile } from "@/components/mcp";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { observatoryApi, type RegisteredAgent } from "@/lib/observatoryApi";
import {
  agentConnectionStatus,
  formatRelativeTime,
  formatTimestamp,
  outcomeBadgeVariant,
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
      <div className="rounded-[var(--rfz-radius-panel)] border border-[var(--rfz-border)] bg-[var(--rfz-surface-primary)] p-8 text-center">
        <p className="text-sm font-medium text-[var(--rfz-fg)]">Select an agent</p>
        <p className="mt-1 text-xs text-[var(--rfz-fg-muted)]">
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
        <section className="rounded-[var(--rfz-radius-panel)] border border-[var(--rfz-border)] bg-[var(--rfz-surface-primary)] p-[var(--rfz-panel-padding)]">
          <div className="mb-2 flex items-center justify-between">
            <h4 className="text-xs font-semibold uppercase tracking-wide text-[var(--rfz-fg-muted)]">
              Verified Identity
            </h4>
            <Badge variant="success">Server-observed</Badge>
          </div>
          <dl className="space-y-1.5 text-xs">
            <div className="flex justify-between gap-2">
              <dt className="text-[var(--rfz-fg-subtle)]">Agent ID</dt>
              <dd className="truncate font-mono text-[var(--rfz-fg)]">{agent.id}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-[var(--rfz-fg-subtle)]">Credential Prefix</dt>
              <dd className="font-mono text-[var(--rfz-fg)]">{agent.key_prefix || "Revoked"}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-[var(--rfz-fg-subtle)]">Transport</dt>
              <dd className="font-mono text-[var(--rfz-fg)]">{agent.transport}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-[var(--rfz-fg-subtle)]">Network (approx.)</dt>
              <dd className="truncate font-mono text-[var(--rfz-fg-muted)]">
                {latestConn?.remote_addr || "Not observed"}
              </dd>
            </div>
          </dl>
          <Separator className="my-3" />
          <div>
            <p className="mb-1.5 text-[11px] font-medium text-[var(--rfz-fg-subtle)]">
              Permission Scopes
            </p>
            <div className="flex flex-wrap gap-1">
              {agent.scopes.length > 0 ? (
                agent.scopes.map((scope) => (
                  <Badge key={scope} className="font-mono text-[10px]">
                    {scope}
                  </Badge>
                ))
              ) : (
                <span className="text-xs text-[var(--rfz-fg-muted)]">No scopes granted</span>
              )}
            </div>
          </div>
        </section>

        <section className="rounded-[var(--rfz-radius-panel)] border border-[var(--rfz-border)] bg-[var(--rfz-surface-primary)] p-[var(--rfz-panel-padding)]">
          <div className="mb-2 flex items-center justify-between">
            <h4 className="text-xs font-semibold uppercase tracking-wide text-[var(--rfz-fg-muted)]">
              Declared Client Metadata
            </h4>
            <Badge variant="warning">Self-reported</Badge>
          </div>
          <dl className="space-y-1.5 text-xs">
            <div className="flex justify-between gap-2">
              <dt className="text-[var(--rfz-fg-subtle)]">Client Name</dt>
              <dd className="truncate font-mono text-[var(--rfz-fg)]">
                {latestConn?.client_name || "—"}
              </dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-[var(--rfz-fg-subtle)]">Client Version</dt>
              <dd className="font-mono text-[var(--rfz-fg)]">
                {latestConn?.client_version || "—"}
              </dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-[var(--rfz-fg-subtle)]">Protocol</dt>
              <dd className="font-mono text-[var(--rfz-fg)]">
                {latestConn?.protocol_version || "—"}
              </dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-[var(--rfz-fg-subtle)]">User Agent</dt>
              <dd className="truncate font-mono text-[var(--rfz-fg-muted)]">
                {latestConn?.user_agent || "—"}
              </dd>
            </div>
          </dl>
          <p className="mt-3 text-[11px] text-[var(--rfz-fg-subtle)]">
            Client-declared fields are display metadata only and never prove agent authenticity. Network addresses are approximate.
          </p>
        </section>
      </div>

      <section className="rounded-[var(--rfz-radius-panel)] border border-[var(--rfz-border)] bg-[var(--rfz-surface-primary)] p-[var(--rfz-panel-padding)]">
        <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-[var(--rfz-fg-muted)]">
          Connections ({connections.length})
        </h4>
        {connections.length === 0 ? (
          <p className="text-xs text-[var(--rfz-fg-muted)]">No connections recorded yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--rfz-border)] text-[var(--rfz-fg-subtle)]">
                  <th className="py-1.5 pr-3 font-medium">Status</th>
                  <th className="py-1.5 pr-3 font-medium">Session</th>
                  <th className="py-1.5 pr-3 font-medium">Client</th>
                  <th className="py-1.5 pr-3 font-medium">Connected</th>
                  <th className="py-1.5 pr-3 font-medium">Last Activity</th>
                  <th className="py-1.5 font-medium">Reason</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--rfz-border-subtle)] font-mono text-[11px]">
                {connections.map((conn) => (
                  <tr key={conn.id}>
                    <td className="py-1.5 pr-3">
                      <Badge
                        variant={
                          conn.status === "initialized" || conn.status === "connecting"
                            ? "success"
                            : conn.status === "failed"
                              ? "destructive"
                              : "default"
                        }
                      >
                        {conn.status}
                      </Badge>
                    </td>
                    <td className="py-1.5 pr-3 text-[var(--rfz-fg-muted)]">
                      {conn.session_id.slice(0, 12)}
                    </td>
                    <td className="py-1.5 pr-3 text-[var(--rfz-fg)]">
                      {conn.client_name || "—"}
                    </td>
                    <td className="py-1.5 pr-3 text-[var(--rfz-fg-muted)]">
                      {formatRelativeTime(conn.connected_at)}
                    </td>
                    <td className="py-1.5 pr-3 text-[var(--rfz-fg-muted)]">
                      {formatRelativeTime(conn.last_activity_at)}
                    </td>
                    <td className="py-1.5 text-[var(--rfz-fg-subtle)]">
                      {conn.disconnect_reason || conn.error_message || "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="rounded-[var(--rfz-radius-panel)] border border-[var(--rfz-border)] bg-[var(--rfz-surface-primary)] p-[var(--rfz-panel-padding)]">
        <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-[var(--rfz-fg-muted)]">
          Recent Timeline ({activity.length})
        </h4>
        {activity.length === 0 ? (
          <p className="text-xs text-[var(--rfz-fg-muted)]">No activity events recorded for this agent.</p>
        ) : (
          <div className="divide-y divide-[var(--rfz-border-subtle)] text-xs">
            {activity.map((evt) => (
              <div key={evt.id} className="flex items-center justify-between gap-2 py-2">
                <div className="min-w-0">
                  <span className="font-mono text-[11px] text-[var(--rfz-primary)]">
                    {evt.tool_name || evt.method}
                  </span>{" "}
                  <Badge variant={outcomeBadgeVariant(evt.outcome)}>{evt.outcome}</Badge>
                  {evt.error_message ? (
                    <p className="mt-0.5 font-mono text-[11px] text-[var(--rfz-destructive)]">
                      {evt.error_message}
                    </p>
                  ) : null}
                </div>
                <span className="shrink-0 font-mono text-[11px] text-[var(--rfz-fg-subtle)]">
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
