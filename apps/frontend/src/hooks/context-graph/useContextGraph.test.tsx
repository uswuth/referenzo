import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { contextGraphApi } from "@/services/api/contextGraph.api";
import { directivesApi } from "@/services/api/directives.api";
import type {
  ContextNodeDTO,
  ContextRelationshipDTO,
  CreateNodeInput,
  CreateRelationshipInput,
  UpdateNodeInput,
} from "@/types/api/contextNodes";
import type { DirectiveDTO } from "@/types/api/directives";
import { contextGraphKeys } from "./queryKeys";
import {
  useContextGraphDirectivesQuery,
  useContextGraphMutations,
  useContextGraphNodesQuery,
  useContextGraphRelationshipsQuery,
} from "./useContextGraph";

vi.mock("@/services/api/contextGraph.api", () => ({
  contextGraphApi: {
    listNodes: vi.fn(),
    listRelationships: vi.fn(),
    bulkUpdatePositions: vi.fn(),
    createRoot: vi.fn(),
    createChild: vi.fn(),
    update: vi.fn(),
    archive: vi.fn(),
    createRelationship: vi.fn(),
    deleteRelationship: vi.fn(),
  },
}));

vi.mock("@/services/api/directives.api", () => ({
  directivesApi: {
    list: vi.fn(),
  },
}));

const WS = "ws-1";
const SPACE = "space-1";
const GRAPH = "graph-1";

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

describe("context graph hooks", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("loads nodes, relationships, and directives with the preserved keys and API parameters", async () => {
    const nodePage = { items: [], total: 0, limit: 500, offset: 0 };
    const relationships: ContextRelationshipDTO[] = [];
    const directives: DirectiveDTO[] = [];
    vi.mocked(contextGraphApi.listNodes).mockResolvedValue(nodePage);
    vi.mocked(contextGraphApi.listRelationships).mockResolvedValue(relationships);
    vi.mocked(directivesApi.list).mockResolvedValue(directives);
    const queryClient = createQueryClient();

    const { result } = renderHook(
      () => ({
        nodes: useContextGraphNodesQuery(WS, SPACE, GRAPH),
        relationships: useContextGraphRelationshipsQuery(WS, SPACE, GRAPH),
        directives: useContextGraphDirectivesQuery(WS, SPACE),
      }),
      { wrapper: createWrapper(queryClient) },
    );

    await waitFor(() => {
      expect(result.current.nodes.isSuccess).toBe(true);
      expect(result.current.relationships.isSuccess).toBe(true);
      expect(result.current.directives.isSuccess).toBe(true);
    });

    expect(contextGraphApi.listNodes).toHaveBeenCalledWith(
      WS,
      SPACE,
      GRAPH,
      { limit: 500 },
      { signal: expect.any(AbortSignal) },
    );
    expect(contextGraphApi.listRelationships).toHaveBeenCalledWith(
      WS,
      SPACE,
      GRAPH,
      { signal: expect.any(AbortSignal) },
    );
    expect(directivesApi.list).toHaveBeenCalledWith(
      WS,
      SPACE,
      {},
      { cancelKey: `GET:directives:${SPACE}`, signal: expect.any(AbortSignal) },
    );
    expect(queryClient.getQueryData(contextGraphKeys.nodes(WS, SPACE, GRAPH))).toEqual(nodePage);
    expect(
      queryClient.getQueryData(contextGraphKeys.relationships(WS, SPACE, GRAPH)),
    ).toEqual(relationships);
    expect(queryClient.getQueryData(contextGraphKeys.directives(WS, SPACE))).toEqual(directives);
  });

  it("preserves position rounding, nodes-only invalidation, and mutation payloads", async () => {
    vi.mocked(contextGraphApi.bulkUpdatePositions).mockResolvedValue({
      updated_count: 1,
      skipped_count: 0,
    });
    const createdNode = { id: "node-created" } as ContextNodeDTO;
    const createdRelationship = { id: "rel-created" } as ContextRelationshipDTO;
    vi.mocked(contextGraphApi.createRoot).mockResolvedValue(createdNode);
    vi.mocked(contextGraphApi.createChild).mockResolvedValue(createdNode);
    vi.mocked(contextGraphApi.update).mockResolvedValue(createdNode);
    vi.mocked(contextGraphApi.archive).mockResolvedValue(createdNode);
    vi.mocked(contextGraphApi.createRelationship).mockResolvedValue(createdRelationship);
    vi.mocked(contextGraphApi.deleteRelationship).mockResolvedValue(createdRelationship);
    const queryClient = createQueryClient();
    const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");

    const { result } = renderHook(() => useContextGraphMutations(WS, SPACE, GRAPH), {
      wrapper: createWrapper(queryClient),
    });

    await act(async () => {
      await result.current.positionMutation.mutateAsync({
        id: "node-1",
        position_x: 12.3467,
        position_y: -2.3412,
      });
    });

    expect(contextGraphApi.bulkUpdatePositions).toHaveBeenCalledWith(WS, SPACE, GRAPH, [
      { id: "node-1", position_x: 12.35, position_y: -2.34 },
    ]);
    expect(invalidateSpy).toHaveBeenCalledTimes(1);
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: contextGraphKeys.nodes(WS, SPACE, GRAPH),
    });

    invalidateSpy.mockClear();

    const rootInput: CreateNodeInput = { node_type: "requirement", name: "Root Node" };
    const childInput: CreateNodeInput = { node_type: "feature", name: "Child Node" };
    const updateInput: UpdateNodeInput = {
      node_type: "feature",
      name: "Updated Node",
      summary: "Summary",
      description: "Description",
      inheritance_policy: "contextual",
      expected_node_version: 2,
    };
    const relationshipInput: CreateRelationshipInput = {
      source_node_id: "node-a",
      target_node_id: "node-b",
      relationship_type: "depends_on",
      label: "depends on",
    };

    await act(async () => {
      await result.current.createRootMutation.mutateAsync(rootInput);
      await result.current.createChildMutation.mutateAsync({
        parentId: "parent-1",
        input: childInput,
      });
      await result.current.updateNodeMutation.mutateAsync({
        nodeId: "node-1",
        input: updateInput,
      });
      await result.current.archiveNodeMutation.mutateAsync("node-1");
      await result.current.createRelationshipMutation.mutateAsync(relationshipInput);
      await result.current.deleteRelationshipMutation.mutateAsync("rel-1");
    });

    expect(contextGraphApi.createRoot).toHaveBeenCalledWith(WS, SPACE, GRAPH, rootInput);
    expect(contextGraphApi.createChild).toHaveBeenCalledWith(
      WS,
      SPACE,
      GRAPH,
      "parent-1",
      childInput,
    );
    expect(contextGraphApi.update).toHaveBeenCalledWith(WS, SPACE, GRAPH, "node-1", updateInput);
    expect(contextGraphApi.archive).toHaveBeenCalledWith(WS, SPACE, GRAPH, "node-1");
    expect(contextGraphApi.createRelationship).toHaveBeenCalledWith(
      WS,
      SPACE,
      GRAPH,
      relationshipInput,
    );
    expect(contextGraphApi.deleteRelationship).toHaveBeenCalledWith(
      WS,
      SPACE,
      GRAPH,
      "rel-1",
    );

    expect(invalidateSpy).toHaveBeenCalledTimes(12);
    const nodeKey = JSON.stringify(contextGraphKeys.nodes(WS, SPACE, GRAPH));
    const relationshipKey = JSON.stringify(contextGraphKeys.relationships(WS, SPACE, GRAPH));
    const invalidatedKeys = invalidateSpy.mock.calls.map(([filters]) =>
      JSON.stringify((filters as { queryKey: unknown }).queryKey),
    );
    expect(invalidatedKeys.filter((key) => key === nodeKey)).toHaveLength(6);
    expect(invalidatedKeys.filter((key) => key === relationshipKey)).toHaveLength(6);
  });
});
