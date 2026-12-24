import { describe, expect, it } from "vite-plus/test";
import {
  buildGenericMcpConfig,
  DEFAULT_MCP_CREDENTIAL_PLACEHOLDER,
  formatGenericMcpConfigJson,
  getMcpEndpointUrl,
} from "./mcpConfig";

describe("mcpConfig", () => {
  it("derives the /mcp endpoint separately from /api/v1", () => {
    expect(getMcpEndpointUrl("http://127.0.0.1:8080/api/v1")).toBe("http://127.0.0.1:8080/mcp");
    expect(getMcpEndpointUrl("https://api.referenzo.app/api/v1/")).toBe(
      "https://api.referenzo.app/mcp",
    );
  });

  it("builds a client-agnostic configuration with a placeholder credential", () => {
    const cfg = buildGenericMcpConfig("http://127.0.0.1:8080/mcp");
    expect(cfg.server).toBe("Referenzo");
    expect(cfg.endpoint).toBe("http://127.0.0.1:8080/mcp");
    expect(cfg.transport).toBe("streamable-http");
    expect(cfg.authentication.header).toBe("Authorization");
    expect(cfg.authentication.value).toBe(`Bearer ${DEFAULT_MCP_CREDENTIAL_PLACEHOLDER}`);
    expect(cfg.authentication.alternativeHeader).toBe("X-MCP-Token");

    const json = formatGenericMcpConfigJson("http://127.0.0.1:8080/mcp").toLowerCase();
    for (const specificClient of ["cursor", "claude", "opencode", "windsurf"]) {
      expect(json).not.toContain(specificClient);
    }
  });
});
