import { useInfiniteQuery, useQuery, useQueryClient } from "@tanstack/react-query";
import { Radio, RefreshCw } from "lucide-react";
import { useCallback, useMemo, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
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

  const workspacesQuery = useQuery({
    queryKey: ["workspaces"],
    queryFn: ({ signal }) => observatoryApi.listWorkspaces({ signal }),
    staleTime: 5 * 60 * 1000,
  });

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

  const streamBadgeVariant =
    stream.status === "live"
      ? "success"
      : stream.status === "reconnecting" || stream.status === "connecting"
        ? "warning"
        : "default";

  const handleRefresh = () => {
    if (!activeWorkspaceId) return;
    void agentsQuery.refetch();
    void summaryQuery.refetch();
    void activityQuery.refetch();
  };

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold text-[var(--md-sys-color-on-surface)]">MCP Observatory</h2>
          <p className="text-sm text-[var(--md-sys-color-on-surface-variant)]">
            Live MCP connections, persisted request history, and verified agent identity.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {workspaces.length > 0 ? (
            <select
              aria-label="Select workspace"
              value={activeWorkspaceId}
              onChange={(e) => {
                setSelectedWorkspaceId(e.target.value);
                setSelectedAgentId("");
              }}
              className="h-8 rounded-[var(--md-sys-shape-corner-small)] border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-low)] px-2.5 text-xs text-[var(--md-sys-color-on-surface)]"
            >
              {workspaces.map((ws) => (
                <option key={ws.id} value={ws.id}>
                  {ws.name}
                </option>
              ))}
            </select>
          ) : null}

          <Badge variant={streamBadgeVariant} className="gap-1.5">
            <Radio className="h-3 w-3" />
            SSE: {stream.status}
          </Badge>

          <Button variant="secondary" size="sm" onClick={handleRefresh} disabled={!activeWorkspaceId}>
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </Button>
        </div>
      </div>

      {workspacesQuery.error ? (
        <div className="rounded-[var(--md-sys-shape-corner-large)] border border-[var(--md-sys-color-error)]/40 bg-[var(--md-sys-color-surface-container-low)] p-6 text-center">
          <p className="text-sm font-medium text-[var(--md-sys-color-error)]">
            Failed to load workspaces
          </p>
          <p className="mt-1 font-mono text-xs text-[var(--md-sys-color-on-surface-variant)]">
            {workspacesQuery.error instanceof Error
              ? workspacesQuery.error.message
              : "Unexpected error"}
          </p>
        </div>
      ) : workspacesQuery.isLoading ? (
        <div className="rounded-[var(--md-sys-shape-corner-large)] border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-low)] p-8 text-center font-mono text-xs text-[var(--md-sys-color-on-surface-variant)]">
          Loading workspaces…
        </div>
      ) : workspaces.length === 0 ? (
        <div className="rounded-[var(--md-sys-shape-corner-large)] border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-low)] p-8 text-center">
          <p className="text-sm font-medium text-[var(--md-sys-color-on-surface)]">No workspaces yet</p>
          <p className="mt-1 text-xs text-[var(--md-sys-color-on-surface-variant)]">
            Create a workspace to register MCP agents and monitor live connections.
          </p>
        </div>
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
              <div
                key={stat.label}
                className="rounded-[var(--md-sys-shape-corner-large)] border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-low)] px-3 py-2.5"
              >
                <p className="text-[11px] text-[var(--md-sys-color-on-surface-variant)]">{stat.label}</p>
                <p className="mt-0.5 font-mono text-lg font-semibold text-[var(--md-sys-color-on-surface)]">
                  {stat.value}
                </p>
              </div>
            ))}
          </div>

          <ObservatoryConnectionSection
            agents={agents}
            activeConnections={summary?.active_connections ?? 0}
          />

          <Tabs
            value={activeSubTab}
            onValueChange={(v) => setActiveSubTab(v as ObservatoryTab)}
            className="space-y-4"
          >
            <TabsList>
              <TabsTrigger value="agents">Agents ({agents.length})</TabsTrigger>
              <TabsTrigger value="activity">
                Live Activity ({stream.liveEvents.length + persistedEvents.length})
              </TabsTrigger>
              <TabsTrigger value="details">Agent Details</TabsTrigger>
            </TabsList>

            <TabsContent value="agents">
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
            </TabsContent>

            <TabsContent value="activity">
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
            </TabsContent>

            <TabsContent value="details">
              <ObservatoryAgentDetailsView
                workspaceId={activeWorkspaceId}
                agent={selectedAgent}
              />
            </TabsContent>
          </Tabs>
        </>
      )}
    </div>
  );
}
