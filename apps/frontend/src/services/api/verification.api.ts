import { z } from "zod";
import { apiRequest, type RequestOptions } from "@/lib/api";
import {
  verificationQueuePageSchema,
  verificationRecordSchema,
  type DecideVerificationInput,
  type ProposeVerificationInput,
} from "@/types/api/verification";

function spaceBase(workspaceId: string, spaceId: string): string {
  return `/workspaces/${encodeURIComponent(workspaceId)}/context-spaces/${encodeURIComponent(spaceId)}`;
}

function nodeVerificationBase(
  workspaceId: string,
  spaceId: string,
  graphId: string,
  nodeId: string,
): string {
  return `${spaceBase(workspaceId, spaceId)}/graphs/${encodeURIComponent(graphId)}/nodes/${encodeURIComponent(nodeId)}/verification`;
}

export interface VerificationQueueParams {
  directiveId?: string;
  nodeType?: string;
  limit?: number;
  offset?: number;
}

export const verificationApi = {
  /**
   * Offset-paginated read-only queue locked by the backend to
   * verification_state = 'needs_review'. Do NOT pass verification_state here.
   */
  queue: (
    workspaceId: string,
    spaceId: string,
    params: VerificationQueueParams = {},
    options?: RequestOptions,
  ) => {
    const qs = new URLSearchParams();
    if (params.directiveId) qs.set("directive_id", params.directiveId);
    if (params.nodeType && params.nodeType !== "all") {
      qs.set("node_type", params.nodeType);
    }
    qs.set("limit", String(params.limit ?? 50));
    qs.set("offset", String(params.offset ?? 0));
    return apiRequest(
      "GET",
      `${spaceBase(workspaceId, spaceId)}/verification/queue?${qs.toString()}`,
      verificationQueuePageSchema,
      undefined,
      {
        cancelKey: `GET:verification-queue:${spaceId}`,
        ...options,
      },
    );
  },

  /** Verification transition history ordered newest-first. */
  history: (
    workspaceId: string,
    spaceId: string,
    graphId: string,
    nodeId: string,
    options?: RequestOptions,
  ) =>
    apiRequest(
      "GET",
      nodeVerificationBase(workspaceId, spaceId, graphId, nodeId),
      z.array(verificationRecordSchema),
      undefined,
      {
        cancelKey: `GET:verification-history:${nodeId}`,
        ...options,
      },
    ),

  /** Transition a node into needs_review with action = 'propose'. */
  propose: (
    workspaceId: string,
    spaceId: string,
    graphId: string,
    nodeId: string,
    input: ProposeVerificationInput = {},
    options?: RequestOptions,
  ) =>
    apiRequest(
      "POST",
      `${nodeVerificationBase(workspaceId, spaceId, graphId, nodeId)}/propose`,
      verificationRecordSchema,
      input.reason?.trim() ? { reason: input.reason.trim() } : {},
      options,
    ),

  /**
   * Human decision on verification state.
   * Backend rejects agents with 403 and sets verified_version = node_version when to_state = 'verified'.
   */
  decide: (
    workspaceId: string,
    spaceId: string,
    graphId: string,
    nodeId: string,
    input: DecideVerificationInput,
    options?: RequestOptions,
  ) =>
    apiRequest(
      "POST",
      `${nodeVerificationBase(workspaceId, spaceId, graphId, nodeId)}/decide`,
      verificationRecordSchema,
      input.reason?.trim()
        ? { to_state: input.to_state, reason: input.reason.trim() }
        : { to_state: input.to_state },
      options,
    ),
};
