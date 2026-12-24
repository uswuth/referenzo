import { getApiBaseUrl } from "@/lib/platform";

export const DEFAULT_MCP_CREDENTIAL_PLACEHOLDER = "rfz_mcp_<YOUR_AGENT_CREDENTIAL>";

export interface GenericMcpConfig {
  server: string;
  endpoint: string;
  transport: "streamable-http";
  authentication: {
    type: "bearer";
    header: "Authorization";
    value: string;
    alternativeHeader: "X-MCP-Token";
  };
}

/**
 * Derives the live Referenzo Streamable HTTP MCP endpoint from the active API base URL.
 * Always keeps `/mcp` separate from `/api/v1` REST routes.
 */
export function getMcpEndpointUrl(apiBaseUrl: string = getApiBaseUrl()): string {
  const trimmed = apiBaseUrl.trim().replace(/\/+$/, "");
  if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) {
    const origin = trimmed.replace(/\/api\/v1$/i, "");
    return `${origin}/mcp`;
  }
  const basePath = trimmed.replace(/\/api\/v1$/i, "");
  const origin =
    typeof window !== "undefined" && window.location?.origin ? window.location.origin : "";
  return `${origin}${basePath}/mcp`;
}

/**
 * Builds a client-agnostic MCP connection reference.
 * Different MCP clients use different configuration schemas; users should adapt
 * these fields to their client's format.
 */
export function buildGenericMcpConfig(
  endpointUrl: string,
  credential: string = DEFAULT_MCP_CREDENTIAL_PLACEHOLDER,
): GenericMcpConfig {
  return {
    server: "Referenzo",
    endpoint: endpointUrl,
    transport: "streamable-http",
    authentication: {
      type: "bearer",
      header: "Authorization",
      value: `Bearer ${credential}`,
      alternativeHeader: "X-MCP-Token",
    },
  };
}

export function formatGenericMcpConfigJson(
  endpointUrl: string,
  credential?: string,
): string {
  return JSON.stringify(buildGenericMcpConfig(endpointUrl, credential), null, 2);
}
