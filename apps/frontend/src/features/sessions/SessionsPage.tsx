import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Laptop, LogOut, Trash2 } from "lucide-react";
import {
  ExpressiveBadge,
  ExpressiveButton,
  ExpressiveCard,
  ExpressiveIconButton,
} from "@/components/expressive";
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
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="m3-type-headline-large text-[var(--md-sys-color-on-surface)]">
            Active Sessions
          </h1>
          <p className="m3-type-body-medium text-[var(--md-sys-color-on-surface-variant)]">
            Server-managed opaque sessions with refresh token rotation.
          </p>
        </div>
        <ExpressiveButton
          type="button"
          variant="danger"
          size="sm"
          disabled={revokeAll.isPending}
          leadingIcon={<LogOut className="h-4 w-4" aria-hidden="true" />}
          onClick={() => revokeAll.mutate()}
        >
          Sign Out All Devices
        </ExpressiveButton>
      </div>

      <ExpressiveCard surface="low" radius="expressive" className="space-y-5 p-6">
        <div className="space-y-1">
          <h2 className="m3-type-title-large tabular-nums text-[var(--md-sys-color-on-surface)]">
            Devices ({sessionsQuery.data?.length ?? 0})
          </h2>
          <p className="m3-type-body-small text-[var(--md-sys-color-on-surface-variant)]">
            Revoking a session invalidates its cookies and JWTs immediately.
          </p>
        </div>

        {sessionsQuery.isLoading ? (
          <p className="m3-type-body-small text-[var(--md-sys-color-on-surface-variant)]">
            Loading sessions…
          </p>
        ) : sessionsQuery.data && sessionsQuery.data.length > 0 ? (
          <div className="space-y-2.5">
            {sessionsQuery.data.map((sess) => (
              <div
                key={sess.id}
                className="m3-shape-card flex items-center justify-between gap-4 bg-[var(--md-sys-color-surface-container)] p-4 transition-colors hover:bg-[var(--md-sys-color-surface-container-high)]"
              >
                <div className="flex min-w-0 items-start gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[var(--md-sys-shape-corner-full)] bg-[var(--md-sys-color-surface-container-highest)] text-[var(--md-sys-color-on-surface-variant)]">
                    <Laptop className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="m3-type-title-small truncate text-[var(--md-sys-color-on-surface)]">
                        {sess.device_label}
                      </span>
                      {sess.current ? (
                        <ExpressiveBadge tone="success">Current</ExpressiveBadge>
                      ) : null}
                    </div>
                    <p className="font-mono text-[11px] tabular-nums text-[var(--md-sys-color-on-surface-variant)]">
                      {sess.ip_address || "local"} · last active{" "}
                      {new Date(sess.last_seen_at).toLocaleString()}
                    </p>
                  </div>
                </div>
                <ExpressiveIconButton
                  variant="standard"
                  size="sm"
                  label={`Revoke ${sess.device_label}`}
                  onClick={() => revokeOne.mutate(sess.id)}
                >
                  <Trash2
                    className="h-4 w-4 text-[var(--md-sys-color-error)]"
                    aria-hidden="true"
                  />
                </ExpressiveIconButton>
              </div>
            ))}
          </div>
        ) : (
          <p className="m3-type-body-small text-[var(--md-sys-color-on-surface-variant)]">
            No active sessions found.
          </p>
        )}
      </ExpressiveCard>
    </div>
  );
}
