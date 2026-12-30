import { describe, expect, it, vi, beforeEach } from "vite-plus/test";
import { verificationApi } from "@/services/api/verification.api";
import {
  decideVerificationInputSchema,
  proposeVerificationInputSchema,
  verificationQueuePageSchema,
  verificationRecordSchema,
  verificationStateSchema,
} from "@/types/api/verification";
import {
  formatVerificationAction,
  isVerificationStale,
  normalizeVerificationState,
} from "@/features/verification/utils/queryKeys";

const mockApiRequest = vi.fn();

vi.mock("@/lib/api", () => ({
  apiRequest: (...args: unknown[]) => mockApiRequest(...args),
}));

const WS = "01950000-0000-7000-8000-000000000001";
const SPACE = "01950000-0000-7000-8000-000000000002";
const GRAPH = "01950000-0000-7000-8000-000000000003";
const NODE = "01950000-0000-7000-8000-000000000004";

describe("verification types and lifecycle helpers", () => {
  it("accepts only canonical backend verification states", () => {
    expect(verificationStateSchema.parse("draft")).toBe("draft");
    expect(verificationStateSchema.parse("needs_review")).toBe("needs_review");
    expect(verificationStateSchema.parse("verified")).toBe("verified");
    expect(verificationStateSchema.parse("deprecated")).toBe("deprecated");
    expect(verificationStateSchema.safeParse("approved").success).toBe(false);
    expect(verificationStateSchema.safeParse("stale").success).toBe(false);
  });

  it("detects stale verification when node_version exceeds verified_version", () => {
    expect(isVerificationStale(3, 2)).toBe(true);
    expect(isVerificationStale(2, 2)).toBe(false);
    expect(isVerificationStale(1, null)).toBe(false);
    expect(isVerificationStale(1, undefined)).toBe(false);
  });

  it("normalizes unknown states to draft and formats actions", () => {
    expect(normalizeVerificationState("verified")).toBe("verified");
    expect(normalizeVerificationState("deprecated")).toBe("deprecated");
    expect(normalizeVerificationState("needs_review")).toBe("needs_review");
    expect(normalizeVerificationState("")).toBe("draft");
    expect(formatVerificationAction("auto_invalidate")).toBe(
      "Auto-invalidated after edit",
    );
    expect(formatVerificationAction("propose")).toBe("Submitted for review");
    expect(formatVerificationAction("decide")).toBe("Reviewer decision");
  });

  it("validates propose and decide inputs against backend max lengths", () => {
    expect(proposeVerificationInputSchema.safeParse({ reason: "Ready" }).success).toBe(
      true,
    );
    expect(
      proposeVerificationInputSchema.safeParse({ reason: "x".repeat(1001) }).success,
    ).toBe(false);
    expect(
      decideVerificationInputSchema.safeParse({ to_state: "verified", reason: "OK" })
        .success,
    ).toBe(true);
    expect(
      decideVerificationInputSchema.safeParse({ to_state: "draft" }).success,
    ).toBe(false);
  });

  it("parses queue page DTO with provenance and latest verification", () => {
    const sample = {
      items: [
        {
          node_id: NODE,
          graph_id: GRAPH,
          context_space_id: SPACE,
          directive_id: null,
          directive_name: null,
          is_master_node: false,
          node_type: "rule",
          name: "Auth Rule",
          slug: "auth-rule",
          summary: "Deny by default.",
          node_version: 3,
          verified_version: 2,
          content_hash: "deadbeef",
          verification_state: "needs_review",
          pending_since: "2026-12-30T10:00:00Z",
          latest_verification: {
            id: "01950000-0000-7000-8000-000000000010",
            context_space_id: SPACE,
            node_id: NODE,
            node_version: 3,
            content_hash: "deadbeef",
            from_state: "verified",
            to_state: "needs_review",
            action: "auto_invalidate",
            reason: "semantic node change",
            actor_id: "01950000-0000-7000-8000-000000000099",
            actor_type: "admin",
            created_at: "2026-12-30T10:00:00Z",
          },
          latest_provenance: {
            id: "01950000-0000-7000-8000-000000000011",
            origin_type: "human_edit",
            source_uri: "",
            source_ref: "",
            source_hash: "",
            note: "Tightened rule",
            actor_id: "01950000-0000-7000-8000-000000000099",
            actor_type: "admin",
            created_at: "2026-12-30T10:00:00Z",
          },
        },
      ],
      total: 1,
      limit: 50,
      offset: 0,
    };

    const parsed = verificationQueuePageSchema.parse(sample);
    expect(parsed.total).toBe(1);
    expect(parsed.items[0]?.latest_verification?.action).toBe("auto_invalidate");
    expect(
      isVerificationStale(
        parsed.items[0]?.node_version ?? 0,
        parsed.items[0]?.verified_version,
      ),
    ).toBe(true);
  });
});

describe("verificationApi", () => {
  beforeEach(() => {
    mockApiRequest.mockReset();
    mockApiRequest.mockResolvedValue({});
  });

  it("calls queue endpoint without verification_state query param", async () => {
    await verificationApi.queue(WS, SPACE, {
      nodeType: "rule",
      limit: 25,
      offset: 0,
    });
    const [method, url, schema] = mockApiRequest.mock.calls[0] ?? [];
    expect(method).toBe("GET");
    expect(url).toBe(
      `/workspaces/${WS}/context-spaces/${SPACE}/verification/queue?node_type=rule&limit=25&offset=0`,
    );
    expect(url).not.toContain("verification_state=");
    expect(schema).toBe(verificationQueuePageSchema);
  });

  it("calls history, propose, and decide endpoints with expected payloads", async () => {
    await verificationApi.history(WS, SPACE, GRAPH, NODE);
    expect(mockApiRequest.mock.calls[0]?.[0]).toBe("GET");
    expect(mockApiRequest.mock.calls[0]?.[1]).toBe(
      `/workspaces/${WS}/context-spaces/${SPACE}/graphs/${GRAPH}/nodes/${NODE}/verification`,
    );

    await verificationApi.propose(WS, SPACE, GRAPH, NODE, { reason: " Ready " });
    expect(mockApiRequest.mock.calls[1]?.[0]).toBe("POST");
    expect(mockApiRequest.mock.calls[1]?.[1]).toBe(
      `/workspaces/${WS}/context-spaces/${SPACE}/graphs/${GRAPH}/nodes/${NODE}/verification/propose`,
    );
    expect(mockApiRequest.mock.calls[1]?.[2]).toBe(verificationRecordSchema);
    expect(mockApiRequest.mock.calls[1]?.[3]).toEqual({ reason: "Ready" });

    await verificationApi.decide(WS, SPACE, GRAPH, NODE, {
      to_state: "verified",
      reason: "Reviewed against spec",
    });
    expect(mockApiRequest.mock.calls[2]?.[0]).toBe("POST");
    expect(mockApiRequest.mock.calls[2]?.[1]).toBe(
      `/workspaces/${WS}/context-spaces/${SPACE}/graphs/${GRAPH}/nodes/${NODE}/verification/decide`,
    );
    expect(mockApiRequest.mock.calls[2]?.[3]).toEqual({
      to_state: "verified",
      reason: "Reviewed against spec",
    });
  });
});
