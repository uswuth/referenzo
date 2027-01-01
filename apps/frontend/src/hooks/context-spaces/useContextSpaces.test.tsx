import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { contextSpacesApi } from "@/services/api/contextSpaces.api";
import { useWorkspaceSelectionStore } from "@/store/useWorkspaceSelectionStore";
import type {
  ContextSpace,
  CreateContextSpaceInput,
} from "@/types/api/contextSpaces";
import { contextSpacesKeys } from "./queryKeys";
import {
  useContextSpaceMutations,
  useContextSpacesListQuery,
} from "./useContextSpaces";

vi.mock("@/services/api/contextSpaces.api", () => ({
  contextSpacesApi: {
    list: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    archive: vi.fn(),
    restore: vi.fn(),
  },
}));

const SPACE: ContextSpace = {
  id: "space-1",
  workspace_id: "ws-1",
  space_version: 1,
  name: "Space One",
  slug: "space-one",
  description: "",
  icon: "",
  color: "",
  sort_order: 0,
  status: "active",
  created_by: "user-1",
  created_by_type: "user",
  graph: {
    id: "graph-1",
    context_space_id: "space-1",
    workspace_id: "ws-1",
    graph_version: 1,
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-01T00:00:00Z",
  },
  created_at: "2026-01-01T00:00:00Z",
  updated_at: "2026-01-01T00:00:00Z",
};

const INPUT: CreateContextSpaceInput = { name: "Space Two" };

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

describe("context spaces hooks", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useWorkspaceSelectionStore.setState({
      selectedWorkspaceId: "",
      selectedSpaceId: "",
    });
  });

  it("uses the canonical list key, enabled condition, and include-archived parameter", async () => {
    vi.mocked(contextSpacesApi.list).mockResolvedValue([SPACE]);
    const queryClient = createQueryClient();

    const { result } = renderHook(() => useContextSpacesListQuery("ws-1", true), {
      wrapper: createWrapper(queryClient),
    });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(contextSpacesApi.list).toHaveBeenCalledWith(
      "ws-1",
      { includeArchived: true },
      { signal: expect.any(AbortSignal) },
    );
    expect(
      queryClient.getQueryData(contextSpacesKeys.list("ws-1", true)),
    ).toEqual([SPACE]);

    const disabledClient = createQueryClient();
    renderHook(() => useContextSpacesListQuery("", true), {
      wrapper: createWrapper(disabledClient),
    });
    expect(contextSpacesApi.list).toHaveBeenCalledTimes(1);
  });

  it("invalidates the workspace space list for each mutation without changing selection", async () => {
    vi.mocked(contextSpacesApi.create).mockResolvedValue(SPACE);
    vi.mocked(contextSpacesApi.update).mockResolvedValue(SPACE);
    vi.mocked(contextSpacesApi.archive).mockResolvedValue({ ...SPACE, status: "archived" });
    vi.mocked(contextSpacesApi.restore).mockResolvedValue(SPACE);
    const queryClient = createQueryClient();
    const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");
    useWorkspaceSelectionStore.setState({
      selectedWorkspaceId: "ws-existing",
      selectedSpaceId: "space-existing",
    });

    const { result } = renderHook(() => useContextSpaceMutations("ws-1"), {
      wrapper: createWrapper(queryClient),
    });

    await act(async () => {
      await result.current.createMutation.mutateAsync(INPUT);
      await result.current.updateMutation.mutateAsync({
        spaceId: SPACE.id,
        values: INPUT,
      });
      await result.current.archiveMutation.mutateAsync(SPACE.id);
      await result.current.restoreMutation.mutateAsync(SPACE.id);
    });

    expect(contextSpacesApi.create).toHaveBeenCalledWith("ws-1", INPUT);
    expect(contextSpacesApi.update).toHaveBeenCalledWith("ws-1", SPACE.id, INPUT);
    expect(contextSpacesApi.archive).toHaveBeenCalledWith("ws-1", SPACE.id);
    expect(contextSpacesApi.restore).toHaveBeenCalledWith("ws-1", SPACE.id);
    expect(invalidateSpy).toHaveBeenCalledTimes(4);
    for (const call of invalidateSpy.mock.calls) {
      expect(call).toEqual([
        { queryKey: ["context-spaces", "list", "ws-1"] },
      ]);
    }
    expect(useWorkspaceSelectionStore.getState().selectedWorkspaceId).toBe("ws-existing");
    expect(useWorkspaceSelectionStore.getState().selectedSpaceId).toBe("space-existing");
  });
});
