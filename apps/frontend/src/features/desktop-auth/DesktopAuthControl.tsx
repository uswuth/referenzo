import { Laptop, Loader2, LogIn, LogOut, RefreshCw, XCircle } from "lucide-react";
import { useEffect, useMemo, useSyncExternalStore } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  createDesktopAuthController,
  type DesktopAuthBindings,
  type DesktopAuthStatus,
  resolveDesktopAuthBindings,
} from "@/lib/desktopAuthBridge";

export interface DesktopAuthControlProps {
  /** Optional binding override for tests; defaults to the Wails runtime bridge. */
  bindings?: DesktopAuthBindings | null;
  /** Render a compact sidebar strip instead of a full card. */
  compact?: boolean;
  /** Optional callback fired when desktop auth status changes. */
  onStatusChange?: (status: DesktopAuthStatus) => void;
}

const STATUS_META: Record<
  DesktopAuthStatus["state"],
  { label: string; variant: "default" | "info" | "success" | "destructive" }
> = {
  signed_out: { label: "Signed out", variant: "default" },
  authorizing: { label: "Authorizing…", variant: "info" },
  signed_in: { label: "Signed in", variant: "success" },
  error: { label: "Error", variant: "destructive" },
};

export function DesktopAuthControl({
  bindings: bindingsProp,
  compact = false,
  onStatusChange,
}: DesktopAuthControlProps) {
  const bindings = useMemo(
    () => (bindingsProp !== undefined ? bindingsProp : resolveDesktopAuthBindings()),
    [bindingsProp],
  );

  const controller = useMemo(
    () => (bindings ? createDesktopAuthController(bindings) : null),
    [bindings],
  );

  const snapshot = useSyncExternalStore(
    (onStoreChange) => (controller ? controller.subscribe(onStoreChange) : () => {}),
    () =>
      controller
        ? controller.getState()
        : {
            status: { state: "signed_out" as const },
            initializing: false,
            loginPending: false,
            logoutPending: false,
            refreshPending: false,
          },
    () =>
      controller
        ? controller.getState()
        : {
            status: { state: "signed_out" as const },
            initializing: false,
            loginPending: false,
            logoutPending: false,
            refreshPending: false,
          },
  );

  useEffect(() => {
    if (!controller) {
      return;
    }
    let active = true;
    void controller.initialize().then((next) => {
      if (active) {
        onStatusChange?.(next);
      }
    });
    return () => {
      active = false;
    };
  }, [controller, onStatusChange]);

  if (!controller) {
    return null;
  }

  const { status, initializing, loginPending, logoutPending, refreshPending } = snapshot;
  const meta = STATUS_META[status.state];
  const busy = initializing || loginPending || logoutPending || refreshPending;

  const handleLogin = async () => {
    const next = await controller.startLogin();
    if (next) {
      onStatusChange?.(next);
    }
  };

  const handleLogout = async () => {
    const next = await controller.logout();
    if (next) {
      onStatusChange?.(next);
    }
  };

  const handleRefresh = async () => {
    const next = await controller.refreshSession();
    if (next) {
      onStatusChange?.(next);
    }
  };

  const handleCancel = async () => {
    await controller.cancelLogin();
  };

  if (compact) {
    return (
      <div className="space-y-2 border-t border-[var(--rfz-border)] pt-3 text-xs">
        <div className="flex items-center justify-between px-2">
          <span className="flex items-center gap-1 text-[var(--rfz-fg-muted)]">
            <Laptop className="h-3 w-3" /> Desktop Auth
          </span>
          <Badge variant={meta.variant} role="status">
            {initializing ? "Restoring…" : meta.label}
          </Badge>
        </div>
        {status.error ? (
          <p role="alert" className="px-2 text-[11px] text-[var(--rfz-destructive)]">
            {status.error}
          </p>
        ) : null}
        {status.state === "signed_in" ? (
          <div className="flex gap-1 px-1">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="flex-1 justify-start"
              disabled={busy}
              onClick={() => void handleRefresh()}
            >
              {refreshPending ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <RefreshCw className="h-3.5 w-3.5" />
              )}
              Refresh
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="flex-1 justify-start"
              disabled={logoutPending}
              onClick={() => void handleLogout()}
            >
              {logoutPending ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <LogOut className="h-3.5 w-3.5" />
              )}
              Logout
            </Button>
          </div>
        ) : status.state === "authorizing" ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="w-full justify-start"
            onClick={() => void handleCancel()}
          >
            <XCircle className="h-3.5 w-3.5" /> Cancel Login
          </Button>
        ) : (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="w-full justify-start"
            disabled={busy}
            onClick={() => void handleLogin()}
          >
            {loginPending ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <LogIn className="h-3.5 w-3.5" />
            )}
            Desktop Login
          </Button>
        )}
      </div>
    );
  }

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between gap-2">
          <CardTitle className="flex items-center gap-2 text-sm">
            <Laptop className="h-4 w-4 text-[var(--rfz-primary)]" />
            Desktop Session (OAuth PKCE)
          </CardTitle>
          <Badge variant={meta.variant} role="status">
            {initializing ? "Restoring…" : meta.label}
          </Badge>
        </div>
        <CardDescription className="text-xs">
          Authenticate via your system browser. Tokens remain inside the native desktop runtime.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {status.state === "signed_in" && status.user_id ? (
          <p className="text-xs text-[var(--rfz-fg-muted)]">
            Connected as <span className="font-mono text-[var(--rfz-fg)]">{status.user_id}</span>
          </p>
        ) : null}

        {status.error ? (
          <p role="alert" className="text-xs text-[var(--rfz-destructive)]">
            {status.error}
          </p>
        ) : null}

        <div className="flex flex-wrap gap-2">
          {status.state === "signed_in" ? (
            <>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={busy}
                onClick={() => void handleRefresh()}
              >
                {refreshPending ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <RefreshCw className="h-3.5 w-3.5" />
                )}
                Refresh Session
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={logoutPending}
                onClick={() => void handleLogout()}
              >
                {logoutPending ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <LogOut className="h-3.5 w-3.5" />
                )}
                Logout
              </Button>
            </>
          ) : status.state === "authorizing" ? (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => void handleCancel()}
            >
              <XCircle className="h-3.5 w-3.5" />
              Cancel Login
            </Button>
          ) : (
            <Button
              type="button"
              size="sm"
              disabled={busy}
              onClick={() => void handleLogin()}
            >
              {loginPending ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <LogIn className="h-3.5 w-3.5" />
              )}
              Sign in with Browser
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
