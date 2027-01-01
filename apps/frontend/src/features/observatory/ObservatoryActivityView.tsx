import { useMemo, useState } from "react";
import { MCPAgentAvatar } from "@/components/mcp";
import { ExpressiveBadge, ExpressiveButton } from "@/components/expressive";
import { useDebouncedCallback } from "@/hooks/useDebouncedValue";
import type { ActivityEvent, RegisteredAgent, RequestOutcome } from "@/lib/observatoryApi";
import {
  formatTimestamp,
  outcomeBadgeTone,
  toClientIdentity,
} from "./observatoryHelpers";

interface ObservatoryActivityViewProps {
  agents: RegisteredAgent[];
  persistedEvents: ActivityEvent[];
  liveEvents: ActivityEvent[];
  isLoading: boolean;
  error: Error | null;
  hasMore: boolean;
  isLoadingMore: boolean;
  onLoadMore: () => void;
  onFilterChange: (filters: {
    agentId?: string;
    toolName?: string;
    eventType?: string;
    outcome?: string;
  }) => void;
}

const OUTCOME_OPTIONS: Array<"all" | RequestOutcome> = [
  "all",
  "succeeded",
  "failed",
  "rejected",
  "cancelled",
  "requested",
  "executing",
];

export function ObservatoryActivityView({
  agents,
  persistedEvents,
  liveEvents,
  isLoading,
  error,
  hasMore,
  isLoadingMore,
  onLoadMore,
  onFilterChange,
}: ObservatoryActivityViewProps) {
  const [agentFilter, setAgentFilter] = useState("");
  const [toolFilter, setToolFilter] = useState("");
  const [outcomeFilter, setOutcomeFilter] = useState<"all" | RequestOutcome>("all");
  const [eventTypeFilter, setEventTypeFilter] = useState("");

  const agentById = useMemo(() => {
    const map = new Map<string, RegisteredAgent>();
    for (const a of agents) map.set(a.id, a);
    return map;
  }, [agents]);

  // Deduplicate live SSE events against persisted rows by stable event ID.
  const mergedEvents = useMemo(() => {
    const seen = new Set<string>();
    const out: ActivityEvent[] = [];
    for (const evt of [...liveEvents, ...persistedEvents]) {
      if (seen.has(evt.id)) continue;
      seen.add(evt.id);
      if (agentFilter && evt.agent_id !== agentFilter) continue;
      if (toolFilter && !(evt.tool_name ?? "").toLowerCase().includes(toolFilter.toLowerCase())) continue;
      if (eventTypeFilter && !evt.event_type.toLowerCase().includes(eventTypeFilter.toLowerCase())) continue;
      if (outcomeFilter !== "all" && evt.outcome !== outcomeFilter) continue;
      out.push(evt);
    }
    return out;
  }, [liveEvents, persistedEvents, agentFilter, toolFilter, eventTypeFilter, outcomeFilter]);

  const debouncedServerFilter = useDebouncedCallback(onFilterChange);

  const applyServerFilters = (
    next: {
      agentId?: string;
      toolName?: string;
      eventType?: string;
      outcome?: string;
    },
    immediate = false,
  ) => {
    if (immediate) {
      debouncedServerFilter.cancel();
      onFilterChange(next);
      return;
    }
    debouncedServerFilter(next);
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <select
          id="observatory-activity-agent-filter"
          name="agent_filter"
          aria-label="Filter by agent"
          value={agentFilter}
          onChange={(e) => {
            const val = e.target.value;
            setAgentFilter(val);
            applyServerFilters(
              {
                agentId: val || undefined,
                toolName: toolFilter || undefined,
                eventType: eventTypeFilter || undefined,
                outcome: outcomeFilter === "all" ? undefined : outcomeFilter,
              },
              true,
            );
          }}
          className="m3-shape-field h-9 bg-[var(--md-sys-color-surface-container-low)] px-2.5 text-xs text-[var(--md-sys-color-on-surface)] ring-1 ring-[var(--md-sys-color-outline-variant)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--md-sys-color-focus-ring)]"
        >
          <option value="">All agents</option>
          {agents.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
        </select>

        <input
          id="observatory-activity-tool-filter"
          name="tool_filter"
          type="search"
          autoComplete="off"
          aria-label="Filter by tool name"
          value={toolFilter}
          onChange={(e) => {
            const val = e.target.value;
            setToolFilter(val);
            applyServerFilters({
              agentId: agentFilter || undefined,
              toolName: val || undefined,
              eventType: eventTypeFilter || undefined,
              outcome: outcomeFilter === "all" ? undefined : outcomeFilter,
            });
          }}
          placeholder="Tool name (e.g. referenzo_whoami)"
          className="m3-shape-field h-9 w-52 bg-[var(--md-sys-color-surface-container-low)] px-3 text-xs text-[var(--md-sys-color-on-surface)] placeholder:text-[var(--md-sys-color-on-surface-variant)] ring-1 ring-[var(--md-sys-color-outline-variant)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--md-sys-color-focus-ring)]"
        />

        <input
          id="observatory-activity-event-filter"
          name="event_type_filter"
          type="search"
          autoComplete="off"
          aria-label="Filter by event type"
          value={eventTypeFilter}
          onChange={(e) => {
            const val = e.target.value;
            setEventTypeFilter(val);
            applyServerFilters({
              agentId: agentFilter || undefined,
              toolName: toolFilter || undefined,
              eventType: val || undefined,
              outcome: outcomeFilter === "all" ? undefined : outcomeFilter,
            });
          }}
          placeholder="Event type…"
          className="m3-shape-field h-9 w-40 bg-[var(--md-sys-color-surface-container-low)] px-3 text-xs text-[var(--md-sys-color-on-surface)] placeholder:text-[var(--md-sys-color-on-surface-variant)] ring-1 ring-[var(--md-sys-color-outline-variant)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--md-sys-color-focus-ring)]"
        />

        <div className="flex flex-wrap items-center gap-1">
          {OUTCOME_OPTIONS.map((opt) => (
            <ExpressiveButton
              key={opt}
              type="button"
              size="sm"
              variant={outcomeFilter === opt ? "filled" : "text"}
              onClick={() => {
                setOutcomeFilter(opt);
                applyServerFilters(
                  {
                    agentId: agentFilter || undefined,
                    toolName: toolFilter || undefined,
                    eventType: eventTypeFilter || undefined,
                    outcome: opt === "all" ? undefined : opt,
                  },
                  true,
                );
              }}
              className="capitalize"
            >
              {opt}
            </ExpressiveButton>
          ))}
        </div>
      </div>

      {isLoading ? (
        <div className="rounded-[var(--md-sys-shape-corner-large)] border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-low)] p-6 font-mono text-xs text-[var(--md-sys-color-on-surface-variant)]">
          Loading activity stream…
        </div>
      ) : error ? (
        <div className="rounded-[var(--md-sys-shape-corner-large)] border border-[var(--md-sys-color-error)] bg-[var(--md-sys-color-surface-container-low)] p-4 text-xs text-[var(--md-sys-color-error)]">
          Failed to load activity: {error.message}
        </div>
      ) : mergedEvents.length === 0 ? (
        <div className="rounded-[var(--md-sys-shape-corner-large)] border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-low)] p-8 text-center">
          <p className="text-sm font-medium text-[var(--md-sys-color-on-surface)]">No activity recorded yet</p>
          <p className="mt-1 text-xs text-[var(--md-sys-color-on-surface-variant)]">
            Connect an MCP client to <span className="font-mono">/mcp</span> and invoke a tool to see live events.
          </p>
        </div>
      ) : (
        <div className="divide-y divide-[var(--md-sys-color-outline-variant)] rounded-[var(--md-sys-shape-corner-large)] border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-low)]">
          {mergedEvents.map((evt) => {
            const agent = evt.agent_id ? agentById.get(evt.agent_id) : undefined;
            return (
              <div
                key={evt.id}
                className="flex flex-wrap items-start justify-between gap-2 px-3 py-2.5 text-xs"
              >
                <div className="flex min-w-0 items-start gap-2.5">
                  {agent ? (
                    <MCPAgentAvatar client={toClientIdentity(agent)} size="xs" className="mt-0.5" />
                  ) : (
                    <span className="mt-1 inline-block size-5 shrink-0 rounded-[var(--md-sys-shape-corner-full)] bg-[var(--md-sys-color-surface-container-high)]" />
                  )}
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium text-[var(--md-sys-color-on-surface)]">
                        {agent?.name ?? (evt.agent_id ? evt.agent_id.slice(0, 8) : "Unauthenticated")}
                      </span>
                      <span className="font-mono text-[11px] text-[var(--md-sys-color-primary)]">
                        {evt.tool_name || evt.method}
                      </span>
                      <ExpressiveBadge tone={outcomeBadgeTone(evt.outcome)}>{evt.outcome}</ExpressiveBadge>
                      <span className="font-mono text-[10px] text-[var(--md-sys-color-on-surface-variant)]">
                        {evt.event_type}
                      </span>
                    </div>
                    {evt.error_message ? (
                      <p className="font-mono text-[11px] text-[var(--md-sys-color-error)]">
                        {evt.error_code ? `${evt.error_code}: ` : ""}
                        {evt.error_message}
                      </p>
                    ) : null}
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-3 font-mono text-[11px] text-[var(--md-sys-color-on-surface-variant)]">
                  {evt.duration_ms > 0 ? <span>{evt.duration_ms}ms</span> : null}
                  <span>{formatTimestamp(evt.started_at)}</span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {hasMore ? (
        <div className="flex justify-center pt-1">
          <ExpressiveButton variant="tonal" size="sm" disabled={isLoadingMore} onClick={onLoadMore}>
            {isLoadingMore ? "Loading…" : "Load older activity"}
          </ExpressiveButton>
        </div>
      ) : null}
    </div>
  );
}
