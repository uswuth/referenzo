import { z } from "zod";
import { apiRequest, type RequestOptions } from "@/lib/api";

export const DESKTOP_CONSENT_PATH = "/auth/desktop/authorize";
export const DESKTOP_CALLBACK_PATH = "/oauth/callback";
export const DESKTOP_CLIENT_ID = "referenzo-desktop";

export const desktopTransactionStatusSchema = z.enum([
  "pending",
  "approved",
  "denied",
  "consumed",
  "expired",
]);

export type DesktopTransactionStatus = z.infer<typeof desktopTransactionStatusSchema>;

export const desktopTransactionMetadataSchema = z.object({
  transaction_id: z.string().uuid(),
  client_id: z.string().min(1),
  status: desktopTransactionStatusSchema,
  expires_at: z.string().min(1),
});

export type DesktopTransactionMetadata = z.infer<typeof desktopTransactionMetadataSchema>;

export const desktopCallbackResponseSchema = z.object({
  redirect_url: z.string().min(1),
});

export type DesktopCallbackResponse = z.infer<typeof desktopCallbackResponseSchema>;

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isValidTransactionId(value: string | null | undefined): value is string {
  return typeof value === "string" && UUID_REGEX.test(value.trim());
}

/**
 * Mirrors the backend's RFC 8252 loopback redirect policy:
 * http://127.0.0.1:<1..65535>/oauth/callback?<query>
 *
 * Rejects non-http schemes, non-loopback hosts, userinfo, fragments,
 * unexpected paths, and invalid ports.
 */
export function isValidLoopbackCallbackUrl(raw: string): boolean {
  if (!raw || raw.trim() !== raw || raw.includes("#")) {
    return false;
  }

  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    return false;
  }

  if (parsed.protocol !== "http:") {
    return false;
  }
  if (parsed.username !== "" || parsed.password !== "") {
    return false;
  }
  if (parsed.hostname !== "127.0.0.1") {
    return false;
  }
  if (parsed.pathname !== DESKTOP_CALLBACK_PATH) {
    return false;
  }

  // Enforce explicit canonical numeric port in range 1..65535 (no leading zeros).
  if (!parsed.port || !/^[1-9][0-9]{0,4}$/.test(parsed.port)) {
    return false;
  }
  const port = Number(parsed.port);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    return false;
  }

  const expectedPrefix = `http://127.0.0.1:${parsed.port}${DESKTOP_CALLBACK_PATH}?`;
  if (!raw.startsWith(expectedPrefix)) {
    return false;
  }

  return parsed.searchParams.size > 0;
}

export function getDesktopClientLabel(clientId: string): string {
  if (clientId === DESKTOP_CLIENT_ID) {
    return "Referenzo Desktop";
  }
  return clientId;
}

export const desktopAuthApi = {
  getTransaction: (id: string, options?: RequestOptions) =>
    apiRequest(
      "GET",
      `/auth/desktop/transactions/${encodeURIComponent(id)}`,
      desktopTransactionMetadataSchema,
      undefined,
      { ...options, suppressLog: true },
    ),

  approveTransaction: (id: string, options?: RequestOptions) =>
    apiRequest(
      "POST",
      `/auth/desktop/transactions/${encodeURIComponent(id)}/approve`,
      desktopCallbackResponseSchema,
      undefined,
      { ...options, cancelPrevious: false, suppressLog: true },
    ),

  denyTransaction: (id: string, options?: RequestOptions) =>
    apiRequest(
      "POST",
      `/auth/desktop/transactions/${encodeURIComponent(id)}/deny`,
      desktopCallbackResponseSchema,
      undefined,
      { ...options, cancelPrevious: false, suppressLog: true },
    ),
};
