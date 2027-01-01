import { describe, expect, it } from "vite-plus/test";
import { contextSpacesKeys } from "@/hooks/context-spaces/queryKeys";

const WS = "ws-1";
const SPACE = "space-1";

describe("contextSpacesKeys", () => {
  it("preserves canonical list and detail key shapes", () => {
    expect(contextSpacesKeys.lists(WS)).toEqual(["context-spaces", "list", WS]);
    expect(contextSpacesKeys.list(WS, true)).toEqual([
      "context-spaces",
      "list",
      WS,
      { includeArchived: true },
    ]);
    expect(contextSpacesKeys.detail(WS, SPACE)).toEqual([
      "context-spaces",
      "detail",
      WS,
      SPACE,
    ]);
  });
});
