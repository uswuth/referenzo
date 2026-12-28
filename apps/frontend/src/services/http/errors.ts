import axios, { AxiosError } from "axios";
import { z } from "zod";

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
    cause?: unknown;
  }) {
    super(params.message, params.cause !== undefined ? { cause: params.cause } : undefined);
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

export function isTimeoutError(error: unknown): boolean {
  if (error instanceof ApiClientError && error.code === "TIMEOUT") {
    return true;
  }
  if (error instanceof AxiosError && (error.code === "ECONNABORTED" || error.code === "ETIMEDOUT")) {
    return true;
  }
  return false;
}

export type FailureKind =
  | "unauthenticated"
  | "forbidden_or_csrf"
  | "rate_limited"
  | "server_error"
  | "network_error"
  | "timeout"
  | "cancelled"
  | "contract_error"
  | "client_error";

/**
 * Classifies an ApiClientError so refresh and logout handlers never mistake
 * transient network failures, rate limits, 5xx errors, CSRF failures, or
 * malformed responses for an expired session.
 */
export function classifyHttpFailure(error: ApiClientError): FailureKind {
  if (error.code === "CANCELLED") return "cancelled";
  if (error.code === "TIMEOUT") return "timeout";
  if (error.code === "NETWORK_ERROR") return "network_error";
  if (error.code === "CONTRACT_ERROR") return "contract_error";
  if (error.status === 401) return "unauthenticated";
  if (error.status === 403) return "forbidden_or_csrf";
  if (error.status === 429) return "rate_limited";
  if (error.status >= 500 && error.status <= 599) return "server_error";
  return "client_error";
}
