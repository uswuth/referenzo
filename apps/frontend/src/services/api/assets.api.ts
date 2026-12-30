import { z } from "zod";
import { apiRequest, type RequestOptions } from "@/lib/api";
import { assetSchema, type CreateAssetInput } from "@/types/api/assets";

function assetsBasePath(workspaceId: string, spaceId: string): string {
  return `/workspaces/${encodeURIComponent(workspaceId)}/context-spaces/${encodeURIComponent(spaceId)}/assets`;
}

export const assetsApi = {
  list: (
    workspaceId: string,
    spaceId: string,
    params: { includeArchived?: boolean } = {},
    options?: RequestOptions,
  ) => {
    const qs = new URLSearchParams();
    if (params.includeArchived) qs.set("include_archived", "true");
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    return apiRequest(
      "GET",
      `${assetsBasePath(workspaceId, spaceId)}${suffix}`,
      z.array(assetSchema),
      undefined,
      {
        cancelKey: `GET:assets:${spaceId}:${params.includeArchived ? "all" : "active"}`,
        ...options,
      },
    );
  },

  get: (
    workspaceId: string,
    spaceId: string,
    assetId: string,
    options?: RequestOptions,
  ) =>
    apiRequest(
      "GET",
      `${assetsBasePath(workspaceId, spaceId)}/${encodeURIComponent(assetId)}`,
      assetSchema,
      undefined,
      { cancelKey: `GET:asset:${assetId}`, ...options },
    ),

  create: (
    workspaceId: string,
    spaceId: string,
    input: CreateAssetInput,
    options?: RequestOptions,
  ) =>
    apiRequest(
      "POST",
      assetsBasePath(workspaceId, spaceId),
      assetSchema,
      {
        ...input,
        sha256_checksum: input.sha256_checksum.toLowerCase(),
      },
      options,
    ),

  archive: (
    workspaceId: string,
    spaceId: string,
    assetId: string,
    options?: RequestOptions,
  ) =>
    apiRequest(
      "DELETE",
      `${assetsBasePath(workspaceId, spaceId)}/${encodeURIComponent(assetId)}`,
      assetSchema,
      undefined,
      options,
    ),

  restore: (
    workspaceId: string,
    spaceId: string,
    assetId: string,
    options?: RequestOptions,
  ) =>
    apiRequest(
      "POST",
      `${assetsBasePath(workspaceId, spaceId)}/${encodeURIComponent(assetId)}/restore`,
      assetSchema,
      undefined,
      options,
    ),
};
