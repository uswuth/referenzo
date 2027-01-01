import { describe, expect, it } from "vite-plus/test";
import { workspacesKeys } from "@/hooks/workspaces/queryKeys";

describe("workspacesKeys", () => {
  it("preserves the shared workspaces query key shape", () => {
    expect(workspacesKeys.all).toEqual(["workspaces"]);
  });
});
