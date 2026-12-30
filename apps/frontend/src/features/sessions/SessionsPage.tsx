import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Laptop, LogOut, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { api } from "@/lib/api";

export function SessionsPage() {
  const queryClient = useQueryClient();

  const sessionsQuery = useQuery({
    queryKey: ["sessions"],
    queryFn: api.listSessions,
  });

  const revokeOne = useMutation({
    mutationFn: (id: string) => api.revokeSession(id),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ["sessions"] }),
  });

  const revokeAll = useMutation({
    mutationFn: () => api.revokeAllSessions(),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ["me"] }),
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[var(--md-sys-color-on-surface)]">
            Active Sessions
          </h1>
          <p className="mt-1 text-sm text-[var(--md-sys-color-on-surface-variant)]">
            Server-managed opaque sessions with refresh token rotation.
          </p>
        </div>
        <Button
          variant="destructive"
          size="sm"
          disabled={revokeAll.isPending}
          onClick={() => revokeAll.mutate()}
        >
          <LogOut className="h-4 w-4" aria-hidden="true" /> Sign Out All Devices
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="tabular-nums">
            Devices ({sessionsQuery.data?.length ?? 0})
          </CardTitle>
          <CardDescription>
            Revoking a session invalidates its cookies and JWTs immediately.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {sessionsQuery.isLoading ? (
            <p className="text-xs text-[var(--md-sys-color-on-surface-variant)]">
              Loading sessions…
            </p>
          ) : sessionsQuery.data && sessionsQuery.data.length > 0 ? (
            <div className="space-y-2.5">
              {sessionsQuery.data.map((sess) => (
                <div
                  key={sess.id}
                  className="flex items-center justify-between gap-4 rounded-[var(--md-sys-shape-corner-medium)] border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container)] p-3.5"
                >
                  <div className="flex min-w-0 items-start gap-3">
                    <Laptop
                      className="mt-0.5 h-4 w-4 shrink-0 text-[var(--md-sys-color-on-surface-variant)]"
                      aria-hidden="true"
                    />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="truncate text-sm font-medium text-[var(--md-sys-color-on-surface)]">
                          {sess.device_label}
                        </span>
                        {sess.current ? <Badge variant="success">Current</Badge> : null}
                      </div>
                      <p className="font-mono text-[11px] tabular-nums text-[var(--md-sys-color-on-surface-variant)]">
                        {sess.ip_address || "local"} · last active{" "}
                        {new Date(sess.last_seen_at).toLocaleString()}
                      </p>
                    </div>
                  </div>
                  <Button
                    size="icon"
                    variant="ghost"
                    aria-label={`Revoke ${sess.device_label}`}
                    onClick={() => revokeOne.mutate(sess.id)}
                  >
                    <Trash2 className="h-4 w-4 text-[var(--md-sys-color-error)]" aria-hidden="true" />
                  </Button>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-[var(--md-sys-color-on-surface-variant)]">
              No active sessions found.
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
