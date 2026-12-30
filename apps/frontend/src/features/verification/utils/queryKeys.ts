import type { VerificationState } from "@/types/api/verification";

export const verificationKeys = {
  all: ["verification"] as const,
  queues: (workspaceId: string, spaceId: string) =>
    [...verificationKeys.all, "queue", workspaceId, spaceId] as const,
  queue: (workspaceId: string, spaceId: string, nodeType: string) =>
    [...verificationKeys.queues(workspaceId, spaceId), nodeType] as const,
  history: (workspaceId: string, spaceId: string, graphId: string, nodeId: string) =>
    [...verificationKeys.all, "history", workspaceId, spaceId, graphId, nodeId] as const,
};

export interface VerificationStateMeta {
  label: string;
  description: string;
  badgeVariant: "default" | "warning" | "success" | "destructive";
}

export const VERIFICATION_STATE_META: Record<VerificationState, VerificationStateMeta> = {
  draft: {
    label: "Draft",
    description: "Work in progress. Submit for review when ready.",
    badgeVariant: "default",
  },
  needs_review: {
    label: "Needs Review",
    description: "Awaiting human verification before being treated as verified.",
    badgeVariant: "warning",
  },
  verified: {
    label: "Verified",
    description: "Human-verified for the recorded node version and content hash.",
    badgeVariant: "success",
  },
  deprecated: {
    label: "Deprecated",
    description: "Superseded or no longer recommended as authoritative context.",
    badgeVariant: "destructive",
  },
};

export function normalizeVerificationState(raw: string | null | undefined): VerificationState {
  if (raw === "needs_review" || raw === "verified" || raw === "deprecated") {
    return raw;
  }
  return "draft";
}

/**
 * Returns true when a node has an older verified_version that no longer matches
 * its current node_version. This matches the backend AutoInvalidateVerificationTx
 * rule: editing a verified node keeps verified_version as the last verified
 * revision while bumping node_version and moving verification_state to needs_review.
 */
export function isVerificationStale(
  nodeVersion: number,
  verifiedVersion: number | null | undefined,
): boolean {
  return typeof verifiedVersion === "number" && nodeVersion > verifiedVersion;
}

export function formatVerificationAction(action: string): string {
  switch (action) {
    case "propose":
      return "Submitted for review";
    case "decide":
      return "Reviewer decision";
    case "auto_invalidate":
      return "Auto-invalidated after edit";
    default:
      return action.replaceAll("_", " ");
  }
}
