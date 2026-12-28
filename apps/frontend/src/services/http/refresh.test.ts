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
});
