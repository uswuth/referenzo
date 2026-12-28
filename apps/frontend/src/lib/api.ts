import { z } from "zod";
import {
  ApiClientError,
  apiErrorPayloadSchema,
  apiErrorResponseSchema,
  apiRequest,
  cancelPendingRequests,
  classifyHttpFailure,
  clearHttpLogs,
  createSuccessSchema,
  formatApiError,
  getInFlightRequestCount,
  httpClient,
  isCancelledError,
  redactSensitivePayload,
  refreshCoordinator,
  setHttpLogListener,
  type RequestOptions,
} from "@/services/http";
import { useInspectorStore } from "@/store/useInspectorStore";

setHttpLogListener({
  onLog: (entry) => useInspectorStore.getState().addLog(entry),
  onClear: () => useInspectorStore.getState().clearLogs(),
});

export {
  ApiClientError,
  apiErrorPayloadSchema,
  apiErrorResponseSchema,
  apiRequest,
  cancelPendingRequests,
  createSuccessSchema,
  formatApiError,
  getInFlightRequestCount,
  httpClient,
  isCancelledError,
  redactSensitivePayload,
  type RequestOptions,
};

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

const request = apiRequest;

type RawLoginOutcome =
  | { status: "succeeded"; userId: string }
  | { status: "failed" };

type TerminationMode = "logout" | "account_scoped";

let activeLoginOutcomePromise: Promise<RawLoginOutcome> | null = null;

function createSessionEndingError(message: string): ApiClientError {
  return new ApiClientError({
    message,
    code: "SESSION_ENDING",
    status: 0,
    requestId: "",
    retryable: true,
  });
}

function finalizeConfirmedSessionEnd(): void {
  refreshCoordinator.invalidateSession();
  cancelPendingRequests();
  clearHttpLogs();
}

async function executeSessionTermination<T>(
  mode: TerminationMode,
  operation: () => Promise<T>,
): Promise<T> {
  const preTerminationUserId = refreshCoordinator.getActiveUserId();
  const releaseSessionEnd = refreshCoordinator.beginSessionEnd();
  try {
    let lastLoginOutcome: RawLoginOutcome | null = null;
    while (activeLoginOutcomePromise) {
      const currentLogin = activeLoginOutcomePromise;
      lastLoginOutcome = await currentLogin;
      if (activeLoginOutcomePromise === currentLogin) {
        break;
      }
    }

    if (
      mode === "account_scoped" &&
      lastLoginOutcome?.status === "succeeded" &&
      lastLoginOutcome.userId !== preTerminationUserId
    ) {
      throw new ApiClientError({
        message:
          "Active session changed due to a concurrent login; termination aborted to protect the account",
        code: "SESSION_CHANGED",
        status: 0,
        requestId: "",
        retryable: false,
      });
    }

    const res = await operation();
    finalizeConfirmedSessionEnd();
    return res;
  } catch (error) {
    if (error instanceof ApiClientError && classifyHttpFailure(error) === "unauthenticated") {
      finalizeConfirmedSessionEnd();
    }
    throw error;
  } finally {
    releaseSessionEnd();
  }
}

export const api = {
  getHealth: (options?: RequestOptions) => request("GET", "/health", healthSchema, undefined, options),

  register: (payload: { full_name: string; display_name?: string; email: string; password: string }) =>
    request("POST", "/auth/register", registerResponseSchema, payload, {
      skipAuthRefresh: true,
      retryOnAuthRefresh: false,
    }),
  login: async (payload: { email: string; password: string }) => {
    if (refreshCoordinator.isSessionEnding()) {
      throw createSessionEndingError("Cannot sign in while session termination is in progress");
    }

    while (activeLoginOutcomePromise) {
      await activeLoginOutcomePromise;
      if (refreshCoordinator.isSessionEnding()) {
        throw createSessionEndingError("Cannot sign in while session termination is in progress");
      }
    }

    const requestEpoch = refreshCoordinator.getSessionEpoch();
    const rawHttpPromise = request("POST", "/auth/login", authResponseSchema, payload, {
      skipAuthRefresh: true,
      retryOnAuthRefresh: false,
    });
    const outcomePromise: Promise<RawLoginOutcome> = rawHttpPromise.then(
      (res) => ({ status: "succeeded", userId: res.user_id }),
      () => ({ status: "failed" }),
    );
    activeLoginOutcomePromise = outcomePromise;

    let res: AuthResponse;
    try {
      res = await rawHttpPromise;
    } finally {
      if (activeLoginOutcomePromise === outcomePromise) {
        activeLoginOutcomePromise = null;
      }
    }

    if (
      requestEpoch !== refreshCoordinator.getSessionEpoch() ||
      refreshCoordinator.isSessionEnding()
    ) {
      throw createSessionEndingError("Login was superseded by session termination");
    }
    refreshCoordinator.setActiveUserId(res.user_id);
    return res;
  },
  logout: (options?: RequestOptions) =>
    executeSessionTermination("logout", () =>
      request(
        "POST",
        "/auth/logout",
        z.object({ logged_out: z.boolean() }),
        undefined,
        {
          cancelPrevious: false,
          ...options,
          skipAuthRefresh: true,
          retryOnAuthRefresh: false,
        },
      ),
    ),
  logoutAll: (options?: RequestOptions) =>
    executeSessionTermination("account_scoped", () =>
      request(
        "POST",
        "/auth/logout-all",
        z.object({ logged_out_all: z.boolean() }),
        undefined,
        {
          cancelPrevious: false,
          ...options,
          skipAuthRefresh: true,
          retryOnAuthRefresh: false,
        },
      ),
    ),
  verifyEmail: (token: string) =>
    request("POST", "/auth/verify-email", z.object({ verified: z.boolean() }), { token }, {
      skipAuthRefresh: true,
      retryOnAuthRefresh: false,
    }),
  resendVerification: (email: string) =>
    request("POST", "/auth/resend-verification", z.object({ accepted: z.boolean() }), { email }, {
      skipAuthRefresh: true,
      retryOnAuthRefresh: false,
    }),
  forgotPassword: (email: string) =>
    request("POST", "/auth/forgot-password", z.object({ accepted: z.boolean() }), { email }, {
      skipAuthRefresh: true,
      retryOnAuthRefresh: false,
    }),
  deactivateAccount: (options?: RequestOptions) =>
    executeSessionTermination("account_scoped", () =>
      request(
        "POST",
        "/auth/deactivate",
        z.object({ deactivated: z.boolean() }),
        undefined,
        {
          cancelPrevious: false,
          ...options,
          skipAuthRefresh: true,
          retryOnAuthRefresh: false,
        },
      ),
    ),

  getMyProfile: async (options?: RequestOptions) => {
    const requestEpoch = refreshCoordinator.getSessionEpoch();
    const profile = await request("GET", "/profiles/me", personalAccountSchema, undefined, options);
    if (
      requestEpoch === refreshCoordinator.getSessionEpoch() &&
      !refreshCoordinator.isSessionEnding()
    ) {
      refreshCoordinator.setActiveUserId(profile.user_id);
    }
    return profile;
  },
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
