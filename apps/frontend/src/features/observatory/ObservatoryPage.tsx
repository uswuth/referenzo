import { useInfiniteQuery, useQuery, useQueryClient } from "@tanstack/react-query";
import { Radio } from "lucide-react";
import { useCallback, useMemo, useState } from "react";
import { ExpressiveBadge, ExpressiveCard } from "@/components/expressive";
import { useWorkspacesQuery } from "@/hooks/workspaces/useWorkspaces";
import {
  observatoryApi,
  type ActivityQueryFilters,
  type RegisteredAgent,
} from "@/lib/observatoryApi";
import { ObservatoryActivityView } from "./ObservatoryActivityView";
import { ObservatoryAgentDetailsView } from "./ObservatoryAgentDetailsView";
import { ObservatoryAgentsView } from "./ObservatoryAgentsView";
import { ObservatoryConnectionSection } from "./ObservatoryConnectionSection";
import { useObservatoryStream } from "./useObservatoryStream";

type ObservatoryTab = "agents" | "activity" | "details";

export function ObservatoryPage() {
  const queryClient = useQueryClient();
  const [selectedWorkspaceId, setSelectedWorkspaceId] = useState<string>("");
  const [selectedAgentId, setSelectedAgentId] = useState<string>("");
  const [activeSubTab, setActiveSubTab] = useState<ObservatoryTab>("agents");
  const [activityFilters, setActivityFilters] = useState<Omit<ActivityQueryFilters, "cursor">>({});

  const workspacesQuery = useWorkspacesQuery();

  const workspaces = workspacesQuery.data ?? [];
  const activeWorkspaceId = selectedWorkspaceId || workspaces[0]?.id || "";

  const agentsQuery = useQuery({
    queryKey: ["observatory", "agents", activeWorkspaceId],
    queryFn: ({ signal }) => observatoryApi.listAgents(activeWorkspaceId, { signal }),
    enabled: Boolean(activeWorkspaceId),
  });

  const summaryQuery = useQuery({
    queryKey: ["observatory", "summary", activeWorkspaceId],
    queryFn: ({ signal }) => observatoryApi.getSummary(activeWorkspaceId, { signal }),
    enabled: Boolean(activeWorkspaceId),
  });

  const activityQuery = useInfiniteQuery({
    queryKey: ["observatory", "activity", activeWorkspaceId, activityFilters],
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam, signal }) =>
      observatoryApi.listWorkspaceActivity(
        activeWorkspaceId,
        {
          ...activityFilters,
          cursor: pageParam,
          limit: 50,
        },
        { signal },
      ),
    getNextPageParam: (lastPage) => (lastPage.has_more ? lastPage.next_cursor : undefined),
    enabled: Boolean(activeWorkspaceId),
  });

  const handleLifecycleEvent = useCallback(() => {
    if (!activeWorkspaceId) return;
    void queryClient.invalidateQueries({ queryKey: ["observatory", "agents", activeWorkspaceId] });
    void queryClient.invalidateQueries({ queryKey: ["observatory", "summary", activeWorkspaceId] });
  }, [queryClient, activeWorkspaceId]);

  const stream = useObservatoryStream(activeWorkspaceId || undefined, handleLifecycleEvent);

  const agents = agentsQuery.data ?? [];
  const selectedAgent = useMemo<RegisteredAgent | null>(
    () => agents.find((a) => a.id === selectedAgentId) ?? agents[0] ?? null,
    [agents, selectedAgentId],
  );

  const persistedEvents = useMemo(
    () => activityQuery.data?.pages.flatMap((page) => page.items) ?? [],
    [activityQuery.data],
  );

  const summary = summaryQuery.data;

  const streamBadgeTone =
    stream.status === "live"
      ? "success"
      : stream.status === "reconnecting" || stream.status === "connecting"
        ? "warning"
        : "neutral";

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="space-y-1">
          <h1 className="m3-type-headline-large text-[var(--md-sys-color-on-surface)]">
            MCP Observatory
          </h1>
          <p className="m3-type-body-medium text-[var(--md-sys-color-on-surface-variant)]">
            Live MCP connections, persisted request history, and verified agent identity.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {workspaces.length > 0 ? (
            <select
              id="observatory-workspace-select"
              name="observatory_workspace_select"
              aria-label="Select workspace"
              value={activeWorkspaceId}
              onChange={(e) => {
                setSelectedWorkspaceId(e.target.value);
                setSelectedAgentId("");
              }}
              className="m3-shape-field h-9 bg-[var(--md-sys-color-surface-container-low)] px-3 text-xs font-medium text-[var(--md-sys-color-on-surface)] ring-1 ring-[var(--md-sys-color-outline-variant)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--md-sys-color-focus-ring)]"
            >
              {workspaces.map((ws) => (
                <option key={ws.id} value={ws.id}>
                  {ws.name}
                </option>
              ))}
            </select>
          ) : null}

          <ExpressiveBadge tone={streamBadgeTone} className="gap-1.5">
            <Radio className="h-3 w-3" aria-hidden="true" />
            SSE: {stream.status}
          </ExpressiveBadge>
        </div>
      </div>

      {workspacesQuery.error ? (
        <ExpressiveCard
          surface="low"
          radius="expressive"
          className="border border-[var(--md-sys-color-error)]/40 p-6 text-center"
        >
          <p className="text-sm font-medium text-[var(--md-sys-color-error)]">
            Failed to load workspaces
          </p>
          <p className="mt-1 font-mono text-xs text-[var(--md-sys-color-on-surface-variant)]">
            {workspacesQuery.error instanceof Error
              ? workspacesQuery.error.message
              : "Unexpected error"}
          </p>
        </ExpressiveCard>
      ) : workspacesQuery.isLoading ? (
        <ExpressiveCard surface="low" radius="expressive" className="p-8 text-center font-mono text-xs text-[var(--md-sys-color-on-surface-variant)]">
          Loading workspaces…
        </ExpressiveCard>
      ) : workspaces.length === 0 ? (
        <ExpressiveCard surface="low" radius="expressive" className="p-8 text-center">
          <p className="text-sm font-medium text-[var(--md-sys-color-on-surface)]">No workspaces yet</p>
          <p className="mt-1 text-xs text-[var(--md-sys-color-on-surface-variant)]">
            Create a workspace to register MCP agents and monitor live connections.
          </p>
        </ExpressiveCard>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
            {[
              { label: "Registered", value: summary?.registered_agents ?? 0 },
              { label: "Connected", value: summary?.connected_agents ?? 0 },
              { label: "Active Sessions", value: summary?.active_connections ?? 0 },
              { label: "Requests (24h)", value: summary?.total_requests_24h ?? 0 },
              { label: "Errors (24h)", value: summary?.error_count_24h ?? 0 },
            ].map((stat) => (
              <ExpressiveCard key={stat.label} surface="low" radius="default" className="px-4 py-3">
                <p className="text-[11px] font-medium text-[var(--md-sys-color-on-surface-variant)]">
                  {stat.label}
                </p>
                <p className="mt-0.5 font-mono text-xl font-bold tabular-nums text-[var(--md-sys-color-on-surface)]">
                  {stat.value}
                </p>
              </ExpressiveCard>
            ))}
          </div>

          <ObservatoryConnectionSection
            agents={agents}
            activeConnections={summary?.active_connections ?? 0}
          />

          <div className="space-y-4">
            <div role="tablist" aria-label="Observatory views" className="inline-flex flex-wrap items-center gap-1">
              {(
                [
                  { id: "agents", label: `Agents (${agents.length})` },
                  { id: "activity", label: `Live Activity (${stream.liveEvents.length + persistedEvents.length})` },
                  { id: "details", label: "Agent Details" },
                ] as const
              ).map((tab) => {
                const active = activeSubTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setActiveSubTab(tab.id)}
                    className={`h-10 cursor-pointer px-4 text-xs font-bold transition-[background-color,color,border-radius,transform] duration-[var(--md-sys-motion-duration-short)] ease-[var(--md-sys-ease-shape)] active:scale-[0.96] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--md-sys-color-focus-ring)] ${
                      active
                        ? "rounded-[var(--md-sys-shape-corner-full)] bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)]"
                        : "rounded-[12px] bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface-variant)] hover:bg-[var(--md-sys-color-surface-container-highest)] hover:text-[var(--md-sys-color-on-surface)]"
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            {activeSubTab === "agents" ? (
              <ObservatoryAgentsView
                agents={agents}
                isLoading={agentsQuery.isLoading}
                error={agentsQuery.error instanceof Error ? agentsQuery.error : null}
                selectedAgentId={selectedAgent?.id}
                onSelectAgent={(agent) => {
                  setSelectedAgentId(agent.id);
                  setActiveSubTab("details");
                }}
              />
            ) : null}

            {activeSubTab === "activity" ? (
              <ObservatoryActivityView
                agents={agents}
                persistedEvents={persistedEvents}
                liveEvents={stream.liveEvents}
                isLoading={activityQuery.isLoading}
                error={activityQuery.error instanceof Error ? activityQuery.error : null}
                hasMore={Boolean(activityQuery.hasNextPage)}
                isLoadingMore={activityQuery.isFetchingNextPage}
                onLoadMore={() => void activityQuery.fetchNextPage()}
                onFilterChange={(next) => setActivityFilters(next)}
              />
            ) : null}

            {activeSubTab === "details" ? (
              <ObservatoryAgentDetailsView
                workspaceId={activeWorkspaceId}
                agent={selectedAgent}
              />
            ) : null}
          </div>
        </>
      )}
    </div>
  );
}
