import { apiRequest, type RequestOptions } from "@/lib/api";
import {
  proposalPageSchema,
  proposalSchema,
  type ProposalDecisionInput,
} from "@/types/api/proposals";

function proposalsBasePath(workspaceId: string, spaceId: string): string {
  return `/workspaces/${encodeURIComponent(workspaceId)}/context-spaces/${encodeURIComponent(spaceId)}/proposals`;
}

export const proposalsApi = {
  list: (
    workspaceId: string,
    spaceId: string,
    params: { status?: string; limit?: number; offset?: number } = {},
    options?: RequestOptions,
  ) => {
    const qs = new URLSearchParams();
    if (params.status && params.status !== "all") {
      qs.set("status", params.status);
    }
    qs.set("limit", String(params.limit ?? 50));
    qs.set("offset", String(params.offset ?? 0));
    return apiRequest(
      "GET",
      `${proposalsBasePath(workspaceId, spaceId)}?${qs.toString()}`,
      proposalPageSchema,
      undefined,
      {
        cancelKey: `GET:proposals:${spaceId}:${params.status ?? "all"}`,
        ...options,
      },
    );
  },

  get: (
    workspaceId: string,
    spaceId: string,
    proposalId: string,
    options?: RequestOptions,
  ) =>
    apiRequest(
      "GET",
      `${proposalsBasePath(workspaceId, spaceId)}/${encodeURIComponent(proposalId)}`,
      proposalSchema,
      undefined,
      { cancelKey: `GET:proposal:${proposalId}`, ...options },
    ),

  approve: (
    workspaceId: string,
    spaceId: string,
    proposalId: string,
    input: ProposalDecisionInput = {},
    options?: RequestOptions,
  ) =>
    apiRequest(
      "POST",
      `${proposalsBasePath(workspaceId, spaceId)}/${encodeURIComponent(proposalId)}/approve`,
      proposalSchema,
      input.reason ? { reason: input.reason } : {},
      options,
    ),

  reject: (
    workspaceId: string,
    spaceId: string,
    proposalId: string,
    input: ProposalDecisionInput = {},
    options?: RequestOptions,
  ) =>
    apiRequest(
      "POST",
      `${proposalsBasePath(workspaceId, spaceId)}/${encodeURIComponent(proposalId)}/reject`,
      proposalSchema,
      input.reason ? { reason: input.reason } : {},
      options,
    ),

  cancel: (
    workspaceId: string,
    spaceId: string,
    proposalId: string,
    input: ProposalDecisionInput = {},
    options?: RequestOptions,
  ) =>
    apiRequest(
      "POST",
      `${proposalsBasePath(workspaceId, spaceId)}/${encodeURIComponent(proposalId)}/cancel`,
      proposalSchema,
      input.reason ? { reason: input.reason } : {},
      options,
    ),
};
