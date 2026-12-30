import { Code2, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useInspectorStore } from "@/store/useInspectorStore";

export function InspectorPanel() {
  const logs = useInspectorStore((state) => state.logs);
  const clearLogs = useInspectorStore((state) => state.clearLogs);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[var(--md-sys-color-on-surface)]">
            API Inspector
          </h1>
          <p className="mt-1 text-sm text-[var(--md-sys-color-on-surface-variant)]">
            Standardized Fiber v3 response envelopes captured by the frontend client.
          </p>
        </div>
        <Button variant="secondary" size="sm" onClick={clearLogs} disabled={logs.length === 0}>
          <Trash2 className="h-4 w-4" aria-hidden="true" />
          Clear
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Code2 className="h-4 w-4 text-[var(--md-sys-color-primary)]" aria-hidden="true" />
            Captured Requests
          </CardTitle>
          <CardDescription className="tabular-nums">
            {logs.length} {logs.length === 1 ? "entry" : "entries"} in this session.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {logs.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-[var(--md-sys-shape-corner-medium)] border border-dashed border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container)] px-6 py-10 text-center">
              <Code2
                className="mb-2 h-6 w-6 text-[var(--md-sys-color-on-surface-variant)]"
                aria-hidden="true"
              />
              <p className="text-sm font-medium text-[var(--md-sys-color-on-surface)]">
                No API calls captured yet
              </p>
              <p className="mt-1 text-xs text-[var(--md-sys-color-on-surface-variant)]">
                Responses and errors will appear here as you interact with Referenzo.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {logs.map((entry) => (
                <div
                  key={entry.id}
                  className="rounded-[var(--md-sys-shape-corner-medium)] border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container)] p-3.5 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5">
                    <div className="flex min-w-0 items-center gap-2">
                      <Badge variant={entry.ok ? "success" : "destructive"}>
                        {entry.status || "ERR"}
                      </Badge>
                      <span className="font-mono font-semibold text-[var(--md-sys-color-on-surface)]">
                        {entry.method}
                      </span>
                      <span className="truncate font-mono text-[var(--md-sys-color-on-surface-variant)]">
                        {entry.path}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-3 font-mono tabular-nums text-[var(--md-sys-color-on-surface-variant)]">
                      <span>{entry.durationMs}ms</span>
                      {entry.requestId ? <span>req: {entry.requestId.slice(0, 8)}</span> : null}
                      <span>{entry.timestamp}</span>
                    </div>
                  </div>
                  <pre className="max-h-56 overflow-auto rounded-[var(--md-sys-shape-corner-small)] bg-[var(--md-sys-color-surface-container-lowest)] p-3 font-mono text-[11px] leading-relaxed text-[var(--md-sys-color-on-surface)]">
                    {JSON.stringify(entry.payload, null, 2)}
                  </pre>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
