import { beforeEach, describe, expect, it } from "vite-plus/test";
import { useWorkspaceSelectionStore } from "./useWorkspaceSelectionStore";

describe("useWorkspaceSelectionStore", () => {
  beforeEach(() => {
    useWorkspaceSelectionStore.setState({
      selectedWorkspaceId: "",
      selectedSpaceId: "",
    });
  });

  it("stores the selected workspace and Context Space", () => {
    const store = useWorkspaceSelectionStore.getState();
    store.setSelectedWorkspaceId("ws-1");
    store.setSelectedSpaceId("space-1");

    expect(useWorkspaceSelectionStore.getState().selectedWorkspaceId).toBe("ws-1");
    expect(useWorkspaceSelectionStore.getState().selectedSpaceId).toBe("space-1");
  });

  it("clears the selected Context Space when the workspace changes", () => {
    const store = useWorkspaceSelectionStore.getState();
    store.setSelectedWorkspaceId("ws-1");
    store.setSelectedSpaceId("space-1");

    useWorkspaceSelectionStore.getState().setSelectedWorkspaceId("ws-2");

    expect(useWorkspaceSelectionStore.getState().selectedWorkspaceId).toBe("ws-2");
    expect(useWorkspaceSelectionStore.getState().selectedSpaceId).toBe("");
  });

  it("allows clearing the selected Context Space independently", () => {
    const store = useWorkspaceSelectionStore.getState();
    store.setSelectedWorkspaceId("ws-1");
    store.setSelectedSpaceId("space-1");

    useWorkspaceSelectionStore.getState().setSelectedSpaceId("");

    expect(useWorkspaceSelectionStore.getState().selectedWorkspaceId).toBe("ws-1");
    expect(useWorkspaceSelectionStore.getState().selectedSpaceId).toBe("");
  });
});
