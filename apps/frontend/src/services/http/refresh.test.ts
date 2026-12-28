import { AxiosError, type AxiosRequestConfig, type InternalAxiosRequestConfig } from "axios";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { z } from "zod";
import { api } from "@/lib/api";
import { useInspectorStore } from "@/store/useInspectorStore";
import {
  ApiClientError,
  apiRequest,
  cancelPendingRequests,
  createRefreshCoordinator,
  httpClient,
  isCancelledError,
  refreshCoordinator,
} from "./index";

const profileSchema = z.object({ user_id: z.string() });

function createDeferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function makeAxiosError(status: number, code: string, message: string): AxiosError {
  const err = new AxiosError(message, "ERR_BAD_REQUEST");
  err.response = {
    status,
    statusText: message,
    headers: {},
    config: {} as InternalAxiosRequestConfig,
    data: {
      success: false,
      request_id: `req-${status}`,
      error: { code, message, retryable: status >= 500 || status === 429 },
    },
  };
  return err;
}

describe("single-flight refresh coordination", () => {
  beforeEach(() => {
    useInspectorStore.getState().clearLogs();
    refreshCoordinator.invalidateSession();
    refreshCoordinator.setAuthEventHandlers({});
  });

  afterEach(() => {
    cancelPendingRequests();
    vi.restoreAllMocks();
  });

  it("shares a single /auth/refresh across concurrent 401 requests and retries eligible GETs once", async () => {
    refreshCoordinator.setActiveUserId("user-1");
    const refreshDeferred = createDeferred<{
      status: number;
      data: { success: true; data: { user_id: string; session_id: string }; request_id: string };
    }>();

    let refreshCalls = 0;
    const attempts = new Map<string, number>();

    vi.spyOn(httpClient, "request").mockImplementation((config: AxiosRequestConfig) => {
      const url = String(config.url ?? "");
      if (url.endsWith("/auth/refresh")) {
        refreshCalls += 1;
        return refreshDeferred.promise;
      }
      const next = (attempts.get(url) ?? 0) + 1;
      attempts.set(url, next);
      if (next === 1) {
        return Promise.reject(makeAxiosError(401, "UNAUTHORIZED", "expired"));
      }
      return Promise.resolve({
        status: 200,
        data: { success: true, data: { user_id: "user-1" }, request_id: "req-ok" },
      });
    });

    const p1 = apiRequest("GET", "/profiles/me", profileSchema);
    const p2 = apiRequest("GET", "/sessions/me", profileSchema);
    await Promise.resolve();
    await Promise.resolve();

    expect(refreshCalls).toBe(1);

    refreshDeferred.resolve({
      status: 200,
      data: {
        success: true,
        data: { user_id: "user-1", session_id: "sess-2" },
        request_id: "req-ref",
      },
    });

    await expect(p1).resolves.toEqual({ user_id: "user-1" });
    await expect(p2).resolves.toEqual({ user_id: "user-1" });
    expect(refreshCalls).toBe(1);
    expect(attempts.get("/api/v1/profiles/me")).toBe(2);
    expect(attempts.get("/api/v1/sessions/me")).toBe(2);
  });

  it("propagates refresh 401 failure and notifies onDefinitiveAuthFailure only once per epoch", async () => {
    refreshCoordinator.setActiveUserId("user-1");
    const onDefinitiveAuthFailure = vi.fn();
    refreshCoordinator.setAuthEventHandlers({ onDefinitiveAuthFailure });

    vi.spyOn(httpClient, "request").mockImplementation((config: AxiosRequestConfig) => {
      const url = String(config.url ?? "");
      if (url.endsWith("/auth/refresh")) {
        return Promise.reject(makeAxiosError(401, "UNAUTHORIZED", "refresh expired"));
      }
      return Promise.reject(makeAxiosError(401, "UNAUTHORIZED", "access expired"));
    });

    const [r1, r2] = await Promise.allSettled([
      apiRequest("GET", "/profiles/me", profileSchema),
      apiRequest("GET", "/sessions/me", profileSchema),
    ]);

    expect(r1.status).toBe("rejected");
    expect(r2.status).toBe("rejected");
    expect(onDefinitiveAuthFailure).toHaveBeenCalledTimes(1);
  });

  it("does not trigger logout on refresh 5xx, 429, network, or malformed 2xx errors and preserves original error as cause", async () => {
    const onDefinitiveAuthFailure = vi.fn();
    refreshCoordinator.setAuthEventHandlers({ onDefinitiveAuthFailure });

    const refreshFailureModes: Array<() => Promise<unknown>> = [
      () => Promise.reject(makeAxiosError(503, "UNAVAILABLE", "server down")),
      () => Promise.reject(makeAxiosError(429, "RATE_LIMITED", "too many")),
      () => Promise.reject(new Error("offline")),
      () => Promise.resolve({ status: 200, data: { malformed: true } }),
    ];

    for (const failRefresh of refreshFailureModes) {
      refreshCoordinator.invalidateSession();
      vi.spyOn(httpClient, "request").mockImplementation((config: AxiosRequestConfig) => {
        if (String(config.url ?? "").endsWith("/auth/refresh")) {
          return failRefresh();
        }
        return Promise.reject(makeAxiosError(401, "UNAUTHORIZED", "expired"));
      });

      let caught: unknown;
      try {
        await apiRequest("GET", "/profiles/me", profileSchema);
      } catch (err) {
        caught = err;
      }

      expect(caught).toBeInstanceOf(ApiClientError);
      expect((caught as ApiClientError).cause).toBeInstanceOf(ApiClientError);
      expect(((caught as ApiClientError).cause as ApiClientError).status).toBe(401);
      expect(onDefinitiveAuthFailure).not.toHaveBeenCalled();
      vi.restoreAllMocks();
    }
  });

  it("does not reuse a settled refresh promise on a later independent call", async () => {
    let calls = 0;
    const coordinator = createRefreshCoordinator(async () => {
      calls += 1;
      if (calls === 1) {
        throw new ApiClientError({
          message: "temporary",
          code: "NETWORK_ERROR",
          status: 0,
          requestId: "",
          retryable: true,
        });
      }
      return { user_id: "user-1", session_id: "sess-new" };
    });

    const first = await coordinator.refresh();
    expect(first.status).toBe("failed");

    const second = await coordinator.refresh();
    expect(second).toEqual({
      status: "refreshed",
      session: { user_id: "user-1", session_id: "sess-new" },
    });
    expect(calls).toBe(2);
  });

  it("never retries indefinitely when the retried request also returns 401", async () => {
    const onDefinitiveAuthFailure = vi.fn();
    refreshCoordinator.setAuthEventHandlers({ onDefinitiveAuthFailure });

    let profileCalls = 0;
    let refreshCalls = 0;
    vi.spyOn(httpClient, "request").mockImplementation((config: AxiosRequestConfig) => {
      if (String(config.url ?? "").endsWith("/auth/refresh")) {
        refreshCalls += 1;
        return Promise.resolve({
          status: 200,
          data: {
            success: true,
            data: { user_id: "user-1", session_id: "sess-2" },
            request_id: "req-ref",
          },
        });
      }
      profileCalls += 1;
      return Promise.reject(makeAxiosError(401, "UNAUTHORIZED", "still unauthorized"));
    });

    await expect(apiRequest("GET", "/profiles/me", profileSchema)).rejects.toMatchObject({
      status: 401,
    });
    expect(refreshCalls).toBe(1);
    expect(profileCalls).toBe(2);
    expect(onDefinitiveAuthFailure).toHaveBeenCalledTimes(1);
  });

  it("does not replay an aborted request after refresh completes", async () => {
    const abortController = new AbortController();
    const refreshDeferred = createDeferred<{
      status: number;
      data: { success: true; data: { user_id: string; session_id: string }; request_id: string };
    }>();

    let profileCalls = 0;
    vi.spyOn(httpClient, "request").mockImplementation((config: AxiosRequestConfig) => {
      if (String(config.url ?? "").endsWith("/auth/refresh")) {
        return refreshDeferred.promise;
      }
      profileCalls += 1;
      return Promise.reject(makeAxiosError(401, "UNAUTHORIZED", "expired"));
    });

    const req = apiRequest("GET", "/profiles/me", profileSchema, undefined, {
      signal: abortController.signal,
    });
    await Promise.resolve();

    abortController.abort("user-navigated");
    refreshDeferred.resolve({
      status: 200,
      data: {
        success: true,
        data: { user_id: "user-1", session_id: "sess-2" },
        request_id: "req-ref",
      },
    });

    await expect(req).rejects.toSatisfy((err) => isCancelledError(err));
    expect(profileCalls).toBe(1);
  });

  it("does not blindly retry non-idempotent mutations after refresh", async () => {
    let calls = 0;
    vi.spyOn(httpClient, "request").mockImplementation((config: AxiosRequestConfig) => {
      if (String(config.url ?? "").endsWith("/auth/refresh")) {
        return Promise.resolve({
          status: 200,
          data: {
            success: true,
            data: { user_id: "user-1", session_id: "sess-2" },
            request_id: "req-ref",
          },
        });
      }
      calls += 1;
      return Promise.reject(makeAxiosError(401, "UNAUTHORIZED", "expired"));
    });

    await expect(apiRequest("POST", "/items", profileSchema, { name: "x" })).rejects.toMatchObject({
      status: 401,
    });
    expect(calls).toBe(1);
  });

  it("invalidates a late refresh when logout occurs concurrently", async () => {
    const refreshDeferred = createDeferred<{ user_id: string; session_id: string }>();
    const onSessionRefreshed = vi.fn();

    const coordinator = createRefreshCoordinator(() => refreshDeferred.promise);
    coordinator.setActiveUserId("user-1");
    coordinator.setAuthEventHandlers({ onSessionRefreshed });

    const refreshPromise = coordinator.refresh();
    coordinator.invalidateSession();

    refreshDeferred.resolve({ user_id: "user-1", session_id: "sess-stale" });

    await expect(refreshPromise).resolves.toEqual({ status: "invalidated" });
    expect(onSessionRefreshed).not.toHaveBeenCalled();
    expect(coordinator.getActiveUserId()).toBeNull();
  });

  it("prevents cross-user contamination on identity mismatch and user switch", async () => {
    const onIdentityMismatch = vi.fn();
    const coordinator = createRefreshCoordinator(async () => ({
      user_id: "user-2",
      session_id: "sess-2",
    }));
    coordinator.setActiveUserId("user-1");
    coordinator.setAuthEventHandlers({ onIdentityMismatch });

    const result = await coordinator.refresh();
    expect(result).toEqual({ status: "invalidated" });
    expect(onIdentityMismatch).toHaveBeenCalledWith("user-1", "user-2");
    expect(coordinator.getActiveUserId()).toBeNull();
  });
});

describe("destructive auth operations", () => {
  beforeEach(() => {
    useInspectorStore.getState().clearLogs();
    useInspectorStore.getState().addLog({
      method: "GET",
      path: "/profiles/me",
      status: 200,
      ok: true,
      durationMs: 5,
      requestId: "req-seed",
      payload: {},
    });
    refreshCoordinator.setActiveUserId("user-1");
  });

  afterEach(() => {
    cancelPendingRequests();
    vi.restoreAllMocks();
  });

  it.each([
    {
      name: "logout",
      call: () => api.logout(),
      response: { logged_out: true },
    },
    {
      name: "logoutAll",
      call: () => api.logoutAll(),
      response: { logged_out_all: true },
    },
    {
      name: "deactivateAccount",
      call: () => api.deactivateAccount(),
      response: { deactivated: true },
    },
  ])("$name clears logs, cancels pending requests, and invalidates session only on success", async ({ call, response }) => {
    const pendingDeferred = createDeferred<never>();
    const pendingSignals: Array<AbortSignal | undefined> = [];

    vi.spyOn(httpClient, "request").mockImplementation((config: AxiosRequestConfig) => {
      if (String(config.url ?? "").endsWith("/slow")) {
        const signal = config.signal as AbortSignal | undefined;
        pendingSignals.push(signal);
        return new Promise((_res, rej) => {
          signal?.addEventListener("abort", () => rej(new AxiosError("canceled", "ERR_CANCELED")), {
            once: true,
          });
          void pendingDeferred.promise;
        });
      }
      return Promise.resolve({
        status: 200,
        data: { success: true, data: response, request_id: "req-ok" },
      });
    });

    const slowReq = apiRequest("GET", "/slow", profileSchema);
    const epochBefore = refreshCoordinator.getSessionEpoch();

    await expect(call()).resolves.toEqual(response);

    expect(pendingSignals[0]?.aborted).toBe(true);
    await expect(slowReq).rejects.toSatisfy((err) => isCancelledError(err));
    expect(useInspectorStore.getState().logs).toHaveLength(0);
    expect(refreshCoordinator.getSessionEpoch()).toBeGreaterThan(epochBefore);
    expect(refreshCoordinator.getActiveUserId()).toBeNull();
  });

  it.each([
    { name: "network error", err: () => new Error("offline") },
    { name: "server 500", err: () => makeAxiosError(500, "INTERNAL", "boom") },
    { name: "cancelled", err: () => new AxiosError("canceled", "ERR_CANCELED") },
  ])("logout preserves logs, pending requests, and session epoch on $name", async ({ err }) => {
    const pendingDeferred = createDeferred<{
      status: number;
      data: { success: true; data: { user_id: string }; request_id: string };
    }>();
    const pendingSignals: Array<AbortSignal | undefined> = [];

    vi.spyOn(httpClient, "request").mockImplementation((config: AxiosRequestConfig) => {
      if (String(config.url ?? "").endsWith("/slow")) {
        pendingSignals.push(config.signal as AbortSignal | undefined);
        return pendingDeferred.promise;
      }
      return Promise.reject(err());
    });

    const slowReq = apiRequest("GET", "/slow", profileSchema);
    const epochBefore = refreshCoordinator.getSessionEpoch();

    await expect(api.logout()).rejects.toBeInstanceOf(ApiClientError);

    expect(pendingSignals[0]?.aborted).toBe(false);
    expect(refreshCoordinator.getSessionEpoch()).toBe(epochBefore);
    expect(refreshCoordinator.getActiveUserId()).toBe("user-1");
    expect(useInspectorStore.getState().logs.length).toBeGreaterThan(0);

    pendingDeferred.resolve({
      status: 200,
      data: { success: true, data: { user_id: "user-1" }, request_id: "req-slow" },
    });
    await expect(slowReq).resolves.toEqual({ user_id: "user-1" });
  });

  it.each([
    { name: "logout", call: () => api.logout() },
    { name: "logoutAll", call: () => api.logoutAll() },
    { name: "deactivateAccount", call: () => api.deactivateAccount() },
  ])("$name returning 401 clears local session state, pending requests, and logs while rethrowing 401", async ({ call }) => {
    const pendingSignals: Array<AbortSignal | undefined> = [];
    const pendingDeferred = createDeferred<never>();

    vi.spyOn(httpClient, "request").mockImplementation((config: AxiosRequestConfig) => {
      if (String(config.url ?? "").endsWith("/slow")) {
        const signal = config.signal as AbortSignal | undefined;
        pendingSignals.push(signal);
        return new Promise((_res, rej) => {
          signal?.addEventListener("abort", () => rej(new AxiosError("canceled", "ERR_CANCELED")), {
            once: true,
          });
          void pendingDeferred.promise;
        });
      }
      return Promise.reject(makeAxiosError(401, "UNAUTHORIZED", "already signed out"));
    });

    const slowReq = apiRequest("GET", "/slow", profileSchema);
    const epochBefore = refreshCoordinator.getSessionEpoch();

    await expect(call()).rejects.toMatchObject({ status: 401 });

    expect(pendingSignals[0]?.aborted).toBe(true);
    await expect(slowReq).rejects.toSatisfy((err) => isCancelledError(err));
    expect(useInspectorStore.getState().logs).toHaveLength(0);
    expect(refreshCoordinator.getSessionEpoch()).toBeGreaterThan(epochBefore);
    expect(refreshCoordinator.getActiveUserId()).toBeNull();
    expect(refreshCoordinator.isSessionEnding()).toBe(false);
  });

  it("blocks new refreshes while logout is in flight and restores refresh capability after transient failure", async () => {
    const logoutDeferred = createDeferred<never>();
    let refreshCalls = 0;

    vi.spyOn(httpClient, "request").mockImplementation((config: AxiosRequestConfig) => {
      const url = String(config.url ?? "");
      if (url.endsWith("/auth/logout")) {
        return logoutDeferred.promise;
      }
      if (url.endsWith("/auth/refresh")) {
        refreshCalls += 1;
        return Promise.resolve({
          status: 200,
          data: {
            success: true,
            data: { user_id: "user-1", session_id: "sess-2" },
            request_id: "req-ref",
          },
        });
      }
      return Promise.reject(makeAxiosError(401, "UNAUTHORIZED", "expired"));
    });

    const logoutPromise = api.logout();
    expect(refreshCoordinator.isSessionEnding()).toBe(true);

    await expect(apiRequest("GET", "/profiles/me", profileSchema)).rejects.toMatchObject({
      status: 401,
    });
    expect(refreshCalls).toBe(0);

    logoutDeferred.reject(makeAxiosError(500, "INTERNAL", "temporary error"));
    await expect(logoutPromise).rejects.toBeInstanceOf(ApiClientError);

    expect(refreshCoordinator.isSessionEnding()).toBe(false);
    expect(refreshCoordinator.getActiveUserId()).toBe("user-1");

    const refreshed = await refreshCoordinator.refresh();
    expect(refreshed).toEqual({
      status: "refreshed",
      session: { user_id: "user-1", session_id: "sess-2" },
    });
    expect(refreshCalls).toBe(1);
  });

  it("invalidates an in-flight refresh when logout starts before refresh resolves", async () => {
    const refreshDeferred = createDeferred<{
      status: number;
      data: { success: true; data: { user_id: string; session_id: string }; request_id: string };
    }>();
    const logoutDeferred = createDeferred<{
      status: number;
      data: { success: true; data: { logged_out: boolean }; request_id: string };
    }>();
    const onSessionRefreshed = vi.fn();
    refreshCoordinator.setAuthEventHandlers({ onSessionRefreshed });

    vi.spyOn(httpClient, "request").mockImplementation((config: AxiosRequestConfig) => {
      const url = String(config.url ?? "");
      if (url.endsWith("/auth/refresh")) {
        return refreshDeferred.promise;
      }
      if (url.endsWith("/auth/logout")) {
        return logoutDeferred.promise;
      }
      return Promise.reject(makeAxiosError(401, "UNAUTHORIZED", "expired"));
    });

    const refreshPromise = refreshCoordinator.refresh();
    const logoutPromise = api.logout();

    refreshDeferred.resolve({
      status: 200,
      data: {
        success: true,
        data: { user_id: "user-1", session_id: "sess-stale" },
        request_id: "req-ref",
      },
    });

    await expect(refreshPromise).resolves.toEqual({ status: "invalidated" });
    expect(onSessionRefreshed).not.toHaveBeenCalled();

    logoutDeferred.resolve({
      status: 200,
      data: { success: true, data: { logged_out: true }, request_id: "req-out" },
    });
    await expect(logoutPromise).resolves.toEqual({ logged_out: true });
    expect(refreshCoordinator.getActiveUserId()).toBeNull();
    expect(refreshCoordinator.isSessionEnding()).toBe(false);
  });

  it("keeps the session-ending gate active until all overlapping beginSessionEnd tokens release", () => {
    const coordinator = createRefreshCoordinator(async () => ({
      user_id: "user-1",
      session_id: "sess-1",
    }));

    const releaseA = coordinator.beginSessionEnd();
    const releaseB = coordinator.beginSessionEnd();
    expect(coordinator.isSessionEnding()).toBe(true);

    releaseA();
    releaseA(); // idempotent
    expect(coordinator.isSessionEnding()).toBe(true);

    releaseB();
    expect(coordinator.isSessionEnding()).toBe(false);
  });
});

describe("existing cookie session identity initialization", () => {
  beforeEach(() => {
    useInspectorStore.getState().clearLogs();
    refreshCoordinator.invalidateSession();
    refreshCoordinator.setAuthEventHandlers({});
  });

  afterEach(() => {
    cancelPendingRequests();
    vi.restoreAllMocks();
  });

  it("initializes activeUserId from api.getMyProfile() and detects later identity mismatch on refresh", async () => {
    const onIdentityMismatch = vi.fn();
    refreshCoordinator.setAuthEventHandlers({ onIdentityMismatch });

    vi.spyOn(httpClient, "request").mockImplementation((config: AxiosRequestConfig) => {
      const url = String(config.url ?? "");
      if (url.endsWith("/profiles/me")) {
        return Promise.resolve({
          status: 200,
          data: {
            success: true,
            data: {
              user_id: "user-cookie",
              email: "cookie@referenzo.dev",
              email_verified: true,
              full_name: "Cookie User",
              display_name: "Cookie",
              phone_verified: false,
              created_at: "2026-01-01T00:00:00Z",
              updated_at: "2026-01-01T00:00:00Z",
            },
            request_id: "req-prof",
          },
        });
      }
      return Promise.resolve({
        status: 200,
        data: {
          success: true,
          data: { user_id: "user-other", session_id: "sess-2" },
          request_id: "req-ref",
        },
      });
    });

    expect(refreshCoordinator.getActiveUserId()).toBeNull();
    await api.getMyProfile();
    expect(refreshCoordinator.getActiveUserId()).toBe("user-cookie");

    const refreshResult = await refreshCoordinator.refresh();
    expect(refreshResult).toEqual({ status: "invalidated" });
    expect(onIdentityMismatch).toHaveBeenCalledWith("user-cookie", "user-other");
    expect(refreshCoordinator.getActiveUserId()).toBeNull();
  });

  it("does not revive activeUserId when a stale getMyProfile resolves after logout invalidation", async () => {
    const profileDeferred = createDeferred<{
      status: number;
      data: {
        success: true;
        data: {
          user_id: string;
          email: string;
          email_verified: boolean;
          full_name: string;
          display_name: string;
          phone_verified: boolean;
          created_at: string;
          updated_at: string;
        };
        request_id: string;
      };
    }>();

    vi.spyOn(httpClient, "request").mockReturnValue(profileDeferred.promise);

    const profilePromise = api.getMyProfile();
    refreshCoordinator.invalidateSession();

    profileDeferred.resolve({
      status: 200,
      data: {
        success: true,
        data: {
          user_id: "user-stale",
          email: "stale@referenzo.dev",
          email_verified: true,
          full_name: "Stale User",
          display_name: "Stale",
          phone_verified: false,
          created_at: "2026-01-01T00:00:00Z",
          updated_at: "2026-01-01T00:00:00Z",
        },
        request_id: "req-prof",
      },
    });

    await profilePromise;
    expect(refreshCoordinator.getActiveUserId()).toBeNull();
  });

  it("does not set activeUserId when login fails", async () => {
    vi.spyOn(httpClient, "request").mockRejectedValue(
      makeAxiosError(401, "UNAUTHORIZED", "invalid credentials"),
    );

    await expect(
      api.login({ email: "bad@referenzo.dev", password: "wrong" }),
    ).rejects.toMatchObject({ status: 401 });
    expect(refreshCoordinator.getActiveUserId()).toBeNull();
  });
});

describe("concurrent login and session termination", () => {
  beforeEach(() => {
    useInspectorStore.getState().clearLogs();
    refreshCoordinator.setActiveUserId("user-1");
    refreshCoordinator.setAuthEventHandlers({});
  });

  afterEach(() => {
    cancelPendingRequests();
    vi.restoreAllMocks();
  });

  it("rejects login initiated while logout is pending without sending POST /auth/login, and preserves session on logout 500", async () => {
    const logoutDeferred = createDeferred<never>();
    let loginCalls = 0;

    vi.spyOn(httpClient, "request").mockImplementation((config: AxiosRequestConfig) => {
      const url = String(config.url ?? "");
      if (url.endsWith("/auth/logout")) {
        return logoutDeferred.promise;
      }
      if (url.endsWith("/auth/login")) {
        loginCalls += 1;
        return Promise.resolve({
          status: 200,
          data: {
            success: true,
            data: { user_id: "user-2", session_id: "sess-2" },
            request_id: "req-login",
          },
        });
      }
      throw new Error(`Unexpected URL: ${url}`);
    });

    const epochBefore = refreshCoordinator.getSessionEpoch();
    const logoutPromise = api.logout();
    expect(refreshCoordinator.isSessionEnding()).toBe(true);

    await expect(
      api.login({ email: "user2@referenzo.dev", password: "secret" }),
    ).rejects.toMatchObject({
      code: "SESSION_ENDING",
      retryable: true,
    });
    expect(loginCalls).toBe(0);

    logoutDeferred.reject(makeAxiosError(500, "INTERNAL", "temporary error"));
    await expect(logoutPromise).rejects.toMatchObject({ status: 500 });

    expect(refreshCoordinator.isSessionEnding()).toBe(false);
    expect(refreshCoordinator.getActiveUserId()).toBe("user-1");
    expect(refreshCoordinator.getSessionEpoch()).toBe(epochBefore);

    await expect(
      api.login({ email: "user2@referenzo.dev", password: "secret" }),
    ).resolves.toEqual({ user_id: "user-2", session_id: "sess-2" });
    expect(loginCalls).toBe(1);
    expect(refreshCoordinator.getActiveUserId()).toBe("user-2");
  });

  it("serializes two concurrent login attempts so only one POST /auth/login is in flight at a time", async () => {
    const firstLogin = createDeferred<{
      status: number;
      data: { success: true; data: { user_id: string; session_id: string }; request_id: string };
    }>();
    const secondLogin = createDeferred<{
      status: number;
      data: { success: true; data: { user_id: string; session_id: string }; request_id: string };
    }>();
    const loginEmails: string[] = [];

    vi.spyOn(httpClient, "request").mockImplementation((config: AxiosRequestConfig) => {
      const data = config.data as { email: string };
      loginEmails.push(data.email);
      return loginEmails.length === 1 ? firstLogin.promise : secondLogin.promise;
    });

    const p1 = api.login({ email: "a@referenzo.dev", password: "pw" });
    const p2 = api.login({ email: "b@referenzo.dev", password: "pw" });
    await Promise.resolve();

    expect(loginEmails).toEqual(["a@referenzo.dev"]);

    firstLogin.resolve({
      status: 200,
      data: {
        success: true,
        data: { user_id: "user-a", session_id: "sess-a" },
        request_id: "req-a",
      },
    });
    await expect(p1).resolves.toEqual({ user_id: "user-a", session_id: "sess-a" });
    expect(refreshCoordinator.getActiveUserId()).toBe("user-a");

    await Promise.resolve();
    expect(loginEmails).toEqual(["a@referenzo.dev", "b@referenzo.dev"]);

    secondLogin.resolve({
      status: 200,
      data: {
        success: true,
        data: { user_id: "user-b", session_id: "sess-b" },
        request_id: "req-b",
      },
    });
    await expect(p2).resolves.toEqual({ user_id: "user-b", session_id: "sess-b" });
    expect(refreshCoordinator.getActiveUserId()).toBe("user-b");
  });

  it("handles login A -> termination -> login B race by rejecting login B before HTTP and waiting to revoke login A", async () => {
    const loginADeferred = createDeferred<{
      status: number;
      data: { success: true; data: { user_id: string; session_id: string }; request_id: string };
    }>();
    const events: string[] = [];

    vi.spyOn(httpClient, "request").mockImplementation((config: AxiosRequestConfig) => {
      const url = String(config.url ?? "");
      if (url.endsWith("/auth/login")) {
        const email = (config.data as { email: string }).email;
        events.push(`login:${email}`);
        if (email === "a@referenzo.dev") {
          return loginADeferred.promise;
        }
        return Promise.resolve({
          status: 200,
          data: {
            success: true,
            data: { user_id: "user-b", session_id: "sess-b" },
            request_id: "req-b",
          },
        });
      }
      if (url.endsWith("/auth/logout")) {
        events.push("logout");
        return Promise.resolve({
          status: 200,
          data: { success: true, data: { logged_out: true }, request_id: "req-out" },
        });
      }
      throw new Error(`Unexpected URL: ${url}`);
    });

    const loginA = api.login({ email: "a@referenzo.dev", password: "pw" });
    const logoutPromise = api.logout();
    const loginBDuringLogout = api.login({ email: "b@referenzo.dev", password: "pw" });

    // Logout must wait until login A finishes before issuing POST /auth/logout.
    expect(events).toEqual(["login:a@referenzo.dev"]);
    await expect(loginBDuringLogout).rejects.toMatchObject({ code: "SESSION_ENDING" });

    loginADeferred.resolve({
      status: 200,
      data: {
        success: true,
        data: { user_id: "user-a", session_id: "sess-a" },
        request_id: "req-a",
      },
    });

    await expect(loginA).rejects.toMatchObject({ code: "SESSION_ENDING" });
    await expect(logoutPromise).resolves.toEqual({ logged_out: true });
    expect(events).toEqual(["login:a@referenzo.dev", "logout"]);
    expect(refreshCoordinator.getActiveUserId()).toBeNull();
    expect(refreshCoordinator.isSessionEnding()).toBe(false);

    // Fresh login B after logout completes works normally.
    await expect(api.login({ email: "b@referenzo.dev", password: "pw" })).resolves.toEqual({
      user_id: "user-b",
      session_id: "sess-b",
    });
    expect(refreshCoordinator.getActiveUserId()).toBe("user-b");
  });

  it("waits for an in-flight successful login before sending POST /auth/logout so the newly issued session is revoked", async () => {
    const loginDeferred = createDeferred<{
      status: number;
      data: { success: true; data: { user_id: string; session_id: string }; request_id: string };
    }>();
    const events: string[] = [];

    vi.spyOn(httpClient, "request").mockImplementation((config: AxiosRequestConfig) => {
      const url = String(config.url ?? "");
      if (url.endsWith("/auth/login")) {
        events.push("login:start");
        return loginDeferred.promise;
      }
      if (url.endsWith("/auth/logout")) {
        events.push("logout:start");
        return Promise.resolve({
          status: 200,
          data: { success: true, data: { logged_out: true }, request_id: "req-out" },
        });
      }
      throw new Error(`Unexpected URL: ${url}`);
    });

    const loginPromise = api.login({ email: "user2@referenzo.dev", password: "secret" });
    const logoutPromise = api.logout();
    await Promise.resolve();

    expect(events).toEqual(["login:start"]);

    loginDeferred.resolve({
      status: 200,
      data: {
        success: true,
        data: { user_id: "user-2", session_id: "sess-2" },
        request_id: "req-login",
      },
    });

    await expect(loginPromise).rejects.toMatchObject({ code: "SESSION_ENDING" });
    await expect(logoutPromise).resolves.toEqual({ logged_out: true });
    expect(events).toEqual(["login:start", "logout:start"]);
    expect(refreshCoordinator.getActiveUserId()).toBeNull();
    expect(refreshCoordinator.isSessionEnding()).toBe(false);
  });

  it.each([
    { name: "logoutAll", path: "/auth/logout-all", call: () => api.logoutAll() },
    { name: "deactivateAccount", path: "/auth/deactivate", call: () => api.deactivateAccount() },
  ])("$name refuses with SESSION_CHANGED when an in-flight login succeeds as a different user", async ({ path, call }) => {
    const loginDeferred = createDeferred<{
      status: number;
      data: { success: true; data: { user_id: string; session_id: string }; request_id: string };
    }>();
    let terminationCalls = 0;

    vi.spyOn(httpClient, "request").mockImplementation((config: AxiosRequestConfig) => {
      const url = String(config.url ?? "");
      if (url.endsWith("/auth/login")) {
        return loginDeferred.promise;
      }
      if (url.endsWith(path)) {
        terminationCalls += 1;
        return Promise.resolve({
          status: 200,
          data: { success: true, data: {}, request_id: "req-term" },
        });
      }
      throw new Error(`Unexpected URL: ${url}`);
    });

    const epochBefore = refreshCoordinator.getSessionEpoch();
    const loginPromise = api.login({ email: "user2@referenzo.dev", password: "secret" });
    const termPromise = call();

    loginDeferred.resolve({
      status: 200,
      data: {
        success: true,
        data: { user_id: "user-2", session_id: "sess-2" },
        request_id: "req-login",
      },
    });

    await expect(loginPromise).rejects.toMatchObject({ code: "SESSION_ENDING" });
    await expect(termPromise).rejects.toMatchObject({
      code: "SESSION_CHANGED",
      retryable: false,
    });
    expect(terminationCalls).toBe(0);
    expect(refreshCoordinator.getActiveUserId()).toBe("user-1");
    expect(refreshCoordinator.getSessionEpoch()).toBe(epochBefore);
    expect(refreshCoordinator.isSessionEnding()).toBe(false);
  });

  it("proceeds with deactivateAccount when an in-flight login succeeds as the same user", async () => {
    const loginDeferred = createDeferred<{
      status: number;
      data: { success: true; data: { user_id: string; session_id: string }; request_id: string };
    }>();
    let deactivateCalls = 0;

    vi.spyOn(httpClient, "request").mockImplementation((config: AxiosRequestConfig) => {
      const url = String(config.url ?? "");
      if (url.endsWith("/auth/login")) {
        return loginDeferred.promise;
      }
      if (url.endsWith("/auth/deactivate")) {
        deactivateCalls += 1;
        return Promise.resolve({
          status: 200,
          data: { success: true, data: { deactivated: true }, request_id: "req-deact" },
        });
      }
      throw new Error(`Unexpected URL: ${url}`);
    });

    const loginPromise = api.login({ email: "user1@referenzo.dev", password: "secret" });
    const deactivatePromise = api.deactivateAccount();

    loginDeferred.resolve({
      status: 200,
      data: {
        success: true,
        data: { user_id: "user-1", session_id: "sess-1b" },
        request_id: "req-login",
      },
    });

    await expect(loginPromise).rejects.toMatchObject({ code: "SESSION_ENDING" });
    await expect(deactivatePromise).resolves.toEqual({ deactivated: true });
    expect(deactivateCalls).toBe(1);
    expect(refreshCoordinator.getActiveUserId()).toBeNull();
    expect(refreshCoordinator.isSessionEnding()).toBe(false);
  });

  it("proceeds with termination normally when an in-flight login fails", async () => {
    const loginDeferred = createDeferred<never>();
    let deactivateCalls = 0;

    vi.spyOn(httpClient, "request").mockImplementation((config: AxiosRequestConfig) => {
      const url = String(config.url ?? "");
      if (url.endsWith("/auth/login")) {
        return loginDeferred.promise;
      }
      if (url.endsWith("/auth/deactivate")) {
        deactivateCalls += 1;
        return Promise.resolve({
          status: 200,
          data: { success: true, data: { deactivated: true }, request_id: "req-deact" },
        });
      }
      throw new Error(`Unexpected URL: ${url}`);
    });

    const loginPromise = api.login({ email: "user2@referenzo.dev", password: "wrong" });
    const deactivatePromise = api.deactivateAccount();

    loginDeferred.reject(makeAxiosError(401, "UNAUTHORIZED", "invalid credentials"));

    await expect(loginPromise).rejects.toMatchObject({ status: 401 });
    await expect(deactivatePromise).resolves.toEqual({ deactivated: true });
    expect(deactivateCalls).toBe(1);
    expect(refreshCoordinator.getActiveUserId()).toBeNull();
    expect(refreshCoordinator.isSessionEnding()).toBe(false);
  });
});
