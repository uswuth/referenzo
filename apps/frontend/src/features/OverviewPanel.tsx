import { Activity, AlertCircle, Database, ExternalLink, RefreshCw, Server, Terminal } from "lucide-react";
import type { ReactNode } from "react";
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
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[var(--md-sys-color-on-surface)]">
            System Overview
          </h1>
          <p className="mt-1 text-sm text-[var(--md-sys-color-on-surface-variant)]">
            Live diagnostics for backend, database, and runtime target.
          </p>
        </div>
        <Button variant="tonal" size="sm" onClick={onRefresh} disabled={healthLoading}>
          <RefreshCw
            className={`h-4 w-4 ${healthLoading ? "animate-spin" : ""}`}
            aria-hidden="true"
          />
          Refresh
        </Button>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-[var(--md-sys-color-on-surface-variant)]">
              Backend API
            </CardTitle>
            <Server className="h-4 w-4 text-[var(--md-sys-color-on-surface-variant)]" aria-hidden="true" />
          </CardHeader>
          <CardContent className="space-y-2">
            <Badge variant={backendOnline ? "success" : "destructive"}>
              {backendOnline ? "Connected" : "Offline"}
            </Badge>
            <p className="truncate text-xs text-[var(--md-sys-color-on-surface-variant)]">
              Endpoint:{" "}
              <code className="font-mono text-[var(--md-sys-color-on-surface)]">
                {platformInfo?.apiBaseUrl ?? "/api/v1"}
              </code>
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-[var(--md-sys-color-on-surface-variant)]">
              Database
            </CardTitle>
            <Database className="h-4 w-4 text-[var(--md-sys-color-on-surface-variant)]" aria-hidden="true" />
          </CardHeader>
          <CardContent className="space-y-2">
            <Badge variant={dbConnected ? "success" : "destructive"}>
              {dbConnected ? "Connected" : "Disconnected"}
            </Badge>
            <p className="text-xs text-[var(--md-sys-color-on-surface-variant)]">
              GORM pure-Go driver with Goose migrations
            </p>
          </CardContent>
        </Card>

        <Card className="sm:col-span-2 lg:col-span-1">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-[var(--md-sys-color-on-surface-variant)]">
              Runtime Target
            </CardTitle>
            <Terminal className="h-4 w-4 text-[var(--md-sys-color-on-surface-variant)]" aria-hidden="true" />
          </CardHeader>
          <CardContent className="space-y-2">
            <Badge variant="info">{platformInfo?.target ?? "web"}</Badge>
            <p className="text-xs tabular-nums text-[var(--md-sys-color-on-surface-variant)]">
              App v{health?.version ?? platformInfo?.version ?? "0.1.0"}
            </p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Activity className="h-4 w-4 text-[var(--md-sys-color-primary)]" aria-hidden="true" />
            Runtime Telemetry
          </CardTitle>
          <CardDescription>
            Values returned from <code className="font-mono">GET /api/v1/health</code>
          </CardDescription>
        </CardHeader>
        <CardContent>
          {healthError ? (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-[var(--md-sys-shape-corner-medium)] border border-[var(--md-sys-color-error)]/30 bg-[var(--md-sys-color-error-container)] p-4 text-sm text-[var(--md-sys-color-on-error-container)]"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{healthError.message}</span>
            </div>
          ) : (
            <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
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
                    className="inline-flex items-center gap-1 text-[var(--md-sys-color-primary)] underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--md-sys-color-focus-ring)]"
                  >
                    /api/v1/openapi.json
                    <ExternalLink className="h-3 w-3" aria-hidden="true" />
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

function Metric({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="rounded-[var(--md-sys-shape-corner-medium)] bg-[var(--md-sys-color-surface-container)] p-3.5">
      <dt className="text-[11px] font-semibold uppercase tracking-wider text-[var(--md-sys-color-on-surface-variant)]">
        {label}
      </dt>
      <dd className="mt-1 truncate font-mono text-sm tabular-nums text-[var(--md-sys-color-on-surface)]">
        {value}
      </dd>
    </div>
  );
}
