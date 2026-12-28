import { describe, expect, it } from "vite-plus/test";
import { parseRuntimeEnv } from "./env";

describe("parseRuntimeEnv", () => {
  it("parses valid development configuration with default API base URL", () => {
    const env = parseRuntimeEnv({ MODE: "development" });
    expect(env).toEqual({
      mode: "development",
      isDev: true,
      isProd: false,
      apiBaseUrl: "/api/v1",
      httpTimeoutMs: 15_000,
    });
  });

  it("parses valid production configuration with explicit HTTPS API URL", () => {
    const env = parseRuntimeEnv({
      MODE: "production",
      VITE_API_BASE_URL: "https://api.referenzo.dev/api/v1///",
    });
    expect(env).toEqual({
      mode: "production",
      isDev: false,
      isProd: true,
      apiBaseUrl: "https://api.referenzo.dev/api/v1",
      httpTimeoutMs: 15_000,
    });
  });

  it("falls back to /api/v1 when VITE_API_BASE_URL is empty or whitespace", () => {
    expect(parseRuntimeEnv({ MODE: "test", VITE_API_BASE_URL: "" }).apiBaseUrl).toBe("/api/v1");
    expect(parseRuntimeEnv({ MODE: "test", VITE_API_BASE_URL: "   " }).apiBaseUrl).toBe("/api/v1");
  });

  it("accepts root-relative API paths and strips trailing slashes", () => {
    expect(parseRuntimeEnv({ MODE: "development", VITE_API_BASE_URL: "/api/v2/" }).apiBaseUrl).toBe(
      "/api/v2",
    );
  });

  it("rejects invalid URLs and unsupported protocols", () => {
    expect(() => parseRuntimeEnv({ MODE: "production", VITE_API_BASE_URL: "not-a-url" })).toThrow(
      /VITE_API_BASE_URL/,
    );
    expect(() =>
      parseRuntimeEnv({ MODE: "production", VITE_API_BASE_URL: "ftp://api.referenzo.dev" }),
    ).toThrow(/VITE_API_BASE_URL/);
    expect(() =>
      parseRuntimeEnv({ MODE: "production", VITE_API_BASE_URL: "//evil.example/api" }),
    ).toThrow(/VITE_API_BASE_URL/);
    expect(() =>
      parseRuntimeEnv({ MODE: "production", VITE_API_BASE_URL: "javascript:alert(1)" }),
    ).toThrow(/VITE_API_BASE_URL/);
  });

  it("rejects unsupported runtime modes", () => {
    expect(() => parseRuntimeEnv({ MODE: "staging" })).toThrow(/Invalid runtime MODE/);
  });
});
