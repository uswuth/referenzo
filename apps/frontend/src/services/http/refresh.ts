import { ApiClientError, classifyHttpFailure } from "./errors";

export interface RefreshedSession {
  user_id: string;
  session_id: string;
}

export type RefreshResult =
  | { status: "refreshed"; session: RefreshedSession }
  | { status: "unauthenticated"; error: ApiClientError }
  | { status: "failed"; error: ApiClientError }
  | { status: "invalidated" };

export interface AuthEventHandlers {
  /** Called when the backend definitively confirms the session is invalid/expired. */
  onDefinitiveAuthFailure?: (error: ApiClientError) => void;
  /** Called when a refresh succeeds with a valid session response. */
  onSessionRefreshed?: (session: RefreshedSession) => void;
  /** Called when a refresh returns a different user than the currently tracked user. */
  onIdentityMismatch?: (expectedUserId: string, actualUserId: string) => void;
}

export interface RefreshCoordinator {
  refresh: () => Promise<RefreshResult>;
  invalidateSession: () => void;
  beginSessionEnd: () => () => void;
  isSessionEnding: () => boolean;
  setActiveUserId: (userId: string | null) => void;
  getActiveUserId: () => string | null;
  getSessionEpoch: () => number;
  setAuthEventHandlers: (handlers: AuthEventHandlers) => void;
  notifyDefinitiveAuthFailure: (error: ApiClientError, expectedEpoch: number) => void;
}

/**
 * Coordinates single-flight `/auth/refresh` requests across concurrent callers.
 * Tracks a monotonically increasing session epoch so logout or user switches
 * immediately invalidate any in-flight refresh and prevent stale session revival.
 */
export function createRefreshCoordinator(
  performRefresh: () => Promise<RefreshedSession>,
): RefreshCoordinator {
  let inFlight: Promise<RefreshResult> | null = null;
  let inFlightEpoch = 0;
  let inFlightId = 0;
  let nextRefreshId = 0;
  let sessionEpoch = 0;
  let endingSessionCount = 0;
  let activeUserId: string | null = null;
  let failureNotifiedForEpoch: number | null = null;
  let handlers: AuthEventHandlers = {};

  const notifyDefinitiveAuthFailure = (error: ApiClientError, expectedEpoch: number) => {
    if (expectedEpoch !== sessionEpoch || endingSessionCount > 0) {
      return;
    }
    if (failureNotifiedForEpoch === expectedEpoch) {
      return;
    }
    failureNotifiedForEpoch = expectedEpoch;
    handlers.onDefinitiveAuthFailure?.(error);
  };

  const invalidateSession = () => {
    sessionEpoch += 1;
    activeUserId = null;
    failureNotifiedForEpoch = null;
    if (inFlight && inFlightEpoch !== sessionEpoch) {
      inFlight = null;
    }
  };

  const beginSessionEnd = (): (() => void) => {
    endingSessionCount += 1;
    let released = false;
    return () => {
      if (released) {
        return;
      }
      released = true;
      endingSessionCount = Math.max(0, endingSessionCount - 1);
    };
  };

  const setActiveUserId = (userId: string | null) => {
    if (userId !== activeUserId) {
      invalidateSession();
      activeUserId = userId;
    }
  };

  const refresh = (): Promise<RefreshResult> => {
    if (endingSessionCount > 0) {
      return Promise.resolve({ status: "invalidated" });
    }

    if (inFlight && inFlightEpoch === sessionEpoch) {
      return inFlight;
    }

    const requestEpoch = sessionEpoch;
    const expectedUserId = activeUserId;
    const refreshId = (nextRefreshId += 1);

    const promise = (async (): Promise<RefreshResult> => {
      try {
        const session = await performRefresh();

        if (requestEpoch !== sessionEpoch || endingSessionCount > 0) {
          return { status: "invalidated" };
        }

        if (expectedUserId && session.user_id !== expectedUserId) {
          invalidateSession();
          handlers.onIdentityMismatch?.(expectedUserId, session.user_id);
          return { status: "invalidated" };
        }

        activeUserId = session.user_id;
        failureNotifiedForEpoch = null;
        handlers.onSessionRefreshed?.(session);
        return { status: "refreshed", session };
      } catch (err) {
        if (requestEpoch !== sessionEpoch || endingSessionCount > 0) {
          return { status: "invalidated" };
        }

        const apiError =
          err instanceof ApiClientError
            ? err
            : new ApiClientError({
                message: err instanceof Error ? err.message : "Session refresh failed",
                code: "NETWORK_ERROR",
                status: 0,
                requestId: "",
                retryable: true,
                cause: err,
              });

        if (classifyHttpFailure(apiError) === "unauthenticated") {
          return { status: "unauthenticated", error: apiError };
        }

        return { status: "failed", error: apiError };
      } finally {
        if (inFlightId === refreshId) {
          inFlight = null;
        }
      }
    })();

    inFlight = promise;
    inFlightEpoch = requestEpoch;
    inFlightId = refreshId;
    return promise;
  };

  return {
    refresh,
    invalidateSession,
    beginSessionEnd,
    isSessionEnding: () => endingSessionCount > 0,
    setActiveUserId,
    getActiveUserId: () => activeUserId,
    getSessionEpoch: () => sessionEpoch,
    setAuthEventHandlers: (nextHandlers) => {
      handlers = nextHandlers;
    },
    notifyDefinitiveAuthFailure,
  };
}
