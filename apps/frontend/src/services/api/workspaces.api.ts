import { apiRequest, type RequestOptions } from "@/lib/api";
import { workspaceSummarySchema } from "@/lib/observatoryApi";
import type { CreateWorkspaceInput } from "@/types/api/workspaces";

export const workspacesApi = {
  create: (input: CreateWorkspaceInput, options?: RequestOptions) =>
    apiRequest(
      "POST",
      "/workspaces",
      workspaceSummarySchema,
      {
        name: input.name,
        ...(input.description ? { description: input.description } : {}),
      },
      options,
    ),
};
