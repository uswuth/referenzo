import { Activity, Database, RefreshCw, Server, Terminal } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { HealthInfo } from "@/lib/api";
import type { PlatformInfo } from "@/lib/platform";

interface OverviewPanelProps {
  health: HealthInfo | undefined;
  healthLoading: boolean;
  healthError: Error | null;
  platformInfo: PlatformInfo | undefined;
  onRefresh: () => void;
}

export function OverviewPanel({
  health,
  healthLoading,
  healthError,
  platformInfo,
  onRefresh,
}: OverviewPanelProps) {
  const backendOnline = Boolean(health && !healthError);
  const dbConnected = health?.database === "connected";

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-semibold text-slate-100">System Overview</h2>
          <p className="text-sm text-slate-400">
            Live diagnostics for backend, SQLite database, and runtime target.
          </p>
        </div>
        <Button variant="secondary" size="sm" onClick={onRefresh} disabled={healthLoading}>
          <RefreshCw className={`h-4 w-4 ${healthLoading ? "animate-spin" : ""}`} />
          Refresh
        </Button>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-slate-300">Backend API</CardTitle>
            <Server className="h-4 w-4 text-slate-400" />
          </CardHeader>
          <CardContent className="space-y-2">
            <Badge variant={backendOnline ? "success" : "destructive"}>
              {backendOnline ? "Connected" : "Offline"}
            </Badge>
            <p className="text-xs text-slate-400">
              Endpoint: <code className="text-slate-300">{platformInfo?.apiBaseUrl ?? "/api/v1"}</code>
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-slate-300">SQLite Database</CardTitle>
            <Database className="h-4 w-4 text-slate-400" />
          </CardHeader>
          <CardContent className="space-y-2">
            <Badge variant={dbConnected ? "success" : "destructive"}>
              {dbConnected ? "Connected" : "Disconnected"}
            </Badge>
            <p className="text-xs text-slate-400">
              GORM pure-Go driver with Goose migrations
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-slate-300">Runtime Target</CardTitle>
            <Terminal className="h-4 w-4 text-slate-400" />
          </CardHeader>
          <CardContent className="space-y-2">
            <Badge variant="info">{platformInfo?.target ?? "web"}</Badge>
            <p className="text-xs text-slate-400">
              App v{health?.version ?? platformInfo?.version ?? "0.1.0"}
            </p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Activity className="h-4 w-4 text-blue-400" />
            Runtime Telemetry
          </CardTitle>
          <CardDescription>
            Values returned from <code>GET /api/v1/health</code>
          </CardDescription>
        </CardHeader>
        <CardContent>
          {healthError ? (
            <div className="rounded-md border border-red-900 bg-red-950/50 p-4 text-sm text-red-300">
              {healthError.message}
            </div>
          ) : (
            <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <Metric label="Status" value={health?.status ?? "—"} />
              <Metric label="Database" value={health?.database ?? "—"} />
              <Metric label="Version" value={health?.version ?? "—"} />
              <Metric label="Target" value={platformInfo?.target ?? "web"} />
              <Metric label="Timestamp" value={health?.timestamp ?? "—"} />
              <Metric
                label="OpenAPI Spec"
                value={
                  <a
                    href="/api/v1/openapi.json"
                    target="_blank"
                    rel="noreferrer"
                    className="text-blue-400 hover:underline"
                  >
                    /api/v1/openapi.json
                  </a>
                }
              />
            </dl>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function Metric({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="rounded-md border border-slate-800 bg-slate-950/60 p-3">
      <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</dt>
      <dd className="mt-1 text-sm font-mono text-slate-200">{value}</dd>
    </div>
  );
}
