import { useEffect, useRef, useState } from "react";
import { getApiBaseUrl } from "@/lib/platform";
import {
  type ActivityEvent,
  type SSEAgentEvent,
  sseAgentEventSchema,
} from "@/lib/observatoryApi";

export type StreamConnectionState = "idle" | "connecting" | "live" | "reconnecting" | "error";

const MAX_LIVE_EVENTS = 200;

function toActivityEvent(evt: SSEAgentEvent): ActivityEvent | null {
  const id = evt.event_id ?? "";
  if (!id) return null;
  return {
    id,
    request_id: evt.request_id ?? "",
    correlation_id: evt.correlation_id ?? "",
    connection_id: evt.connection_id,
    session_id: evt.session_id,
    agent_id: evt.agent_id,
    workspace_id: evt.workspace_id,
    owner_user_id: evt.owner_user_id,
    context_space_id: evt.context_space_id,
    project_id: evt.project_id,
    event_type: evt.type,
    method: evt.method ?? evt.type,
    tool_name: evt.tool_name,
    outcome: evt.outcome ?? "succeeded",
    error_code: evt.error_code,
    error_message: evt.error_message,
    started_at: evt.timestamp,
    completed_at: evt.timestamp,
    duration_ms: evt.duration_ms ?? 0,
  };
}

export interface ObservatoryStreamState {
  status: StreamConnectionState;
  liveEvents: ActivityEvent[];
  lastEventId: string | null;
  clearLiveEvents: () => void;
}

/**
 * Subscribes to the workspace-scoped SSE observatory event stream with
 * Last-Event-ID replay, deduplication, and bounded in-memory retention.
 */
export function useObservatoryStream(
  workspaceId: string | undefined,
  onLifecycleEvent?: (evt: SSEAgentEvent) => void,
): ObservatoryStreamState {
  const [status, setStatus] = useState<StreamConnectionState>("idle");
  const [liveEvents, setLiveEvents] = useState<ActivityEvent[]>([]);
  const [lastEventId, setLastEventId] = useState<string | null>(null);

  const seenIdsRef = useRef<Set<string>>(new Set());
  const lastIdRef = useRef<string | null>(null);
  const onLifecycleRef = useRef(onLifecycleEvent);
  onLifecycleRef.current = onLifecycleEvent;

  useEffect(() => {
    seenIdsRef.current.clear();
    lastIdRef.current = null;
    setLiveEvents([]);
    setLastEventId(null);

    if (!workspaceId) {
      setStatus("idle");
      return;
    }

    let cancelled = false;
    let source: EventSource | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;

    const connect = () => {
      if (cancelled) return;
      setStatus(lastIdRef.current ? "reconnecting" : "connecting");

      const qs = lastIdRef.current
        ? `?last_event_id=${encodeURIComponent(lastIdRef.current)}`
        : "";
      const url = `${getApiBaseUrl()}/workspaces/${encodeURIComponent(workspaceId)}/observatory/events${qs}`;
      source = new EventSource(url, { withCredentials: true });

      source.addEventListener("connected", () => {
        if (!cancelled) setStatus("live");
      });

      source.addEventListener("agent_event", (msg) => {
        if (cancelled) return;
        const messageEvent = msg as MessageEvent<string>;
        let parsedJson: unknown;
        try {
          parsedJson = JSON.parse(messageEvent.data);
        } catch {
          return;
        }
        const parsed = sseAgentEventSchema.safeParse(parsedJson);
        if (!parsed.success) return;

        const evt = parsed.data;
        const dedupId = evt.event_id || messageEvent.lastEventId;
        if (dedupId) {
          if (seenIdsRef.current.has(dedupId)) return;
          seenIdsRef.current.add(dedupId);
          if (seenIdsRef.current.size > 1000) {
            seenIdsRef.current.clear();
            seenIdsRef.current.add(dedupId);
          }
          lastIdRef.current = dedupId;
          setLastEventId(dedupId);
        }

        if (
          evt.type.startsWith("connection.") ||
          evt.type === "auth.rejected" ||
          evt.type === "request.succeeded" ||
          evt.type === "request.failed"
        ) {
          onLifecycleRef.current?.(evt);
        }

        const normalized = toActivityEvent({ ...evt, event_id: dedupId || undefined });
        if (normalized) {
          setLiveEvents((prev) => [normalized, ...prev].slice(0, MAX_LIVE_EVENTS));
        }
      });

      source.onerror = () => {
        source?.close();
        source = null;
        if (cancelled) return;
        setStatus("reconnecting");
        reconnectTimer = setTimeout(connect, 3000);
      };
    };

    connect();

    return () => {
      cancelled = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      source?.close();
    };
  }, [workspaceId]);

  const clearLiveEvents = () => {
    seenIdsRef.current.clear();
    setLiveEvents([]);
  };

  return { status, liveEvents, lastEventId, clearLiveEvents };
}
