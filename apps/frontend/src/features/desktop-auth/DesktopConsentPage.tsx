import { useMutation, useQuery } from "@tanstack/react-query";
import { AlertCircle, CheckCircle2, Clock, Laptop, Loader2, ShieldAlert, XCircle } from "lucide-react";
import { useRef, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader } from "@/components/ui/card";
import { ApiClientError, formatApiError } from "@/lib/api";
import {
  desktopAuthApi,
  getDesktopClientLabel,
  isValidLoopbackCallbackUrl,
  isValidTransactionId,
  type DesktopTransactionMetadata,
} from "@/lib/desktopAuthApi";

export interface DesktopConsentPageProps {
  transactionId: string | null;
  accountLabel?: string;
  onNavigateHome: () => void;
  /** Injectable redirect hook for testing; defaults to `window.location.assign`. */
  onRedirect?: (url: string) => void;
}

type ActionKind = "approve" | "deny";

function isTimestampExpired(isoTimestamp: string): boolean {
  const expiresMs = Date.parse(isoTimestamp);
  if (Number.isNaN(expiresMs)) {
    return true;
  }
  return expiresMs <= Date.now();
}

function defaultRedirect(url: string): void {
  window.location.assign(url);
}

function formatExpiration(isoTimestamp: string): string {
  const date = new Date(isoTimestamp);
  if (Number.isNaN(date.getTime())) {
    return "unknown time";
  }
  return date.toLocaleString();
}

function getEffectiveStatus(tx: DesktopTransactionMetadata): DesktopTransactionMetadata["status"] {
  if (tx.status === "pending" && isTimestampExpired(tx.expires_at)) {
    return "expired";
  }
  return tx.status;
}

function isStateConflictError(error: unknown): boolean {
  return error instanceof ApiClientError && (error.status === 400 || error.status === 409);
}

export function DesktopConsentPage({
  transactionId,
  accountLabel,
  onNavigateHome,
  onRedirect = defaultRedirect,
}: DesktopConsentPageProps) {
  const validId = isValidTransactionId(transactionId) ? transactionId.trim() : null;
  const submittingRef = useRef(false);
  const [activeAction, setActiveAction] = useState<ActionKind | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [redirecting, setRedirecting] = useState<ActionKind | null>(null);

  const txQuery = useQuery({
    queryKey: ["desktop-auth-transaction", validId],
    queryFn: ({ signal }) => desktopAuthApi.getTransaction(validId!, { signal }),
    enabled: Boolean(validId),
    retry: false,
    staleTime: 0,
    gcTime: 0,
    refetchOnWindowFocus: false,
  });

  const handleCallbackRedirect = (kind: ActionKind, redirectUrl: string) => {
    if (!isValidLoopbackCallbackUrl(redirectUrl)) {
      submittingRef.current = false;
      setActiveAction(null);
      setActionError(
        "The server returned an invalid desktop callback address. Please restart sign-in from the desktop app.",
      );
      return;
    }

    setRedirecting(kind);
    onRedirect(redirectUrl);
  };

  const handleMutationError = (error: unknown) => {
    submittingRef.current = false;
    setActiveAction(null);
    setActionError(formatApiError(error));

    if (isStateConflictError(error)) {
      void txQuery.refetch();
    }
  };

  const approveMutation = useMutation({
    mutationFn: (id: string) => desktopAuthApi.approveTransaction(id),
    onSuccess: (res) => handleCallbackRedirect("approve", res.redirect_url),
    onError: handleMutationError,
  });

  const denyMutation = useMutation({
    mutationFn: (id: string) => desktopAuthApi.denyTransaction(id),
    onSuccess: (res) => handleCallbackRedirect("deny", res.redirect_url),
    onError: handleMutationError,
  });

  const isBusy =
    approveMutation.isPending || denyMutation.isPending || redirecting !== null;

  const submitAction = (kind: ActionKind) => {
    if (!validId || !txQuery.data || submittingRef.current || isBusy) {
      return;
    }
    if (getEffectiveStatus(txQuery.data) !== "pending") {
      setActionError("This authorization request is no longer pending.");
      void txQuery.refetch();
      return;
    }

    submittingRef.current = true;
    setActiveAction(kind);
    setActionError(null);

    if (kind === "approve") {
      approveMutation.mutate(validId);
    } else {
      denyMutation.mutate(validId);
    }
  };

  return (
    <main className="flex min-h-screen items-center justify-center bg-[var(--md-sys-color-surface)] p-4 sm:p-6">
      <div className="w-full max-w-md space-y-6">
        <header className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div
              aria-hidden="true"
              className="flex h-9 w-9 items-center justify-center rounded-[var(--md-sys-shape-corner-medium)] bg-[var(--md-sys-color-primary)] text-sm font-bold text-[var(--md-sys-color-on-primary)]"
            >
              R
            </div>
            <div>
              <p className="text-sm font-semibold leading-tight text-[var(--md-sys-color-on-surface)]">
                Referenzo
              </p>
              <p className="text-xs text-[var(--md-sys-color-on-surface-variant)]">
                Desktop Authorization
              </p>
            </div>
          </div>
          {accountLabel ? (
            <Badge variant="default" className="max-w-[11rem] truncate">
              {accountLabel}
            </Badge>
          ) : null}
        </header>

        <Card>
          {!validId ? (
            <TerminalState
              icon={ShieldAlert}
              tone="destructive"
              badge="Invalid Request"
              title="Missing or invalid authorization request"
              description="This link does not contain a valid desktop transaction identifier. Start sign-in again from the Referenzo desktop application."
              actionLabel="Return to Referenzo"
              onAction={onNavigateHome}
            />
          ) : txQuery.isLoading ? (
            <CardContent
              role="status"
              aria-live="polite"
              className="flex flex-col items-center gap-3 py-10 text-center"
            >
              <Loader2 className="h-5 w-5 animate-spin text-[var(--md-sys-color-on-surface-variant)]" aria-hidden="true" />
              <p className="text-sm font-medium text-[var(--md-sys-color-on-surface)]">
                Checking authorization request…
              </p>
              <p className="text-xs text-[var(--md-sys-color-on-surface-variant)]">
                Verifying request status with Referenzo.
              </p>
            </CardContent>
          ) : txQuery.isError ? (
            <ErrorState
              error={txQuery.error}
              isRetrying={txQuery.isFetching}
              onRetry={() => void txQuery.refetch()}
              onNavigateHome={onNavigateHome}
            />
          ) : txQuery.data ? (
            <TransactionView
              transaction={txQuery.data}
              activeAction={activeAction}
              actionError={actionError}
              redirecting={redirecting}
              isBusy={isBusy}
              onApprove={() => submitAction("approve")}
              onDeny={() => submitAction("deny")}
              onNavigateHome={onNavigateHome}
            />
          ) : null}
        </Card>
      </div>
    </main>
  );
}

interface TransactionViewProps {
  transaction: DesktopTransactionMetadata;
  activeAction: ActionKind | null;
  actionError: string | null;
  redirecting: ActionKind | null;
  isBusy: boolean;
  onApprove: () => void;
  onDeny: () => void;
  onNavigateHome: () => void;
}

function TransactionView({
  transaction,
  activeAction,
  actionError,
  redirecting,
  isBusy,
  onApprove,
  onDeny,
  onNavigateHome,
}: TransactionViewProps) {
  const clientLabel = getDesktopClientLabel(transaction.client_id);

  if (redirecting !== null) {
    return (
      <CardContent
        role="status"
        aria-live="polite"
        className="flex flex-col items-center gap-3 py-10 text-center"
      >
        <CheckCircle2
          className="h-6 w-6 text-[var(--md-sys-color-success)]"
          aria-hidden="true"
        />
        <h1 className="text-base font-semibold text-[var(--md-sys-color-on-surface)]">
          {redirecting === "approve" ? "Access approved" : "Request denied"}
        </h1>
        <p className="text-xs text-[var(--md-sys-color-on-surface-variant)]">
          Returning to {clientLabel}. You can close this tab if the application does not open automatically.
        </p>
      </CardContent>
    );
  }

  const status = getEffectiveStatus(transaction);

  if (status === "expired") {
    return (
      <TerminalState
        icon={Clock}
        tone="warning"
        badge="Expired"
        title="Authorization request expired"
        description={`The request from ${clientLabel} expired before it was completed. Start sign-in again from the desktop application.`}
        actionLabel="Return to Referenzo"
        onAction={onNavigateHome}
      />
    );
  }

  if (status === "denied") {
    return (
      <TerminalState
        icon={XCircle}
        tone="destructive"
        badge="Denied"
        title="Authorization request denied"
        description={`Access for ${clientLabel} was denied. No desktop session was created.`}
        actionLabel="Return to Referenzo"
        onAction={onNavigateHome}
      />
    );
  }

  if (status === "consumed") {
    return (
      <TerminalState
        icon={CheckCircle2}
        tone="info"
        badge="Completed"
        title="Authorization request already completed"
        description={`This request for ${clientLabel} has already been used. You can safely close this tab or start a new sign-in from the desktop application.`}
        actionLabel="Return to Referenzo"
        onAction={onNavigateHome}
      />
    );
  }

  if (status === "approved") {
    return (
      <TerminalState
        icon={CheckCircle2}
        tone="info"
        badge="Approved"
        title="Authorization already approved"
        description={`This request for ${clientLabel} has already been approved and is awaiting completion in the desktop application.`}
        actionLabel="Return to Referenzo"
        onAction={onNavigateHome}
      />
    );
  }

  return (
    <>
      <CardHeader className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex h-10 w-10 items-center justify-center rounded-[var(--md-sys-shape-corner-medium)] border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container)]">
            <Laptop className="h-5 w-5 text-[var(--md-sys-color-on-surface)]" aria-hidden="true" />
          </div>
          <Badge variant="info">Pending approval</Badge>
        </div>
        <div className="space-y-1">
          <h1 className="text-lg font-semibold leading-snug tracking-tight text-[var(--md-sys-color-on-surface)]">
            Authorize {clientLabel}
          </h1>
          <CardDescription className="text-xs leading-relaxed">
            This application is requesting to sign in as your Referenzo account.
          </CardDescription>
        </div>
      </CardHeader>

      <CardContent className="space-y-5">
        <dl className="space-y-2 rounded-[var(--md-sys-shape-corner-medium)] border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container)] p-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <dt className="text-[var(--md-sys-color-on-surface-variant)]">Application</dt>
            <dd className="font-medium text-[var(--md-sys-color-on-surface)]">{clientLabel}</dd>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <dt className="text-[var(--md-sys-color-on-surface-variant)]">Client ID</dt>
            <dd className="font-mono text-[11px] text-[var(--md-sys-color-on-surface-variant)]">
              {transaction.client_id}
            </dd>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <dt className="text-[var(--md-sys-color-on-surface-variant)]">Expires</dt>
            <dd className="text-[var(--md-sys-color-on-surface-variant)]">
              {formatExpiration(transaction.expires_at)}
            </dd>
          </div>
        </dl>

        <p className="text-xs leading-relaxed text-[var(--md-sys-color-on-surface-variant)]">
          Approving creates a desktop session for your account. Denying cancels this request and
          returns you to the desktop app without signing in.
        </p>

        {actionError ? (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-[var(--md-sys-shape-corner-small)] border border-[var(--md-sys-color-error)]/30 bg-[var(--md-sys-color-error-container)] px-3 py-2 text-xs text-[var(--md-sys-color-on-error-container)]"
          >
            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{actionError}</span>
          </div>
        ) : null}

        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button
            type="button"
            variant="secondary"
            disabled={isBusy}
            onClick={onDeny}
            className="w-full sm:w-auto"
          >
            {activeAction === "deny" ? "Denying…" : "Deny"}
          </Button>
          <Button
            type="button"
            variant="default"
            disabled={isBusy}
            onClick={onApprove}
            className="w-full sm:w-auto"
          >
            {activeAction === "approve" ? "Approving…" : "Approve"}
          </Button>
        </div>
      </CardContent>
    </>
  );
}

interface ErrorStateProps {
  error: unknown;
  isRetrying: boolean;
  onRetry: () => void;
  onNavigateHome: () => void;
}

function ErrorState({ error, isRetrying, onRetry, onNavigateHome }: ErrorStateProps) {
  const isNotFound = error instanceof ApiClientError && error.status === 404;
  const isBadRequest = error instanceof ApiClientError && error.status === 400;
  const canRetry = !isNotFound && !isBadRequest;

  const title = isNotFound
    ? "Authorization request not found"
    : isBadRequest
      ? "Invalid authorization request"
      : "Unable to load authorization request";

  const description = isNotFound
    ? "This request may have expired or been removed. Start sign-in again from the Referenzo desktop application."
    : isBadRequest
      ? "The transaction identifier could not be accepted. Start sign-in again from the Referenzo desktop application."
      : formatApiError(error);

  return (
    <CardContent role="alert" className="space-y-4 py-6">
      <div className="flex items-start gap-3">
        <AlertCircle
          className="mt-0.5 h-5 w-5 shrink-0 text-[var(--md-sys-color-error)]"
          aria-hidden="true"
        />
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-base font-semibold text-[var(--md-sys-color-on-surface)]">{title}</h1>
            <Badge variant="destructive">{isNotFound ? "Not found" : "Error"}</Badge>
          </div>
          <p className="text-xs leading-relaxed text-[var(--md-sys-color-on-surface-variant)]">{description}</p>
        </div>
      </div>

      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button type="button" variant="ghost" onClick={onNavigateHome}>
          Return to Referenzo
        </Button>
        {canRetry ? (
          <Button type="button" variant="secondary" disabled={isRetrying} onClick={onRetry}>
            {isRetrying ? "Retrying…" : "Try again"}
          </Button>
        ) : null}
      </div>
    </CardContent>
  );
}

interface TerminalStateProps {
  icon: React.ComponentType<{ className?: string }>;
  tone: "warning" | "destructive" | "info";
  badge: string;
  title: string;
  description: string;
  actionLabel: string;
  onAction: () => void;
}

function TerminalState({
  icon: Icon,
  tone,
  badge,
  title,
  description,
  actionLabel,
  onAction,
}: TerminalStateProps) {
  const iconColor =
    tone === "destructive"
      ? "text-[var(--md-sys-color-error)]"
      : tone === "warning"
        ? "text-[var(--md-sys-color-warning)]"
        : "text-[var(--md-sys-color-info)]";

  return (
    <>
      <CardHeader className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <Icon className={`h-6 w-6 ${iconColor}`} aria-hidden="true" />
          <Badge variant={tone}>{badge}</Badge>
        </div>
        <div className="space-y-1">
          <h1 className="text-base font-semibold leading-none tracking-tight text-[var(--md-sys-color-on-surface)]">
            {title}
          </h1>
          <CardDescription className="text-xs leading-relaxed">{description}</CardDescription>
        </div>
      </CardHeader>
      <CardContent className="flex justify-end">
        <Button type="button" variant="secondary" onClick={onAction}>
          {actionLabel}
        </Button>
      </CardContent>
    </>
  );
}
