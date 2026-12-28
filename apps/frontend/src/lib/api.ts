import axios, { AxiosError } from "axios";
import { z } from "zod";
import { getApiBaseUrl } from "@/lib/platform";
import { useInspectorStore } from "@/store/useInspectorStore";

export const apiErrorPayloadSchema = z.object({
  code: z.string(),
  message: z.string(),
  details: z.unknown().nullable().optional(),
  retryable: z.boolean(),
});

export const apiErrorResponseSchema = z.object({
  success: z.literal(false),
  error: apiErrorPayloadSchema,
  request_id: z.string(),
});

export const createSuccessSchema = <T extends z.ZodTypeAny>(dataSchema: T) =>
  z.object({
    success: z.literal(true),
    data: dataSchema,
    request_id: z.string(),
  });

export const healthSchema = z.object({
  status: z.string(),
  app_name: z.string(),
  version: z.string(),
  database: z.string(),
  timestamp: z.string(),
});

export const registerResponseSchema = z.object({
  user_id: z.string(),
  email_verification_required: z.boolean(),
});

export const authResponseSchema = z.object({
  user_id: z.string(),
  session_id: z.string(),
});

export const addressSchema = z.object({
  country_id: z.string(),
  country_name: z.string().optional(),
  state_id: z.string(),
  city_id: z.string(),
  postal_code: z.string(),
  street_line: z.string(),
});

export const personalAccountSchema = z.object({
  user_id: z.string(),
  email: z.string(),
  email_verified: z.boolean(),
  full_name: z.string(),
  display_name: z.string(),
  username: z.string().nullable().optional(),
  phone_number: z.string().optional(),
  phone_verified: z.boolean(),
  profile_image: z.string().optional(),
  address: addressSchema.nullable().optional(),
  created_at: z.string(),
  updated_at: z.string(),
});

export const sessionSchema = z.object({
  id: z.string(),
  device_label: z.string(),
  ip_address: z.string(),
  user_agent: z.string(),
  current: z.boolean(),
  last_seen_at: z.string(),
  expires_at: z.string(),
  created_at: z.string(),
});

export const countrySchema = z.object({
  ID: z.number(),
  ISO2: z.string(),
  ISO3: z.string(),
  Name: z.string(),
  FlagEmoji: z.string().optional(),
});

export const stateSchema = z.object({
  ID: z.number(),
  Name: z.string(),
  StateCode: z.string(),
});

export const citySchema = z.object({
  ID: z.number(),
  Name: z.string(),
});

export const postalCodeSchema = z.object({
  ID: z.number(),
  CountryID: z.number(),
  StateID: z.number().nullable().optional(),
  CityID: z.number().nullable().optional(),
  PostalCode: z.string(),
});

export type HealthInfo = z.infer<typeof healthSchema>;
export type AuthResponse = z.infer<typeof authResponseSchema>;
export type Address = z.infer<typeof addressSchema>;
export type PersonalAccount = z.infer<typeof personalAccountSchema>;
export type SessionInfo = z.infer<typeof sessionSchema>;
export type CountryOption = z.infer<typeof countrySchema>;
export type StateOption = z.infer<typeof stateSchema>;
export type CityOption = z.infer<typeof citySchema>;

export class ApiClientError extends Error {
  readonly code: string;
  readonly status: number;
  readonly requestId: string;
  readonly details: unknown;
  readonly retryable: boolean;

  constructor(params: {
    message: string;
    code: string;
    status: number;
    requestId: string;
    details?: unknown;
    retryable?: boolean;
  }) {
    super(params.message);
    this.name = "ApiClientError";
    this.code = params.code;
    this.status = params.status;
    this.requestId = params.requestId;
    this.details = params.details;
    this.retryable = params.retryable ?? false;
  }
}

export function formatApiError(error: unknown): string {
  if (error instanceof ApiClientError) {
    return `${error.code}: ${error.message}`;
  }
  if (error instanceof Error) {
    return error.message;
  }
  return "Unexpected error";
}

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
  timeout: 15000,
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

const SENSITIVE_KEY_PARTS = [
  "token",
  "secret",
  "password",
  "authorization",
  "cookie",
  "session",
  "credential",
  "apikey",
  "jwt",
];

function isSensitiveKey(key: string): boolean {
  const normalized = key.toLowerCase().replace(/[^a-z0-9]/g, "");
  return SENSITIVE_KEY_PARTS.some((part) => normalized.includes(part));
}

export function redactSensitivePayload(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(redactSensitivePayload);
  }
  if (value !== null && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) {
      if (isSensitiveKey(k)) {
        out[k] = "[REDACTED]";
      } else {
        out[k] = redactSensitivePayload(v);
      }
    }
    return out;
  }
  return value;
}

export interface RequestOptions {
  /** External AbortSignal (e.g. from TanStack Query or component lifecycle). */
  signal?: AbortSignal;
  /** Cancel any previous in-flight request sharing the same cancelKey (default: true for GET). */
  cancelPrevious?: boolean;
  /** Group key for cancellation (defaults to `${method}:${pathWithoutQuery}`). */
  cancelKey?: string;
  /**
   * When true, this request runs in the background and is NEVER aborted by newer
   * requests or `cancelPendingRequests()` (e.g. long-running generation tasks).
   */
  background?: boolean;
  /**
   * When true, skips recording this request/response in the in-memory API Inspector
   * store (e.g. OAuth callbacks carrying one-time authorization codes or state).
   */
  suppressLog?: boolean;
}

const inFlightControllers = new Map<string, AbortController>();

function defaultCancelKey(method: string, path: string): string {
  const basePath = path.split("?")[0] ?? path;
  return `${method}:${basePath}`;
}

export function isCancelledError(error: unknown): boolean {
  if (error instanceof ApiClientError && error.code === "CANCELLED") {
    return true;
  }
  if (axios.isCancel(error)) {
    return true;
  }
  if (error instanceof AxiosError && error.code === "ERR_CANCELED") {
    return true;
  }
  if (error instanceof DOMException && error.name === "AbortError") {
    return true;
  }
  return false;
}

/**
 * Gracefully aborts all tracked non-background in-flight API requests.
 * Background requests (`background: true`) are intentionally left running.
 */
export function cancelPendingRequests(keyPrefix?: string): number {
  let cancelled = 0;
  for (const [key, controller] of inFlightControllers.entries()) {
    if (!keyPrefix || key.startsWith(keyPrefix)) {
      controller.abort("navigation");
      inFlightControllers.delete(key);
      cancelled++;
    }
  }
  return cancelled;
}

export function getInFlightRequestCount(): number {
  return inFlightControllers.size;
}

export async function apiRequest<T>(
  method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE",
  path: string,
  schema: z.ZodType<T>,
  data?: unknown,
  options?: RequestOptions,
): Promise<T> {
  const url = `${getApiBaseUrl()}${path}`;
  const startedAt = performance.now();
  const recordLog = useInspectorStore.getState().addLog;

  const isBackground = options?.background === true;
  const shouldCancelPrevious = !isBackground && (options?.cancelPrevious ?? method === "GET");
  const cancelKey = options?.cancelKey ?? defaultCancelKey(method, path);

  let controller: AbortController | null = null;
  let detachExternalAbort: (() => void) | null = null;
  let requestSignal: AbortSignal | undefined = options?.signal;

  if (!isBackground) {
    if (shouldCancelPrevious) {
      const existing = inFlightControllers.get(cancelKey);
      if (existing) {
        existing.abort("superseded");
        inFlightControllers.delete(cancelKey);
      }
    }
    controller = new AbortController();
    inFlightControllers.set(cancelKey, controller);
    if (options?.signal) {
      if (options.signal.aborted) {
        controller.abort(options.signal.reason);
      } else {
        const onExternalAbort = () => controller?.abort(options.signal?.reason);
        options.signal.addEventListener("abort", onExternalAbort, { once: true });
        detachExternalAbort = () => options.signal?.removeEventListener("abort", onExternalAbort);
      }
    }
    requestSignal = controller.signal;
  }

  try {
    const response = await httpClient.request<unknown>({
      method,
      url,
      data,
      signal: requestSignal,
    });
    const durationMs = Math.round(performance.now() - startedAt);
    const parsed = createSuccessSchema(schema).safeParse(response.data);

    if (!parsed.success) {
      if (!options?.suppressLog) {
        recordLog({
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
      }
      throw new ApiClientError({
        message: "Unexpected API response format",
        code: "CONTRACT_ERROR",
        status: response.status,
        requestId: "",
      });
    }

    if (!options?.suppressLog) {
      recordLog({
        method,
        path,
        status: response.status,
        ok: true,
        durationMs,
        requestId: parsed.data.request_id,
        payload: redactSensitivePayload(response.data),
      });
    }
    return parsed.data.data;
  } catch (error) {
    if (error instanceof ApiClientError) {
      throw error;
    }

    if (isCancelledError(error)) {
      throw new ApiClientError({
        message: "Request cancelled",
        code: "CANCELLED",
        status: 0,
        requestId: "",
        retryable: false,
      });
    }

    const durationMs = Math.round(performance.now() - startedAt);
    if (error instanceof AxiosError && error.response) {
      const rawBody: unknown = error.response.data;
      const status = error.response.status;
      const parsedErr = apiErrorResponseSchema.safeParse(rawBody);

      if (!options?.suppressLog) {
        recordLog({
          method,
          path,
          status,
          ok: false,
          durationMs,
          requestId: parsedErr.success ? parsedErr.data.request_id : "",
          payload: redactSensitivePayload(rawBody),
        });
      }

      if (parsedErr.success) {
        throw new ApiClientError({
          message: parsedErr.data.error.message,
          code: parsedErr.data.error.code,
          status,
          requestId: parsedErr.data.request_id,
          details: parsedErr.data.error.details,
          retryable: parsedErr.data.error.retryable,
        });
      }

      throw new ApiClientError({
        message: `Request failed with status ${status}`,
        code: "HTTP_ERROR",
        status,
        requestId: "",
      });
    }

    if (!options?.suppressLog) {
      recordLog({
        method,
        path,
        status: 0,
        ok: false,
        durationMs,
        requestId: "",
        payload: { error: error instanceof Error ? error.message : "Network error" },
      });
    }
    throw new ApiClientError({
      message: "Backend server unreachable",
      code: "NETWORK_ERROR",
      status: 0,
      requestId: "",
      retryable: true,
    });
  } finally {
    detachExternalAbort?.();
    if (controller && inFlightControllers.get(cancelKey) === controller) {
      inFlightControllers.delete(cancelKey);
    }
  }
}

const request = apiRequest;

export const api = {
  getHealth: (options?: RequestOptions) => request("GET", "/health", healthSchema, undefined, options),

  register: (payload: { full_name: string; display_name?: string; email: string; password: string }) =>
    request("POST", "/auth/register", registerResponseSchema, payload),
  login: (payload: { email: string; password: string }) =>
    request("POST", "/auth/login", authResponseSchema, payload),
  logout: async () => {
    cancelPendingRequests();
    const res = await request("POST", "/auth/logout", z.object({ logged_out: z.boolean() }));
    useInspectorStore.getState().clearLogs();
    return res;
  },
  logoutAll: async () => {
    cancelPendingRequests();
    const res = await request("POST", "/auth/logout-all", z.object({ logged_out_all: z.boolean() }));
    useInspectorStore.getState().clearLogs();
    return res;
  },
  verifyEmail: (token: string) =>
    request("POST", "/auth/verify-email", z.object({ verified: z.boolean() }), { token }),
  resendVerification: (email: string) =>
    request("POST", "/auth/resend-verification", z.object({ accepted: z.boolean() }), { email }),
  forgotPassword: (email: string) =>
    request("POST", "/auth/forgot-password", z.object({ accepted: z.boolean() }), { email }),
  deactivateAccount: async () => {
    cancelPendingRequests();
    const res = await request("POST", "/auth/deactivate", z.object({ deactivated: z.boolean() }));
    useInspectorStore.getState().clearLogs();
    return res;
  },

  getMyProfile: (options?: RequestOptions) =>
    request("GET", "/profiles/me", personalAccountSchema, undefined, options),
  updateMyProfile: (
    payload: {
      full_name?: string;
      display_name?: string;
      username?: string;
      phone_number?: string;
      profile_image?: string;
    },
    options?: RequestOptions,
  ) => request("PATCH", "/profiles/me", personalAccountSchema, payload, options),
  updateMyAddress: (
    payload: {
      country_id?: string;
      state_id?: string;
      city_id?: string;
      postal_code?: string;
      street_line?: string;
    },
    options?: RequestOptions,
  ) => request("PATCH", "/profiles/me/address", addressSchema, payload, options),

  listSessions: (options?: RequestOptions) =>
    request("GET", "/sessions", z.array(sessionSchema), undefined, options),
  revokeSession: (id: string) =>
    request("DELETE", `/sessions/${id}`, z.object({ revoked: z.boolean(), id: z.string() })),
  revokeAllSessions: () =>
    request("POST", "/sessions/revoke-all", z.object({ revoked_all: z.boolean() })),

  getCountry: (iso2: string, options?: RequestOptions) =>
    request(
      "GET",
      `/geography/countries/${encodeURIComponent(iso2)}`,
      countrySchema,
      undefined,
      options,
    ),
  listCountries: (q = "", limit = 30, options?: RequestOptions) =>
    request(
      "GET",
      `/geography/countries?q=${encodeURIComponent(q)}&limit=${limit}`,
      z.array(countrySchema),
      undefined,
      { cancelKey: "GET:/geography/countries", ...options },
    ),
  listStates: (iso2: string, q = "", limit = 30, options?: RequestOptions) =>
    request(
      "GET",
      `/geography/countries/${encodeURIComponent(iso2)}/states?q=${encodeURIComponent(q)}&limit=${limit}`,
      z.array(stateSchema),
      undefined,
      { cancelKey: "GET:/geography/states", ...options },
    ),
  listCities: (stateId: number, q = "", limit = 30, options?: RequestOptions) =>
    request(
      "GET",
      `/geography/states/${stateId}/cities?q=${encodeURIComponent(q)}&limit=${limit}`,
      z.array(citySchema),
      undefined,
      { cancelKey: "GET:/geography/cities", ...options },
    ),
  listPostalCodes: (
    countryCode: string,
    params: { cityId?: number; q?: string; limit?: number } = {},
    options?: RequestOptions,
  ) => {
    const qs = new URLSearchParams({ country_code: countryCode });
    if (params.cityId) qs.set("city_id", String(params.cityId));
    if (params.q) qs.set("q", params.q);
    if (params.limit) qs.set("limit", String(params.limit));
    return request(
      "GET",
      `/geography/postal-codes?${qs.toString()}`,
      z.array(postalCodeSchema),
      undefined,
      { cancelKey: "GET:/geography/postal-codes", ...options },
    );
  },
};
