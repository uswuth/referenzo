import { apiRequest, type RequestOptions } from "@/lib/api";
import {
  workspaceSummarySchema,
  type CreateWorkspaceInput,
} from "@/types/api/workspaces";

export const workspacesApi = {
  list: (options?: RequestOptions) =>
    apiRequest(
      "GET",
      "/workspaces",
      workspaceSummarySchema.array(),
      undefined,
      options,
    ),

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
