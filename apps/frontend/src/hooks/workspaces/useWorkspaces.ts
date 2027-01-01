import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { workspacesApi } from "@/services/api/workspaces.api";
import type { CreateWorkspaceInput } from "@/types/api/workspaces";
import { workspacesKeys } from "./queryKeys";

const WORKSPACES_STALE_TIME = 5 * 60 * 1000;

export function useWorkspacesQuery(enabled = true) {
  return useQuery({
    queryKey: workspacesKeys.all,
    queryFn: ({ signal }) => workspacesApi.list({ signal }),
    staleTime: WORKSPACES_STALE_TIME,
    enabled,
  });
}

export function useCreateWorkspaceMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (values: CreateWorkspaceInput) => workspacesApi.create(values),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: workspacesKeys.all });
    },
  });
}
