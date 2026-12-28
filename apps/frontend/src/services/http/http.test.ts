import { AxiosError, AxiosHeaders, type InternalAxiosRequestConfig } from "axios";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { z } from "zod";
import * as apiShim from "@/lib/api";
import { useInspectorStore } from "@/store/useInspectorStore";
import {
  ApiClientError,
  apiRequest,
  cancelPendingRequests,
  classifyHttpFailure,
  httpClient,
  redactSensitivePayload,
  refreshCoordinator,
} from "./index";

const sampleSchema = z.object({ value: z.string() });

function clearCsrfCookie(): void {
  document.cookie = "rfz_csrf=; Max-Age=0; path=/";
}

describe("HTTP client infrastructure", () => {
  beforeEach(() => {
    useInspectorStore.getState().clearLogs();
    clearCsrfCookie();
    refreshCoordinator.invalidateSession();
    refreshCoordinator.setAuthEventHandlers({});
  });

  afterEach(() => {
    cancelPendingRequests();
    clearCsrfCookie();
    vi.restoreAllMocks();
  });

  it("parses valid success envelopes and logs redacted payloads", async () => {
    vi.spyOn(httpClient, "request").mockResolvedValueOnce({
      status: 200,
      data: { success: true, data: { value: "ok" }, request_id: "req-ok" },
    });

    const result = await apiRequest("GET", "/sample", sampleSchema);

    expect(result).toEqual({ value: "ok" });
    expect(useInspectorStore.getState().logs).toHaveLength(1);
    expect(useInspectorStore.getState().logs[0]?.requestId).toBe("req-ok");
  });

  it("parses structured backend error envelopes into ApiClientError", async () => {
    const err = new AxiosError("bad request", "ERR_BAD_REQUEST");
    err.response = {
      status: 400,
      statusText: "Bad Request",
      headers: {},
      config: {} as InternalAxiosRequestConfig,
      data: {
        success: false,
        request_id: "req-400",
        error: {
          code: "VALIDATION_ERROR",
          message: "Invalid input",
          details: { field: "email" },
          retryable: false,
        },
      },
    };
    vi.spyOn(httpClient, "request").mockRejectedValueOnce(err);

    await expect(apiRequest("GET", "/sample", sampleSchema)).rejects.toMatchObject({
      name: "ApiClientError",
      code: "VALIDATION_ERROR",
      status: 400,
      requestId: "req-400",
      retryable: false,
    });
  });

  it("raises CONTRACT_ERROR for malformed 2xx payloads without triggering auth failure", async () => {
    const onDefinitiveAuthFailure = vi.fn();
    refreshCoordinator.setAuthEventHandlers({ onDefinitiveAuthFailure });

    vi.spyOn(httpClient, "request").mockResolvedValueOnce({
      status: 200,
      data: { unexpected: true },
    });

    await expect(apiRequest("GET", "/sample", sampleSchema)).rejects.toMatchObject({
      code: "CONTRACT_ERROR",
      status: 200,
      retryable: false,
    });
    expect(onDefinitiveAuthFailure).not.toHaveBeenCalled();
  });

  it("maps network failures and timeouts to retryable errors", async () => {
    vi.spyOn(httpClient, "request").mockRejectedValueOnce(new Error("ECONNREFUSED"));
    await expect(apiRequest("GET", "/sample", sampleSchema)).rejects.toMatchObject({
      code: "NETWORK_ERROR",
      status: 0,
      retryable: true,
    });

    vi.spyOn(httpClient, "request").mockRejectedValueOnce(new AxiosError("timeout", "ECONNABORTED"));
    await expect(apiRequest("GET", "/sample", sampleSchema)).rejects.toMatchObject({
      code: "TIMEOUT",
      status: 0,
      retryable: true,
    });
  });

  it("propagates X-CSRF-Token on mutating requests and omits it on GET", async () => {
    document.cookie = "rfz_csrf=csrf-test-value; path=/";
    const interceptor = (
      httpClient.interceptors.request as unknown as {
        handlers: Array<{ fulfilled: (cfg: InternalAxiosRequestConfig) => InternalAxiosRequestConfig }>;
      }
    ).handlers[0];

    const postCfg = interceptor.fulfilled({
      method: "post",
      headers: new AxiosHeaders(),
    } as InternalAxiosRequestConfig);
    expect(postCfg.headers.get("X-CSRF-Token")).toBe("csrf-test-value");

    const getCfg = interceptor.fulfilled({
      method: "get",
      headers: new AxiosHeaders(),
    } as InternalAxiosRequestConfig);
    expect(getCfg.headers.get("X-CSRF-Token")).toBeUndefined();
  });

  it("redacts sensitive keys while preserving non-secret codes", () => {
    const redacted = redactSensitivePayload({
      access_token: "secret-access",
      refreshToken: "secret-refresh",
      password: "pw",
      authorization: "Bearer xyz",
      csrf_token: "csrf-1",
      code_verifier: "pkce-v",
      authorization_code: "auth-code",
      cookie: "rfz_session=abc",
      postal_code: "560001",
      country_code: "IN",
      nested: { session_id: "sid-1", ok: true },
    });

    expect(redacted).toEqual({
      access_token: "[REDACTED]",
      refreshToken: "[REDACTED]",
      password: "[REDACTED]",
      authorization: "[REDACTED]",
      csrf_token: "[REDACTED]",
      code_verifier: "[REDACTED]",
      authorization_code: "[REDACTED]",
      cookie: "[REDACTED]",
      postal_code: "560001",
      country_code: "IN",
      nested: { session_id: "[REDACTED]", ok: true },
    });
  });

  it("classifies HTTP failure kinds accurately", () => {
    const makeErr = (status: number, code: string) =>
      new ApiClientError({ message: "err", code, status, requestId: "" });

    expect(classifyHttpFailure(makeErr(401, "UNAUTHORIZED"))).toBe("unauthenticated");
    expect(classifyHttpFailure(makeErr(403, "FORBIDDEN"))).toBe("forbidden_or_csrf");
    expect(classifyHttpFailure(makeErr(429, "RATE_LIMITED"))).toBe("rate_limited");
    expect(classifyHttpFailure(makeErr(503, "UNAVAILABLE"))).toBe("server_error");
    expect(classifyHttpFailure(makeErr(0, "NETWORK_ERROR"))).toBe("network_error");
    expect(classifyHttpFailure(makeErr(0, "TIMEOUT"))).toBe("timeout");
    expect(classifyHttpFailure(makeErr(0, "CANCELLED"))).toBe("cancelled");
    expect(classifyHttpFailure(makeErr(200, "CONTRACT_ERROR"))).toBe("contract_error");
  });

  it("keeps lib/api.ts compatibility shim exports intact", () => {
    expect(apiShim.api).toBeDefined();
    expect(apiShim.apiRequest).toBe(apiRequest);
    expect(apiShim.httpClient).toBe(httpClient);
    expect(apiShim.ApiClientError).toBe(ApiClientError);
    expect(apiShim.cancelPendingRequests).toBe(cancelPendingRequests);
    expect(apiShim.redactSensitivePayload).toBe(redactSensitivePayload);
  });
});
