import { Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useInspectorStore } from "@/store/useInspectorStore";

export function InspectorPanel() {
  const logs = useInspectorStore((state) => state.logs);
  const clearLogs = useInspectorStore((state) => state.clearLogs);

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between">
        <div>
          <CardTitle>API Response &amp; Error Inspector</CardTitle>
          <CardDescription>
            Standardized Fiber v3 response envelopes captured by the frontend client.
          </CardDescription>
        </div>
        <Button variant="secondary" size="sm" onClick={clearLogs} disabled={logs.length === 0}>
          <Trash2 className="h-4 w-4" />
          Clear
        </Button>
      </CardHeader>
      <CardContent>
        {logs.length === 0 ? (
          <p className="text-sm text-slate-400">No API calls captured yet.</p>
        ) : (
          <div className="space-y-3">
            {logs.map((entry) => (
              <div
                key={entry.id}
                className="rounded-md border border-slate-800 bg-slate-950/70 p-3 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2">
                  <div className="flex items-center gap-2">
                    <Badge variant={entry.ok ? "success" : "destructive"}>
                      {entry.status || "ERR"}
                    </Badge>
                    <span className="font-mono font-semibold text-slate-200">{entry.method}</span>
                    <span className="font-mono text-slate-300">{entry.path}</span>
                  </div>
                  <div className="flex items-center gap-3 font-mono text-slate-500">
                    <span>{entry.durationMs}ms</span>
                    {entry.requestId ? <span>req: {entry.requestId.slice(0, 8)}</span> : null}
                    <span>{entry.timestamp}</span>
                  </div>
                </div>
                <pre className="max-h-48 overflow-auto rounded bg-slate-900 p-2 font-mono text-[11px] text-slate-300">
                  {JSON.stringify(entry.payload, null, 2)}
                </pre>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
