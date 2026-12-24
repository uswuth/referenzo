import { describe, expect, it } from "vite-plus/test";
import type { RegisteredAgent } from "@/lib/observatoryApi";
import {
  agentConnectionStatus,
  outcomeBadgeVariant,
  toClientIdentity,
} from "./observatoryHelpers";

function makeAgent(overrides: Partial<RegisteredAgent> = {}): RegisteredAgent {
  return {
    id: "agent-1",
    workspace_id: "ws-1",
    owner_user_id: "user-1",
    name: "Claude Harness",
    description: "Primary coding agent",
    category: "coding_harness",
    transport: "http_loopback",
    status: "idle",
    scopes: ["context:read"],
    credential_valid: true,
    active_connections: 0,
    connected: false,
    created_at: new Date().toISOString(),
    ...overrides,
  };
}

describe("observatoryHelpers", () => {
  it("reports connected only when active connections exist", () => {
    expect(agentConnectionStatus(makeAgent({ active_connections: 0, connected: false }))).toBe(
      "disconnected",
    );
    expect(agentConnectionStatus(makeAgent({ active_connections: 2, connected: true }))).toBe(
      "connected",
    );
    expect(agentConnectionStatus(makeAgent({ status: "revoked" }))).toBe("error");
    expect(agentConnectionStatus(makeAgent({ status: "error" }))).toBe("error");
  });

  it("maps catalog icons and fallback sources cleanly", () => {
    const withCatalog = toClientIdentity(
      makeAgent({
        canonical_name: "Claude Code",
        icon_url: "/api/v1/agent-catalog/claude-code/icon",
        latest_client_name: "claude-code",
        latest_client_version: "1.2.0",
      }),
    );
    expect(withCatalog.identitySource).toBe("icon-catalog");
    expect(withCatalog.name).toBe("claude-code");
    expect(withCatalog.version).toBe("1.2.0");

    const plain = toClientIdentity(makeAgent());
    expect(plain.identitySource).toBe("mcp-client-info");
    expect(plain.icons).toBeUndefined();
  });

  it("maps request lifecycle outcomes to semantic badge variants", () => {
    expect(outcomeBadgeVariant("succeeded")).toBe("success");
    expect(outcomeBadgeVariant("failed")).toBe("destructive");
    expect(outcomeBadgeVariant("rejected")).toBe("destructive");
    expect(outcomeBadgeVariant("cancelled")).toBe("warning");
    expect(outcomeBadgeVariant("requested")).toBe("info");
    expect(outcomeBadgeVariant("executing")).toBe("info");
  });
});
