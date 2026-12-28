import axios, { AxiosError } from "axios";
import { z } from "zod";
import { getApiBaseUrl, getEnv } from "@/app/config/env";
import { registerRequestCancellation } from "./cancellation";
import {
  ApiClientError,
  apiErrorResponseSchema,
  classifyHttpFailure,
  createSuccessSchema,
  isCancelledError,
  isTimeoutError,
} from "./errors";
import { redactSensitivePayload } from "./redaction";
import { createRefreshCoordinator, type RefreshedSession } from "./refresh";
import type { HttpLogListener, HttpMethod, RequestOptions } from "./types";

const refreshedSessionSchema = z.object({
  user_id: z.string(),
  session_id: z.string(),
});

const AUTH_NO_REFRESH_PATHS = new Set([
  "/auth/register",
  "/auth/login",
  "/auth/refresh",
  "/auth/logout",
  "/auth/logout-all",
  "/auth/verify-email",
  "/auth/resend-verification",
  "/auth/forgot-password",
  "/auth/reset-password",
  "/auth/deactivate",
  "/auth/account",
]);

function readCookie(name: string): string | null {
  if (typeof document === "undefined") {
    return null;
  }
  const match = document.cookie
    .split("; ")
    .find((row) => row.startsWith(`${name}=`));
  return match ? decodeURIComponent(match.slice(name.length + 1)) : null;
}

export const httpClient = axios.create({
  withCredentials: true,
  headers: {
    "Content-Type": "application/json",
  },
  timeout: getEnv().httpTimeoutMs,
});

httpClient.interceptors.request.use((config) => {
  const method = (config.method ?? "GET").toUpperCase();
  if (["POST", "PUT", "PATCH", "DELETE"].includes(method)) {
    const csrf = readCookie("rfz_csrf");
    if (csrf) {
      config.headers.set("X-CSRF-Token", csrf);
    }
  }
  return config;
});

let logListener: HttpLogListener | null = null;

export function setHttpLogListener(listener: HttpLogListener | null): void {
  logListener = listener;
}

export function clearHttpLogs(): void {
  logListener?.onClear?.();
}

function emitLog(
  options: RequestOptions | undefined,
  entry: Parameters<HttpLogListener["onLog"]>[0],
): void {
  if (!options?.suppressLog && logListener) {
    logListener.onLog(entry);
  }
}

function stripQuery(path: string): string {
  return path.split("?")[0] ?? path;
}

function shouldAttemptRefresh(
  path: string,
  error: ApiClientError,
  options: RequestOptions | undefined,
  isRetry: boolean,
): boolean {
  if (isRetry || options?.skipAuthRefresh) {
    return false;
  }
  if (AUTH_NO_REFRESH_PATHS.has(stripQuery(path))) {
    return false;
  }
  return classifyHttpFailure(error) === "unauthenticated";
}

function canRetryAfterRefresh(method: HttpMethod, options: RequestOptions | undefined): boolean {
  return options?.retryOnAuthRefresh ?? method === "GET";
}

function toApiClientError(
  error: unknown,
  method: HttpMethod,
  path: string,
  durationMs: number,
  options?: RequestOptions,
): ApiClientError {
  if (error instanceof ApiClientError) {
    return error;
  }

  if (isCancelledError(error)) {
    return new ApiClientError({
      message: "Request cancelled",
      code: "CANCELLED",
      status: 0,
      requestId: "",
      retryable: false,
      cause: error,
    });
  }

  if (isTimeoutError(error)) {
    emitLog(options, {
      method,
      path,
      status: 0,
      ok: false,
      durationMs,
      requestId: "",
      payload: { error: "Request timed out" },
    });
    return new ApiClientError({
      message: "Request timed out",
      code: "TIMEOUT",
      status: 0,
      requestId: "",
      retryable: true,
      cause: error,
    });
  }

  if (error instanceof AxiosError && error.response) {
    const rawBody: unknown = error.response.data;
    const status = error.response.status;
    const parsedErr = apiErrorResponseSchema.safeParse(rawBody);

    emitLog(options, {
      method,
      path,
      status,
      ok: false,
      durationMs,
      requestId: parsedErr.success ? parsedErr.data.request_id : "",
      payload: redactSensitivePayload(rawBody),
    });

    if (parsedErr.success) {
      return new ApiClientError({
        message: parsedErr.data.error.message,
        code: parsedErr.data.error.code,
        status,
        requestId: parsedErr.data.request_id,
        details: parsedErr.data.error.details,
        retryable: parsedErr.data.error.retryable,
        cause: error,
      });
    }

    return new ApiClientError({
      message: `Request failed with status ${status}`,
      code: "HTTP_ERROR",
      status,
      requestId: "",
      retryable: status === 429 || status >= 500,
      cause: error,
    });
  }

  emitLog(options, {
    method,
    path,
    status: 0,
    ok: false,
    durationMs,
    requestId: "",
    payload: { error: error instanceof Error ? error.message : "Network error" },
  });
  return new ApiClientError({
    message: "Backend server unreachable",
    code: "NETWORK_ERROR",
    status: 0,
    requestId: "",
    retryable: true,
    cause: error,
  });
}

async function executeRequest<T>(
  method: HttpMethod,
  path: string,
  schema: z.ZodType<T>,
  data?: unknown,
  options?: RequestOptions,
): Promise<T> {
  const url = `${getApiBaseUrl()}${path}`;
  const startedAt = performance.now();
  const cancellation = registerRequestCancellation(method, path, options);

  try {
    const response = await httpClient.request<unknown>({
      method,
      url,
      data,
      signal: cancellation.signal,
    });
    const durationMs = Math.round(performance.now() - startedAt);
    const parsed = createSuccessSchema(schema).safeParse(response.data);

    if (!parsed.success) {
      emitLog(options, {
        method,
        path,
        status: response.status,
        ok: false,
        durationMs,
        requestId: "",
        payload: {
          invalidContract: parsed.error.issues,
          rawBody: redactSensitivePayload(response.data),
        },
      });
      throw new ApiClientError({
        message: "Unexpected API response format",
        code: "CONTRACT_ERROR",
        status: response.status,
        requestId: "",
        retryable: false,
      });
    }

    emitLog(options, {
      method,
      path,
      status: response.status,
      ok: true,
      durationMs,
      requestId: parsed.data.request_id,
      payload: redactSensitivePayload(response.data),
    });
    return parsed.data.data;
  } catch (error) {
    const durationMs = Math.round(performance.now() - startedAt);
    throw toApiClientError(error, method, path, durationMs, options);
  } finally {
    cancellation.cleanup();
  }
}

export const refreshCoordinator = createRefreshCoordinator((): Promise<RefreshedSession> => {
  return executeRequest("POST", "/auth/refresh", refreshedSessionSchema, undefined, {
    skipAuthRefresh: true,
    retryOnAuthRefresh: false,
    cancelPrevious: false,
    background: true,
  });
});

async function apiRequestInternal<T>(
  method: HttpMethod,
  path: string,
  schema: z.ZodType<T>,
  data: unknown,
  options: RequestOptions | undefined,
  isRetry: boolean,
): Promise<T> {
  const requestEpoch = refreshCoordinator.getSessionEpoch();

  try {
    return await executeRequest(method, path, schema, data, options);
  } catch (error) {
    if (!(error instanceof ApiClientError)) {
      throw error;
    }

    if (isRetry && classifyHttpFailure(error) === "unauthenticated") {
      refreshCoordinator.notifyDefinitiveAuthFailure(error, requestEpoch);
      throw error;
    }

    if (!shouldAttemptRefresh(path, error, options, isRetry)) {
      throw error;
    }

    if (
      requestEpoch !== refreshCoordinator.getSessionEpoch() ||
      refreshCoordinator.isSessionEnding()
    ) {
      throw error;
    }

    if (options?.signal?.aborted) {
      throw new ApiClientError({
        message: "Request cancelled",
        code: "CANCELLED",
        status: 0,
        requestId: "",
        retryable: false,
        cause: error,
      });
    }

    const refreshResult = await refreshCoordinator.refresh();

    if (refreshResult.status === "invalidated") {
      throw error;
    }

    if (refreshResult.status === "unauthenticated") {
      refreshCoordinator.notifyDefinitiveAuthFailure(refreshResult.error, requestEpoch);
      throw error;
    }

    if (refreshResult.status === "failed") {
      throw new ApiClientError({
        message: refreshResult.error.message,
        code: refreshResult.error.code,
        status: refreshResult.error.status,
        requestId: refreshResult.error.requestId,
        details: refreshResult.error.details,
        retryable: refreshResult.error.retryable,
        cause: error,
      });
    }

    if (
      requestEpoch !== refreshCoordinator.getSessionEpoch() ||
      refreshCoordinator.isSessionEnding()
    ) {
      throw error;
    }

    if (options?.signal?.aborted) {
      throw new ApiClientError({
        message: "Request cancelled",
        code: "CANCELLED",
        status: 0,
        requestId: "",
        retryable: false,
        cause: error,
      });
    }

    if (!canRetryAfterRefresh(method, options)) {
      throw error;
    }

    return apiRequestInternal(method, path, schema, data, options, true);
  }
}

export async function apiRequest<T>(
  method: HttpMethod,
  path: string,
  schema: z.ZodType<T>,
  data?: unknown,
  options?: RequestOptions,
): Promise<T> {
  return apiRequestInternal(method, path, schema, data, options, false);
}
