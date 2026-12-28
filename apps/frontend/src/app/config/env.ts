import { z } from "zod";

const DEFAULT_API_BASE_URL = "/api/v1";
const DEFAULT_HTTP_TIMEOUT_MS = 15_000;

export const runtimeModeSchema = z.enum(["development", "production", "test"]);

export type RuntimeMode = z.infer<typeof runtimeModeSchema>;

function isValidApiBaseUrl(value: string): boolean {
  if (value.startsWith("/")) {
    return !value.startsWith("//");
  }
  try {
    const parsed = new URL(value);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

export const apiBaseUrlSchema = z
  .string()
  .trim()
  .refine(isValidApiBaseUrl, {
    message: "VITE_API_BASE_URL must be a root-relative path or an http(s) URL",
  })
  .transform((value) => (value.length > 1 ? value.replace(/\/+$/, "") : value));

export interface RawRuntimeEnv {
  MODE?: string;
  DEV?: boolean;
  PROD?: boolean;
  VITE_API_BASE_URL?: string;
}

export interface RuntimeEnv {
  readonly mode: RuntimeMode;
  readonly isDev: boolean;
  readonly isProd: boolean;
  readonly apiBaseUrl: string;
  readonly httpTimeoutMs: number;
}

/**
 * Validates and normalizes frontend runtime environment values.
 * Throws a clear Error if any configured value is invalid.
 */
export function parseRuntimeEnv(raw: RawRuntimeEnv): RuntimeEnv {
  const modeResult = runtimeModeSchema.safeParse(raw.MODE ?? (raw.PROD ? "production" : "development"));
  if (!modeResult.success) {
    throw new Error(`Invalid runtime MODE "${String(raw.MODE)}". Expected development, production, or test.`);
  }
  const mode = modeResult.data;

  const configuredBaseUrl = raw.VITE_API_BASE_URL;
  let apiBaseUrl = DEFAULT_API_BASE_URL;
  if (configuredBaseUrl !== undefined && configuredBaseUrl.trim().length > 0) {
    const urlResult = apiBaseUrlSchema.safeParse(configuredBaseUrl);
    if (!urlResult.success) {
      const reason = urlResult.error.issues[0]?.message ?? "Invalid VITE_API_BASE_URL";
      throw new Error(`Invalid frontend runtime configuration: ${reason} (received "${configuredBaseUrl}")`);
    }
    apiBaseUrl = urlResult.data;
  }

  return {
    mode,
    isDev: mode === "development",
    isProd: mode === "production",
    apiBaseUrl,
    httpTimeoutMs: DEFAULT_HTTP_TIMEOUT_MS,
  };
}

let cachedEnv: RuntimeEnv | null = null;

export function getEnv(): RuntimeEnv {
  if (!cachedEnv) {
    cachedEnv = parseRuntimeEnv({
      MODE: import.meta.env.MODE,
      DEV: import.meta.env.DEV,
      PROD: import.meta.env.PROD,
      VITE_API_BASE_URL: import.meta.env.VITE_API_BASE_URL as string | undefined,
    });
  }
  return cachedEnv;
}

export function getApiBaseUrl(): string {
  return getEnv().apiBaseUrl;
}

/**
 * Resets cached runtime configuration (for tests only).
 */
export function resetEnvCache(): void {
  cachedEnv = null;
}
