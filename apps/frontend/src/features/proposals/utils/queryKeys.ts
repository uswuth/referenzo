import type { ProposalDTO } from "@/types/api/proposals";

export const proposalsKeys = {
  all: ["proposals"] as const,
  lists: (workspaceId: string, spaceId: string) =>
    [...proposalsKeys.all, "list", workspaceId, spaceId] as const,
  list: (workspaceId: string, spaceId: string, status: string) =>
    [...proposalsKeys.lists(workspaceId, spaceId), status] as const,
  detail: (workspaceId: string, spaceId: string, proposalId: string) =>
    [...proposalsKeys.all, "detail", workspaceId, spaceId, proposalId] as const,
};

export interface ProposalPayloadField {
  key: string;
  label: string;
  value: string;
}

const KNOWN_FIELD_LABELS: Record<string, string> = {
  name: "Name",
  node_type: "Node Type",
  slug: "Slug",
  summary: "Summary",
  description: "Description",
  inheritance_policy: "Inheritance Policy",
  parent_id: "Parent Node",
  source_node_id: "Source Node",
  target_node_id: "Target Node",
  relationship_type: "Relationship Type",
  label: "Label",
  verification_state: "Verification State",
};

export function summarizeProposalPayload(
  payload: Record<string, unknown>,
): ProposalPayloadField[] {
  return Object.entries(payload)
    .filter(([, value]) => value !== undefined && value !== null && value !== "")
    .map(([key, value]) => ({
      key,
      label: KNOWN_FIELD_LABELS[key] ?? key.replaceAll("_", " "),
      value:
        typeof value === "string"
          ? value
          : typeof value === "number" || typeof value === "boolean"
            ? String(value)
            : JSON.stringify(value),
    }));
}

export function getProposalTargetId(proposal: ProposalDTO): string | null {
  return (
    proposal.target_node_id ??
    proposal.target_relationship_id ??
    proposal.target_directive_id ??
    null
  );
}
