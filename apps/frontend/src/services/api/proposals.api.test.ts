import { describe, expect, it } from "vite-plus/test";
import {
  getProposalTargetId,
  summarizeProposalPayload,
} from "@/features/proposals/utils/queryKeys";
import {
  proposalDecisionInputSchema,
  proposalPageSchema,
  proposalSchema,
} from "@/types/api/proposals";

const sampleProposal = {
  id: "11111111-1111-4111-8111-111111111111",
  workspace_id: "22222222-2222-4222-8222-222222222222",
  context_space_id: "33333333-3333-4333-8333-333333333333",
  graph_id: "44444444-4444-4444-8444-444444444444",
  target_kind: "node",
  target_node_id: "55555555-5555-4555-8555-555555555555",
  operation: "update",
  base_version: 2,
  idempotency_key: "agent-update-001",
  payload: {
    name: "Session Cookie Policy",
    summary: "Enforce SameSite=Lax and Secure flags",
    inheritance_policy: "always_inherit",
    empty_field: "",
  },
  rationale: "Aligns cookie configuration with OWASP session guidance.",
  status: "pending",
  proposed_by: "66666666-6666-4666-8666-666666666666",
  proposed_by_type: "agent",
  decided_reason: "",
  expires_at: "2027-01-06T10:00:00Z",
  created_at: "2026-12-30T10:00:00Z",
};

describe("Proposals schemas and helpers", () => {
  it("parses a valid backend ProposalDTO and PageDTO", () => {
    const parsed = proposalSchema.parse(sampleProposal);
    expect(parsed.status).toBe("pending");
    expect(parsed.base_version).toBe(2);
    expect(parsed.proposed_by_type).toBe("agent");

    const page = proposalPageSchema.parse({
      items: [sampleProposal],
      total: 1,
      limit: 50,
      offset: 0,
    });
    expect(page.items).toHaveLength(1);
    expect(page.total).toBe(1);
  });

  it("rejects invalid target_kind, operation, or status values", () => {
    expect(() =>
      proposalSchema.parse({ ...sampleProposal, target_kind: "unknown" }),
    ).toThrow();
    expect(() =>
      proposalSchema.parse({ ...sampleProposal, operation: "force_merge" }),
    ).toThrow();
    expect(() =>
      proposalSchema.parse({ ...sampleProposal, status: "auto_verified" }),
    ).toThrow();
  });

  it("rejects non-positive base_version or applied_version", () => {
    expect(() =>
      proposalSchema.parse({ ...sampleProposal, base_version: 0 }),
    ).toThrow();
    expect(() =>
      proposalSchema.parse({ ...sampleProposal, applied_version: -1 }),
    ).toThrow();
  });

  it("validates decision reason max length", () => {
    expect(
      proposalDecisionInputSchema.safeParse({ reason: "Verified against RFC." })
        .success,
    ).toBe(true);
    expect(
      proposalDecisionInputSchema.safeParse({ reason: "x".repeat(1001) })
        .success,
    ).toBe(false);
  });

  it("summarizes payload fields cleanly without empty noise", () => {
    const fields = summarizeProposalPayload(sampleProposal.payload);
    expect(fields.map((f) => f.label)).toEqual([
      "Name",
      "Summary",
      "Inheritance Policy",
    ]);
  });

  it("resolves target ID across node, relationship, and directive proposals", () => {
    const parsed = proposalSchema.parse(sampleProposal);
    expect(getProposalTargetId(parsed)).toBe(sampleProposal.target_node_id);

    const relProposal = proposalSchema.parse({
      ...sampleProposal,
      target_kind: "relationship",
      target_node_id: null,
      target_relationship_id: "77777777-7777-4777-8777-777777777777",
    });
    expect(getProposalTargetId(relProposal)).toBe(
      "77777777-7777-4777-8777-777777777777",
    );
  });
});
