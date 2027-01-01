import { describe, expect, it } from "vite-plus/test";
import { contextGraphKeys } from "@/hooks/context-graph/queryKeys";

const WS = "ws-1";
const SPACE = "space-1";
const GRAPH = "graph-1";

describe("contextGraphKeys", () => {
  it("preserves canonical hook-owned key shapes", () => {
    expect(contextGraphKeys.nodes(WS, SPACE, GRAPH)).toEqual([
      "context-graph",
      "nodes",
      WS,
      SPACE,
      GRAPH,
    ]);
    expect(contextGraphKeys.relationships(WS, SPACE, GRAPH)).toEqual([
      "context-graph",
      "relationships",
      WS,
      SPACE,
      GRAPH,
    ]);
    expect(contextGraphKeys.directives(WS, SPACE)).toEqual([
      "context-graph",
      "directives",
      WS,
      SPACE,
    ]);
  });

  it("keeps the verification query key under the node invalidation prefix", () => {
    const nodeKey = contextGraphKeys.nodes(WS, SPACE, GRAPH);
    const verificationKey = contextGraphKeys.nodeVerification(WS, SPACE, GRAPH);

    expect(verificationKey).toEqual([...nodeKey, "verification"]);
    expect(verificationKey.slice(0, nodeKey.length)).toEqual(nodeKey);
  });
});
