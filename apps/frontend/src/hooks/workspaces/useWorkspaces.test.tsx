import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { workspacesApi } from "@/services/api/workspaces.api";
import { useWorkspaceSelectionStore } from "@/store/useWorkspaceSelectionStore";
import type { CreateWorkspaceInput, WorkspaceSummary } from "@/types/api/workspaces";
import { workspacesKeys } from "./queryKeys";
import { useCreateWorkspaceMutation, useWorkspacesQuery } from "./useWorkspaces";

vi.mock("@/services/api/workspaces.api", () => ({
  workspacesApi: {
    list: vi.fn(),
    create: vi.fn(),
  },
}));

const WORKSPACE: WorkspaceSummary = {
  id: "ws-1",
  name: "Workspace One",
  slug: "workspace-one",
  my_role: "owner",
  created_at: "2026-01-01T00:00:00Z",
};

function createQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });
}

function createWrapper(queryClient: QueryClient) {
  return function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
  };
}

describe("workspace hooks", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("loads workspaces under the preserved key with the existing stale time", async () => {
    vi.mocked(workspacesApi.list).mockResolvedValue([WORKSPACE]);
    const queryClient = createQueryClient();

    const { result } = renderHook(() => useWorkspacesQuery(), {
      wrapper: createWrapper(queryClient),
    });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(workspacesApi.list).toHaveBeenCalledWith({
      signal: expect.any(AbortSignal),
    });
    expect(result.current.data).toEqual([WORKSPACE]);
    expect(queryClient.getQueryData(workspacesKeys.all)).toEqual([WORKSPACE]);
    const cachedOptions = queryClient.getQueryCache().find({ queryKey: workspacesKeys.all })?.options as
      | { staleTime?: number }
      | undefined;
    expect(cachedOptions?.staleTime).toBe(5 * 60 * 1000);
  });

  it("invalidates only the workspaces key and does not change selection", async () => {
    const input: CreateWorkspaceInput = { name: "Workspace Two" };
    vi.mocked(workspacesApi.create).mockResolvedValue({
      ...WORKSPACE,
      id: "ws-2",
      name: "Workspace Two",
    });
    const queryClient = createQueryClient();
    const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");
    useWorkspaceSelectionStore.setState({
      selectedWorkspaceId: "ws-existing",
      selectedSpaceId: "space-existing",
    });

    const { result } = renderHook(() => useCreateWorkspaceMutation(), {
      wrapper: createWrapper(queryClient),
    });

    await act(async () => {
      await result.current.mutateAsync(input);
    });

    expect(workspacesApi.create).toHaveBeenCalledWith(input);
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ["workspaces"] });
    expect(useWorkspaceSelectionStore.getState().selectedWorkspaceId).toBe("ws-existing");
    expect(useWorkspaceSelectionStore.getState().selectedSpaceId).toBe("space-existing");
  });
});
