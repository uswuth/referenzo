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
          <h2 className="text-xl font-semibold text-[var(--rfz-fg)]">Active Sessions</h2>
          <p className="text-sm text-[var(--rfz-fg-muted)]">
            Server-managed opaque sessions with refresh token rotation.
          </p>
        </div>
        <Button
          variant="destructive"
          size="sm"
          disabled={revokeAll.isPending}
          onClick={() => revokeAll.mutate()}
        >
          <LogOut className="h-4 w-4" /> Sign Out All Devices
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Devices ({sessionsQuery.data?.length ?? 0})</CardTitle>
          <CardDescription>Revoking a session invalidates its cookies and JWTs immediately.</CardDescription>
        </CardHeader>
        <CardContent>
          {sessionsQuery.isLoading ? (
            <p className="text-xs text-[var(--rfz-fg-muted)]">Loading sessions…</p>
          ) : sessionsQuery.data && sessionsQuery.data.length > 0 ? (
            <div className="space-y-3">
              {sessionsQuery.data.map((sess) => (
                <div
                  key={sess.id}
                  className="flex items-center justify-between gap-4 rounded-[var(--rfz-radius-md)] border border-[var(--rfz-border)] bg-[var(--rfz-surface-secondary)] p-3.5"
                >
                  <div className="flex items-start gap-3">
                    <Laptop className="mt-0.5 h-4 w-4 text-[var(--rfz-fg-muted)]" />
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-medium text-[var(--rfz-fg)]">
                          {sess.device_label}
                        </span>
                        {sess.current ? <Badge variant="success">Current</Badge> : null}
                      </div>
                      <p className="font-mono text-[11px] text-[var(--rfz-fg-muted)]">
                        {sess.ip_address || "local"} · last active {new Date(sess.last_seen_at).toLocaleString()}
                      </p>
                    </div>
                  </div>
                  <Button
                    size="icon"
                    variant="ghost"
                    aria-label={`Revoke ${sess.device_label}`}
                    onClick={() => revokeOne.mutate(sess.id)}
                  >
                    <Trash2 className="h-4 w-4 text-[var(--rfz-destructive)]" />
                  </Button>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-[var(--rfz-fg-muted)]">No active sessions found.</p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
