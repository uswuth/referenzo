import { useQuery } from "@tanstack/react-query";
import { Activity, AlertTriangle, Bot, Cpu, Gauge, Wrench, Zap } from "lucide-react";
import { useMemo } from "react";
import {
  ExpressiveBadge,
  ExpressiveButton,
  ExpressiveCard,
} from "@/components/expressive";
import { useWorkspacesQuery } from "@/hooks/workspaces/useWorkspaces";
import { observatoryApi, type ActivityEvent, type RegisteredAgent } from "@/lib/observatoryApi";
import { useWorkspaceSelectionStore } from "@/store/useWorkspaceSelectionStore";

const SLICE_COLORS = [
  "var(--md-sys-color-primary)",
  "var(--md-sys-color-tertiary)",
  "var(--md-sys-color-secondary)",
  "var(--md-sys-color-info)",
  "var(--md-sys-color-warning)",
];

const OUTCOME_COLORS: Record<string, string> = {
  succeeded: "var(--md-sys-color-success)",
  failed: "var(--md-sys-color-error)",
  rejected: "var(--md-sys-color-warning)",
  cancelled: "var(--md-sys-color-outline)",
  executing: "var(--md-sys-color-primary)",
  requested: "var(--md-sys-color-info)",
};

export interface UsagePageProps {
  onOpenActivity?: () => void;
}

function buildHourlyBuckets(events: ActivityEvent[]) {
  const buckets = new Array(12).fill(0).map((_, idx) => ({
    label: `${idx * 2}h`,
    total: 0,
    errors: 0,
  }));

  const now = Date.now();
  const windowMs = 24 * 60 * 60 * 1000;
  for (const event of events) {
    const ts = new Date(event.started_at).getTime();
    if (!Number.isFinite(ts)) continue;
    const age = now - ts;
    if (age < 0 || age > windowMs) continue;
    const slot = Math.min(11, Math.max(0, 11 - Math.floor(age / (2 * 60 * 60 * 1000))));
    buckets[slot].total += 1;
    if (event.outcome === "failed" || event.outcome === "rejected") {
      buckets[slot].errors += 1;
    }
  }
  return buckets;
}

function buildSparklinePath(values: number[], width: number, height: number, pad: number) {
  if (values.length === 0) return { line: "", area: "" };
  const max = Math.max(1, ...values);
  const stepX = values.length > 1 ? (width - pad * 2) / (values.length - 1) : 0;
  const pts = values.map((v, i) => ({
    x: pad + i * stepX,
    y: height - pad - (v / max) * (height - pad * 2),
  }));

  if (pts.length === 1) {
    const p = pts[0];
    return {
      line: `M ${pad} ${p.y} L ${width - pad} ${p.y}`,
      area: `M ${pad} ${height - pad} L ${pad} ${p.y} L ${width - pad} ${p.y} L ${width - pad} ${height - pad} Z`,
    };
  }

  let line = `M ${pts[0].x} ${pts[0].y}`;
  for (let i = 1; i < pts.length; i++) {
    const prev = pts[i - 1];
    const curr = pts[i];
    const midX = (prev.x + curr.x) / 2;
    line += ` C ${midX} ${prev.y}, ${midX} ${curr.y}, ${curr.x} ${curr.y}`;
  }
  const last = pts[pts.length - 1];
  const area = `${line} L ${last.x} ${height - pad} L ${pts[0].x} ${height - pad} Z`;
  return { line, area };
}

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
}

function describeDonutArc(
  cx: number,
  cy: number,
  r: number,
  startAngle: number,
  endAngle: number,
) {
  const clampedEnd = Math.min(startAngle + 359.6, endAngle);
  const start = polarToCartesian(cx, cy, r, clampedEnd);
  const end = polarToCartesian(cx, cy, r, startAngle);
  const largeArc = clampedEnd - startAngle <= 180 ? "0" : "1";
  return `M ${start.x} ${start.y} A ${r} ${r} 0 ${largeArc} 0 ${end.x} ${end.y}`;
}

export function UsagePage({ onOpenActivity }: UsagePageProps) {
  const selectedWorkspaceId = useWorkspaceSelectionStore((s) => s.selectedWorkspaceId);
  const workspacesQuery = useWorkspacesQuery();
  const workspaces = workspacesQuery.data ?? [];
  const activeWorkspaceId = selectedWorkspaceId || workspaces[0]?.id || "";
  const activeWorkspace = workspaces.find((ws) => ws.id === activeWorkspaceId) ?? null;

  const summaryQuery = useQuery({
    queryKey: ["observatory", "summary", activeWorkspaceId],
    queryFn: ({ signal }) => observatoryApi.getSummary(activeWorkspaceId, { signal }),
    enabled: Boolean(activeWorkspaceId),
    staleTime: 30_000,
  });

  const agentsQuery = useQuery({
    queryKey: ["observatory", "agents", activeWorkspaceId],
    queryFn: ({ signal }) => observatoryApi.listAgents(activeWorkspaceId, { signal }),
    enabled: Boolean(activeWorkspaceId),
    staleTime: 30_000,
  });

  const activityQuery = useQuery({
    queryKey: ["usage", "activity", activeWorkspaceId],
    queryFn: ({ signal }) =>
      observatoryApi.listWorkspaceActivity(activeWorkspaceId, { limit: 100 }, { signal }),
    enabled: Boolean(activeWorkspaceId),
    staleTime: 30_000,
  });

  const summary = summaryQuery.data;
  const agents = useMemo<RegisteredAgent[]>(() => agentsQuery.data ?? [], [agentsQuery.data]);
  const events = useMemo<ActivityEvent[]>(
    () => activityQuery.data?.items ?? [],
    [activityQuery.data?.items],
  );

  const agentNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const agent of agents) {
      map.set(agent.id, agent.name);
    }
    return map;
  }, [agents]);

  const hourlyBuckets = useMemo(() => buildHourlyBuckets(events), [events]);
  const maxBucket = Math.max(1, ...hourlyBuckets.map((b) => b.total));

  const latencySeries = useMemo(() => {
    const chronological = [...events].reverse().slice(-24);
    return chronological.map((ev) => Math.max(0, ev.duration_ms));
  }, [events]);

  const avgLatencyMs = useMemo(() => {
    if (latencySeries.length === 0) return 0;
    return Math.round(latencySeries.reduce((a, b) => a + b, 0) / latencySeries.length);
  }, [latencySeries]);

  const peakLatencyMs = useMemo(
    () => (latencySeries.length > 0 ? Math.max(...latencySeries) : 0),
    [latencySeries],
  );

  const outcomeSlices = useMemo(() => {
    const counts = new Map<string, number>();
    for (const ev of events) {
      counts.set(ev.outcome, (counts.get(ev.outcome) ?? 0) + 1);
    }
    const total = events.length;
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([outcome, count]) => ({
        label: outcome,
        count,
        share: total > 0 ? (count / total) * 100 : 0,
        color: OUTCOME_COLORS[outcome] ?? "var(--md-sys-color-primary)",
      }));
  }, [events]);

  const agentSlices = useMemo(() => {
    const counts = new Map<string, number>();
    for (const ev of events) {
      const key = ev.agent_id ? (agentNameById.get(ev.agent_id) ?? "Agent") : "Unattributed";
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    const total = events.length;
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([name, count], idx) => ({
        name,
        count,
        share: total > 0 ? (count / total) * 100 : 0,
        color: SLICE_COLORS[idx % SLICE_COLORS.length],
      }));
  }, [events, agentNameById]);

  const topTools = summary?.top_tools ?? [];
  const maxToolCount = Math.max(1, ...topTools.map((t) => t.count));

  const totalCalls24h = summary?.total_requests_24h ?? 0;
  const errors24h = summary?.error_count_24h ?? 0;
  const errorRate =
    totalCalls24h > 0 ? Math.round((errors24h / totalCalls24h) * 1000) / 10 : 0;
  const successRate =
    events.length > 0
      ? Math.round(
          ((events.filter((e) => e.outcome === "succeeded").length) / events.length) * 100,
        )
      : 0;

  const spark = buildSparklinePath(latencySeries, 520, 170, 18);

  // Build Donut arc segments for outcomes
  const outcomeArcs = useMemo(() => {
    let cursor = 0;
    return outcomeSlices.map((slice) => {
      const sweep = (slice.share / 100) * 360;
      const start = cursor;
      const end = cursor + Math.max(2, sweep - 4);
      cursor += sweep;
      return { ...slice, path: describeDonutArc(90, 90, 66, start, end) };
    });
  }, [outcomeSlices]);

  // Build Pie wedge arcs for agent share
  const agentArcs = useMemo(() => {
    let cursor = 0;
    return agentSlices.map((slice) => {
      const sweep = (slice.share / 100) * 360;
      const start = cursor;
      const end = cursor + Math.max(2, sweep - 3);
      cursor += sweep;
      return { ...slice, path: describeDonutArc(90, 90, 66, start, end) };
    });
  }, [agentSlices]);

  const isLoading = summaryQuery.isLoading || activityQuery.isLoading;
  const hasEvents = events.length > 0 || totalCalls24h > 0;

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      {/* Expressive Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <ExpressiveBadge tone="primary" className="gap-1">
              <Gauge className="h-3 w-3" aria-hidden="true" />
              Telemetry
            </ExpressiveBadge>
            {activeWorkspace ? (
              <ExpressiveBadge tone="neutral">{activeWorkspace.name}</ExpressiveBadge>
            ) : null}
          </div>
          <h1 className="m3-type-display-small text-[var(--md-sys-color-on-surface)]">
            MCP &amp; AI Usage
          </h1>
          <p className="m3-type-body-medium max-w-2xl text-[var(--md-sys-color-on-surface-variant)]">
            Live breakdown of MCP tool invocations, agent traffic, outcomes, and latency
            recorded in this workspace.
          </p>
        </div>

        {onOpenActivity ? (
          <ExpressiveButton
            type="button"
            variant="tonal"
            size="sm"
            leadingIcon={<Activity className="h-3.5 w-3.5" aria-hidden="true" />}
            onClick={onOpenActivity}
          >
            Open Live Event Feed
          </ExpressiveButton>
        ) : null}
      </div>

      {/* Asymmetric M3 Expressive KPI Strip */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <ExpressiveCard
          surface="expressive"
          radius="expressive"
          className="bg-[var(--md-sys-color-primary-container)] p-5 text-[var(--md-sys-color-on-primary-container)]"
        >
          <p className="flex items-center gap-1.5 text-xs font-semibold text-[var(--md-sys-color-on-primary-container)]/80">
            <Zap className="h-3.5 w-3.5" aria-hidden="true" />
            MCP Calls (24h)
          </p>
          <p className="mt-2 text-4xl font-extrabold tracking-tight tabular-nums">
            {isLoading ? "—" : totalCalls24h}
          </p>
        </ExpressiveCard>

        <ExpressiveCard
          surface="expressive"
          radius="expressive"
          className="bg-[var(--md-sys-color-secondary-container)] p-5 text-[var(--md-sys-color-on-secondary-container)]"
        >
          <p className="flex items-center gap-1.5 text-xs font-semibold text-[var(--md-sys-color-on-secondary-container)]/80">
            <Bot className="h-3.5 w-3.5" aria-hidden="true" />
            Connected Agents
          </p>
          <p className="mt-2 text-4xl font-extrabold tracking-tight tabular-nums">
            {isLoading
              ? "—"
              : `${summary?.connected_agents ?? 0}/${summary?.registered_agents ?? 0}`}
          </p>
        </ExpressiveCard>

        <ExpressiveCard
          surface="expressive"
          radius="expressive"
          className="bg-[var(--md-sys-color-tertiary-container)] p-5 text-[var(--md-sys-color-on-tertiary-container)]"
        >
          <p className="flex items-center gap-1.5 text-xs font-semibold text-[var(--md-sys-color-on-tertiary-container)]/80">
            <Cpu className="h-3.5 w-3.5" aria-hidden="true" />
            Avg Tool Latency
          </p>
          <p className="mt-2 text-4xl font-extrabold tracking-tight tabular-nums">
            {isLoading ? "—" : `${avgLatencyMs}ms`}
          </p>
        </ExpressiveCard>

        <ExpressiveCard surface="high" radius="expressive" className="p-5">
          <p className="flex items-center gap-1.5 text-xs font-semibold text-[var(--md-sys-color-on-surface-variant)]">
            <AlertTriangle className="h-3.5 w-3.5 text-[var(--md-sys-color-warning)]" aria-hidden="true" />
            Error Rate (24h)
          </p>
          <p className="mt-2 text-4xl font-extrabold tracking-tight tabular-nums text-[var(--md-sys-color-on-surface)]">
            {isLoading ? "—" : `${errorRate}%`}
          </p>
        </ExpressiveCard>
      </div>

      {/* Empty honesty banner when no MCP calls recorded yet */}
      {!isLoading && !hasEvents ? (
        <ExpressiveCard surface="low" radius="expressive" className="flex flex-wrap items-center justify-between gap-4 p-6">
          <div className="space-y-1">
            <p className="text-sm font-bold text-[var(--md-sys-color-on-surface)]">
              No MCP usage recorded yet
            </p>
            <p className="text-xs text-[var(--md-sys-color-on-surface-variant)]">
              Connect an AI client (Claude, Cursor, Windsurf, or custom MCP agent) to start
              populating live bars, latency curves, and outcome rings. No synthetic metrics are
              shown.
            </p>
          </div>
          {onOpenActivity ? (
            <ExpressiveButton type="button" size="sm" onClick={onOpenActivity}>
              Configure MCP Agent
            </ExpressiveButton>
          ) : null}
        </ExpressiveCard>
      ) : null}

      {/* Row 1: Expressive Pill Bar Chart + Smooth Latency Area Line */}
      <div className="grid gap-5 lg:grid-cols-2">
        <ExpressiveCard surface="low" radius="expressive" className="space-y-4 p-6">
          <div>
            <h2 className="m3-type-title-large text-[var(--md-sys-color-on-surface)]">
              24h MCP Call Pulse
            </h2>
            <p className="m3-type-body-small text-[var(--md-sys-color-on-surface-variant)]">
              Pill-capped call volume across 2-hour windows (recent 100 events).
            </p>
          </div>
          <div>
            <svg
              viewBox="0 0 520 190"
              role="img"
              aria-label="MCP call volume bar chart over 24 hours"
              className="h-48 w-full"
            >
              {[0.25, 0.5, 0.75, 1].map((line) => (
                <line
                  key={line}
                  x1="12"
                  x2="508"
                  y1={150 - line * 124}
                  y2={150 - line * 124}
                  stroke="var(--md-sys-color-outline-variant)"
                  strokeOpacity="0.35"
                  strokeDasharray="4 6"
                />
              ))}
              {hourlyBuckets.map((bucket, idx) => {
                const slotWidth = 496 / hourlyBuckets.length;
                const x = 12 + idx * slotWidth + 6;
                const barWidth = Math.max(12, slotWidth - 12);
                const height = bucket.total > 0 ? Math.max(14, (bucket.total / maxBucket) * 124) : 8;
                const errHeight =
                  bucket.errors > 0 && bucket.total > 0
                    ? Math.max(6, (bucket.errors / bucket.total) * height)
                    : 0;
                const y = 150 - height;
                return (
                  <g key={bucket.label}>
                    <rect
                      x={x}
                      y={y}
                      width={barWidth}
                      height={height}
                      rx={barWidth / 2}
                      fill={
                        bucket.total > 0
                          ? "var(--md-sys-color-primary)"
                          : "var(--md-sys-color-surface-container-highest)"
                      }
                    />
                    {errHeight > 0 ? (
                      <rect
                        x={x}
                        y={y}
                        width={barWidth}
                        height={errHeight}
                        rx={barWidth / 2}
                        fill="var(--md-sys-color-error)"
                      />
                    ) : null}
                    <text
                      x={x + barWidth / 2}
                      y={174}
                      textAnchor="middle"
                      fill="var(--md-sys-color-on-surface-variant)"
                      fontSize="10"
                      fontFamily="monospace"
                    >
                      {idx % 2 === 0 ? bucket.label : ""}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        </ExpressiveCard>

        <ExpressiveCard surface="low" radius="expressive" className="space-y-4 p-6">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="m3-type-title-large text-[var(--md-sys-color-on-surface)]">
                Tool Latency Curve
              </h2>
              <p className="m3-type-body-small text-[var(--md-sys-color-on-surface-variant)]">
                Execution duration trend across the latest MCP requests.
              </p>
            </div>
            <ExpressiveBadge tone="info">
              Peak {peakLatencyMs}ms
            </ExpressiveBadge>
          </div>
          <div>
            <svg
              viewBox="0 0 520 170"
              role="img"
              aria-label="MCP tool latency area line chart"
              className="h-44 w-full"
            >
              <defs>
                <linearGradient id="rfzLatencyGrad" x1="0" x2="0" y1="0" y2="1">
                  <stop offset="0%" stopColor="var(--md-sys-color-tertiary)" stopOpacity="0.42" />
                  <stop offset="100%" stopColor="var(--md-sys-color-tertiary)" stopOpacity="0.02" />
                </linearGradient>
              </defs>
              {[0.25, 0.5, 0.75].map((line) => (
                <line
                  key={line}
                  x1="18"
                  x2="502"
                  y1={152 - line * 134}
                  y2={152 - line * 134}
                  stroke="var(--md-sys-color-outline-variant)"
                  strokeOpacity="0.35"
                  strokeDasharray="4 6"
                />
              ))}
              {spark.area ? <path d={spark.area} fill="url(#rfzLatencyGrad)" /> : null}
              {spark.line ? (
                <path
                  d={spark.line}
                  fill="none"
                  stroke="var(--md-sys-color-tertiary)"
                  strokeWidth="4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              ) : (
                <line
                  x1="18"
                  x2="502"
                  y1="142"
                  y2="142"
                  stroke="var(--md-sys-color-surface-container-highest)"
                  strokeWidth="4"
                  strokeLinecap="round"
                />
              )}
            </svg>
          </div>
        </ExpressiveCard>
      </div>

      {/* Row 2: Outcome Donut Ring + Agent Share Pie Ring + Top MCP Tools */}
      <div className="grid gap-5 lg:grid-cols-3">
        <ExpressiveCard surface="low" radius="expressive" className="space-y-4 p-6">
          <div>
            <h2 className="m3-type-title-large text-[var(--md-sys-color-on-surface)]">
              Outcome Ring
            </h2>
            <p className="m3-type-body-small text-[var(--md-sys-color-on-surface-variant)]">
              Share of succeeded vs failed or rejected calls.
            </p>
          </div>
          <div className="flex flex-col items-center gap-4">
            <div className="relative h-44 w-44">
              <svg viewBox="0 0 180 180" className="h-full w-full" aria-label="Outcome breakdown donut chart">
                <circle
                  cx="90"
                  cy="90"
                  r="66"
                  fill="none"
                  stroke="var(--md-sys-color-surface-container-highest)"
                  strokeWidth="20"
                />
                {outcomeArcs.map((arc) => (
                  <path
                    key={arc.label}
                    d={arc.path}
                    fill="none"
                    stroke={arc.color}
                    strokeWidth="20"
                    strokeLinecap="round"
                  />
                ))}
              </svg>
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-3xl font-extrabold tabular-nums text-[var(--md-sys-color-on-surface)]">
                  {events.length > 0 ? `${successRate}%` : "—"}
                </span>
                <span className="text-[11px] font-semibold text-[var(--md-sys-color-on-surface-variant)]">
                  succeeded
                </span>
              </div>
            </div>
            <div className="flex flex-wrap justify-center gap-2">
              {outcomeSlices.length === 0 ? (
                <span className="text-xs text-[var(--md-sys-color-on-surface-variant)]">
                  No outcomes recorded
                </span>
              ) : (
                outcomeSlices.map((s) => (
                  <span
                    key={s.label}
                    className="inline-flex items-center gap-1.5 rounded-full bg-[var(--md-sys-color-surface-container-high)] px-2.5 py-1 text-[11px] font-semibold capitalize"
                  >
                    <span
                      className="h-2.5 w-2.5 rounded-full"
                      style={{ backgroundColor: s.color }}
                    />
                    {s.label} · {s.count}
                  </span>
                ))
              )}
            </div>
          </div>
        </ExpressiveCard>

        <ExpressiveCard surface="low" radius="expressive" className="space-y-4 p-6">
          <div>
            <h2 className="m3-type-title-large text-[var(--md-sys-color-on-surface)]">
              Agent Share
            </h2>
            <p className="m3-type-body-small text-[var(--md-sys-color-on-surface-variant)]">
              Distribution of requests across connected AI agents.
            </p>
          </div>
          <div className="flex flex-col items-center gap-4">
            <div className="relative h-44 w-44">
              <svg viewBox="0 0 180 180" className="h-full w-full" aria-label="Agent share pie ring chart">
                <circle
                  cx="90"
                  cy="90"
                  r="66"
                  fill="none"
                  stroke="var(--md-sys-color-surface-container-highest)"
                  strokeWidth="26"
                />
                {agentArcs.map((arc) => (
                  <path
                    key={arc.name}
                    d={arc.path}
                    fill="none"
                    stroke={arc.color}
                    strokeWidth="26"
                    strokeLinecap="round"
                  />
                ))}
              </svg>
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-3xl font-extrabold tabular-nums text-[var(--md-sys-color-on-surface)]">
                  {agents.length}
                </span>
                <span className="text-[11px] font-semibold text-[var(--md-sys-color-on-surface-variant)]">
                  agents
                </span>
              </div>
            </div>
            <div className="flex w-full flex-col gap-1.5">
              {agentSlices.length === 0 ? (
                <p className="text-center text-xs text-[var(--md-sys-color-on-surface-variant)]">
                  No agent traffic yet
                </p>
              ) : (
                agentSlices.map((s) => (
                  <div
                    key={s.name}
                    className="flex items-center justify-between gap-2 rounded-full bg-[var(--md-sys-color-surface-container-high)] px-3 py-1.5 text-xs"
                  >
                    <span className="flex min-w-0 items-center gap-2 font-semibold">
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: s.color }}
                      />
                      <span className="truncate">{s.name}</span>
                    </span>
                    <span className="shrink-0 font-mono text-[11px] tabular-nums text-[var(--md-sys-color-on-surface-variant)]">
                      {Math.round(s.share)}%
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </ExpressiveCard>

        <ExpressiveCard surface="low" radius="expressive" className="space-y-4 p-6">
          <div>
            <h2 className="m3-type-title-large flex items-center gap-2 text-[var(--md-sys-color-on-surface)]">
              <Wrench className="h-4 w-4 text-[var(--md-sys-color-primary)]" aria-hidden="true" />
              Top MCP Tools
            </h2>
            <p className="m3-type-body-small text-[var(--md-sys-color-on-surface-variant)]">
              Most invoked tools in the last 24 hours.
            </p>
          </div>
          <div className="space-y-3">
            {topTools.length === 0 ? (
              <p className="py-8 text-center text-xs text-[var(--md-sys-color-on-surface-variant)]">
                No tool calls recorded in the last 24 hours.
              </p>
            ) : (
              topTools.slice(0, 6).map((tool) => {
                const pct = Math.max(8, (tool.count / maxToolCount) * 100);
                return (
                  <div key={tool.tool_name} className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="truncate font-mono font-semibold text-[var(--md-sys-color-on-surface)]">
                        {tool.tool_name}
                      </span>
                      <span className="shrink-0 font-mono text-[11px] tabular-nums text-[var(--md-sys-color-on-surface-variant)]">
                        {tool.count}
                        {tool.errors > 0 ? ` · ${tool.errors} err` : ""}
                      </span>
                    </div>
                    <div className="h-3 w-full overflow-hidden rounded-full bg-[var(--md-sys-color-surface-container-highest)]">
                      <div
                        className="h-full rounded-full bg-[var(--md-sys-color-primary)] transition-[width] duration-300"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </ExpressiveCard>
      </div>
    </div>
  );
}
